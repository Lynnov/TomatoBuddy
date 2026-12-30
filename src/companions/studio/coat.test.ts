import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { six } from '../types';
import { createSculpt } from '../../cat/sculpt';
import { bodyPose, buildSkin, studioBounds } from './body';
import { colorSkin, projectedCoat } from './bodyCoat';
import type { Study } from './colors';
import { sampleFit } from './studioFixture.testdata';
import { createProfile } from './portrait';

const fit=sampleFit();
const gray=[.28,.28,.28];
const colors={fit,gray,white:[.96,.96,.96],patch:()=>gray} as unknown as Study;
describe('measured coat and resting pose',()=>{
  it('carries the white bib through a lifted neck without bleaching the back',()=>{
    const skin=createSculpt(.072,studioBounds);
    const state=bodyPose(fit,{pose:'sit',yaw:0,standing:true},0);
    state.head.set(0,3.57,1.9);
    buildSkin(skin,fit,state,false);
    colorSkin(skin,colors)(state);
    const p=skin.geometry.getAttribute('position');
    const color=skin.geometry.getAttribute('color');
    const bib:number[]=[],back:number[]=[];
    for(let i=0;i<skin.vertexCount;i++){
      if(Math.abs(p.getX(i))>.24)continue;
      if(p.getY(i)>2.15 && p.getY(i)<2.79 && p.getZ(i)>1.8)bib.push(color.getX(i));
      if(p.getY(i)>2.9 && p.getZ(i)<.35)back.push(color.getX(i));
    }
    expect(Math.max(...back)).toBeLessThan(.34);
    expect(bib.length).toBeGreaterThan(30);
    expect(Math.min(...bib)).toBeGreaterThan(.49);
  });
  it('respects each lateral trace where the white chest reaches beyond the generic neck width',()=>{
    const source=sampleFit();
    source.torso[3]=.48;
    source.bib=[[.302,.2,.302,.45,.302,.73],[.698,.2,.698,.45,.698,.73]];
    source.captures=six(i=>({
      lens:[i===1?-Math.PI/2:Math.PI/2,0,0,20,.13,.5,.5],
      head:[0,0,0,0,2.9,2.2],stride:[0,0,0,0],
    }));
    const skin=createSculpt(.064,studioBounds);
    const state=bodyPose(source,{pose:'sit',yaw:0,reference:1,capture:source.captures[1]},0);
    buildSkin(skin,source,state,false);
    colorSkin(skin,{...colors,fit:source,aspect:six(()=>1)})(state);
    const p=skin.geometry.getAttribute('position'),color=skin.geometry.getAttribute('color');
    const white=[0,0],gray=[0,0];
    for(let i=0;i<skin.vertexCount;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(Math.abs(x)<.745 || y<1.91 || y>2.27)continue;
      const side=x>0?1:0;
      if(z>1.69 && color.getX(i)>.655)white[side]++;
      if(z<1.24 && color.getX(i)<.38)gray[side]++;
    }
    expect(Math.min(...white)).toBeGreaterThan(10);
    expect(Math.min(...gray)).toBeGreaterThan(12);
  });
  it('follows the white throat as the animal lifts its head without painting a white ring around the neck',()=>{
    const source=sampleFit();
    source.frontBib={front:[[.46,.2,.46,.46,.465,.83],[.54,.2,.54,.46,.535,.83]],
      portrait:[[.41,.2,.41,.46,.42,.83],[.59,.2,.59,.46,.58,.83]]};
    source.captures=six(()=>({
      lens:[0,0,0,20,.16,.5,.5],
      head:[0,0,0,0,3.56,1.6],stride:[0,0,0,0],
    }));
    const skin=createSculpt(.064,studioBounds);
    const state=bodyPose(source,{pose:'sit',yaw:0,reference:0,capture:source.captures[0]},0);
    buildSkin(skin,source,state,false);
    colorSkin(skin,{...colors,fit:source,aspect:six(()=>1)})(state);
    const p=skin.geometry.getAttribute('position'),color=skin.geometry.getAttribute('color');
    const neck:number[]=[],sleeve:number[]=[];
    for(let i=0;i<skin.vertexCount;i++) {
      if(p.getY(i)<1.86||p.getY(i)>2.22||p.getZ(i)<1.85)continue;
      if(Math.abs(p.getX(i))<.114)neck.push(color.getX(i));
      if(Math.abs(p.getX(i))>.44)sleeve.push(color.getX(i));
    }
    expect(neck.length).toBeGreaterThan(6);
    expect(Math.min(...neck)).toBeGreaterThan(.6);
    expect(sleeve.length).toBeGreaterThan(10);
    expect(Math.max(...sleeve)).toBeLessThan(.37);
  });
  it('uses the original flank under its own lens and rejects bright floor and out-of-frame pixels',()=>{
    const source=sampleFit();
    source.captures=six(()=>({
      lens:[0,0,0,14,.12,.5,.5],head:[0,0,0,0,2.8,2],stride:[0,0,0,0],
    }));
    let c=[.19,.2,.2];
    const tex={...colors,fit:source,aspect:six(()=>1),sample:six(()=>()=>c),median:six(()=>[.29,.3,.31])} as unknown as Study;
    const pose=bodyPose(source,{pose:'sit',yaw:0,reference:1,capture:source.captures[1]},0);
    const paint=projectedCoat(tex,1)!;
    const {chest,hip}=pose;
    const point=new Vector3().lerpVectors(hip,chest,.5);
    expect(paint(hip,chest,point.x,point.y,point.z)?.[0]).toBeLessThan(.25);
    c=[.93,.93,.93];
    expect(paint(hip,chest,point.x,point.y,point.z)).toBeUndefined();
    c=[.44,.31,.14];
    expect(paint(hip,chest,point.x,point.y,point.z)).toBeUndefined();
    c=[.26,.31,.29];
    expect(paint(hip,chest,22,22,22)).toBeUndefined();
  });
  it('keeps white socks intact when a toe crosses the center plane',()=>{
    const skin=createSculpt(.059,studioBounds);
    const state=bodyPose(fit,{pose:'sit',yaw:0,standing:true},0);
    const paw=state.legs[0].paw;
    paw.x=-.142;
    paw.z+=.363;
    buildSkin(skin,fit,state,false);
    colorSkin(skin,colors)(state);
    const p=skin.geometry.getAttribute('position'),color=skin.geometry.getAttribute('color');
    const toe:number[]=[];
    for(let i=0;i<skin.vertexCount;i++) {
      if(p.getX(i)>.002 && p.getY(i)>.111 && p.getY(i)<.25 && p.getZ(i)>paw.z+.094)toe.push(color.getX(i));
    }
    expect(toe.length).toBeGreaterThan(4);
    expect(Math.min(...toe)).toBeGreaterThan(.42);
  });
  it('keeps the sleeping chin above the floor',()=>{
    const {head,turn}=bodyPose(fit,{pose:'sleep',yaw:0},0);
    const p=createProfile(fit.skull);
    const a=new Vector3(1,0,0),b=new Vector3(0,1,0),c=new Vector3(0,0,1);
    let bottom=Infinity;
    for(let k=0;k<=20;k++)for(let j=0;j<36;j++){
      const s=p.skull(j/36,k/20).applyAxisAngle(b,turn.y).applyAxisAngle(a,turn.x).applyAxisAngle(c,turn.z);
      bottom=Math.min(bottom,s.y+head.y);
    }
    expect(bottom).toBeGreaterThan(.006);
    expect(bottom).toBeLessThan(.184);
  });
});
