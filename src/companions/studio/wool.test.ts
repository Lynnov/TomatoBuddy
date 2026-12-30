import { expect, it } from 'vitest';
import { six } from '../types';
import { sampleFit } from './studioFixture.testdata';
import { study } from './colors';
import { facialGrain, measuredGrain } from './wool';

it('derives strand variation from all four fur swatches without camera illumination',()=>{
  const fit=sampleFit();
  const field=(textured:boolean)=>{
    const data=new Uint8ClampedArray(128*128*4);
    for(let y=0,id=0;y<128;y++) for(let x=0;x<128;x++,id+=4) {
      const v=(x<34 || y<34 || x>56 || y>56)?236:81+(textured?14*(x%2):0);
      data.set([v,v,v,255],id);
    }
    return {data,width:128,height:128} as ImageData;
  };
  const material=study(six(i=>field(i===4||i===2||i===3)),fit);
  const tex=measuredGrain(material,32);
  const data=tex.image.data as Uint8Array;
  for(let i=0;i<4;i++){
    const samples=Array.from(data).filter((_,j)=>j%4===i);
    if(i===3)expect(Math.max(...samples)-Math.min(...samples)).toBeLessThan(3);
    else expect(Math.max(...samples)-Math.min(...samples)).toBeGreaterThan(24);
    expect(Math.abs(samples.reduce((a,b)=>a+b,0)/samples.length-128)).toBeLessThan(5);
  }
  tex.dispose();
});

it('keeps eye anchors aligned and extracts only real detail from each face exposure',()=>{
  const fit=sampleFit();
  const material=study(six(i=>{
    const data=new Uint8ClampedArray(192*192*4);
    for(let k=0;k<192*192;k++) {
      const c=i===5?55:i===0?89+(k%5)*7:124;
      data.set([c,c,c,255],4*k);
    }
    return {data,width:192,height:192} as ImageData;
  }),fit);
  const map=facialGrain(material,64);
  const data=map.image.data as Uint8Array;
  const red=Array.from(data).filter((_,i)=>i%4===0),green=Array.from(data).filter((_,i)=>i%4===1);
  expect(Math.max(...red)-Math.min(...red)).toBeGreaterThan(18);
  expect(Math.max(...green)-Math.min(...green)).toBeLessThan(3);
  map.dispose();
});
