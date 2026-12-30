import { expect, it } from 'vitest';
import { actions, type Pose } from '../../cat/actions';
import { six } from '../types';
import { sampleFit } from './studioFixture.testdata';
import { study } from './colors';
import { createStudioSoftware } from './software';
import { frameAtSource } from './frame';

const fit=sampleFit();
const photo={width:40,height:40,data:new Uint8ClampedArray(40*40*4).fill(75)} as ImageData;

it('fits an entire reference camera in a compact, non-matching comparison viewport',()=>{
  const cap={lens:[.3,.29,-.2,9,.21,.75,.66],head:[0,0,0,0,2.7,2.1],stride:[0,0,0,0]};
  const texture=study(six(()=>photo),{...fit,captures:six(()=>cap)});
  texture.aspect[0]=.75;
  texture.aspect[1]=4/3;
  const front=frameAtSource({pose:'sit',yaw:0,reference:0},texture,1);
  const side=frameAtSource({pose:'sit',yaw:0,reference:1},texture,1);
  expect(front.capture?.lens[4]).toBeCloseTo(.21*.75);
  expect(front.capture?.lens[5]).toBeCloseTo(.5+.25*.75);
  expect(side.capture?.lens[6]).toBeCloseTo(.5+.16*.75);
  expect(cap.lens[4]).toBe(.21);
  expect(frameAtSource({pose:'sit',yaw:0},texture,1).capture).toBeUndefined();
});

it('draws twelve distinct measured motions with opaque and transparent coverage in the CPU renderer',()=>{
  let output:ImageData;
  const ctx={
    createImageData:(width:number,height:number)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    putImageData:(img:ImageData)=>{output=img;},
  };
  const canvas={getContext:()=>ctx} as unknown as HTMLCanvasElement;
  const texture=study(six(()=>photo),fit);
  const renderer=createStudioSoftware(canvas,true,texture);
  renderer.resize(98,98,1);
  const poses=new Set();
  for(const pose of Object.keys(actions) as Pose[]) {
    renderer.draw({pose,yaw:-.41},.412,1);
    let hits=0,h=0;
    const {data}=output!;
    for(let i=3;i<data.length;i+=4)if(data[i]>138){
      hits++;
      h=(h*31+data[i-3]+i)|0;
    }
    expect(hits).toBeGreaterThan(canvas.width*canvas.height*.06);
    expect(hits).toBeLessThan(canvas.width*canvas.height*.82);
    expect(data[3]).toBe(0);
    poses.add(h);
  }
  renderer.dispose();
  expect(poses.size).toBe(12);
});
