import { expect, it } from 'vitest';
import { Mesh, Vector3, type ShaderMaterial } from 'three';
import { actions, type Pose } from '../../cat/actions';
import { makeStudioCat } from './rig';
import { makeFraming } from './frame';
import { tutu } from './tutu';

it('builds Tutu from measurements and two coat colours alone',()=>{
  expect(Object.keys(tutu).sort()).toEqual(['fit','gray','white']);
  expect(Object.keys(tutu.fit).sort()).toEqual(['skull','stockings','style','torso']);
  expect(tutu.fit.style).toBe('figurine');
  expect(tutu.fit.skull.slice(4)).toEqual([.878,1.195,.938,1.135]);
  expect(tutu.fit.stockings).toEqual([.586,.948,.796,.903]);
  expect(tutu.gray).toEqual([.4231,.372,.3497]);
  expect(tutu.white).toEqual([.974,.9265,.8818]);
});

it('keeps whiskers inside the frame when turning toward a moving cursor',()=>{
  const cat=makeStudioCat(tutu,true,false,true);
  const lens=makeFraming(cat);
  try {
    for(const pose of ['sit','walk','sleep','stretch'] as const) {
      for(const a of [45,150,210,240,345]) {
        const frame={pose,yaw:a*Math.PI/180,lookX:-1,lookY:pose==='sit'?-1:1};
        cat.pose(frame,pose==='sit'?.19:1.21,1);
        lens.frame(frame,1,1);
        lens.camera.updateMatrixWorld(true);
        let edge=0;
        const v=new Vector3();
        cat.head.traverse(child=>{
          if(!(child instanceof Mesh)||child.name!=='whisker')return;
          const p=child.geometry.getAttribute('position');
          for(let i=0;i<p.count;i+=7) {
            v.fromBufferAttribute(p,i).applyMatrix4(child.matrixWorld).project(lens.camera);
            edge=Math.max(edge,Math.abs(v.x),Math.abs(v.y));
          }
        });
        expect(edge).toBeGreaterThan(.25);
        expect(edge).toBeLessThan(.997);
      }
    }
  } finally {cat.dispose();}
});

for(const small of [true,false])it('animates the public figurine independently of the photo archive, small='+small,()=>{
  const cat=makeStudioCat(tutu,small);
  try {
    expect(cat.figure).toBe(true);
    const face=cat.head.getObjectByName('cheeks') as Mesh;
    expect(face.geometry.hasAttribute('photoUV')).toBe(false);
    const {exposure,grain}=(face.material as ShaderMaterial).uniforms;
    expect(exposure.value).toBeNull();
    expect(grain.value.image.data).toBeInstanceOf(Uint8Array);
    for(const name of ['pinna-l','pinna-r','iris-l','iris-r','nose','fish']) {
      expect(cat.head.getObjectByName(name)?.parent).toBe(cat.head);
    }
    const limbs=cat.state.legs;
    expect(limbs.map(l=>[l.front,l.side])).toEqual([[true,-1],[true,1],[false,-1],[false,1]]);
    for(const pose of Object.keys(actions) as Pose[]) {
      cat.pose({pose,yaw:0},1.12,1);
      expect(cat.head.getObjectByName('fish')?.visible).toBe(pose==='fish');
      expect(cat.skin.vertexCount).toBeGreaterThan(1000);
      expect(limbs.every(l=>l.paw.toArray().every(Number.isFinite))).toBe(true);
      if(pose==='sleep'||pose==='sit')expect(cat.socket.w).toBe(pose==='sleep'?1:0);
      if(pose==='sit')expect(cat.head.rotation.z).toBeLessThan(-.15);
    }
  } finally {cat.dispose();}
});
