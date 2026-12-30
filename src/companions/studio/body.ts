import { Vector3 } from 'three';
import { poseFigure, sculptFigure } from './figurineBody';
import type { createSculpt } from '../../cat/sculpt';
import type { ViewFrame } from '../photoScene';
import type { Slot } from '../types';
import type { BodyFit } from './fit';

const {sin,cos,max,abs,PI}=Math;
export const studioBounds={startX:-1.718,startY:-.36,startZ:-3.143,width:3.46,height:4.638,depth:6.923,area:100};
// A source camera can be used for a pose study in a matching aspect
// ratio. Free rotation and the timer always use the uncropped lens.
export interface CapturePose {
  lens:number[]; // orbit, pitch, roll, distance, scale, center x & y
  head:number[]; // rotation YZX and three pivot coordinates
  stride:number[];
  spine?:number[]; // offsets at shoulders and hips
  gaze?:number[];
  lids?:number[]; // fraction covered by each upper lid, in image order
  ear?:number[];
  earBase?:number[]; // symmetric slide of the cartilage against the skull
  tail?:number[];
}
export interface StudioFrame extends ViewFrame {
  capture?:CapturePose;
  standing?:boolean;
  reference?:Slot;
  still?:boolean;
  headTurn?:number;
  headTilt?:number;
  headBow?:number;
  extension?:number;
  zoom?:number;
  // Fixed framing for comparing a full 3D render with a design sheet.
  composition?:{center:[number,number];halfHeight:number};
}
type Leg={front:boolean;side:number;root:Vector3;elbow:Vector3;paw:Vector3;raised:number};
export interface BodyState {
  chest:Vector3;hip:Vector3;head:Vector3;turn:Vector3;
  legs:Leg[];
  seat:number;stretch:number;low:number;speed:number;extend:number;blink:number;
}

export function bodyPose(fit:BodyFit,frame:StudioFrame,t:number):BodyState {
  const {pose,reference:ref,lookX=0,lookY=0}=frame;
  const quiet=frame.still || ref!==undefined;
  const breath=quiet?0:.024*sin(2.33*t);
  const pet=pose==='pet',sleep=pose==='sleep',stretch=pose==='stretch';
  const reach=pose==='drag',both=pose==='both',dizzy=pose==='dizzy',run=pose==='run';
  const move=run||pose==='walk';
  const standing=frame.standing||move||stretch||ref===0||ref===1||ref===2||ref===5;
  const seated=!standing && !sleep;
  const phase=(run?13.4:6.96)*t;
  const bob=move?(run?.109:.04)*(.5-.5*cos(phase*2)) : pose==='fish'?.163*abs(sin(4.26*t)) : 0;
  const shift=move?(run?.033:.062)*sin(phase):0;
  const compress=run?.126*cos(phase-.429):0;
  const sway=pet?.084*sin(t*4.19):dizzy?.19*sin(6.39*t):0;
  const bow=stretch?.073*cos(t*2.8):0;
  const head=new Vector3(sway+shift,
    (sleep?1.062:stretch?1.51+bow:standing?(run?2.692:move?2.871:2.967):both?3.464:pet?3.076:3.24)
      +breath+bob*(move?.569:1),
    sleep?1.154:stretch?2.204:standing?2.139-.42*compress:reach?1.119:both?.544:.837);
  const chest=new Vector3(shift,
    (sleep?.803:stretch?.997+bow:standing?2.012:both?2.373:2.108)+bob,
    sleep?.529:stretch?1.098:standing?.938-.37*compress:both?.16:.417);
  const hip=new Vector3(-shift, (sleep?.892:stretch?2.249:standing?1.982:1.031)+bob*.93,
    seated?-.656:sleep?-.814:chest.z-fit.torso[2]+compress);
  const twist=ref===0?-.335:ref===1?.535:ref===2?-1.109:ref===3?.715:ref===5?.144:
    sleep?-.391:stretch?-.112:dizzy?.45*sin(7.2*t):lookX*.453+(quiet?0:.048*sin(1.24*t));
  const tilt=ref===0?-.113:ref===5?-.124:pet?.148*sin(t*4.85):dizzy?.292*cos(7.2*t):
    sleep?.146:pose==='fish'?.147:quiet?0:-.026*sin(1.62*t);
  const nod=ref===1?.247:ref===2?.179:ref===4?.126:ref===0?-.182:ref===5?-.018:
    sleep?.182:stretch?.136+bow:pet?-.25:standing?.092+(move?.034*cos(phase*2):0):
    -.058+lookY*.195+(quiet?0:.016*sin(2.13*t));
  const turn=new Vector3(frame.headBow??nod,frame.headTurn??twist,frame.headTilt??tilt);
  const capture=frame.capture;
  if(capture) {
    if(capture.spine) {
      const [x,y,z,u,v,w]=capture.spine;
      chest.add(new Vector3(x,y,z));
      hip.add(new Vector3(u,v,w));
    }
    const [yaw,roll,bow,x,y,z]=capture.head;
    head.set(x,y,z);
    turn.set(bow,yaw,roll);
  }
  const legs:Leg[]=[];
  for(const front of [true,false])for(const side of [-1,1]){
    const raised=front && (reach || both || (side===-1 ? pose==='paw' : pose==='other-paw'));
    const step=phase+(side<0?0:run?.93:PI)+(front?0:PI+.665);
    const swing=sin(t*5.33);
    // Ease through the swing and keep the planted pad moving backwards
    // at almost constant speed. The front carpus folds toward the elbow.
    const air=max(0,sin(step));
    const stride=move ? -(run?.718:.491)*cos(step)*(1-.169*Math.min(0,sin(step))**2) : 0;
    const lift=move ? (run?.453:.26)*air**1.42 : 0;
    const px=raised?(reach?.37:both?.704:.747+.064*swing):front?(seated?.337:sleep?.424:.402):seated?.812:.55;
    const py=raised?(reach?1.274:both?1.984+.107*swing:1.574+.219*swing):.173+lift;
    const pz=raised?(reach?1.864:1.535+.126*cos(t*5.33)):
      front?(sleep?1.42:stretch?2.431:seated?1.127:1.076):seated?.46:sleep?-.446:hip.z+.039;
    const index=legs.length;
    const stance=capture ? capture.stride[index] : ref===0 && front ? side*.286 : 0;
    const offset=capture?.stride[index+4]??0;
    const paw=new Vector3(side*px+offset,py,pz+stride+stance);
    const pivot=front?chest:hip;
    const root=new Vector3(pivot.x+side*(front?.5:seated?.634:.581),
      pivot.y+(front?-.196:-.147),pivot.z+(front?(seated?.549:.162):.065));
    const elbow=new Vector3().lerpVectors(root,paw,front?.514:.538);
    elbow.x+=side*(front?raised?.092:.046:seated?.117:.092);
    elbow.z+=front?(raised?-.118:stretch?-.159:sleep?-.254:-.108):seated?.083:sleep?.136:.18;
    if(move) {
      const load=front?1:-1;
      root.z+=stride*(front?.255:.164);
      elbow.z-=load*(run?.269:.145)*air;
      elbow.y-=lift*.254;
      elbow.x+=side*.043*air;
      paw.x-=side*.067*air;
    }
    if(raised)elbow.y-=both?.458:.37;
    legs.push({side,front,root,elbow,paw,raised:Number(raised)});
  }
  const phaseBlink=(t+.896)%4.812;
  const blink=quiet&&!sleep?0:sleep?1:pet?.94+.06*cos(4*t):
    Math.max(0,Math.min(1,(phaseBlink-4.388)/.111,(4.786-phaseBlink)/.198));
  const extend=frame.extension??(ref===3||ref===4?1:0);
  const result={head,chest,hip,turn,legs,seat:Number(seated),stretch:Number(stretch),
    low:Number(sleep),speed:run?2:move?1:0,extend,blink};
  if(fit.style==='figurine')poseFigure(result,frame,t);
  return result;
}

export function interpolateBody(state:BodyState,to:BodyState,f:number) {
  for(const key of ['head','chest','hip','turn'] as const)state[key].lerp(to[key],f);
  for(const key of ['seat','low','stretch','speed','extend','blink'] as const)state[key]+=(to[key]-state[key])*f;
  state.legs.forEach((leg,i)=>{
    leg.root.lerp(to.legs[i].root,f);
    leg.elbow.lerp(to.legs[i].elbow,f);
    leg.paw.lerp(to.legs[i].paw,f);
    leg.raised+=(to.legs[i].raised-leg.raised)*f;
  });
}

export function buildSkin(skin:ReturnType<typeof createSculpt>,fit:BodyFit,state:BodyState,small:boolean) {
  if(fit.style==='figurine')return sculptFigure(skin,fit,state,small);
  const {chest:c,hip:h,head,legs,seat:s,low,stretch}=state;
  const [chest,hip]=fit.torso;
  const waist=new Vector3().lerpVectors(c,h,.52);
  const neck=new Vector3().lerpVectors(c,head,.52);
  // A rotated skull meets the neck behind the jaw. Keep the shoulder
  // below and behind the cheek even when looking over one shoulder.
  const pivot=sin(state.turn.y);
  neck.x-=.178*pivot;
  neck.y-=.153*(1-s)+.053*abs(pivot);
  neck.z-=.047*abs(pivot);
  skin.begin();
  // Overlapping anatomical volumes form a single continuous torso; they
  // never appear as separate spheres, duplicate paws or detached elbows.
  skin.volume(h.x,h.y,h.z,hip+.065*s,1.13-.096*s-.235*low,1.135-.059*s,.195);
  skin.volume(waist.x,waist.y+.052,waist.z,
    chest+.016+.078*s,.995+.119*s-.239*low,1.239-.215*s,.335);
  skin.volume(c.x,c.y,c.z,chest-.078*low,.979-.184*low-.086*stretch,1.016-.128*s,.262);
  const bib=(1-s)*(1-low)*(1-stretch);
  skin.volume(neck.x,neck.y,neck.z,.743+.086*s,.871+.043*s-.151*low,.871-.069*s,.294);
  const base=new Vector3().lerpVectors(neck,c,.493);
  skin.volume(base.x,base.y+.057-.268*bib,base.z+.228*(1-s),.776+.077*s,.858-.17*low+.14*bib,.834,.142);
  for(const {front,side,root,elbow,paw,raised} of legs) {
    if(!front) {
      skin.volume(root.x,root.y-.164,root.z,.481+s*.118,.751,.696,.245);
      skin.volume(elbow.x,elbow.y+.174-.122*s,elbow.z-.14,.341+s*.177,.481+.116*s,.51,.15);
    }
    if(front) {
      skin.volume(root.x+side*.14,root.y-.121,root.z-.083,.408,.721,.532,.167);
    }
    skin.limb(root,elbow,front?.451:.447,front?.313:.328,.168);
    if(state.speed>.004 && !front) {
      const hock=new Vector3().lerpVectors(elbow,paw,.534);
      hock.z-=Math.min(1,state.speed)*(.11+.156*(paw.y-.173));
      skin.limb(elbow,hock,.284,.222,.102);
      skin.limb(hock,paw,.222,.207,.082);
    } else skin.limb(elbow,paw,front?.289:.284,front?.199:.207,.109);
    skin.volume(paw.x,paw.y,paw.z,.244,.205+.068*raised,.312-.102*raised,.076);
    if(!small)for(let i=-1;i<=1;i++) {
      const z=.224-.035*abs(i);
      skin.volume(paw.x+i*.141+side*.011,paw.y-.014+.197*raised,
        paw.z+z*(1-.66*raised),.113,.164,.139,.045);
    }
  }
  skin.finish();
}
