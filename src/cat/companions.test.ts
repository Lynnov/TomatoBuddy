import { describe,expect,it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { createStage } from './stage';
import { createCat } from './rig';
import { actions, type Pose } from './actions';

describe('built-in companions',()=>{
  it.each(['suki','cloud','pudding','snow','ragdoll','siamese','dachshund'] as const)('keeps one set of four articulated paws on %s in every action',id=>{
    const buddy=createCat(true,false,id);
    try {
      expect(buddy.model).toBe(id);
      expect(new Set(buddy.paws).size).toBe(4);
      for(const pose of Object.keys(actions) as Pose[]) {
        buddy.animate(pose,.31,.6,-.22,1);
        buddy.root.updateMatrixWorld(true);
        for(const part of [...buddy.paws,buddy.tail]) {
          expect(part.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        }
        expect(buddy.vertexCount).toBeGreaterThan(200);
      }
      const left=buddy.root.getObjectByName('front-left')!;
      const right=buddy.root.getObjectByName('front-right')!;
      buddy.animate('paw',.4,0,0,1);
      expect(left.position.y).toBeGreaterThan(right.position.y+.5);
      buddy.animate('other-paw',.4,0,0,1);
      expect(right.position.y).toBeGreaterThan(left.position.y+.5);
    } finally {buddy.dispose();}
  });
  it('keeps Cloud standing at rest with a curved raised tail and blue eyes',()=>{
    const cat=createCat(false,true,'cloud');
    try {
      cat.animate('sit',0,0,0,1);
      expect(cat.tail.position.y).toBeGreaterThan(1.72);
      expect(cat.root.getObjectByName('front-left')!.position.z-
        cat.root.getObjectByName('hind-left')!.position.z).toBeGreaterThan(1);
      expect((cat.root.getObjectByName('eye-left') as Mesh).material).toMatchObject({defines:{CLOUD:1}});
    } finally {cat.dispose();}
  });
  it.each(['suki','cloud','pudding','snow','ragdoll','siamese','dachshund'] as const)('keeps %s inside the camera during turns and reactions',id=>{
    const buddy=createCat(true,false,id);
    const stage=createStage(buddy);
    stage.resize(180,180);
    const poses:[Pose,number,number][]=[
      ['sleep',8.9221,56.25],['sleep',1.21,90],['sleep',1.21,180],['dizzy',.96,11],['sleep',1.21,56],['walk',.96,-56],['run',.224,79],['sit',.62,68],
      ['run',4.7566,-56],['pet',17.2531,0],['dizzy',3.3681,45],
      ['sleep',.423,255],['walk',.96,285],['run',.96,105],['stretch',.96,285],
      ['pet',.62,101],['stretch',.96,-56],['fish',.371,124],['fish',.62,101],
    ];
    const point=new Vector3();
    try {
      for(const [pose,t,angle] of poses) {
        stage.draw({pose,yaw:angle*Math.PI/180,lookX:Math.sign(Math.cos(12*t)),lookY:Math.sign(Math.sin(18*t))},t,1);
        buddy.root.updateMatrixWorld(true);
        stage.camera.updateMatrixWorld(true);
        buddy.root.traverseVisible(mesh=>{
          if(!(mesh instanceof Mesh)||mesh.name==='nap')return;
          const vertices=mesh.geometry.getAttribute('position');
          const count=mesh.name==='sculpt'?buddy.vertexCount:vertices.count;
          let edge=0;
          for(let i=0;i<count;i++) {
            point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(stage.camera);
            edge=Math.max(edge,Math.abs(point.x),Math.abs(point.y));
          }
          const margin=id==='snow'&&pose==='sleep'?.965:mesh.name==='whisker'?.991:.974;
          expect(edge,pose+' '+mesh.name).toBeLessThan(margin);
        });
      }
    } finally {buddy.dispose();}
  });
  it.each(['pudding','dachshund'] as const)('animates a single %s tongue in the matching poses and rests it during sleep',id=>{
    const dog=createCat(true,false,id);
    try {
      for(const pose of ['sit','pet','run','fish','sleep','walk'] as const) {
        dog.animate(pose,.74,0,0,1);
        const tongue=dog.root.getObjectByName('tongue')!;
        expect(tongue?.parent?.name).toBe('head');
        expect(tongue.visible).toBe(['pet','run','fish'].includes(pose)||(id==='dachshund'&&pose==='sit'));
      }
    } finally {dog.dispose();}
  });
  it('swings the puppy ears independently and wags a single tail',()=>{
    const dog=createCat(false,true,'pudding');
    try {
      dog.animate('pet',.1,0,0,1);
      const ears=['drop-left','drop-right'].map(name=>dog.root.getObjectByName(name)!);
      expect(ears.every(ear=>ear&&ear.parent===dog.root.getObjectByName('head'))).toBe(true);
      const first=ears.map(ear=>ear.quaternion.clone());
      const tips=[dog.tail.position.x];
      for(let j=1;j<=9;j++) {
        dog.animate('pet',.1+j*.09,0,0,1);
        tips.push(dog.tail.position.x);
      }
      expect(Math.max(...tips)-Math.min(...tips)).toBeGreaterThan(.62);
      expect(Math.max(...tips)).toBeGreaterThan(1.1);
      ears.forEach((ear,i)=>expect(first[i].angleTo(ear.quaternion)).toBeGreaterThan(.01));
    } finally {dog.dispose();}
  });
});
