import { expect, it } from 'vitest';
import { Mesh, ShaderMaterial, type TubeGeometry } from 'three';
import { portraitYaw } from '../companions/types';
import { createStage } from './stage';
import { createCat } from './rig';
import { eye } from './softwarePaint';
import { ruffProfile as r } from './breedLocks';

// The light brow sits above a dark outer cheek. Matching eye centres alone
// can still leave a dark cap and a broad white strip across the cheek.
it('keeps the pale arch and the lower seal points on both sides of the blaze',()=>{
  const cat=createCat(false,false,'ragdoll');
  try {
    const cheek=cat.root.getObjectByName('cheeks') as Mesh;
    const {position:p,color:c}=cheek.geometry.attributes;
    function patch(u:number,v:number) {
      let count=0,sum=0;
      for(let i=0;i<p.count;i++) {
        if(p.getZ(i)>0 && Math.hypot(170*p.getX(i)-u,166-170*p.getY(i)-v)<9){
          count++;
          sum+=c.getY(i);
        }
      }
      expect(count).toBeGreaterThan(2);
      return sum/count;
    }
    for(const side of [-1,1]) {
      const brow=patch(91*side,92),cheek=patch(91*side,202);
      expect.soft(brow).toBeGreaterThan(cheek+.18);
      expect.soft(cheek).toBeLessThan(.49);
      expect.soft(patch(73*side,142)).toBeLessThan(.32);
    }
    expect(patch(0,114)).toBeGreaterThan(.85);
  } finally {cat.dispose();}
});

// The head tilt makes one side of the mouth look lower. Both corners
// should turn back up on screen before the lip tapers into the fur.
it.each([false,true])('retains a soft closed smile at the portrait angle (small=%s)',small=>{
  const cat=createCat(small,false,'ragdoll');
  try {
    const stage=createStage(cat);
    stage.draw({pose:'sit',yaw:portraitYaw('ragdoll',0)},1.12,1);
    cat.root.updateMatrixWorld(true);
    stage.camera.updateMatrixWorld(true);
    const arcs=cat.root.getObjectByName('head')!.children
      .filter(o=>o.name==='lip' && o instanceof Mesh &&
        Math.abs(o.geometry.parameters.path.getPointAt(1).x)>.1) as Mesh<TubeGeometry>[];
    expect(arcs).toHaveLength(2);
    for(const arc of arcs){
      const path=arc.geometry.parameters.path;
      const height=(t:number)=>path.getPointAt(t).applyMatrix4(arc.matrixWorld)
        .applyMatrix4(stage.camera.matrixWorldInverse).y;
      const join=path.getPointAt(0);
      expect(join.x).toBeCloseTo(0,4);
      expect(join.y*170).toBeCloseTo(166-223,1);
      const rise=(height(.92)-height(.5))*170;
      expect.soft(rise).toBeGreaterThan(1);
      expect.soft(rise).toBeLessThan(14);
    }
  }finally{cat.dispose();}
});

it('keeps the outer iris blue and the gaze lifted in a relaxed portrait',()=>{
  const cat=createCat(false,false,'ragdoll');
  try {
    cat.animate('sit',1.12,0,0,1);
    for(const side of [-1,1]) {
      const name=side<0?'eye-left':'eye-right';
      const lens=cat.root.getObjectByName(name) as Mesh;
      const {gaze,blink}=(lens.material as ShaderMaterial).uniforms;
      const rgb=new Uint8ClampedArray(4);
      eye(rgb,0,side*.823,-.1,gaze.value,blink.value,'ragdoll',side);
      expect.soft(rgb[2]-rgb[0]).toBeGreaterThan(36);
      expect.soft(gaze.value.y).toBeGreaterThan(.06);
    }
  } finally {cat.dispose();}
});

it('tilts the reflected light with the head, even when the fallback omits iris detail',()=>{
  const cat=createCat(false,false,'ragdoll');
  try {
    cat.animate('sit',1.12,0,0,1);
    const centres=[-1,1].map(side=>{
      const lens=cat.root.getObjectByName(side<0?'eye-left':'eye-right') as Mesh;
      const {gaze,blink}=(lens.material as ShaderMaterial).uniforms;
      let weight=0,total=0;
      const rgb=new Uint8ClampedArray(4);
      for(let i=0;i<60;i++)for(let j=0;j<60;j++){
        const y=.17+i*.01,x=j*.012-.16;
        eye(rgb,0,x,y,gaze.value,blink.value,'ragdoll',side);
        const bright=Math.max(0,rgb[0]-134);
        total+=y*bright;
        weight+=bright;
      }
      return total/weight;
    });
    expect(centres[1]-centres[0]).toBeGreaterThan(.042);
    expect(centres[1]-centres[0]).toBeLessThan(.15);
  } finally {cat.dispose();}
});

it('anchors cheek locks to the head and skips them on bare rigs',()=>{
  const cat=createCat(false,true,'ragdoll');
  const follower=createCat(true,false,'ragdoll');
  const fallback=createCat(false,false,'ragdoll');
  try {
    const fur=cat.root.getObjectByName('cheek-locks') as Mesh;
    expect(fur).toBeInstanceOf(Mesh);
    expect(fur.parent?.name).toBe('head');
    for(const rig of [follower,fallback])expect(rig.root.getObjectByName('cheek-locks')).toBeUndefined();
    const {anchor,tip}=fur.geometry.attributes;
    let left=0,right=0,turn=0;
    for(let i=0;i<anchor.count;i++) {
      const x=170*tip.getX(i),v=166-170*tip.getY(i);
      if(Math.abs(tip.getZ(i)-anchor.getZ(i))>.14)turn++;
      if(v>274 && 166-170*anchor.getY(i)<251) {
        if(x>70)right++;
        if(x< -70)left++;
      }
    }
    expect(Math.min(left,right)).toBeGreaterThan(300);
    expect(turn).toBeGreaterThan(1000);
    cat.animate('sit',1.12,0,0,1);
    cat.root.updateMatrixWorld();
    const world=fur.matrixWorld.clone();
    cat.animate('walk',.43,-.75,.32,1);
    cat.root.updateMatrixWorld();
    expect(world.equals(fur.matrixWorld)).toBe(false);
  } finally {cat.dispose();follower.dispose();fallback.dispose();}
});

it('fans out on both shoulders above the long centre lock',()=>{
  const cat=createCat(false,true,'ragdoll');
  try {
    const {guide,light}=(cat.root.getObjectByName('ruff') as Mesh).geometry.attributes;
    let central=0, left=0, right=0;
    for(let i=0;i<guide.count;i++){
      const u=guide.getX(i), d=guide.getY(i);
      const spin=Math.sin(r.spinRate*u+light.getX(i)*r.spinLayer);
      const x=r.tipX+r.tipSpan*(u+d*(r.rootSpread-r.tipTaper))+r.tipCurl*guide.getW(i);
      const y=r.tipY+r.tipRise*Math.abs(u)**r.tipPower+guide.getZ(i)+r.tipSpin*spin*Math.abs(u);
      // Compare the raised ends with their own roots in body coordinates.
      const drift=x-r.rootX-r.rootSpan*(u+d*r.rootSpread);
      if(x<-.95 && drift<-.32 && y>.06)left++;
      if(x>1.35 && drift>.32 && y>.06)right++;
      if(Math.abs(x-.24)<.20 && y<-.61)central++;
    }
    expect.soft(Math.min(left,right)).toBeGreaterThan(100);
    expect.soft(central).toBeGreaterThan(120);
  } finally {cat.dispose();}
});

it('curves the loose outer tips back into the ruff above both forelegs',()=>{
  const cat=createCat(false,true,'ragdoll');
  try{
    const {guide,light}=(cat.root.getObjectByName('ruff') as Mesh).geometry.attributes;
    let left=0,right=0;
    for(let i=0;i<guide.count;i++){
      if(light.getX(i)<4)continue;
      const u=guide.getX(i),bend=guide.getW(i);
      if(Math.abs(u)<.29 || u*bend<=.038)continue;
      if(u<0)left++;
      else right++;
    }
    expect(Math.min(left,right)).toBeGreaterThan(100);
  }finally{cat.dispose();}
});

it('rests the ends of the long chest hair just ahead of the planted forepaws in profile',()=>{
  const cat=createCat(false,true,'ragdoll');
  try{
    cat.animate('sit',1.12,0,0,1);
    const ruff=cat.root.getObjectByName('ruff') as Mesh;
    const {guide,light}=ruff.geometry.attributes;
    const wrist=cat.root.getObjectByName('front-left')!.position.z;
    let longest=-Infinity;
    for(let i=0;i<guide.count;i++) {
      if(Math.abs(guide.getX(i))>.21)continue;
      const depth=r.tipZ-r.tipDepth*guide.getX(i)**2+r.tipLayer*light.getX(i);
      longest=Math.max(longest,ruff.position.z+depth-wrist);
    }
    expect(longest).toBeGreaterThan(.22);
    expect(longest).toBeLessThan(.44);
  }finally{cat.dispose();}
});

it('retains the width of each lock when fewer fibres represent a tuft',()=>{
  const cats=[1,6,24].map(stride=>createCat(true,false,'ragdoll',stride));
  try {
    for(const name of ['cheek-locks','ruff']){
      const [dense,small,software]=cats.map(cat=>cat.root.getObjectByName(name) as Mesh);
      const coverage=(m:Mesh)=>(m.material as ShaderMaterial).uniforms.coverage.value;
      expect(coverage(dense)).toMatchObject({x:1,y:1});
      expect(coverage(small).x).toBeGreaterThan(1.5);
      expect(coverage(software).x).toBeGreaterThan(coverage(small).x);
      expect(coverage(software).y).toBeGreaterThan(1);
      expect(software.geometry.getAttribute('position').count).toBeLessThan(
        dense.geometry.getAttribute('position').count);
    }
  } finally {cats.forEach(cat=>cat.dispose());}
});

it('keeps the fine curled hairs on the upper rim attached to each moving ear',()=>{
  const cat=createCat(false,true,'ragdoll');
  try {
    for(const id of ['pinna-left','pinna-right']){
      const ear=cat.root.getObjectByName(id)!;
      const tufts=ear.children.filter(o=>o.name==='whisker'&&
        (o as Mesh).geometry.getAttribute('position').getY(0)>.45);
      expect.soft(tufts.length).toBeGreaterThan(2);
      cat.animate('sit',1.12,0,0,1);
      cat.root.updateMatrixWorld(true);
      const atRest=ear.matrixWorld.clone();
      cat.animate('sleep',.34,0,0,1);
      cat.root.updateMatrixWorld(true);
      expect(atRest.equals(ear.matrixWorld)).toBe(false);
      for(const tuft of tufts)expect(tuft.matrixWorld.equals(ear.matrixWorld)).toBe(true);
    }
  } finally {cat.dispose();}
});

it('lets the whiskers bend against the floor without changing the next sit',()=>{
  for(const small of [false,true]) {
    const cat=createCat(small,!small,'ragdoll');
    try {
      const whiskers=cat.root.getObjectByName('head')!.children
        .filter(obj=>obj.name==='whisker') as Mesh[];
      expect(whiskers.length).toBeGreaterThanOrEqual(6);
      cat.animate('sit',1.12,0,0,1);
      const original=whiskers.map(w=>w.geometry.attributes.position.array.slice());
      for(const pose of ['sleep','stretch'] as const)for(const t of [1.12,2.695,4.31]) {
        for(const x of [-1,0,1]) {
          cat.animate(pose,t,x,x,1);
          cat.root.updateMatrixWorld(true);
          let lowest=Infinity;
          for(const whisker of whiskers) {
            const {position:p}=whisker.geometry.attributes;
            const m=whisker.matrixWorld.elements;
            for(let i=0;i<p.count;i++)lowest=Math.min(lowest,
              m[1]*p.getX(i)+m[5]*p.getY(i)+m[9]*p.getZ(i)+m[13]);
          }
          expect(lowest,pose+' '+t+' x='+x).toBeGreaterThan(.01);
        }
      }
      cat.animate('sit',1.12,0,0,1);
      whiskers.forEach((w,i)=>expect(w.geometry.attributes.position.array).toEqual(original[i]));
    } finally {cat.dispose();}
  }
});
