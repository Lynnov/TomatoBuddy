import { PhotoError } from './imageHeader';
import { MASK_SIZE as N, type Slot } from './types';

const area = N * N;
const border: number[] = [];
for (let i = 0; i < N; i++) {
  border.push(i, area - N + i);
  if (i > 0 && i < N - 1) border.push(i * N, i * N + N - 1);
}

export function hasSubject(mask: Uint8Array) {
  if (mask.length !== area) return false;
  let count = 0;
  for (const alpha of mask) {
    if (alpha >= 128 && ++count >= area * 0.015) return true;
  }
  return false;
}

function corner(data: Uint8ClampedArray, x: number, y: number) {
  const channels: number[][] = [[], [], []];
  for (let row = y; row < y + 12; row++) {
    for (let col = x; col < x + 12; col++) {
      const i = (row * N + col) * 4;
      for (let c = 0; c < 3; c++) channels[c].push(data[i + c]);
    }
  }
  return channels.map(values => values.sort((a, b) => a - b)[72]);
}

// A simple wall can be brighter on one side. Estimate its color locally,
// then remove only matching pixels reachable from the outside. Enclosed
// white markings on a pet are evidence even against a white background.
function removeBackdrop(data: Uint8ClampedArray, mask: Uint8Array) {
  const tl = corner(data, 0, 0);
  const tr = corner(data, N - 12, 0);
  const bl = corner(data, 0, N - 12);
  const br = corner(data, N - 12, N - 12);
  const distance = new Uint8Array(area);
  for (let y = 0; y < N; y++) {
    const v = y / (N - 1);
    for (let x = 0; x < N; x++) {
      const u = x / (N - 1);
      const p = y * N + x;
      let delta = 0;
      for (let c = 0; c < 3; c++) {
        const bg = (1 - v) * (tl[c] * (1 - u) + tr[c] * u) + v * (bl[c] * (1 - u) + br[c] * u);
        delta = Math.max(delta, Math.abs(data[p * 4 + c] - bg));
      }
      distance[p] = delta;
    }
  }
  const errors = border.map(p => distance[p]).sort((a, b) => a - b);
  const typical = errors[Math.floor(errors.length * 0.65)];
  const tolerance = Math.min(42, 15 + typical * 1.4);
  const queue = new Uint32Array(area);
  const seen = new Uint8Array(area);
  let tail = 0;
  let outside = true;
  function visit(p: number) {
    if (seen[p] || !mask[p] || (outside && distance[p] > tolerance)) return;
    seen[p] = 1;
    if (outside) mask[p] = 0;
    queue[tail++] = p;
  }
  function expand() {
    for (let head = 0; head < tail; head++) {
      const p = queue[head];
      if (p % N) visit(p - 1);
      if (p % N < N - 1) visit(p + 1);
      if (p >= N) visit(p - N);
      if (p < area - N) visit(p + N);
    }
  }
  for (const p of border) visit(p);
  expand();
  const backgroundArea = tail;

  // A few disconnected specks can otherwise enlarge the model's bounds.
  // Preserve any substantial islands for the user to judge in the editor.
  outside = false;
  let components = 0;
  for (let p = 0; p < area; p++) {
    if (seen[p] || !mask[p]) continue;
    tail = 0;
    visit(p);
    expand();
    if (tail < area * 0.001) {
      for (let i = 0; i < tail; i++) mask[queue[i]] = 0;
    } else components++;
  }
  return typical > 20 || backgroundArea < area * 0.12 || components > 1;
}

// Look for crisp local edges on the subject at a fixed sampling size.
// Smooth coats can be naturally low contrast, so this prompts a closer
// inspection instead of rejecting the photo or inventing sharper detail.
function lacksDetail(data:Uint8ClampedArray,mask:Uint8Array) {
  const light=(i:number)=>{
    const k=4*i;
    return (data[k]+2*data[k+1]+data[k+2])*.25;
  };
  let samples=0,edges=0;
  for(let y=1;y<N-1;y++) for(let x=1;x<N-1;x++) {
    const p=y*N+x;
    if(mask[p]<128)continue;
    samples++;
    const gradient=Math.max(Math.abs(light(p+1)-light(p-1)),Math.abs(light(p+N)-light(p-N)));
    if(gradient>31)edges++;
  }
  return edges<samples*.0012;
}

// A supplied contour says nothing about whether its underlying image is
// blank. Use the same pixel check for measured packages and the photo editor.
export function inspectPixels(data: Uint8ClampedArray) {
  if(data.length!==area*4)throw new PhotoError('照片像素读取失败。');
  const mask = new Uint8Array(area);
  const sum = [0, 0, 0, 0];
  const square = [0, 0, 0, 0];
  let transparent = 0;
  let visible = 0;
  for (let i = 0; i < area; i++) {
    const alpha = mask[i] = data[i * 4 + 3];
    if (alpha < 128) transparent++;
    if (alpha >= 128) visible++;
    for (let c = 0; c < 4; c++) {
      const value = c === 3 ? alpha : data[i * 4 + c] * (alpha / 255);
      sum[c] += value;
      square[c] += value * value;
    }
  }
  const variance = Math.max(...sum.map((value, c) => square[c] / area - (value / area) ** 2));
  if (!visible || variance < 4) throw new PhotoError('照片接近空白，请重新拍摄。');
  return {mask,transparent,variance};
}

export function extractMatte(data: Uint8ClampedArray, slot: Slot = 0) {
  const {mask,transparent,variance}=inspectPixels(data);
  const uncertain = transparent < area * 0.001 && removeBackdrop(data, mask);
  let warning: string | undefined;
  if (!hasSubject(mask)) warning = '主体过小，请修正轮廓或靠近重拍。';
  else if (slot !== 5 && border.some(p => mask[p] >= 128)) warning = '主体贴近照片边缘，请检查全身轮廓是否完整。';
  else if (lacksDetail(data,mask)) warning = '画面可能模糊，请确认细节清晰，必要时重新对焦补拍。';
  else if (uncertain || variance < 144) warning = '背景或边缘不易辨认，请检查轮廓。';
  return { mask, warning };
}
