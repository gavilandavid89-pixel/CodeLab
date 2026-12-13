const MAX_IMAGES = 120;
const MAX_PROVIDER_BATCH_IMAGES = 24;
const MAX_IMAGE_LENGTH = 107 * 1024 * 1024;
const MAX_TOTAL_IMAGE_LENGTH = 427 * 1024 * 1024;
const MAX_PROVIDER_BATCH_BYTES = 128 * 1024 * 1024;
const PNG_DATA_URL_PREFIX = 'data:image/png;base64,';
const BASE64_CHUNK_SIZE = 64 * 1024;
const MODES = new Set(['interface', 'artwork', 'combined', 'animation']);

function isCanonicalBase64Payload(payload) {
  if (!payload || payload.length % 4 !== 0) return false;
  const paddingAt = payload.indexOf('=');
  const bodyEnd = paddingAt < 0 ? payload.length : paddingAt;
  if (paddingAt >= 0 && !/^={1,2}$/.test(payload.slice(paddingAt))) return false;
  for (let offset = 0; offset < bodyEnd; offset += BASE64_CHUNK_SIZE) {
    const chunk = payload.slice(offset, Math.min(bodyEnd, offset + BASE64_CHUNK_SIZE));
    if (!/^[A-Za-z0-9+/]+$/.test(chunk)) return false;
  }
  return true;
}

function validateImage(image, label) {
  if (typeof image !== 'string' || image.length > MAX_IMAGE_LENGTH ||
      !image.startsWith(PNG_DATA_URL_PREFIX + 'iVBORw0KGgo') ||
      !isCanonicalBase64Payload(image.slice(PNG_DATA_URL_PREFIX.length))) {
    throw new TypeError(label + ' must be a valid PNG data URL no larger than 107 MiB.');
  }
  return image;
}

function plainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(label + ' must be an object.');
  return value;
}

/**
 * Immutable, DOM-free observation packet. The browser host is responsible for
 * capturing screenshots; Headless receives pixels plus semantic editor data.
 */
export function createVisionSnapshot({
  mode = 'combined',
  interfaceImage,
  artworkImage,
  project = {},
  selection = null,
  viewport = null,
  animation = null,
} = {}) {
  if (!MODES.has(mode)) throw new TypeError('Vision mode must be interface, artwork, combined, or animation.');
  if (mode === 'animation' && animation === null) throw new TypeError('Animation vision mode requires an animation sequence.');
  if (animation !== null && mode !== 'animation') throw new TypeError('Animation frames require vision mode=animation.');
  if ((mode === 'interface' || mode === 'combined') && !interfaceImage) throw new TypeError('This vision mode requires an interface screenshot.');
  if ((mode === 'artwork' || mode === 'combined') && !artworkImage) throw new TypeError('This vision mode requires an artwork image.');
  const images = [];
  let totalImageLength = 0;
  const addImage = image => {
    totalImageLength += image.dataUrl.length;
    if (totalImageLength > MAX_TOTAL_IMAGE_LENGTH) {
      throw new RangeError('Vision image payload exceeds the 427 MiB aggregate limit.');
    }
    images.push(image);
  };
  if (mode === 'interface' || mode === 'combined') addImage({ role: 'interface', label: 'Editor interface screenshot', dataUrl: validateImage(interfaceImage, 'interfaceImage') });
  if (mode === 'artwork' || mode === 'combined') addImage({ role: 'artwork', label: 'Full artwork composite', dataUrl: validateImage(artworkImage, 'artworkImage') });
  const safeProject = plainObject(project, 'project');
  const safeViewport = viewport === null ? null : plainObject(viewport, 'viewport');
  const safeSelection = selection === null ? null : plainObject(selection, 'selection');
  let safeAnimation = null;
  if (animation !== null) {
    plainObject(animation, 'animation');
    if (!Array.isArray(animation.frames) || animation.frames.length < 1 || animation.frames.length > MAX_IMAGES - images.length) {
      throw new RangeError('Animation must contain between 1 and ' + (MAX_IMAGES - images.length) + ' visible frames.');
    }
    let previousIndex = null;
    const seenIds = new Set();
    const frames = animation.frames.map((frame, index) => {
      plainObject(frame, 'animation frame ' + index);
      if (!Number.isInteger(frame.index) || frame.index < 0 ||
          (previousIndex !== null && frame.index !== previousIndex + 1)) {
        throw new TypeError('Animation frame indices must be non-negative, unique and consecutive in ascending order.');
      }
      previousIndex = frame.index;
      if (frame.id !== undefined && frame.id !== null) {
        if (typeof frame.id !== 'string' || !frame.id || frame.id.length > 256 || seenIds.has(frame.id)) {
          throw new TypeError('Animation frame IDs must be unique non-empty strings up to 256 characters.');
        }
        seenIds.add(frame.id);
      }
      if (frame.name !== undefined && frame.name !== null &&
          (typeof frame.name !== 'string' || frame.name.length > 120)) {
        throw new TypeError('Animation frame names must be strings up to 120 characters.');
      }
      if (!Number.isFinite(frame.durationMs) || frame.durationMs < 1 || frame.durationMs > 60000) throw new RangeError('Frame duration must be between 1 and 60000 ms.');
      const dataUrl = validateImage(frame.image, 'frame ' + index + ' image');
      addImage({ role: 'animation-frame', label: 'Animation frame ' + frame.index + ' (' + frame.durationMs + ' ms)', dataUrl });
      return { index: frame.index, id: frame.id ?? null, durationMs: frame.durationMs, name: frame.name ?? null };
    });
    if (animation.fps !== undefined && (!Number.isFinite(animation.fps) || animation.fps <= 0 || animation.fps > 120)) {
      throw new RangeError('Animation FPS must be greater than 0 and no more than 120.');
    }
    if (animation.loop !== undefined && typeof animation.loop !== 'boolean') {
      throw new TypeError('Animation loop must be a boolean.');
    }
    if (animation.selectedFrame !== undefined && animation.selectedFrame !== null &&
        (!Number.isInteger(animation.selectedFrame) || animation.selectedFrame < 0)) {
      throw new TypeError('Animation selectedFrame must be a non-negative integer.');
    }
    safeAnimation = {
      fps: animation.fps ?? null,
      loop: animation.loop ?? true,
      selectedFrame: animation.selectedFrame ?? null,
      frames: Object.freeze(frames),
    };
    Object.freeze(safeAnimation);
  }
  const snapshot = {
    mode,
    project: Object.freeze({ ...safeProject }),
    viewport: safeViewport ? Object.freeze({ ...safeViewport }) : null,
    selection: safeSelection ? Object.freeze({ ...safeSelection }) : null,
    animation: safeAnimation,
    images: images.map(({ role, label }) => ({ role, label })),
  };
  if (JSON.stringify(snapshot).length > 50000) throw new RangeError('Vision metadata exceeds 50,000 characters.');
  return Object.freeze({
    mode,
    context: Object.freeze(snapshot),
    images: Object.freeze(images.map(image => Object.freeze(image))),
  });
}

export function toProviderImageParts(snapshot, options = {}) {
  if (!snapshot || !Array.isArray(snapshot.images) || snapshot.images.length < 1 || snapshot.images.length > MAX_IMAGES) {
    throw new TypeError('Expected a vision snapshot containing 1–120 images.');
  }
  if (snapshot.images.length > MAX_PROVIDER_BATCH_IMAGES && options.start === undefined && options.count === undefined) {
    throw new RangeError('This sequence needs provider batching; use toProviderImageBatches(snapshot) to avoid silently omitting frames.');
  }
  const start = Number.isInteger(options.start) ? options.start : 0;
  const count = Number.isInteger(options.count) ? options.count : MAX_PROVIDER_BATCH_IMAGES;
  if (start < 0 || count < 1 || count > MAX_PROVIDER_BATCH_IMAGES || start >= snapshot.images.length) {
    throw new RangeError('Provider image window must select 1–24 images from a valid start index.');
  }
  const selected = snapshot.images.slice(start, start + count);
  let totalImageLength = 0;
  const parts = selected.map((image, offset) => {
    plainObject(image, 'vision image ' + (start + offset));
    const dataUrl = validateImage(image.dataUrl, 'vision image ' + (start + offset));
    totalImageLength += dataUrl.length;
    if (totalImageLength > MAX_PROVIDER_BATCH_BYTES) throw new RangeError('A provider vision batch cannot exceed 128 MiB.');
    return { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } };
  });
  return parts;
}

export function toProviderImageBatches(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.images) || snapshot.images.length < 1 || snapshot.images.length > MAX_IMAGES) {
    throw new TypeError('Expected a vision snapshot containing 1–120 images.');
  }
  const batches = [];
  let start = 0;
  while (start < snapshot.images.length) {
    let count = 0;
    let bytes = 0;
    while (start + count < snapshot.images.length && count < MAX_PROVIDER_BATCH_IMAGES) {
      const image = snapshot.images[start + count];
      plainObject(image, 'vision image ' + (start + count));
      const dataUrl = validateImage(image.dataUrl, 'vision image ' + (start + count));
      if (count > 0 && bytes + dataUrl.length > MAX_PROVIDER_BATCH_BYTES) break;
      if (dataUrl.length > MAX_PROVIDER_BATCH_BYTES) throw new RangeError('A single provider image exceeds the 128 MiB batch budget.');
      bytes += dataUrl.length;
      count++;
    }
    if (count < 1) throw new RangeError('Unable to construct a non-empty provider image batch.');
    batches.push(toProviderImageParts(snapshot, { start, count }));
    start += count;
  }
  return batches;
}
