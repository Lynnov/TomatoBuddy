import { describe, expect, it } from 'vitest';
import { MASK_SIZE, six } from '../types';
import { decodeFit, traceMask, type Fit } from './fit';

import { sampleFit } from './studioFixture.testdata';

describe('hand fitted, data-only profiles',()=>{
  it('keeps six independent outlines and a bounded set of numeric measurements',()=>{
    const source={...sampleFit(),script:'ignored',images:['not a source']};
    const fit=decodeFit(source);
    expect(fit).toEqual(sampleFit());
    expect(fit).not.toHaveProperty('script');
    expect(fit.outlines[0]).not.toBe(source.outlines[0]);
  });
  it('does not accept impossible measurements, unbounded coordinates or unsupported types',()=>{
    for(const modify of [
      (f:Fit)=>f.outlines.pop(),(f:Fit)=>f.outlines[2]=[],
      (f:Fit)=>f.outlines[0][0]=Infinity,(f:Fit)=>f.ears[5]=NaN,
      (f:Fit)=>f.portrait[2]=.19,(f:Fit)=>f.torso[1]=8,
      (f:Fit)=>f.skull[0]=0,(f:Fit)=>f.swatches[2][2]=1,
      (f:Fit)=>f.front[5]=.08,(f:Fit)=>f.stockings[2]=-.1,
      (f:Fit)=>f.outlines[2]=Array(6000).fill(.33),
    ]) {
      const fit=sampleFit(); modify(fit);
      expect(()=>decodeFit(fit)).toThrow();
    }
    for(const bad of [null,{},[],{...sampleFit(),kind:'remote'}])expect(()=>decodeFit(bad)).toThrow();
  });
  it('accepts only bounded, complete sets of reference camera and gaze measurements',()=>{
    const input={...sampleFit(),captures:six(()=>({
      lens:[.1,.3,.14,12,.16,.51,.55],head:[.17,.01,-.1,0,3.03,1.44],spine:[0,0,0,0,0,0],
      stride:[0,0,0,0,0,0,0,0],ear:[0,0,0,0,0,0],earBase:[-.14,.057,-.17],gaze:[0,.2],lids:[.06,.31],tail:Array(21).fill(.5),
    })),irises:{portrait:[.3,.31,.05,.03,.62,.32,.05,.03],side:[.72,.22,.02,.02,.89,.22,.02,.02]}};
    const result=decodeFit(input);
    expect(result).toEqual(input);
    expect(result.captures?.[4].head).not.toBe(input.captures[4].head);
    for(const modify of [
      (x:typeof input)=>x.captures.pop(),
      (x:typeof input)=>x.captures[0].lens[3]=0,
      (x:typeof input)=>x.captures[1].head[2]=NaN,
      (x:typeof input)=>x.captures[2].stride[5]=12,
      (x:typeof input)=>x.captures[3].ear[0]=Infinity,
      (x:typeof input)=>x.captures[4].spine[0]=3,
      (x:typeof input)=>x.captures[1].earBase[0]=.5,
      (x:typeof input)=>x.captures[5].earBase.pop(),
      (x:typeof input)=>x.captures[5].tail.pop(),
      (x:typeof input)=>x.captures[1].lids.pop(),
      (x:typeof input)=>x.captures[2].lids[1]=Infinity,
      (x:typeof input)=>x.captures[4].lids[0]=-.1,
      (x:typeof input)=>x.irises.side[2]=.45,
      (x:typeof input)=>x.irises.portrait[0]=.999,
    ]) {
      const value=structuredClone(input);
      modify(value);
      expect(()=>decodeFit(value)).toThrow();
    }
  });
  it('validates both individually traced boundaries of a bib',()=>{
    const lines=[[.35,.3,.38,.47,.47,.63],[.74,.28,.63,.4,.515,.62]];
    expect(decodeFit({...sampleFit(),bib:lines}).bib).toEqual(lines);
    const frontBib={front:lines,portrait:lines};
    expect(decodeFit({...sampleFit(),frontBib}).frontBib).toEqual(frontBib);
    expect(()=>decodeFit({...sampleFit(),frontBib:{front:lines,portrait:[]}})).toThrow();
    expect(()=>decodeFit({...sampleFit(),bib:[lines[0],[]]})).toThrow();
    expect(()=>decodeFit({...sampleFit(),bib:[lines[0],[.42,.21,.53,.14,.77,.84]]})).toThrow();
  });
  it('excludes the background and respects a notch between the feet',()=>{
    const mask=traceMask([.1,.1,.9,.1,.9,.9,.57,.9,.57,.68,.43,.68,.43,.9,.1,.9]);
    const pixel=(x:number,y:number)=>mask[Math.floor(y*MASK_SIZE)*MASK_SIZE+Math.floor(x*MASK_SIZE)];
    expect(pixel(.3,.5)).toBe(255);
    expect(pixel(.5,.8)).toBe(0);
    expect(pixel(.7,.8)).toBe(255);
    expect(pixel(.96,.1)).toBe(0);
    expect(()=>traceMask([0,0,0,.1,.01,.1])).toThrow();
  });
});
