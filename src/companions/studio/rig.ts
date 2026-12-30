import { Group, InstancedMesh, Mesh, Vector3, type Material } from 'three';
import { createSculpt } from '../../cat/sculpt';
import { bodyPose, buildSkin, interpolateBody, studioBounds, type StudioFrame } from './body';
import { colorSkin } from './bodyCoat';
import type { RigStudy, Study } from './colors';
import { makeEyes } from './eyes';
import { createPortrait } from './head';
import { studioMaterials } from './plush';
import { createBrush } from './tail';
import { makeFigureHead } from './figurineHead';
import { paintFigure } from './figurineBody';

function measuredHead(study:Study,finish:ReturnType<typeof studioMaterials>['finish'],low:boolean) {
  const {head,ears,p}=createPortrait(study,finish,low);
  const express=makeEyes(head,p,study,finish,low);
  return {head,ears,express,fish:null};
}

export function makeStudioCat(study:RigStudy,low=false,dense=false,cpu=false) {
  const root=new Group();
  const materials=studioMaterials(study,low,cpu);
  const {finish,trim,socket}=materials;
  const figure=!('sample' in study)||study.fit.style==='figurine';
  const {head,ears,express,fish}=figure?makeFigureHead(study,finish,low,socket):measuredHead(study,finish,low);
  const pivots=ears.map(ear=>ear.position.clone());
  const skin=createSculpt(low?.081:dense?.036:.054,studioBounds);
  const paint=figure?paintFigure(skin,study):colorSkin(skin,study);
  const body=new Mesh(skin.geometry,finish.fur);
  body.name='torso';
  body.frustumCulled=false;
  const tail=createBrush(study,finish.fur,low);
  root.add(head,body,tail.tail);
  const update=cpu?null:trim(root,low,dense);
  const state=bodyPose(study.fit,{pose:'sit',yaw:0},0);
  const cache=Array.from({length:14},()=>new Vector3(NaN,NaN,NaN));
  let lastKey='';
  const {sin,cos,exp}=Math;
  function pose(frame:StudioFrame,t:number,blend:number) {
    const quiet=frame.still||frame.reference!==undefined;
    const target=bodyPose(study.fit,frame,t);
    interpolateBody(state,target,blend);
    head.position.copy(state.head);
    head.rotation.set(state.turn.x,state.turn.y,state.turn.z,'ZXY');
    for(let i=0;i<2;i++) {
      const side=i?1:-1;
      const mount=frame.capture?.earBase;
      const pos=ears[i].position.copy(pivots[i]);
      if(mount) {
        pos.x+=mount[0]*side;
        pos.y+=mount[1];
        pos.z+=mount[2];
      }
      const phase=(t+i*2.103)%5.32;
      const flick=quiet?0:exp(-((phase-2.635)**2)*28)*sin(20*phase);
      ears[i].rotation.set(.036*state.blink+.161*flick,
        side*(-.047+.282*flick+.107*state.blink)-state.turn.y*.161,
        -side*(.27*state.blink+.168*flick+(quiet?0:.027*cos(t*2.21+i))));
    }
    const ear=frame.capture?.ear;
    if(ear)for(let i=0;i<2;i++) {
      ears[i].rotation.x+=ear[3*i];
      ears[i].rotation.y+=ear[3*i+1];
      ears[i].rotation.z+=ear[3*i+2];
    }
    if(fish) {
      fish.visible=frame.pose==='fish';
      fish.rotation.z=.13*sin(5.5*t);
    }
    socket.w=state.blink;
    express(state.blink,frame.capture?.gaze?.[0]??frame.lookX??0,frame.capture?.gaze?.[1]??frame.lookY??0,frame.reference,frame.capture?.lids);
    // The head and ears move independently of the chest skin. Rebuild only
    // when its own anchor points move, never just for gaze or breathing.
    const key=[state.low,state.seat,state.stretch,frame.capture?.head.join(','),state.legs[0].raised,state.legs[1].raised].join('/');
    const anchors=[state.chest,state.hip,...state.legs.flatMap(l=>[l.root,l.elbow,l.paw])];
    if(lastKey!==key || anchors.some((pt,i)=>!(cache[i].distanceToSquared(pt)<.000001))) {
      lastKey=key;
      anchors.forEach((a,i)=>cache[i].copy(a));
      buildSkin(skin,study.fit,state,low);
      paint(state);
    }
    tail.animate(state,quiet?0:t,frame.capture?.tail);
    update?.(skin.vertexCount);
    head.updateMatrix();
  }
  function dispose() {
    const materialsUsed=new Set<Material>(),geos=new Set<Mesh['geometry']>();
    root.traverse(o=>{
      if(!(o instanceof Mesh))return;
      if(o instanceof InstancedMesh)o.dispose();
      geos.add(o.geometry);
      for(const m of [o.material].flat())materialsUsed.add(m);
    });
    for(const g of geos)g.dispose();
    for(const m of materialsUsed)m.dispose();
    materials.dispose();
  }
  return {root,head,body,tail:tail.tail,tip:tail.tip,state,skin,socket,pose,dispose,figure};
}

export type StudioCat=ReturnType<typeof makeStudioCat>;
