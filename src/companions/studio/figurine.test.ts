import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { actions, type Pose } from '../../cat/actions';
import { six } from '../types';
import { bodyPose } from './body';
import { study } from './colors';
import { decodeFit } from './fit';
import { frameAtSource } from './frame';
import { makeStudioCat } from './rig';
import { sampleFit } from './studioFixture.testdata';

const photo={width:22,height:22,data:new Uint8ClampedArray(22*22*4).fill(91)} as ImageData;
const fit={...sampleFit(),style:'figurine' as const};
const textures=study(six(()=>photo),fit);

describe('short-haired figurine',()=>{
  it('keeps the selected style through package validation and rejects unknown styles',()=>{
    expect(decodeFit(fit)).toEqual(fit);
    for(const style of [null,{},true,'sticker',[]])expect(()=>decodeFit({...fit,style})).toThrow();
    expect(decodeFit(sampleFit())).toEqual(sampleFit());
  });
  it('has round deep eyes and a wide head, with both ears and the dark nose on the head joint',()=>{
    const cat=makeStudioCat(textures,true,false,true);
    try {
      cat.pose({pose:'sit',yaw:0,still:true},0,1);
      cat.root.updateMatrixWorld(true);
      const head=new Box3().setFromObject(cat.head.getObjectByName('cheeks')!,true);
      const size=head.getSize(new Vector3());
      expect(size.x).toBeGreaterThan(2.65);
      expect(size.x/size.y).toBeGreaterThan(1.25);
      for(const name of ['nose','pinna-r','pinna-l','iris-r','iris-l']) {
        const part=cat.head.getObjectByName(name) as Mesh;
        expect(part.parent).toBe(cat.head);
        const span=new Box3().setFromObject(part,true).getSize(new Vector3());
        if(name.startsWith('iris')) {
          expect(span.x).toBeGreaterThan(.52);
          expect(span.y/span.x).toBeCloseTo(1,0);
          expect(span.z).toBeGreaterThan(.1);
        }
        if(name.startsWith('pinna'))expect(span.y).toBeGreaterThan(.55);
      }
    } finally {cat.dispose();}
  });
  it('keeps a grey rolled rim around a recessed, warm inner ear on both sides',()=>{
    // Probe the actual triangle surface in head space, not the fur or its shadow.
    const cat=makeStudioCat(textures,true,false,true);
    try {
      cat.pose({pose:'sit',yaw:0,still:true},0,1);
      cat.root.updateMatrixWorld(true);
      for(const side of [-1,1]) {
        const ear=cat.head.getObjectByName(side<0?'pinna-r':'pinna-l') as Mesh;
        const color=ear.geometry.getAttribute('color');
        const at=(x:number,y:number)=>{
          const start=cat.head.localToWorld(new Vector3(side*x,y,2));
          const ray=new Raycaster(start,cat.head.getWorldDirection(new Vector3()).negate());
          const [hit]=ray.intersectObject(ear,false);
          expect(hit?.face).toBeDefined();
          const {a,b,c}=hit.face!;
          const warmth=(k:number)=>color.getX(k)-color.getY(k);
          return {depth:cat.head.worldToLocal(hit.point).z,warmth:(warmth(a)+warmth(b)+warmth(c))/3};
        };
        const rim=at(.455,.802),bowl=at(.654,.802);
        expect(rim.warmth).toBeLessThan(.07);
        expect(bowl.warmth).toBeGreaterThan(.12);
        const middle=at(.627,.702);
        const crest=(at(.411,.702).depth+at(.819,.702).depth)/2;
        expect(crest-middle.depth).toBeGreaterThan(.035);
        expect(at(.641,.934).warmth).toBeLessThan(.07);
      }
    } finally {cat.dispose();}
  });
  it('moves the eye socket shade with the lids for both the quick and detailed coats',()=>{
    for(const low of [true,false]) {
      const cat=makeStudioCat(textures,low,!low);
      try {
        cat.pose({pose:'sit',yaw:0,still:true},0,1);
        const face=cat.head.getObjectByName('cheeks') as Mesh;
        const eye=cat.head.getObjectByName('iris-l') as Mesh;
        const socket=cat.socket;
        const iris=new Box3().setFromBufferAttribute(eye.geometry.getAttribute('position'));
        expect(socket.x).toBeCloseTo(iris.getCenter(new Vector3()).x,2);
        expect(socket.y).toBeCloseTo(iris.getSize(new Vector3()).x/2,2);
        expect(socket.z).toBeCloseTo(iris.getSize(new Vector3()).y/2,2);
        for(const layer of [face,...face.children] as Mesh[]) {
          expect(layer.material).toMatchObject({uniforms:{socket:{value:socket}}});
        }
        expect(socket.w).toBe(0);
        cat.pose({pose:'sleep',yaw:0},0,1);
        expect(socket.w).toBe(1);
        cat.pose({pose:'sit',yaw:0,still:true},0,1);
        expect(socket.w).toBe(0);
      } finally {cat.dispose();}
    }
  });
  it('keeps four distinct feet, a seated head tilt and a low center of gravity',()=>{
    const rest=bodyPose(fit,{pose:'sit',yaw:0,still:true},0);
    expect(Math.abs(rest.turn.z)).toBeGreaterThan(.09);
    expect(rest.head.y).toBeLessThan(2.94);
    for(const pose of Object.keys(actions) as Pose[])for(let i=0;i<42;i++) {
      const frame=bodyPose(fit,{pose,yaw:0},i/34);
      expect(frame.legs.map(l=>l.front)).toEqual([true,true,false,false]);
      const paws=frame.legs.map(l=>l.paw);
      expect(Math.min(...paws.map(p=>p.y))).toBeLessThan(.25);
      for(const [j,p] of paws.entries())for(const q of paws.slice(j+1))expect(p.distanceTo(q)).toBeGreaterThan(.36);
    }
  });
  it('uses the toy proportions in all six comparisons, independently of the photo lens',()=>{
    const captures=six(()=>({lens:[.1,.3,.14,12,.16,.51,.55],head:[.17,.01,-.1,0,3.32,1.44],
      stride:[0,0,0,0,0,0,0,0],spine:[0,0,0,0,0,0],ear:[0,0,0,0,0,0],tail:Array(21).fill(.5)}));
    const targets=[textures,{...textures,fit:{...fit,captures}}];
    for(const target of targets)for(const reference of [0,1,2,3,4,5] as const) {
      const f=frameAtSource({pose:'sit',reference,yaw:0},target,.74);
      expect(f.still).toBe(true);
      expect(f.capture).toBeUndefined();
      if(reference===1)expect(f.yaw).toBeLessThan(-1);
      if(reference===2)expect(f.yaw).toBeGreaterThan(1);
      if(reference===4)expect(f.pitch).toBeGreaterThan(1.32);
      if(reference===5)expect(f.detail).toBe(true);
    }
  });
});
