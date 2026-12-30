import { OrthographicCamera } from 'three';
import type { Pose } from './actions';
import type { createCat } from './rig';
import { isBreed } from './breed';
import type { HouseModel } from '../companions/types';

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

export function framing(pose: Pose, model:HouseModel='suki', yaw=0) {
  const view=views[pose];
  // Open up on the broadside of a turn. Diagonal angles can span
  // more than a profile when a cheek, whisker or bent tail leads.
  const side=Math.abs(Math.sin(yaw));
  const moving=pose==='walk'||pose==='run'||pose==='stretch';
  if (model==='suki') {
    // The nose and whiskers lead the body in profile, especially when lying
    // down. Leave the straight-on timer portrait and its small yaw unchanged.
    const turn = Math.max(0, Math.min(1, (side - .24) / .59));
    if (!turn) return view;
    const extra = pose==='sleep' ? .526 : moving ? .256 :
      pose==='dizzy'||pose==='pet' ? .101 : pose==='fish' ? .062 : .035;
    return {center:view.center, extent:view.extent + extra * turn * turn * (3 - 2 * turn)};
  }
  if(isBreed(model)) {
    const dog=model==='dachshund',siam=model==='siamese',long=model==='ragdoll';
    if(pose==='sleep') {
      if(dog)return {center:.903,extent:1.698+1.51*side};
      if(long)return {center:1.049,extent:2.011+.812*side};
      return {center:1.049,extent:1.715+(siam?.823:1.045)*side};
    }
    if(moving)return {center:dog?1.302:1.512,extent:dog?1.879+1.09*side:2.063+(siam?.518:long?.756:.689)*side};
    if(dog) {
      if(pose==='both'||pose==='drag')return {center:1.519,extent:1.997+.316*side};
      // The long back needs horizontal clearance in profile. Retain enough
      // height for the crown on front and rear views, where the back recedes.
      const active=pose==='fish'||pose==='dizzy'||pose==='pet';
      return {center:1.776,extent:Math.max(2.034,1.815+1.012*side)+(active?.201:.023)};
    }
    const center=(siam?2.096:long?1.916:1.851)+(pose==='both'?.098:0);
    const extra=pose==='dizzy'?.139:pose==='pet'||pose==='fish'?.088:0;
    return {center,extent:center+.283+extra};
  }
  if (model==='cloud') {
    if (pose==='sit') return {center:1.356,extent:1.606+.952*side};
    if (pose==='sleep') return {center:1.01,extent:1.787+.506*side};
    if (pose==='fish') return {center:1.605,extent:2.021};
    if (pose==='dizzy'||pose==='pet') return {center:view.center,extent:1.968};
    return {center:view.center,extent:moving ? 2.498+.065*side : Math.max(view.extent,1.879)};
  }
  if (pose==='sleep') return {center:1.01,extent:1.911+.647*side};
  if (pose==='dizzy') return {center:1.562,extent:2.157};
  if (pose==='pet'||pose==='fish') return {center:1.526,extent:2.014+.343*side};
  return {center:view.center,extent:moving ? 2.585 : Math.max(view.extent,1.913+.179*side)};
}

// The lens and all movement stay identical when a device has to switch
// between GPU and software rendering.
export function createStage(cat: ReturnType<typeof createCat>) {
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
  let center = 1.68, extent = 2.06;
  let front=extent,profile=extent;
  function resize(width: number, height: number) {
    const aspect = width / height;
    camera.left = -2 * aspect;
    camera.right = 2 * aspect;
    camera.updateProjectionMatrix();
  }
  function draw({ pose, yaw, lookX = 0, lookY = 0 }: Frame, t: number, blend: number) {
    const turn = yaw - cat.root.rotation.y;
    cat.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
    const view=framing(pose,cat.model,yaw);
    center += (view.center - center) * blend;
    extent += (view.extent - extent) * blend;
    // The plume passes broadside on a direction reversal. Both end
    // angles can face the camera while the in-between frame is wide.
    if(cat.model==='ragdoll'){
      // Ease each pose's front and profile bounds with the body. A
      // resting whisker still needs clearance while the cat sits up.
      front+=(framing(pose,cat.model,0).extent-front)*blend;
      profile+=(framing(pose,cat.model,Math.PI/2).extent-profile)*blend;
      extent=Math.max(extent,front+(profile-front)*Math.abs(Math.sin(cat.root.rotation.y)));
    }
    camera.zoom = 2 / extent;
    camera.updateProjectionMatrix();
    camera.position.set(0, center + 10*cameraSlope, 10);
    camera.lookAt(0, center, 0);
    cat.animate(pose, t, lookX, lookY, blend);
  }
  return { camera, resize, draw };
}
