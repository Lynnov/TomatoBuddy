import {expect,it,vi} from 'vitest';
import { photoSoftware } from './photoSoftware';
import type { PhotoAsset } from './assets';
import type { CameraBlend } from './cameraBlend';

function fixture(order?:number[]) {
  const ctx={createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:vi.fn()};
  const canvas={width:0,height:0,getContext:()=>ctx} as unknown as HTMLCanvasElement;
  const layers=Array.from({length:6},(_,i)=>{
    const data=new Uint8ClampedArray(64*64*4);
    for (let j=0;j<4096;j++) {
      const mark=i===5 && Math.hypot(j%64-32,(j>>6)-32)<7;
      data.set(mark?[0,0,0,255]:i===1?[255,0,0,255]:[222,222,222,255],j*4);
    }
    return {n:64,data};
  });
  const base=new Float32Array([-.5,0,.1,.5,0,.1,0,1,.1, -.5,0,.4,.5,0,.4,0,1,.4]);
  const asset={surface:{indices:new Uint32Array(order??[0,1,2]),width:1,depth:1},
    face:{x:0,y:0,width:1,height:1}} as PhotoAsset;
  const blend:CameraBlend={sides:new Float32Array(24),top:new Float32Array(6),update:()=>true};
  blend.sides.set([1,0,0,0,1,0,0,0,1,0,0,0]);
  const software=photoSoftware(canvas,asset,base,blend,new Float32Array(24),layers);
  software.resize(64,64,1);
  const draw=()=>{
    software.draw(base,0,0,0,.5,.5);
    const rgba=ctx.putImageData.mock.calls.at(-1)?.[0].data;
    return (u:number,v:number)=>[...rgba.slice(4*(Math.floor(v*canvas.height)*canvas.width+Math.floor(canvas.width*u)),
      4*(Math.floor(v*canvas.height)*canvas.width+Math.floor(canvas.width*u))+4)];
  };
  return {draw,blend};
}

it('keeps real details inside a triangle, including the portrait and its surrounding colour',()=>{
  const {draw}=fixture();
  const pixel=draw();
  expect(pixel(.5,.5)).toEqual([0,0,0,255]);
  expect(pixel(.5,.78)).toEqual([222,222,222,255]);
  expect(pixel(.04,.04)[3]).toBe(0);
});

it('discards a missing foreground sample without obscuring a backed triangle in either order',()=>{
  for(const order of [[0,1,2,3,4,5],[3,4,5,0,1,2]]) {
    const {draw}=fixture(order);
    expect(draw()(.5,.78)).toEqual([222,222,222,255]);
  }
});

it('uses the same camera weights as WebGL and does not paint unsupported pixels black',()=>{
  const {draw,blend}=fixture();
  blend.sides.set([0,1,0,0,0,1,0,0,0,1,0,0]);
  expect(draw()(.5,.5)).toEqual([255,0,0,255]);
  blend.sides.fill(0);
  expect(draw()(.5,.5)[3]).toBe(0);
});
