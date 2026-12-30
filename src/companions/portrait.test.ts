import { expect, it } from 'vitest';
import { locatePortrait, matchBox, portraitOverlap } from './portrait';

it('aligns a separately framed face with the same eyes, nose and cheek markings', () => {
  const n=80;
  function patches(left:number,top:number,w:number,h:number) {
    const rgba = new Uint8ClampedArray(n*n*4);
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const u=(x/n-left)/w,v=(y/n-top)/h;
      const eye = Math.hypot(Math.abs(u-.5)-.2,v-.39)<.08;
      const dot = Math.hypot(u-.52,v-.58)<.065;
      const brow = v<.32 && v>.09 && u>.39 && u<.71;
      const c = eye ? 18 : dot ? 80 : brow ? 140 : 226;
      rgba.set([c,c,c,255],4*(y*n+x));
    }
    return rgba;
  }
  const box = locatePortrait(patches(.175,.125,.60,.50), patches(0,0,1,1), n, 1.2);
  expect(box.x).toBeCloseTo(.175,1);
  expect(box.y).toBeCloseTo(.125,1);
  expect(box.width).toBeCloseTo(.6,1);
  expect(box.height).toBeCloseTo(.5,1);
});

it('keeps aspect ratio and permits a cropped chin or ears without mapping off the pet', () => {
  const box = matchBox(2, -8, 1.5, 1.2);
  expect(box.width / box.height).toBeCloseTo(1.2,3);
  expect(box.x+box.width/2).toBeLessThanOrEqual(1);
  expect(box.y+box.height/2).toBeGreaterThan(0);
});

it('detects a portrait dragged off the actual subject or down to the paws',()=>{
  const n=48;
  const front=new Uint8ClampedArray(n*n*4);
  const detail=new Uint8ClampedArray(n*n*4).fill(255);
  for(let i=0;i<n*n;i++)if(Math.abs(i%n-n/2)<17)front[4*i+3]=255;
  const data={front,detail,n};
  expect(portraitOverlap(data,{x:.2,y:.06,width:.6,height:.45})).toBe(true);
  expect(portraitOverlap(data,{x:-.22,y:.06,width:.6,height:.45})).toBe(false);
  expect(portraitOverlap(data,{x:.25,y:.7,width:.5,height:.27})).toBe(false);
  expect(portraitOverlap(data,{x:.25,y:.05,width:.2,height:2})).toBe(false);
  expect(portraitOverlap({...data,detail:new Uint8ClampedArray(n*n*4)},{x:.2,y:.06,width:.6,height:.45})).toBe(false);
});
