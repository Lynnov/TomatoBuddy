import type { HouseModel } from '../companions/types';

// The four-friends design sheet uses a separate head index for each animal.
// [half eye spacing, eye line, horizontal radius, vertical radius, outer lift]
// in local sculpt units. Both the shaders and the CPU use these same sockets.
const features={
  snow:      {eye:[59.4,167,33.5,28.7,1.2],iris:[.39,.67,.897],pupil:[.516,.621]},
  ragdoll:   {eye:[57.42,167.3,31.4,27.1,2.13],iris:[.316,.546,.862],pupil:[.535,.639]},
  siamese:   {eye:[69.5,168,36.7,31.8,3.2], iris:[.267,.689,.864],pupil:[.501,.622]},
  dachshund: {eye:[75,167,36.5,32.9,2.4],   iris:[.793,.461,.175],pupil:[.511,.626]},
} as const;
export type Breed=keyof typeof features;
export const isBreed=(id:HouseModel):id is Breed=>Object.prototype.hasOwnProperty.call(features,id);
export const facialFeatures=(id:HouseModel)=>isBreed(id)?features[id]:undefined;
export function coatDefines(id:HouseModel) {
  const flags:Record<string,number>={};
  if(id!=='suki')flags[id.toUpperCase()]=1;
  if(isBreed(id)) {
    flags.BREED=1;
    if(id!=='dachshund')flags.BLUE=1;
  }
  return flags;
}
// The muzzle surface, its crease, and the parted fur must follow the
// same shallow arc. Positive coordinates on this grid point down.
export const ragdollMouth={nose:202,join:223,width:36,arch:8.5,lift:1.5} as const;
export const bell=(x:number,y:number)=>Math.exp(-x*x-y*y);

