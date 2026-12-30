import { expect, it } from 'vitest';
import { filterOverhangs } from './overhangs';
import { createBlend } from './cameraBlend';

function photo(read:(x:number,y:number)=>number|undefined) {
  const n=192;
  const data=new Uint8ClampedArray(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const tone=read(x/n,y/n);
    if(tone!==undefined)data.set([tone,tone,tone,255],4*(x+y*n));
  }
  return {n,data};
}

const plain=photo(()=>190);
const side=photo((x,y)=>x>.25 && x<.6 && y<.6 ? 64 : 188);
const front=photo((x,y)=>x<.8?200:y>.44 && y<.56 && x>.86?60:undefined);
const top=photo((x,y)=>x>.2 || y>.28 && y<.57?180:undefined);
const views=[front,side,plain,plain,top];
const p=new Float32Array([.275,.52,.09, .41,.52,.09, -.275,.52,.09, .275,.52,-.4]);
const visible=()=>views.map(()=>new Float32Array(4).fill(1));

it('separates a hanging ear from the cheek behind it without touching the other side or the outer ear',()=>{
  const raw=visible();
  const tips=new Float32Array(4);
  const filtered=filterOverhangs(p,1,1,views,raw,tips);
  expect(tips[1]).toBeGreaterThan(.5);
  expect(tips[0]+tips[2]+tips[3]).toBe(0);

  expect([...filtered[1]]).toEqual([0,1,1,1]);
  expect([...raw[1]]).toEqual([1,1,1,1]);
  for(const k of [0,2,3,4])expect(filtered[k]).toEqual(raw[k]);
});

it('requires a distinct lobe in the front, profile and overhead photos',()=>{
  for(const layer of [0,1,4]) {
    const input=[...views];
    input[layer]=layer===4?photo(()=>undefined):plain;
    expect(filterOverhangs(p,1,1,input,visible())).toEqual(visible());
  }
});

it('keeps the actual profile at full side view, but never restores a physically occluded sample',()=>{
  const raw=visible();
  raw[1][3]=0;
  const filtered=filterOverhangs(p,1,1,views,raw);
  const mix=createBlend(p,new Float32Array([1,0,0, 1,0,0, -1,0,0, 1,0,0]),1,1,filtered,{x:0,y:0,width:1,height:1},raw);
  mix.update({x:.8,y:0,z:.6});
  expect(mix.sides[1]).toBe(0);
  mix.update({x:1,y:0,z:0});
  expect(mix.sides[1]).toBeGreaterThan(.7);
  expect(mix.sides[13]).toBe(0);
});
