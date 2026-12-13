import chromium from '@sparticuz/chromium';
import { chromium as playwrightChromium } from 'playwright-core';

const MAX_ACTIONS = 100;
const MAX_TEXT_BYTES = 64 * 1024;
const MAX_WAIT_MS = 30000;
const MAX_SCROLL = 5000;

function isCanonicalBase64(value) {
  if (!value || value.length % 4 !== 0) return false;
  const paddingAt = value.indexOf('=');
  const bodyEnd = paddingAt < 0 ? value.length : paddingAt;
  if (paddingAt >= 0 && !/^={1,2}$/.test(value.slice(paddingAt))) return false;
  for (let offset = 0; offset < bodyEnd; offset += 64 * 1024) {
    if (!/^[A-Za-z0-9+/]+$/.test(value.slice(offset, Math.min(bodyEnd, offset + 64 * 1024)))) return false;
  }
  return true;
}

function assertActions(actions) {
  if (!Array.isArray(actions) || actions.length < 1 || actions.length > MAX_ACTIONS) {
    throw new Error('Browser UI execution requires 1–100 explicit actions.');
  }
}

function assertSelector(selector) {
  if (typeof selector !== 'string' || !selector.trim() || selector.length > 1000) {
    throw new Error('A valid DOM selector is required for this browser action.');
  }
}

function assertPath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//') ||
      pathname.includes('\\0') || pathname.length > 2048) {
    throw new Error('open_screen requires a CodeLab-relative path beginning with /.');
  }
  if (/^[a-z]+:/i.test(pathname)) throw new Error('Browser automation cannot navigate to an external URL.');
}

function assertText(value) {
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') > MAX_TEXT_BYTES) {
    throw new Error('Browser action text exceeds the 64 KiB limit.');
  }
}

function locatorFor(page, selector) {
  assertSelector(selector);
  return page.locator(selector).first();
}

async function executeAction(page, action, index) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) {
    throw new Error('Browser action ' + index + ' must be an object.');
  }
  const type = String(action.type || '');
  switch (type) {
    case 'open_screen': {
      assertPath(action.path);
      const baseUrl = new URL(page.url());
      const target = new URL(action.path, baseUrl.origin);
      const response = await page.goto(target.href, { waitUntil: action.wait_until || 'domcontentloaded', timeout: 45000 });
      if (!response || !response.ok()) throw new Error('open_screen returned HTTP ' + (response?.status() || 'no response'));
      return { type, path: action.path, url: page.url(), status: response.status() };
    }
    case 'open_panel': {
      const locator = locatorFor(page, action.selector);
      await locator.click({
        timeout: Number.isInteger(action.timeout_ms) ? Math.min(30000, Math.max(100, action.timeout_ms)) : 10000,
        force: action.force === true
      });
      return { type, selector: action.selector, opened: true };
    }
    case 'click': {
      const locator = locatorFor(page, action.selector);
      await locator.click({ timeout: Number.isInteger(action.timeout_ms) ? Math.min(30000, Math.max(100, action.timeout_ms)) : 10000 });
      return { type, selector: action.selector, clicked: true };
    }
    case 'scroll': {
      const amount = Number.isFinite(action.amount) ? Math.max(-MAX_SCROLL, Math.min(MAX_SCROLL, Number(action.amount))) : 0;
      if (action.selector) {
        const locator = locatorFor(page, action.selector);
        await locator.scrollIntoViewIfNeeded({ timeout: 10000 });
      } else {
        await page.mouse.wheel(0, amount);
      }
      return { type, ...(action.selector ? { selector: action.selector } : { amount }), scrolled: true };
    }
    case 'type': {
      assertText(action.text);
      const locator = locatorFor(page, action.selector);
      if (action.clear !== false) await locator.fill('');
      await locator.type(action.text, { delay: Number.isFinite(action.delay_ms) ? Math.max(0, Math.min(250, action.delay_ms)) : 0 });
      return { type, selector: action.selector, textBytes: Buffer.byteLength(action.text, 'utf8'), typed: true };
    }
    case 'select': {
      const locator = locatorFor(page, action.selector);
      const value = action.value;
      if (typeof value !== 'string' && !Array.isArray(value)) throw new Error('select requires a string or string[] value.');
      const selected = await locator.selectOption(value);
      return { type, selector: action.selector, selected, changed: true };
    }
    case 'wait_for': {
      const locator = locatorFor(page, action.selector);
      const state = ['attached', 'detached', 'visible', 'hidden'].includes(action.state) ? action.state : 'visible';
      const timeout = Number.isInteger(action.timeout_ms) ? Math.min(MAX_WAIT_MS, Math.max(100, action.timeout_ms)) : 10000;
      await locator.waitFor({ state, timeout });
      return { type, selector: action.selector, state, ready: true };
    }
    case 'screenshot': {
      const target = action.selector ? locatorFor(page, action.selector) : page;
      const bytes = await target.screenshot({ type: 'png', fullPage: action.full_page === true, animations: 'disabled' });
      if (bytes.length > 8 * 1024 * 1024) throw new Error('Browser screenshot exceeds the 8 MiB inline artifact limit.');
      return {
        type, selector: action.selector || null, captured: true,
        artifact: { stored: false, mimeType: 'image/png', sizeBytes: bytes.length, dataBase64: bytes.toString('base64') }
      };
    }
    case 'animation_observer_playback': {
      const frames = action.frames;
      if (!Array.isArray(frames) || frames.length < 1 || frames.length > 120) {
        throw new Error('animation_observer_playback requires 1–120 ordered frames per lossless batch.');
      }
      const playbackSpeed = Number(action.playback_speed ?? 1);
      if (!Number.isFinite(playbackSpeed) || playbackSpeed <= 0 || playbackSpeed > 16) {
        throw new Error('animation_observer_playback playback_speed must be greater than 0 and no more than 16.');
      }
      const firstIndex = frames[0]?.index;
      if (!Number.isInteger(firstIndex) || firstIndex < 0 ||
          (action.start_index !== undefined && action.start_index !== firstIndex)) {
        throw new Error('Animation observer start_index must match the first non-negative frame index.');
      }
      const maxRawBytes = 256 * 1024 * 1024;
      let rawBytes = 0;
      let previousIndex = firstIndex - 1;
      const seenIds = new Set();
      for (const frame of frames) {
        if (!frame || !Number.isInteger(frame.index) || frame.index < 0 || frame.index !== previousIndex + 1) {
          throw new Error('Animation observer frames must be consecutive, unique and ascending.');
        }
        if (frame.id !== undefined && frame.id !== null) {
          if (typeof frame.id !== 'string' || frame.id.length > 256 || seenIds.has(frame.id)) {
            throw new Error('Animation observer frame IDs must be unique strings no longer than 256 characters.');
          }
          seenIds.add(frame.id);
        }
        if (frame.name !== undefined && frame.name !== null &&
            (typeof frame.name !== 'string' || frame.name.length > 256)) {
          throw new Error('Animation observer frame names must be strings no longer than 256 characters.');
        }
        if (!Number.isInteger(frame.width) || !Number.isInteger(frame.height) ||
            frame.width < 1 || frame.height < 1 || frame.width > 4096 || frame.height > 4096) {
          throw new Error('Animation observer frame dimensions are invalid.');
        }
        if (typeof frame.pixels !== 'string' || frame.pixels.length > 90 * 1024 * 1024 ||
            !isCanonicalBase64(frame.pixels)) {
          throw new Error('Animation observer frame pixels must be canonical RGBA Base64.');
        }
        const expectedBytes = frame.width * frame.height * 4;
        const bytes = Buffer.from(frame.pixels, 'base64');
        if (bytes.length !== expectedBytes || bytes.toString('base64') !== frame.pixels) {
          throw new Error('Animation observer frame ' + frame.index + ' has an invalid RGBA byte length or Base64 encoding.');
        }
        rawBytes += bytes.length;
        if (rawBytes > maxRawBytes) throw new Error('Animation observer batch exceeds the 256 MiB raw RGBA limit.');
        if (!Number.isFinite(frame.durationMs) || frame.durationMs < 1 || frame.durationMs > 60000) {
          throw new Error('Animation observer frame durations must be from 1 to 60000 ms.');
        }
        previousIndex = frame.index;
      }
      const timeoutMs = Number.isInteger(action.observer_timeout_ms)
        ? Math.min(30 * 60 * 1000, Math.max(10000, action.observer_timeout_ms))
        : 5 * 60 * 1000;
      const observation = await page.evaluate(async ({ frames, playbackSpeed, autoPlay, timeoutMs }) => {
        const existing = document.getElementById('codelab-lossless-visual-observer');
        existing?.remove();
        const root = document.createElement('section');
        root.id = 'codelab-lossless-visual-observer';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-label', 'PixelForge lossless visual observer');
        Object.assign(root.style, {
          position: 'fixed', inset: '12px', zIndex: '2147483647',
          display: 'flex', flexDirection: 'column', gap: '10px',
          padding: '14px', background: '#10131b', color: '#f4f6fb',
          border: '1px solid #596273', borderRadius: '12px',
          font: '13px system-ui,sans-serif', boxShadow: '0 12px 48px #000a'
        });
        const bar = document.createElement('div');
        Object.assign(bar.style, { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' });
        const heading = document.createElement('strong');
        heading.textContent = 'PixelForge · Visual Observer';
        const makeButton = label => {
          const button = document.createElement('button');
          button.type = 'button'; button.textContent = label;
          Object.assign(button.style, {
            padding: '8px 14px', borderRadius: '8px', border: '1px solid #778399',
            background: '#252d3c', color: '#fff', cursor: 'pointer'
          });
          return button;
        };
        const play = makeButton('▶ Play');
        const pause = makeButton('Ⅱ Pause');
        const stop = makeButton('■ Stop');
        const status = document.createElement('span');
        status.textContent = 'Ready';
        const progress = document.createElement('progress');
        progress.max = frames.length; progress.value = 0; progress.style.flex = '1';
        bar.append(heading, play, pause, stop, status, progress);
        const stage = document.createElement('div');
        Object.assign(stage.style, {
          flex: '1', minHeight: '0', display: 'grid', placeItems: 'center',
          overflow: 'auto', background: 'repeating-conic-gradient(#222 0 25%,#181818 0 50%) 50% / 24px 24px'
        });
        const canvas = document.createElement('canvas');
        canvas.width = frames[0].width; canvas.height = frames[0].height;
        Object.assign(canvas.style, { maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', imageRendering: 'pixelated' });
        stage.append(canvas);
        const footer = document.createElement('div');
        footer.textContent = 'Captura secuencial · sin descarte · Stop conserva el lote parcial';
        root.append(bar, stage, footer);
        document.body.append(root);
        const ctx = canvas.getContext('2d', { alpha: true });
        let playing = autoPlay === true;
        let stopped = false;
        let stopReason = null;
        const captured = [];
        let capturedPngBytes = 0;
        const MAX_PNG_BYTES = 320 * 1024 * 1024;
        let capturedDataUrlChars = 0;
        const startedAt = performance.now();
        const deadline = startedAt + timeoutMs;
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const setStatus = value => { status.textContent = value; };
        play.addEventListener('click', () => {
          if (stopped) return;
          playing = true;
          setStatus('Playing');
        });
        pause.addEventListener('click', () => {
          if (stopped) return;
          playing = false;
          setStatus('Paused · current frame held');
        });
        stop.addEventListener('click', () => {
          stopped = true;
          stopReason = 'stopped_by_user';
          playing = false;
          setStatus('Stopping · preserving captured frames');
        });
        const checkDeadline = () => {
          if (performance.now() >= deadline) {
            stopped = true;
            stopReason = 'observer_timeout';
            playing = false;
            return false;
          }
          return true;
        };
        const waitForPlay = async () => {
          while (!playing && !stopped && checkDeadline()) await wait(50);
          return playing && !stopped;
        };
        const waitWhilePlaying = async durationMs => {
          let remaining = durationMs;
          while (remaining > 0 && !stopped && checkDeadline()) {
            if (!await waitForPlay()) break;
            const slice = Math.min(50, remaining, Math.max(1, deadline - performance.now()));
            const before = performance.now();
            await wait(slice);
            if (playing && !stopped) remaining = Math.max(0, remaining - (performance.now() - before));
          }
        };
        const blobToDataUrl = blob => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('PNG FileReader failed.'));
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
        let error = null;
        let failedAtIndex = null;
        try {
          if (!ctx) throw new Error('2D canvas context is unavailable.');
          for (let offset = 0; offset < frames.length; offset++) {
            if (!await waitForPlay()) break;
            const frame = frames[offset];
            try {
              const binary = atob(frame.pixels);
              const rgba = new Uint8ClampedArray(binary.length);
              for (let i = 0; i < binary.length; i++) rgba[i] = binary.charCodeAt(i);
              canvas.width = frame.width; canvas.height = frame.height;
              ctx.putImageData(new ImageData(rgba, frame.width, frame.height), 0, 0);
              setStatus('Frame ' + frame.index + ' / ' + frames[frames.length - 1].index);
              progress.value = offset + 1;
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
              if (!blob || blob.type !== 'image/png') throw new Error('Canvas PNG encoding failed.');
              if (blob.size > 80 * 1024 * 1024 || capturedPngBytes + blob.size > MAX_PNG_BYTES) {
                throw new Error('PNG capture exceeds the per-frame 80 MiB or batch 320 MiB artifact budget.');
              }
              const image = await blobToDataUrl(blob);
              if (typeof image !== 'string' || !image.startsWith('data:image/png;base64,iVBORw0KGgo')) {
                throw new Error('PNG data URL conversion returned an invalid PNG signature.');
              }
              if (image.length > 107 * 1024 * 1024 || capturedDataUrlChars + image.length > 427 * 1024 * 1024) {
                throw new Error('PNG data URL exceeds the 107 MiB per-frame or 427 MiB batch transport budget.');
              }
              capturedPngBytes += blob.size;
              capturedDataUrlChars += image.length;
              captured.push({
                index: frame.index, id: frame.id || null,
                name: typeof frame.name === 'string' ? frame.name : null,
                durationMs: frame.durationMs, image, pngBytes: blob.size
              });
            } catch (frameError) {
              error = String(frameError?.message || frameError).slice(0, 500);
              failedAtIndex = frame.index;
              stopReason = 'capture_error';
              stopped = true;
              break;
            }
            await waitWhilePlaying(frame.durationMs / playbackSpeed);
          }
        } catch (fatalError) {
          error = String(fatalError?.message || fatalError).slice(0, 500);
          stopReason = 'observer_error';
          stopped = true;
        }
        playing = false;
        stopped = true;
        const complete = captured.length === frames.length && !error && !stopReason;
        if (!complete && failedAtIndex === null) failedAtIndex = frames[captured.length]?.index ?? null;
        setStatus(complete ? 'Captured ' + captured.length + ' / ' + frames.length :
          'Incomplete · ' + captured.length + ' / ' + frames.length + (stopReason ? ' · ' + stopReason : ''));
        for (const button of [play, pause, stop]) button.disabled = true;
        root.remove();
        play.textContent = complete ? '✓ Captured' : 'Capture ended';
        return {
          captured, complete, error, failedAtIndex, stopReason,
          expectedCount: frames.length, startIndex: frames[0].index, endIndex: frames[frames.length - 1].index, playbackSpeed,
          elapsedWallMs: performance.now() - startedAt,
          timing: 'Every captured frame is confirmed before advancing; pauses hold the frame, and capture overhead extends the hold instead of dropping frames.'
        };
      }, { frames, playbackSpeed, autoPlay: action.auto_play !== false, timeoutMs });
      return {
        type, captured: observation.captured.length, expectedCount: observation.expectedCount,
        startIndex: observation.startIndex, endIndex: observation.endIndex,
        complete: observation.complete, error: observation.error,
        failedAtIndex: observation.failedAtIndex, stopReason: observation.stopReason,
        playbackSpeed: observation.playbackSpeed, elapsedWallMs: observation.elapsedWallMs,
        timing: observation.timing,
        frames: observation.captured.map(frame => ({
          index: frame.index, id: frame.id, name: frame.name, durationMs: frame.durationMs,
          artifact: { stored: false, mimeType: 'image/png', sizeBytes: frame.pngBytes, dataUrl: frame.image }
        }))
      };
    }
    case 'record_video': {
      const durationMs = Number.isInteger(action.duration_ms) ? action.duration_ms : 5000;
      if (durationMs < 1000 || durationMs > 30000) throw new Error('record_video duration must be from 1 to 30 seconds.');
      await page.waitForTimeout(durationMs);
      return { type, durationMs, recorded: true, deferredArtifact: true };
    }
    default:
      throw new Error('Unsupported explicit browser UI action: ' + type);
  }
}

export async function executeCodeLabBrowserActions(options = {}) {
  if (options.execution_mode !== 'browser') {
    throw new Error('Browser automation requires execution_mode=browser.');
  }
  assertActions(options.actions);
  const baseUrl = String(options.baseUrl || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const origin = new URL(baseUrl).origin;
  const token = String(options.workspaceToken || '');
  if (!token) throw new Error('A CodeLab workspace token is required for browser automation.');
  const tempDir = options.tempDir || null;
  let browser;
  let context;
  try {
    chromium.setGraphicsMode = false;
    const wantsVideo = options.actions.some(action => action?.type === 'record_video');
    browser = await playwrightChromium.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
      timeout: 60000
    });
    const baseContextOptions = {
      viewport: {
        width: Number.isInteger(options.width) ? Math.max(320, Math.min(2560, options.width)) : 1440,
        height: Number.isInteger(options.height) ? Math.max(240, Math.min(1800, options.height)) : 1000
      },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
      reducedMotion: 'reduce'
    };
    let recordingStarted = false;
    let recordingVideo = null;
    const editorEntrySelectors = Array.isArray(options.editor_entry_selectors)
      ? options.editor_entry_selectors.filter(value => typeof value === 'string' && value.trim()).slice(0, 20)
      : [
        '[data-editor-root]',
        '[data-editor]',
        '.pixelforge-editor',
        '.editor-shell',
        '.editor-root',
        'main[data-screen*="editor"]'
      ];
    const looksLikeEditorUrl = url => /(?:^|\/)(?:editor|pixelforge|studio|design)(?:[\/?#]|$)/i.test(new URL(url).pathname);
    const contextForRecording = () => ({
      ...baseContextOptions,
      recordVideo: {
        dir: tempDir,
        size: {
          width: Number.isInteger(options.width) ? Math.max(320, Math.min(1920, options.width)) : 1280,
          height: Number.isInteger(options.height) ? Math.max(240, Math.min(1080, options.height)) : 720
        }
      }
    });
    const restartIntoRecording = async currentUrl => {
      if (!wantsVideo || recordingStarted || !tempDir) return false;
      const editorByUrl = looksLikeEditorUrl(currentUrl);
      let editorByDom = false;
      if (!editorByUrl) {
        for (const selector of editorEntrySelectors) {
          try {
            if (await page.locator(selector).first().isVisible({ timeout: 250 })) {
              editorByDom = true;
              break;
            }
          } catch {}
        }
      }
      if (!editorByUrl && !editorByDom) return false;
      const url = currentUrl;
      try { await page.close(); } catch {}
      try { await context.close(); } catch {}
      try { await browser.close(); } catch {}
      browser = await playwrightChromium.launch({
        args: chromium.args,
        executablePath: await chromium.executablePath(),
        headless: true,
        timeout: 60000
      });
      context = await browser.newContext(contextForRecording());
      page = await context.newPage();
      await page.addInitScript(({ id, token }) => {
        localStorage.setItem('codelab_xd_workspace_v4', id);
        localStorage.setItem('codelab_xd_workspace_token_v1', token);
      }, { id: options.workspaceId, token });
      recordingStarted = true;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      return true;
    };
    context = await browser.newContext(baseContextOptions);
    let page = await context.newPage();
    await context.addInitScript(({ id, token }) => {
      localStorage.setItem('codelab_xd_workspace_v4', id);
      localStorage.setItem('codelab_xd_workspace_token_v1', token);
    }, { id: options.workspaceId, token });

    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', error => {
      if (pageErrors.length < 20) pageErrors.push(String(error.message || error).slice(0, 300));
    });
    page.on('console', message => {
      if (message.type() === 'error' && consoleErrors.length < 30) {
        consoleErrors.push(message.text().slice(0, 300));
      }
    });

    let startPath = options.start_path || '/';
    if (options.native_admin_handoff === true) {
      const handoff = await fetch(baseUrl + '/api/auth/native-handoff/mint', {
        method: 'POST',
        headers: { 'x-workspace-token': token, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      let handoffData = {};
      try { handoffData = await handoff.json(); } catch {}
      if (!handoff.ok || handoffData.ok !== true || typeof handoffData.ticket !== 'string') {
        throw new Error('Native ADMIN handoff mint failed with HTTP ' + handoff.status + '.');
      }
      startPath = '/api/auth/native-handoff?ticket=' + encodeURIComponent(handoffData.ticket);
    }
    assertPath(startPath);
    const initialUrl = new URL(startPath, origin).href;
    await page.goto(initialUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });

    const trace = [];
    let screenshots = [];
    let videoArtifact = null;
    for (let index = 0; index < options.actions.length; index++) {
      const action = options.actions[index];
      const result = await executeAction(page, action, index);
      trace.push({ index, ...result });
      if (result.artifact) screenshots.push({ index, ...result.artifact });
      if (wantsVideo && !recordingStarted) {
        await restartIntoRecording(page.url());
      }
    }

    if (wantsVideo) {
      if (!recordingStarted) {
        // Backward-compatible fallback: if no editor was entered, start the
        // recording at the first explicit record_video action's point.
        if (options.start_recording_if_no_editor !== false && tempDir) {
          const url = page.url();
          try { await page.close(); } catch {}
          try { await context.close(); } catch {}
          try { await browser.close(); } catch {}
          browser = await playwrightChromium.launch({
            args: chromium.args,
            executablePath: await chromium.executablePath(),
            headless: true,
            timeout: 60000
          });
          context = await browser.newContext(contextForRecording());
          page = await context.newPage();
          await page.addInitScript(({ id, token }) => {
            localStorage.setItem('codelab_xd_workspace_v4', id);
            localStorage.setItem('codelab_xd_workspace_token_v1', token);
          }, { id: options.workspaceId, token });
          recordingStarted = true;
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
          await page.waitForTimeout(250);
        }
      }
      const video = page.video();
      await page.close();
      await context.close();
      const videoPath = video ? await video.path() : null;
      if (!videoPath) throw new Error('Chromium did not produce the requested browser video.');
      const fs = await import('node:fs');
      const stat = fs.statSync(videoPath);
      if (!stat.isFile() || stat.size < 1000) throw new Error('Requested browser video is invalid.');
      if (stat.size > 24 * 1024 * 1024) throw new Error('Browser video exceeds the 24 MiB artifact limit.');
      videoArtifact = {
        stored: false, mimeType: 'video/webm', sizeBytes: stat.size,
        dataBase64: fs.readFileSync(videoPath).toString('base64')
      };
    }

    const incompleteObserverActions = trace.filter(entry => entry.type === 'animation_observer_playback' && entry.complete !== true);
    const expectedSandboxPageErrors = pageErrors.filter(message =>
      /Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag\./.test(message)
    );
    const unexpectedPageErrors = pageErrors.filter(message => !expectedSandboxPageErrors.includes(message));
    const expectedSandboxConsoleErrors = consoleErrors.filter(message =>
      /Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag\./.test(message)
    );
    const unexpectedConsoleErrors = consoleErrors.filter(message => !expectedSandboxConsoleErrors.includes(message));
    return {
      execution_mode: 'browser',
      captureMethod: 'playwright-chromium-real-codelab-ui',
      origin,
      finalUrl: page.url(),
      actionCount: trace.length,
      ui_actions: trace,
      screenshots,
      ...(videoArtifact ? { video: videoArtifact } : {}),
      pageErrors: unexpectedPageErrors,
      consoleErrors: unexpectedConsoleErrors,
      expectedPageErrors: expectedSandboxPageErrors,
      expectedConsoleErrors: expectedSandboxConsoleErrors,
      passed: unexpectedPageErrors.length === 0 && unexpectedConsoleErrors.length === 0 && incompleteObserverActions.length === 0,
      incompleteObserverActions
    };
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}
