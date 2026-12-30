import { expect,it } from 'vitest';
import { registerFeatures } from './registration';
import type { CameraPixels } from './seams';

const face={x:.05,y:.05,width:.9,height:.7};
function image(xs:number[],y=.34,w=.068):CameraPixels {
  const n=144;
  const data=new Uint8ClampedArray(n*n*4);
  for (let i=0;i<n*n;i++) {
    const hit=xs.some(x=>((i%n/n-x)/w)**2+(((i/n|0)/n-y)/.068)**2<1);
    const v=hit?32:220;
    data.set([v,v,v,255],i*4);
  }
  return {n,data};
}
function surface() {
  const p:number[]=[];
  for(let i=-50;i<=50;i++) for(const y of [.05,.66,.99]) {
    p.push(i/100,y,Math.sqrt(.25-(i/100)**2));
  }
  return new Float32Array(p);
}
const at=(index:number,yIndex=1)=>((index+50)*3+yIndex)*3+2;

it('uses independent left and right profile observations to register high-contrast face details in 3D',()=>{
  const p=surface();
  const orig=p.slice();
  registerFeatures(p,1,1,face,[image([.3,.7]),image([.115],.34,.046),image([.925],.34,.05)]);
  expect(p[at(20)]).toBeCloseTo(.385,1);
  expect(p[at(-20)]).toBeCloseTo(.425,1);
  expect(p[at(20)]).toBeLessThan(p[at(-20)]-.012);
  expect(p[at(20,0)]).toBe(orig[at(20,0)]);
  expect(p[at(0)]).toBe(orig[at(0)]);
  expect(p[at(50)]).toBe(orig[at(50)]);
  for(let i=0;i<p.length;i++) if(i%3!==2)expect(p[i]).toBe(orig[i]);
});

it('skips an absent, unrelated or vertically mismatched observation without fabricating a correspondence',()=>{
  for(const side of [image([]),image([.45]),image([.14],.61)]) {
    const p=surface(),before=p.slice();
    registerFeatures(p,1,1,face,[image([.3,.7]),side,image([])]);
    expect(p).toEqual(before);
  }
});

it('keeps a depth gradient across the feature when the original shell is flat',()=>{
  const p=surface();
  for(let i=0;i<p.length;i+=3) if(Math.abs(p[i])<.32)p[i+2]=.418;
  registerFeatures(p,1,1,face,[image([.3,.7]),image([.115],.34,.046),image([])]);
  expect(p[at(15)]-p[at(25)]).toBeGreaterThan(.026);
  expect(p[at(-15)]).toBeCloseTo(.418);
});
