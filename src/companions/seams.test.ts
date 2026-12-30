import { it, expect } from 'vitest';
import { seamColours, type CameraPixels } from './seams';

function solid(r:number,g:number,b:number,a=255): CameraPixels {
  return {n:1,data:new Uint8ClampedArray([r,g,b,a])};
}

const positions=new Float32Array([
  -.01,.1,.1, .01,.1,.1, 0,.115,.1,
  .1,.52,-.3, .2,.3,-.4, .4,.5,-.3,
]);
const normals=new Float32Array(Array.from({length:18},(_,i)=>i%3===2?1:0));
const indices=new Uint32Array([0,1,2, 3,4,5]);
const cameras=[solid(255,0,0),solid(0,150,0),solid(0,0,250),solid(180,50,50),solid(30,180,130)];

it('does not pick up the colour of a semi-transparent background fringe',()=>{
  const seen=cameras.map(()=>new Float32Array(6).fill(1));
  const maps=[solid(0,0,0,76),solid(250,250,250),...cameras.slice(2).map(()=>solid(0,0,0,0))];
  const tint=seamColours(positions,normals,indices,1,1,maps,seen);
  expect(tint[0]).toBeCloseTo(250/255);
});

it('takes a seam tint only from the visible camera and never projects through occluders',()=>{
  const seen=cameras.map(()=>new Float32Array(6));
  seen[1][0]=seen[1][1]=1;
  const data=seamColours(positions,normals,indices,1,1,cameras,seen);
  for(const v of [0,1,2]) {
    expect(data[v*4]).toBe(0);
    expect(data[v*4+1]).toBeCloseTo(150/255);
    expect(data[v*4+2]).toBe(0);
    expect(data[v*4+3]).toBeGreaterThan(0);
  }
  // The second, unobserved island cannot be repaired using the first one.
  for(const v of [3,4,5]) expect(data[v*4+3]).toBe(0);
});

it('does not copy a face marking to a distant surface or sample a transparent photo',()=>{
  const seen=cameras.map(()=>new Float32Array(6));
  seen[0][0]=1;
  seen[1].fill(1);
  const maps=cameras.slice();
  maps[1]=solid(0,255,0,0);
  const data=seamColours(positions,normals,new Uint32Array([...indices,1,2,3]),1,1,maps,seen);
  expect(data[4]).toBeCloseTo(1);
  expect(data[5]).toBe(0);
  expect(data[15]).toBe(0);
  expect(data[19]).toBe(0);
});
