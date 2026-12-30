// Read dimensions before asking the browser to allocate decoded pixels. File names,
// MIME types and compressed byte counts alone cannot bound that allocation.
export class PhotoError extends Error {}

function invalid(): never {
  throw new PhotoError('照片文件损坏，请重新导出。');
}

function checkEnd(view: DataView, end: number) {
  if (end > view.byteLength) invalid();
  if (end !== view.byteLength) throw new PhotoError('请将照片单张导出后再选择。');
}

function animated(): never {
  throw new PhotoError('请选择一张静态照片，不支持动图。');
}

export function checkDimensions(width: number, height: number) {
  if (!width || !height) invalid();
  if (width > 12_000 || height > 12_000 || width * height > 64_000_000) {
    throw new PhotoError('尺寸过大，请缩小后再试。');
  }
  if (Math.min(width, height) < 400) throw new PhotoError('照片短边至少需要 400 像素。');
}

function checkPng(view: DataView) {
  if (view.byteLength < 33 || view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) invalid();
  checkDimensions(view.getUint32(16), view.getUint32(20));
  let hasImage = false;
  for (let i = 33; i + 12 <= view.byteLength; ) {
    const length = view.getUint32(i);
    const type = view.getUint32(i + 4);
    i += length + 12;
    if (i > view.byteLength) invalid();
    if (type === 0x6163544c) animated(); // acTL
    if (type === 0x49444154) hasImage = true; // IDAT
    if (type === 0x49454e44 && hasImage && !length) return checkEnd(view, i); // IEND
  }
  invalid();
}

function checkJpeg(view: DataView) {
  // Walk the outer stream. Length-prefixed metadata may contain entire
  // thumbnails, and progressive JPEGs have more than one entropy-coded scan.
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  let frame = false;
  let sawScan = false;
  let inScan = false;
  for (let i = 2; i < bytes.length; ) {
    if (inScan) i = bytes.indexOf(0xff, i);
    if (i < 0 || bytes[i++] !== 0xff) invalid();
    while (bytes[i] === 0xff) i++;
    if (i >= bytes.length) invalid();
    const marker = bytes[i++];
    // Escaped FF and restart markers are part of the current scan.
    if (inScan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    inScan = false;
    if (marker === 0xd9) {
      if (!sawScan) invalid();
      return checkEnd(view, i);
    }
    if (marker === 0xd8 || i + 2 > bytes.length) invalid();
    const length = view.getUint16(i);
    if (length < 2 || i + length > bytes.length) invalid();
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (frame || length < 8) invalid();
      checkDimensions(view.getUint16(i + 5), view.getUint16(i + 3));
      frame = true;
    }
    if (marker === 0xda) {
      if (!frame || length < 6) invalid();
      sawScan = inScan = true;
    }
    i += length;
  }
  invalid();
}

function checkWebp(view: DataView) {
  const size = view.getUint32(4, true) + 8;
  checkEnd(view, size);
  let hasImage = false;
  for (let i = 12; i + 8 <= size; ) {
    const type = view.getUint32(i);
    const length = view.getUint32(i + 4, true);
    const start = i + 8;
    i = start + length + (length % 2);
    if (i > size) invalid();
    if (type === 0x414e494d || type === 0x414e4d46) animated(); // ANIM / ANMF
    if (type === 0x56503858) { // VP8X extended canvas
      if (length !== 10) invalid();
      if (view.getUint8(start) & 2) animated();
      const w = view.getUint32(start + 4, true) & 0xffffff;
      const h = view.getUint32(start + 6, true) >>> 8;
      checkDimensions(w + 1, h + 1);
    }
    if (type === 0x56503820) { // VP8
      if (hasImage || length < 10) invalid();
      checkDimensions(view.getUint16(start + 6, true) & 0x3fff, view.getUint16(start + 8, true) & 0x3fff);
      hasImage = true;
    }
    if (type === 0x5650384c) { // VP8L
      if (hasImage || length < 5 || view.getUint8(start) !== 0x2f) invalid();
      const dimensions = view.getUint32(start + 1, true);
      checkDimensions((dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1);
      hasImage = true;
    }
  }
  if (!hasImage) invalid();
}

export function checkHeader(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (view.byteLength >= 12) {
    if (view.getUint16(0) === 0xffd8 && view.getUint8(2) === 0xff) return checkJpeg(view);
    if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) return checkPng(view);
    if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) return checkWebp(view);
  }
  throw new PhotoError('请选择 JPG、PNG 或 WebP 静态照片。');
}
