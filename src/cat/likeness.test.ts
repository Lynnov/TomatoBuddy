import { expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { portraitYaw } from '../companions/types';
import { createCat } from './rig';
import { createStage } from './stage';

import sheet from '../../docs/design/four-friends.lineup.json';
import { isBuiltIn } from '../companions/types';

// Each point is in the original designer's frame. The shared scale, floor
// and origin come from the same file the reviewer uses for the contact sheet.
// This tests landmarks at the fur roots, not coat quality or perceived likeness.
const lineup=sheet.subjects;

it.each(lineup)('registers $id to the eyes, nose, ears, feet and tail in the original design',art=>{
  if(!isBuiltIn(art.id)||art.id==='tutu')throw Error('Wrong rig for '+art.id);
  expect(portraitYaw(art.id,0)).toBeCloseTo(art.angle*Math.PI/180);
  const cat=createCat(false,false,art.id);
  const stage=createStage(cat);
  const dog=art.id==='dachshund';
  try {
    stage.draw({pose:'sit',yaw:portraitYaw(art.id,0)},sheet.time,1);
    cat.root.updateMatrixWorld(true);
    stage.camera.updateMatrixWorld(true);
    const point=new Vector3();
    const ground=new Vector3().applyMatrix4(stage.camera.matrixWorldInverse).y;
    function box(name:string) {
      const mesh=cat.root.getObjectByName(name) as Mesh;
      const pos=mesh.geometry.getAttribute('position');
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,tip=0;
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(stage.camera.matrixWorldInverse);
        const x=art.x+sheet.scale*point.x,y=sheet.floor-sheet.scale*(point.y-ground);
        if(dog?y>bottom:y<top)tip=x;
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      return {x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top,top,bottom,right,tip};
    }
    const close=(part:string,v:number,target:number,limit:number)=>{
      expect.soft(Math.abs(v-target),art.id+' '+part+' at '+v.toFixed(1)+' / '+target).toBeLessThan(limit);
    };
    for(const [i,side] of ['left','right'].entries()) {
      const eye=box('eye-'+side),ear=box((dog?'drop-':'pinna-')+side);
      close(side+' eye x',eye.x,art.eyes[i][0],6);
      close(side+' eye y',eye.y,art.eyes[i][1],6);
      close(side+' ear x',ear.tip,art.ears[i][0],dog?15:10);
      close(side+' ear y',dog?ear.bottom:ear.top,art.ears[i][1],10);
    }
    const nose=box('nose'),face=box('cheeks');
    close('nose x',nose.x,art.nose[0],5);
    close('nose y',nose.y,art.nose[1],5);
    close('jaw',face.bottom,art.chin,11);
    close('cheeks',face.w,art.width,12);
    close('tail',box('tail').right,art.tip,14);
    for(const [i,x] of art.feet.entries()) {
      const paw=cat.root.getObjectByName(['front-left','front-right','hind-left','hind-right'][i])!;
      // Centre of the metacarpal pad, just behind the toes.
      point.set(0,0,.096).applyMatrix4(paw.matrixWorld);
      close(paw.name,art.x+sheet.scale*point.x,x,dog?12:8);
    }
  } finally {cat.dispose();}
});
