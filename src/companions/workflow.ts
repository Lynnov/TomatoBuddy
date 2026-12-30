import { MASK_SIZE as N, six, slots, type Slot, type Draft, type Photo, type Six, type Species } from './types';

export const labels = ['正面','左侧','右侧','背面','俯视','特写'] as const;
export const hints = [
  '镜头与胸口齐平，拍到耳尖、胸前花纹和脚爪。',
  '站在宠物左边，画面里头朝左，拍清左腰和尾巴。',
  '走到宠物右侧重新拍，画面里头朝右。请勿翻转左侧照。',
  '正对背部，拍清耳后、两条后腿、尾根和尾尖。',
  '从正上方拍，头朝画面上方，脊背和尾巴都要入镜。',
  '另拍一张正脸，拍清双眼、鼻子和耳根。请勿裁切全身照。',
] as const;
export function createDraft(species:Species):Draft {
  return {species,name:'',photos:six(()=>null),checked:six(()=>false)};
}
export function replacePhoto(draft:Draft,slot:Slot,photo:Photo|null):Draft {
  return {...draft,
    photos:six(i=>i===slot ? photo : draft.photos[i]),
    checked:six(i=>i===slot ? false : draft.checked[i]),
    face:slot===0 || slot===5 ? undefined : draft.face,
  };
}
export function canBuild(draft:Draft, problems:Six<string|null>, verified:boolean) {
  return verified && slots.every(i=>!!draft.photos[i] && draft.checked[i] && !problems[i]);
}
export function usableName(name:string) {
  const size=Array.from(name.trim()).length;
  return size>0 && size<=10;
}
export type Point = {x:number;y:number};
export function stroke(mask:Uint8Array,start:Point,end:Point,r:number,aspect:number,value:0|255) {
  const rx=N*r/Math.max(1,aspect), ry=N*r*Math.min(1,aspect);
  const dx=N*(end.x-start.x),dy=N*(end.y-start.y);
  const steps=Math.max(1,Math.ceil(2*Math.hypot(dx/rx,dy/ry)));
  for(let i=0;i<=steps;i++){
    const x=start.x*N+dx*i/steps,y=start.y*N+dy*i/steps;
    for(let v=Math.max(0,Math.floor(y-ry));v<Math.min(N,y+ry);v++){
      for(let u=Math.max(0,Math.floor(x-rx));u<Math.min(N,x+rx);u++){
        if(((u-x)/rx)**2+((v-y)/ry)**2<=1) mask[v*N+u]=value;
      }
    }
  }
}
