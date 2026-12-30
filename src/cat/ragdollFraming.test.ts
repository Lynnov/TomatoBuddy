import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createCat } from './rig';
import { createStage } from './stage';

it.each([false,true])('frames the turning tail during a rapid reversal (small %s)',small=>{
  const cat=createCat(small,false,'ragdoll');
  const stage=createStage(cat), camera=stage.camera;
  const tail=cat.root.getObjectByName('tail') as Mesh;
  const p=tail.geometry.attributes.position;
  const point=new Vector3();
  try {
    stage.resize(256,256);
    for(const pose of ['run','walk','stretch'] as const) {
      for(let i=0;i<12;i++) {
        const yaw=i>=1&&i<=6?178*Math.PI/180:0;
        stage.draw({pose,yaw},1.12+i/30,i===0?1:1-Math.exp(-1000/30/72));
        cat.root.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        let bound=0;
        for(let j=0;j<p.count;j+=3) {
          point.fromBufferAttribute(p,j).applyMatrix4(tail.matrixWorld).project(camera);
          bound=Math.max(bound,Math.abs(point.x));
        }
        expect(bound,pose+' frame '+i).toBeLessThan(.986);
      }
    }
  } finally {cat.dispose();}
});

it('keeps the resting whiskers inside the window at the widest part of a turn',()=>{
  const cat=createCat(false,true,'ragdoll');
  const stage=createStage(cat),camera=stage.camera;
  const whiskers=cat.root.getObjectByName('head')!.children.filter(o=>o.name==='whisker') as Mesh[];
  const point=new Vector3();
  try {
    stage.resize(305,305);
    for(const fps of [15,30,60])for(const sign of [-1,1]) {
      for(let i=0;i<8;i++) {
        const yaw=i===0?0:sign*178*Math.PI/180;
        stage.draw({pose:'sleep',yaw},1.12+i/fps,i===0?1:1-Math.exp(-1000/fps/72));
        cat.root.updateMatrixWorld(true);
        camera.updateMatrixWorld(true);
        let bound=0;
        for(const w of whiskers) {
          const p=w.geometry.attributes.position;
          for(let j=0;j<p.count;j+=5) {
            point.fromBufferAttribute(p,j).applyMatrix4(w.matrixWorld).project(camera);
            bound=Math.max(bound,Math.abs(point.x));
          }
        }
        expect(bound,fps+' fps frame '+i).toBeLessThan(.998);
      }
    }
  } finally {cat.dispose();}
});

it('eases into a stride without snapping the lens to the final size',()=>{
  const cat=createCat(false,false,'ragdoll');
  const stage=createStage(cat);
  const yaw=-77*Math.PI/180;
  try {
    stage.draw({pose:'sit',yaw},1.12,1);
    const start=stage.camera.zoom;
    stage.draw({pose:'run',yaw},1.153,.37);
    const during=stage.camera.zoom;
    stage.draw({pose:'run',yaw},1.245,1);
    expect(during).toBeLessThan(start);
    expect(during).toBeGreaterThan(stage.camera.zoom+.03);
  } finally {cat.dispose();}
});
