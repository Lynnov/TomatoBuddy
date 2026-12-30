import {expect,it} from 'vitest';
import {createBlend} from './cameraBlend';

const point=new Float32Array([.15,.67,.36]),normal=new Float32Array([.62,.05,.78]);
const face={x:.02,y:0,width:.96,height:.7};
const visible=()=>Array.from({length:5},()=>new Float32Array([1]));

it('preserves the measured front face until a turn, then uses the animal’s own visible side',()=>{
  const mix=createBlend(point,normal,1,1,visible(),face);
  expect(mix.update({x:.707,y:0,z:.707})).toBe(true);
  expect(mix.sides[0]).toBeGreaterThan(10*mix.sides[1]);
  expect(mix.update({x:.707,y:0,z:.707})).toBe(false);
  mix.update({x:1,y:0,z:0});
  expect(mix.sides[1]).toBeGreaterThan(100*mix.sides[0]);
  expect(mix.sides[1]).toBeGreaterThan(100*mix.sides[2]);
});

it('never reintroduces a camera hidden by a foreground limb, regardless of the viewing angle',()=>{
  const seen=visible();
  seen[0][0]=seen[3][0]=seen[4][0]=0;
  const mix=createBlend(point,normal,1,1,seen,face);
  for(const angle of [0,.3,.7,1.1,1.6,2.4,3.15]){
    mix.update({x:Math.sin(angle),y:.05,z:Math.cos(angle)});
    expect(mix.sides[0]).toBe(0);
    expect(mix.sides[3]).toBe(0);
    expect(mix.top[0]).toBe(0);
  }
});

it('uses evidence from above on a top view, even for a nearly vertical surface',()=>{
  const mix=createBlend(point,normal,1,1,visible(),face);
  mix.update({x:0,y:1,z:0});
  expect(mix.top[0]).toBeGreaterThan(100*Math.max(...mix.sides));
});

it('uses the visible flank for a turning standing chest before its marking can be doubled',()=>{
  const seen=visible();
  const mix=createBlend(new Float32Array([.18,.289,.22]),normal,1,1,seen,face,seen,true);
  const r=31*Math.PI/180;
  mix.update({x:Math.sin(r),y:0,z:Math.cos(r)});
  expect(mix.sides[1]).toBeGreaterThan(50*mix.sides[0]);
  mix.update({x:0,y:0,z:1});
  expect(mix.sides[0]).toBeGreaterThan(50*mix.sides[1]);
});
