import { expect, it, vi } from 'vitest';
import { actions, type Pose } from './actions';
import { createSoftwareView } from './software';

// Use a real colour/depth buffer, independent of browser GPU availability.
function surface() {
  let image: ImageData;
  const context = {
    createImageData: (width: number, height: number) =>
      ({ width, height, data: new Uint8ClampedArray(4 * width * height) }),
    putImageData: (pixels: ImageData) => { image = pixels; },
  };
  const canvas = { getContext: (kind: string) => kind === '2d' && context } as unknown as HTMLCanvasElement;
  return { canvas, read: () => image };
}

it.each([false, true])('requests a CPU-backed output surface on first use (cursor %s)', small => {
  const { canvas } = surface();
  const get = vi.spyOn(canvas, 'getContext');
  const view = createSoftwareView(canvas, small);
  try {
    expect(get).toHaveBeenNthCalledWith(1, '2d', { alpha: true, willReadFrequently: true });
  } finally {
    view.dispose();
    get.mockRestore();
  }
});

it.each([false, true])('renders each gesture into transparent pixels without a GPU (cursor %s)', small => {
  const { canvas, read } = surface();
  const view = createSoftwareView(canvas, small);
  view.resize(128, 128, 1);
  const signatures = new Set<number>();
  for (const pose of Object.keys(actions) as Pose[]) {
    view.draw({ pose, yaw: -.3 }, .24, 1);
    const { data, width, height } = read();
    let painted = 0, cream = 0, dark = 0, signature = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 180) continue;
      painted++;
      if (data[i] > 183 && data[i + 2] > 135) cream++;
      if (data[i] < 125) dark++;
      signature = (signature * 31 + data[i] + i) | 0;
    }
    expect(painted, pose).toBeGreaterThan(width * height * .08);
    expect(painted, pose).toBeLessThan(width * height * .82);
    expect(cream, pose).toBeGreaterThan(60);
    expect(dark, pose).toBeGreaterThan(60);
    expect(data[3]).toBe(0);
    signatures.add(signature);
  }
  expect(signatures.size).toBe(Object.keys(actions).length);
  view.dispose();
});

it('occludes the eyes at the back, blinks, and draws intermediate turns without relying on images', () => {
  const { canvas, read } = surface();
  const view = createSoftwareView(canvas, false);
  view.resize(210, 205, 1);
  const frame = (yaw: number, time: number) => {
    view.draw({ pose: 'sit', yaw }, time, 1);
    const { data, width, height } = read();
    let pupil = 0, sum = 0;
    for (let i = 0; i < width * Math.floor(height * .48); i++) {
      if (data[4*i+3] > 220 && data[4*i] < 45) pupil++;
      sum += data[4*i] * (i % width);
    }
    return { pupil, sum };
  };
  const open = frame(0, 0);
  expect(open.pupil).toBeGreaterThan(70);
  expect(frame(Math.PI, 0).pupil).toBeLessThan(.24 * open.pupil);
  expect(frame(0, 3.42).pupil).toBeLessThan(.25 * open.pupil);
  expect(frame(-.213, 0).sum).not.toBe(frame(-.221, 0).sum);
  view.dispose();
});
