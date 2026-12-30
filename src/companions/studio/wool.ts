import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MirroredRepeatWrapping } from 'three';
import type { Slot } from '../types';
import type { Study } from './colors';

// Keep each exposure in its own coordinates. Both views use the midpoint
// and separation of the two eyes as a stable local measuring frame.
export function facialWindow(study:Study,slot:0|5) {
  const m=slot===0?study.fit.front:study.fit.portrait;
  const w=(m[2]-m[0])*2.83,h=w*study.aspect[slot];
  return [(m[0]+m[2]-w)*.5,(m[1]+m[3]-h)*.5,w,h];
}

export function facialGrain(study:Study,side:number) {
  return grain(study,side,[0,5],i=>facialWindow(study,i as 0|5),.012);
}

// Four independent patches of actual fur. Remove each patch's local light
// with a box filter so the room's shadow is not repeated over the coat.
export function measuredGrain(study:Study,side:number) {
  return grain(study,side,[2,4,3,1],i=>study.fit.swatches[i],.068);
}

function grain(study:Study,side:number,order:Slot[],crop:(id:Slot)=>number[],radius:number) {
  const pixels=new Uint8Array(side*side*4);
  const pitch=side+1;
  const integral=new Float32Array(pitch*pitch);
  const patch=new Float32Array(side*side);
  const r=Math.max(3,Math.round(side*radius));
  for(let channel=0;channel<order.length;channel++) {
    const slot=order[channel];
    const [u,v,w,h]=crop(slot);
    for(let y=0;y<side;y++){
      let row=0;
      for(let x=0;x<side;x++) {
        const [red,green,blue]=study.sample[slot](u+w*(x+.5)/side,v+h*(y+.5)/side);
        row+=patch[y*side+x]=.27*red+.55*green+.18*blue;
        integral[(y+1)*pitch+x+1]=integral[y*pitch+x+1]+row;
      }
    }
    for(let y=0;y<side;y++)for(let x=0;x<side;x++) {
      const l=Math.max(0,x-r),b=Math.max(0,y-r);
      const a=Math.min(side,x+r+1),t=Math.min(side,y+r+1);
      const sum=integral[t*pitch+a]+integral[b*pitch+l]-integral[t*pitch+l]-integral[b*pitch+a];
      const mean=sum/((a-l)*(t-b));
      const delta=(patch[y*side+x]-mean)/Math.max(.157,mean);
      pixels[4*(y*side+x)+channel]=Math.min(255,Math.max(0,Math.round(128+delta*302)));
    }
  }
  const map=new DataTexture(pixels,side,side);
  map.wrapS=map.wrapT=MirroredRepeatWrapping;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}
