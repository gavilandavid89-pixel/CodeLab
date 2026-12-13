#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium as playwrightChromium } from 'playwright-core';
import sparticuzChromium from '@sparticuz/chromium';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

export async function launchLocalBrowser(options = {}) {
  const executablePath = process.env.HEADLESS_CHROMIUM_EXECUTABLE ||
    await sparticuzChromium.executablePath();
  return playwrightChromium.launch({
    headless: true,
    executablePath,
    args: [...sparticuzChromium.args, ...(options.args || [])],
    chromiumSandbox: false,
    timeout: options.timeout ?? 30000
  });
}

function parseArgs(argv) {
  const result = { viewport: { width: 1280, height: 800 }, waitMs: 250 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url') result.url = argv[++i];
    else if (arg === '--file') result.file = argv[++i];
    else if (arg === '--screenshot') result.screenshot = argv[++i];
    else if (arg === '--width') result.viewport.width = Number(argv[++i]);
    else if (arg === '--height') result.viewport.height = Number(argv[++i]);
    else if (arg === '--wait') result.waitMs = Number(argv[++i]);
    else if (arg === '--allow-network') result.allowNetwork = true;
    else if (arg === '--help' || arg === '-h') result.help = true;
    else throw new Error('Unknown argument: ' + arg);
  }
  if (result.file && result.url) throw new Error('Use --file or --url, not both.');
  if (!result.file && !result.url && !result.help) throw new Error('Provide --file or --url.');
  for (const n of [result.viewport.width, result.viewport.height, result.waitMs]) {
    if (!Number.isFinite(n) || n < 0) throw new Error('Viewport and wait values must be non-negative numbers.');
  }
  if (result.viewport.width < 1 || result.viewport.height < 1 ||
      result.viewport.width > 4096 || result.viewport.height > 4096) {
    throw new RangeError('Viewport dimensions must be between 1 and 4096.');
  }
  return result;
}

function resolveTarget(args) {
  if (args.file) return pathToFileURL(path.resolve(args.file)).href;
  const url = new URL(args.url);
  if (!args.allowNetwork && url.protocol !== 'file:' &&
      !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)) &&
      !(url.protocol === 'https:' && LOCAL_HOSTS.has(url.hostname))) {
    throw new Error('Network navigation is disabled. Use a local file/localhost, or explicitly pass --allow-network.');
  }
  return url.href;
}

export async function captureLocalPage({ url, screenshot, viewport, waitMs = 250 }) {
  const browser = await launchLocalBrowser();
  try {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error?.message || error)));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (waitMs) await page.waitForTimeout(waitMs);
    const title = await page.title();
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      readyState: document.readyState
    }));
    if (screenshot) {
      await fs.mkdir(path.dirname(path.resolve(screenshot)), { recursive: true });
      await page.screenshot({ path: path.resolve(screenshot), fullPage: true });
    }
    return { title, url, dimensions, screenshot: screenshot ? path.resolve(screenshot) : null, errors };
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write('CodeLab Agent Headless\n\nnode runner.mjs --file ./page.html --screenshot ./out/page.png\nnode runner.mjs --url http://127.0.0.1:3000 --screenshot ./out/page.png\n\nOptions: --width N --height N --wait MS --allow-network\n');
    return;
  }
  const url = resolveTarget(args);
  const result = await captureLocalPage({
    url, screenshot: args.screenshot, viewport: args.viewport, waitMs: args.waitMs
  });
  process.stdout.write(JSON.stringify({ status: 'ok', ...result }, null, 2) + '\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    process.stderr.write('[agent-headless] ' + (error?.stack || error) + '\n');
    process.exitCode = 1;
  });
}
