import { fingerprint, sameExposure } from './duplicate';
import { checkDimensions, checkHeader, PhotoError } from './imageHeader';
import { extractMatte, hasSubject } from './matte';
import { angles, MASK_SIZE, six, type Photo, type Six, type Slot } from './types';

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('已取消读取照片。', 'AbortError');
}

function encode(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) return reject(new PhotoError('照片处理失败，请重新导出。'));
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    }, 'image/webp', 0.93);
  });
}

async function importPhoto(file: File, slot: Slot, signal?: AbortSignal): Promise<Photo> {
  checkCancelled(signal);
  if (file.size > 24 * 1024 * 1024) throw new PhotoError('单张照片不能超过 24 MB。');
  checkHeader(await file.arrayBuffer());
  checkCancelled(signal);

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  let pixels: Uint8ClampedArray;
  try {
    checkCancelled(signal);
    checkDimensions(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new PhotoError('无法处理照片，请重试。');
    canvas.width = canvas.height = MASK_SIZE;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, MASK_SIZE, MASK_SIZE);
    pixels = context.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data;

    const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }

  const { mask, warning } = extractMatte(pixels, slot);
  const src = await encode(canvas);
  checkCancelled(signal);
  return { src, width: canvas.width, height: canvas.height, mask, fingerprint: fingerprint(pixels), warning };
}

// Even if all six imports start together, hold only one full-size decode at a time.
let available = Promise.resolve();
export function readPhoto(file: File, slot: Slot, signal?: AbortSignal): Promise<Photo> {
  const task = available.then(() => importPhoto(file, slot, signal));
  available = task.then(() => undefined, () => undefined);
  return task.catch(error => {
    checkCancelled(signal);
    const reason = error instanceof PhotoError ? error.message : '无法读取照片，请重新导出后再试。';
    throw new Error(`${angles[slot]} · ${reason}`);
  });
}

export function photoProblems(photos: Six<Photo | null>): Six<string | null> {
  return six(slot => {
    const photo = photos[slot];
    if (!photo) return null;
    for (let i = 0; i < slot; i++) {
      const earlier = photos[i];
      if (earlier && sameExposure(earlier, photo)) {
        return `与「${angles[i]}」重复，请单独拍摄${angles[slot]}。`;
      }
    }
    if (!hasSubject(photo.mask)) return `${angles[slot]} · 主体过小或轮廓为空，请修正或重拍。`;
    return null;
  });
}
