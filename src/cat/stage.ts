import { OrthographicCamera } from 'three';
import type { Pose } from './actions';
import type { createCat } from './rig';

export interface Frame {
  pose: Pose;
  yaw: number;
  lookX?: number;
  lookY?: number;
}

// Half-height and subject centre, in the same units as the rig. All windows
// ease between the same camera targets during a change in posture.
export const cameraSlope = .078;
const seated = { center: 1.584, extent: 1.839 };
const standing = { center: 1.43, extent: 2.31 };
const views: Record<Pose, typeof seated> = {
  sit: seated, walk: standing, run: standing, stretch: standing,
  paw: seated, 'other-paw': seated, drag: seated, pet: seated,
  dizzy: { center: 1.63, extent: 1.875 },
  both: { center: 1.72, extent: 1.98 },
  sleep: { center: 1.01, extent: 1.77 },
  fish: { center: 1.546, extent: 1.98 },
};

export function framing(pose: Pose) {
  return views[pose];
}

// The lens and all movement stay identical when a device has to switch
// between GPU and software rendering.
export function createStage(cat: ReturnType<typeof createCat>) {
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
  let center = 1.68, extent = 2.06;
  function resize(width: number, height: number) {
    const aspect = width / height;
    camera.left = -2 * aspect;
    camera.right = 2 * aspect;
    camera.updateProjectionMatrix();
  }
  function draw({ pose, yaw, lookX = 0, lookY = 0 }: Frame, t: number, blend: number) {
    const view = framing(pose);
    center += (view.center - center) * blend;
    extent += (view.extent - extent) * blend;
    camera.zoom = 2 / extent;
    camera.updateProjectionMatrix();
    camera.position.set(0, center + 10*cameraSlope, 10);
    camera.lookAt(0, center, 0);
    const turn = yaw - cat.root.rotation.y;
    cat.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
    cat.animate(pose, t, lookX, lookY, blend);
  }
  return { camera, resize, draw };
}
