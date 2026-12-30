import { MASK_SIZE, type Photo } from './types';

// Keep the color evidence independent of any later outline edits. At 128²,
// an RGBA thumbnail is 64 KiB and still resolves small details in a face.
const N = MASK_SIZE / 2;
const stride = N * 4;

export function fingerprint(data: Uint8ClampedArray) {
  const result = new Uint8Array(N * stride);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * stride + x * 4;
      const p = (y * MASK_SIZE + x) * 8;
      const q = p + 2 * stride;
      const alpha = data[p + 3] + data[p + 7] + data[q + 3] + data[q + 7];
      result[i + 3] = Math.round(alpha / 4);
      // Ignore invisible RGB, which different encoders handle differently.
      for (let c = 0; c < 3; c++) {
        const sum = data[p + c] * data[p + 3] + data[p + c + 4] * data[p + 7]
          + data[q + c] * data[q + 3] + data[q + c + 4] * data[q + 7];
        result[i + c] = Math.round((sum + (1020 - alpha) * 160) / 1020);
      }
    }
  }
  return result;
}

interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
  mirror: boolean;
  transpose?: boolean;
}

// Reuse column offsets during the synchronous search. Scanning the center
// rows first lets a mismatch stop early even with a large, plain background.
const sourceX = new Uint16Array(N);
const sampleX = new Uint16Array(N);
function error(source: Uint8Array, sample: Uint8Array, rect: Crop, grid: number, cutoff: number) {
  const { x, y, w, h, mirror, transpose } = rect;
  const xStep = transpose ? stride : 4;
  const yStep = transpose ? 4 : stride;
  let sum = 0;
  for (let i = 0; i < grid; i++) {
    const u = (i + 0.5) / grid;
    sourceX[i] = Math.floor(x + (mirror ? 1 - u : u) * w) * xStep;
    sampleX[i] = Math.floor(u * N) * 4;
  }
  for (let j = 0; j < grid; j++) {
    const v = ((j + (grid >> 1)) % grid + 0.5) / grid;
    const row = Math.floor(y + v * h) * yStep;
    const target = Math.floor(v * N) * stride;
    for (let i = 0; i < grid; i++) {
      const a = row + sourceX[i];
      const b = target + sampleX[i];
      sum += Math.abs(source[a] - sample[b]) + Math.abs(source[a + 1] - sample[b + 1])
        + Math.abs(source[a + 2] - sample[b + 2]) + Math.abs(source[a + 3] - sample[b + 3]);
    }
    if (sum > cutoff * grid * grid) return Infinity;
  }
  return sum / (grid * grid);
}

// Verify at a common spatial resolution. Comparing individual sharp pixels
// would make a genuine crop fail at fur edges after resampling. Also measure
// error relative to the image's color variation so that a large expanse of
// plain background cannot hide differences between two small subjects.
function matches(source: Uint8Array, sample: Uint8Array, rect: Crop) {
  const { x, y, w, h, mirror, transpose } = rect;
  const xStep = transpose ? stride : 4;
  const yStep = transpose ? 4 : stride;
  const mean = [0, 0, 0, 0];
  for (let i = 0; i < sample.length; i++) mean[i % 4] += sample[i] / (N * N);
  let difference = 0;
  let variation = 0;
  for (let i = 0; i < sample.length; i++) variation += Math.abs(sample[i] - mean[i % 4]);
  const delta = [0, 0, 0, 0];
  // A different marking can occupy just one 8×8 block and disappear in
  // a whole-image average. Allow more resampling error for tight crops.
  const scale = Math.min(w, Math.abs(h)) / N;
  const localLimit = 8 * 8 * 3 * (24 + 40 * (1 - scale));
  // Overlap by half a block for local markings. Count each pixel only
  // once in the global error, on the original non-overlapping grid.
  for (let row = 0; row <= N - 8; row += 4) {
    for (let col = 0; col <= N - 8; col += 4) {
      delta.fill(0);
      for (let j = row; j < row + 8; j++) {
        const sy = Math.floor(y + (j + 0.5) * h / N);
        for (let i = col; i < col + 8; i++) {
          const sx = Math.floor(x + (mirror ? N - i - 0.5 : i + 0.5) * w / N);
          const a = sy * yStep + sx * xStep;
          const b = j * stride + i * 4;
          for (let c = 0; c < 4; c++) {
            delta[c] += sample[b + c] - source[a + c];
          }
        }
      }
      const rgb = Math.abs(delta[0]) + Math.abs(delta[1]) + Math.abs(delta[2]);
      if (rgb > localLimit) return false;
      if (row % 8 === 0 && col % 8 === 0) difference += rgb + Math.abs(delta[3]);
    }
  }
  // Accept an average of at most three levels per channel in 8×8 blocks.
  return difference < 12 * N * N && difference < variation * 0.16;
}

function findCrop(a: Photo, b: Photo, mirror: boolean) {
  const source = a.fingerprint;
  const sample = b.fingerprint;
  const ratio = (b.width * a.height) / (b.height * a.width);
  const sx = Math.min(1, ratio);
  const sy = Math.min(1, 1 / ratio);
  let best: Crop = { x: 0, y: 0, w: N, h: N, mirror };

  // Search both location and scale at low resolution, keeping the crop's
  // actual aspect ratio. Then align the best match to a fraction of a pixel.
  const step = N / 24;
  const coarseLimit = 126; // Sum of absolute RGBA errors per sample.
  let score = coarseLimit;
  for (let n = 24; n >= 5; n--) {
    const w = n * step * sx;
    const h = n * step * sy;
    const nx = Math.ceil((N - w) / step);
    const ny = Math.ceil((N - h) / step);
    for (let iy = 0; iy <= ny; iy++) {
      const y = Math.min(iy * step, N - h);
      for (let ix = 0; ix <= nx; ix++) {
        const rect = { x: Math.min(ix * step, N - w), y, w, h, mirror };
        const value = error(source, sample, rect, 11, score);
        if (value < score) {
          score = value;
          best = rect;
        }
      }
    }
  }
  if (score >= coarseLimit) return false;
  for (let delta = step; delta >= 0.15; delta /= 2) {
    const grid = delta > 1 ? 27 : 43;
    const center = best;
    score = Infinity;
    for (const scale of [0, -delta, delta]) {
      const w = center.w + sx * scale;
      const h = center.h + sy * scale;
      if (w > N || h > N) continue;
      for (const dx of [0, -delta, delta]) {
        const x = Math.max(0, Math.min(N - w, center.x + dx - sx * scale / 2));
        for (const dy of [0, -delta, delta]) {
          const y = Math.max(0, Math.min(N - h, center.y + dy - sy * scale / 2));
          const rect = { x, y, w, h, mirror };
          const value = error(source, sample, rect, grid, score);
          if (value < score) {
            score = value;
            best = rect;
          }
        }
      }
    }
    if (delta < 4 && score > 96) return false;
  }
  return score < 62 && matches(source, sample, best);
}

function compare(a: Photo, b: Photo) {
  // Transpose only the direct whole-photo comparisons. This catches quarter
  // turns without running another crop search or allocating rotated copies.
  for (const transpose of [false, true]) {
    for (const mirror of [false, true]) {
      for (const flip of [false, true]) {
        const rect = { x: 0, y: flip ? N : 0, w: N, h: flip ? -N : N, mirror, transpose };
        if (error(a.fingerprint, b.fingerprint, rect, N, 12) <= 12 &&
            matches(a.fingerprint, b.fingerprint, rect)) return true;
      }
    }
  }
  return findCrop(a, b, false) || findCrop(b, a, false) || findCrop(a, b, true) || findCrop(b, a, true);
}

// Mask edits and React renders reuse the immutable evidence arrays.
const compared = new WeakMap<Uint8Array, WeakMap<Uint8Array, boolean>>();

export function sameExposure(a: Photo, b: Photo) {
  if (a.src === b.src) return true;
  if (a.fingerprint.length !== N * stride || b.fingerprint.length !== N * stride) return false;
  const row = compared.get(a.fingerprint) ?? new WeakMap<Uint8Array, boolean>();
  const known = row.get(b.fingerprint);
  if (known !== undefined) return known;
  const match = compare(a, b);
  row.set(b.fingerprint, match);
  compared.set(a.fingerprint, row);
  return match;
}
