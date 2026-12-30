import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import sheet from '../../docs/design/four-friends.lineup.json';
import { portraitYaw } from '../companions/types';
import { createCat } from './rig';
import { createStage } from './stage';

const art=sheet.subjects.find(item=>item.id==='ragdoll')!;

function seated() {
  const cat=createCat(false,false,'ragdoll');
  createStage(cat).draw({pose:'sit',yaw:portraitYaw('ragdoll',0)},sheet.time,1);
  cat.root.updateMatrixWorld(true);
  const body=cat.root.getObjectByName('sculpt') as Mesh;
  const attr=body.geometry.getAttribute('position');
  const skin=Array.from({length:cat.vertexCount},(_,i)=>new Vector3().fromBufferAttribute(attr,i));
  return {cat,body,skin};
}

it('tapers the ragdoll forelegs from the bib to the wrists in the seated portrait',()=>{
  const {cat,body,skin}=seated();
  try {
    // Compare the roots just inside the fluffy outline on the design sheet.
    const span=(height:number,front:boolean)=>{
      const xs=skin.filter(p=>Math.abs(p.y-height)<.025 && (p.z>.55)===front)
        .map(p=>art.x+sheet.scale*p.clone().applyMatrix4(body.matrixWorld).x);
      return [Math.min(...xs),Math.max(...xs)];
    };
    const [upperLeft,upperRight]=span(.93,true);
    const [wristLeft,wristRight]=span(.38,true);
    expect.soft(Math.abs(upperLeft-456)).toBeLessThan(7);
    expect.soft(Math.abs(upperRight-630)).toBeLessThan(7);
    expect.soft(Math.abs(wristLeft-474)).toBeLessThan(6);
    expect.soft(Math.abs(wristRight-598)).toBeLessThan(6);
    const [knee]=span(.69,false);
    expect.soft(Math.abs(knee-413)).toBeLessThan(7);
    // Long hairs from the lower thigh fall to rows 672–696 on the
    // sheet, where the outline curves inwards from x416 to x430.
    const [calf]=span(.45,false);
    expect.soft(Math.abs(calf-429)).toBeLessThan(6);
    // The folded thigh flows into the hock, with the rib cage visible
    // on the opposite side. The planted forefeet stay on their marks.
    const [hock]=span(.19,false);
    const [,back]=span(1.22,false);
    expect.soft(hock-knee).toBeGreaterThan(21);
    expect.soft(Math.abs(back-771)).toBeLessThan(6);
    for(const [side,x] of [['left',-.202],['right',.26]] as const) {
      const foot=cat.root.getObjectByName('front-'+side)!;
      expect(foot.position.distanceTo(new Vector3(x,.108,.71))).toBeLessThan(1e-6);
    }
  } finally {cat.dispose();}
});

it('carries the white hind sock over the instep as the ragdoll takes a step',()=>{
  const cat=createCat(false,false,'ragdoll');
  try {
    const {position,color}=(cat.root.getObjectByName('sculpt') as Mesh).geometry.attributes;
    const foot=cat.root.getObjectByName('hind-left')!.position;
    const point=new Vector3();
    for(const pose of ['sit','walk'] as const) {
      cat.animate(pose,sheet.time,0,0,1);
      let count=0,white=0;
      for(let i=0;i<cat.vertexCount;i++) {
        point.fromBufferAttribute(position,i);
        const d=point.distanceTo(foot);
        if(d<.23 || d>.32 || point.x>foot.x || point.z<foot.z)continue;
        count++;
        if(color.getX(i)-color.getZ(i)<.07)white++;
      }
      expect.soft(white/count,pose).toBeGreaterThan(.9);
    }
  } finally {cat.dispose();}
});

it('supports the rounded front of each ragdoll paw on the floor under a single domed instep',()=>{
  const {cat,skin}=seated();
  try {
    for(const paw of cat.paws.filter(item=>item.name.startsWith('front'))) {
      const inverse=paw.quaternion.clone().invert();
      const local=skin.filter(p=>p.y<.42 && p.x*paw.position.x>0)
        .map(p=>p.clone().sub(paw.position).applyQuaternion(inverse));
      const contact=local.filter(p=>p.z>.144 && p.y+paw.position.y<.005);
      const toe=local.filter(p=>p.z>.25);
      expect.soft(contact.length,paw.name).toBeGreaterThan(4);
      const xs=contact.map(p=>p.x);
      expect.soft(Math.max(...xs)-Math.min(...xs),paw.name).toBeGreaterThan(.255);
      expect.soft(Math.max(...toe.map(p=>p.y))+paw.position.y,paw.name).toBeGreaterThan(.288);
      expect.soft(Math.max(...toe.map(p=>Math.abs(p.x))),paw.name).toBeLessThan(.203);
    }
  } finally {cat.dispose();}
});

it.each([false,true])('keeps ragdoll toes distinct during a reach and a gathered stride (mini %s)',small=>{
  const cat=createCat(small,false,'ragdoll');
  try {
    const {attributes:{position:p},index,drawRange}=(cat.root.getObjectByName('sculpt') as Mesh).geometry;
    const crosses=(offset:(i:number)=>number,inside:(i:number)=>boolean)=>{
      for(let i=0;i<drawRange.count;i+=3) {
        const a=index!.getX(i),b=index!.getX(i+1),c=index!.getX(i+2);
        if(!inside(a)||!inside(b)||!inside(c))continue;
        if(Math.min(offset(a),offset(b),offset(c))<0 && Math.max(offset(a),offset(b),offset(c))>0)return true;
      }
      return false;
    };
    cat.animate('sit',sheet.time,0,0,1);
    const left=cat.root.getObjectByName('front-left')!,right=cat.root.getObjectByName('front-right')!;
    const middle=(left.position.x+right.position.x)/2;
    expect.soft(crosses(i=>p.getX(i)-middle,i=>p.getZ(i)>.55&&p.getY(i)<.30)).toBe(false);
    // At the greatest inward roll the innermost pads should still clear each other.
    cat.animate('drag',.196,0,0,1);
    cat.root.updateMatrixWorld(true);
    for(const paw of cat.paws.filter(p=>p.name.startsWith('front'))) {
      for(const pad of paw.getObjectByName('pads')!.children) {
        const m=pad.matrixWorld.elements;
        expect.soft(Math.abs(m[12])-Math.hypot(m[0],m[4],m[8])).toBeGreaterThan(0);
      }
    }
    expect.soft(crosses(i=>p.getX(i),i=>p.getZ(i)>1.34)).toBe(false);
    // Both left paws are on the ground as the back foot catches the front one.
    cat.animate('run',.4135,0,0,1);
    const hind=cat.root.getObjectByName('hind-left')!;
    const between=(left.position.z+hind.position.z)/2;
    expect.soft(crosses(i=>p.getZ(i)-between,i=>p.getX(i)<0&&p.getY(i)<.24)).toBe(false);
  } finally {cat.dispose();}
});
