import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createProfile, registerFace } from './portrait';

const skull=[.82,.17,.14,.38,.86,1.15,.9,1.12];

describe('portrait measurement',()=>{
  it('uses an actual aperture, rounded orbits, and a bridge outside the cheek plane',()=>{
    const p=createProfile(skull);
    const z=p.depth;
    expect(z(0,-.38)).toBeGreaterThan(z(.43,-.38)+.12);
    expect(z(.41,0)).toBeLessThan(z(.41,.15));
    for(let j=0;j<24;j++)for(let i=0;i<12;i++){
      const v=p.skull(i/12,(j+.1)/24);
      expect(v.toArray().every(Number.isFinite)).toBe(true);
      if(Math.cos(Math.PI*i/6)>.08)expect(z(v.x,v.y)).toBeCloseTo(v.z,2);
    }
  });
  it('projects independently measured eyes and nose to their corresponding points',()=>{
    const p=createProfile(skull);
    for(const xy of [[.2,.4,.64,.37,.49,.6],[.19,.24,.55,.32,.255,.53]]) {
      const {uv}=registerFace(p,xy);
      [new Vector3(-.41,0,p.eyeDepth),new Vector3(.41,0,p.eyeDepth),new Vector3(0,-.38,p.noseDepth)].forEach((v,i)=>{
        const [x,y]=uv(v);
        expect(x).toBeCloseTo(xy[i*2],5);
        expect(y).toBeCloseTo(xy[i*2+1],5);
      });
    }
  });
});
