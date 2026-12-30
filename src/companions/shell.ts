import { BufferAttribute, BufferGeometry } from 'three';
import type { Box } from './types';
import type { Surface } from './model';
import { registerFeatures } from './registration';
import { softenTransitions,visibility } from './visibility';
import { filterOverhangs } from './overhangs';
import { pixels, seamColours } from './seams';

function smoothShell(src:Float32Array, indices:Uint32Array,passes:number) {
  const p=src.slice(), sums=new Float32Array(p.length), counts=new Uint16Array(p.length/3);
  for (const k of indices) counts[k]++;
  for (let pass=0;pass<passes;pass++) {
    sums.fill(0);
    for (let i=0;i<indices.length;i+=3) {
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      for (let j=0;j<3;j++) {
        sums[a+j]+=p[b+j]+p[c+j];
        sums[b+j]+=p[a+j]+p[c+j];
        sums[c+j]+=p[a+j]+p[b+j];
      }
    }
    for (let i=0;i<p.length;i++) p[i]=.39*p[i]+.305*sums[i]/Math.max(1,counts[(i/3)|0]);
  }
  return p;
}


// A large exposed hole must never be hidden by a portrait or a borrowed
// marking. The underside is outside the supported camera range.
export function verifyCoverage(normals:Float32Array,seams:Float32Array) {
  let exposed=0,missing=0;
  for(let i=0;i<normals.length/3;i++) {
    if(normals[i*3+1]<-.85)continue;
    exposed++;
    if(!seams[i*4+3])missing++;
  }
  if(!exposed || missing>exposed*.005) {
    throw new Error('有区域被遮挡，无法从照片确认外观。请检查轮廓或补拍被遮挡的角度。');
  }
}

export type PhotoShell=ReturnType<typeof prepareShell>;

// Only the animated positions, camera blend and rendering context belong to a
// particular canvas. Reopening the gallery or comparison reuses these read-only
// measurements. No decoded pixel arrays are retained by the GPU path.
export function prepareShell(surface:Surface,face:Box,textures:HTMLCanvasElement[]) {
  const {width,depth,indices,positions}=surface;
  const base=smoothShell(positions,indices,surface.footing ? 11 : 5);
  const layers=textures.slice(0,5).map(pixels);
  registerFeatures(base,width,depth,face,layers);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(base,3));
  geometry.setIndex(new BufferAttribute(indices,1));
  geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal').array as Float32Array;
  geometry.dispose();
  const visible=visibility(base,width,depth,indices);
  const tips=new Float32Array(base.length/3);
  const clear=filterOverhangs(base,width,depth,layers,visible,tips);
  const seams=seamColours(base,normals,indices,width,depth,layers,clear);
  const seen=surface.footing ? softenTransitions(clear,indices) : clear;
  verifyCoverage(normals,seams);
  return {base,normals,seams,seen,visible,tips};
}
