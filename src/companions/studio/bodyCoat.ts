import { BufferAttribute, DynamicDrawUsage, Vector3 } from 'three';
import { ramp } from '../../cat/surface';
import type { createSculpt } from '../../cat/sculpt';
import { tint, type Study } from './colors';
import { traceMask } from './fit';
import { MASK_SIZE as N } from '../types';
import { bodyPose, type BodyState } from './body';
import { sourceLens } from './camera';

const {abs,min,max,sin,sqrt}=Math;
const distance=(x:number,y:number,z:number)=>Math.sqrt(x*x+y*y+z*z);
function along(x:number,y:number,z:number,a:Vector3,b:Vector3) {
  const u=b.x-a.x,v=b.y-a.y,w=b.z-a.z;
  const t=max(0,min(1,((x-a.x)*u+(y-a.y)*v+(z-a.z)*w)/(u*u+v*v+w*w+.001)));
  return distance(x-a.x-t*u,y-a.y-t*v,z-a.z-t*w);
}

function margin(edge:number[],u:number,v:number,direction:number) {
  let i=2;
  while(i<edge.length-2 && v>edge[i+1])i+=2;
  const s=max(0,min(1,(v-edge[i-1])/(edge[i+1]-edge[i-1])));
  const border=edge[i-2]+s*(edge[i]-edge[i-2]);
  return min(edge[edge.length-1]-v,(border-u)*direction);
}

// Express each vertex relative to its closest moving anchors, then map it
// through the measured camera. The marking follows the neck, not the viewer.
function marking(study:Study,slot:0|1|2|5) {
  const {bib,frontBib,captures}=study.fit;
  if(!captures)return;
  const edges=slot===0?frontBib?.front:slot===5?frontBib?.portrait:undefined;
  const side=slot===1||slot===2?bib?.[slot-1]:undefined;
  if(!edges && !side)return;
  const capture=captures[slot];
  const {world}=sourceLens(capture,study.aspect[slot]);
  const ref=bodyPose(study.fit,{pose:'sit',yaw:0,reference:slot,capture},0);
  const q=new Vector3();
  return (p:Vector3,h:Vector3,x:number,y:number,z:number)=>{
    const f=.525*ramp(-.27,1,y-p.y);
    q.set(x,y,z).addScaledVector(p,f-1).addScaledVector(h,-f)
      .addScaledVector(ref.chest,1-f).addScaledVector(ref.head,f);
    const [a,b]=world(q);
    const signed=edges?min(margin(edges[0],a,b,-1),margin(edges[1],a,b,1)):margin(side!,a,b,slot===1?1:-1);
    return signed/capture.lens[4];
  };
}

// Reproject fur between the two main joints. Stay a few samples inside
// the traced body edge and use measured gray only. White markings have
// their own curves, and must never be picked up a second time as a shadow.
export function projectedCoat(study:Study,slot:1|2|3|4) {
  const capture=study.fit.captures?.[slot];
  if(!capture || !study.sample || !study.median)return;
  const {world}=sourceLens(capture,study.aspect[slot]);
  const ref=bodyPose(study.fit,{pose:'sit',yaw:0,reference:slot,capture},0);
  const median=study.median[slot];
  const gain=min(1.43,max(.64,study.gray[1]/max(.08,median[1])));
  const mask=traceMask(study.fit.outlines[slot]);
  const q=new Vector3();
  return (hip:Vector3,chest:Vector3,x:number,y:number,z:number)=>{
    const f=ramp(hip.z,chest.z,z);
    q.set(x,y,z).addScaledVector(hip,f-1).addScaledVector(chest,-f)
      .addScaledVector(ref.hip,1-f).addScaledVector(ref.chest,f);
    const [u,v]=world(q);
    if(u<.04||u>.96||v<.04||v>.96)return;
    const k=(u*N|0)+(v*N|0)*N;
    if(!mask[k]||!mask[k+3]||!mask[k-3]||!mask[k+3*N]||!mask[k-3*N])return;
    const c=study.sample[slot](u,v);
    if(c[1]>.56 || c[1]<.085 || max(...c)-min(...c)>.112)return;
    return tint(c,gain);
  };
}

export function colorSkin(skin:ReturnType<typeof createSculpt>,study:Study) {
  const g=skin.geometry;
  const p=g.getAttribute('position').array,n=g.getAttribute('normal').array,c=g.getAttribute('color').array;
  const tuft=new BufferAttribute(new Float32Array(p.length),3).setUsage(DynamicDrawUsage);
  g.setAttribute('tuft',tuft);
  const {fit,white,patch}=study;
  const gray=study.gray;
  const sides=[marking(study,2),marking(study,1)];
  const flankMap=[projectedCoat(study,2),projectedCoat(study,1)];
  const dorsal=projectedCoat(study,4),rear=projectedCoat(study,3);
  const front=marking(study,0),portrait=marking(study,5);
  return ({head,hip,chest,legs,seat,low,stretch}:BodyState)=>{
    const chestZ=chest.z,chestY=chest.y;
    const rise=max(0,head.y-chestY-.765);
    const lifted=(1-seat)*(1-stretch)*(1-low)*ramp(.084,.28,rise);
    const highAngle=ramp(.288,.693,rise);
    const bibWidth=fit.torso[3],bibDepth=fit.torso[4];
    for(let i=0;i<skin.vertexCount;i++) {
      const j=i*3;
      const x=p[j],y=p[j+1],z=p[j+2];
      const nx=n[j],ny=n[j+1],nz=n[j+2];
      const u=abs(x),dy=y-chestY,dz=z-chestZ;
      const dx=x-chest.x-(head.x-chest.x)*.461*ramp(-.864,.715,dy);
      const f=x<0?0:1;
      const arm=legs[f];
      // A turned foot can extend over x=0. Choose its anatomical owner
      // by the actual lower leg, independently of the torso's midline.
      let owner=0,sleeve=Infinity;
      for(let k=0;k<4;k++) {
        const leg=legs[k];
        const distanceToLeg=along(x,y,z,leg.paw,leg.elbow);
        if(distanceToLeg<sleeve) {sleeve=distanceToLeg;owner=k;}
      }
      const near=legs[owner],foot=near.paw,high=near.elbow;
      const seam=.016*sin(16*x+7*z)+.019*sin(13*z-11*y)+.013*sin(31*x+29*z);
      const sockHeight=fit.stockings[owner];
      const h=y-foot.y+.165;
      let sock=(1-ramp(.349,.474,sleeve))*(1-ramp(sockHeight-.054,sockHeight+.054,h+seam+.053*(z-foot.z)));
      if(near.raised>.01) {
        const toPaw=distance(x-foot.x,y-foot.y,z-foot.z);
        const height=mixHeight(sockHeight-.164,.414,near.raised);
        sock=mixHeight(sock,(1-ramp(.299,.425,sleeve))*(1-ramp(height-.053,height+.052,toPaw+seam)),near.raised);
      }
      const upper=along(x,y,z,arm.root,arm.elbow);
      const drop=max(0,-dy+.094);
      const edge=bibWidth+.139*ramp(-.221,.42,dy)-.283*drop-.157*drop*drop;
      // Keep the white throat on the underside of the neck even when it
      // points forward during a stride. A Y-only test paints the nape.
      const throat=max(.131,.442+.075*seat+.06*drop-.238*dy);
      const topOfBib=.35+.235*seat-.126*stretch+.99*rise+.313*(dz-.55);
      const inside=min(dz-throat,topOfBib-dy);
      let notch=1-(1-ramp(.344,.475,upper))*(1-ramp(-.193,.279,dy));
      const point=abs(dx)*.285;
      let boundary=min(edge-abs(dx),inside);
      const side=sides[f];
      if(side && dy> -1.16 && dz>.041) {
        // Project each surface vertex, not a median plane. The underside
        // of the bib can wrap much farther than its apparent frontal width.
        const projected=abs(dx)>.311?side(chest,head,x,y,z):inside;
        const allow=(1-seat)*(1-stretch)*(1-low)*ramp(.311,.532,abs(dx));
        const measured=min(dz-.203,topOfBib+.21-dy,1.12-abs(dx),projected);
        const frontEdge=min(inside+.021,dy+bibDepth-point);
        boundary+=(frontEdge-boundary)*(1-seat)*(1-stretch)*(1-low);
        boundary+=(measured-boundary)*allow;
      }
      if(lifted>0 && front && portrait && dz>.145 && dy> -1.22 && dy<1.43) {
        // A raised neck exposes the throat between the forelegs. Use the
        // two front pictures to limit the side trace as the shoulders roll.
        const dir=mixHeight(portrait(chest,head,x,y,z),front(chest,head,x,y,z),highAngle);
        const measured=min(dir,dz-.247,topOfBib+.153-dy,1.0-abs(dx));
        const influence=lifted*ramp(.145,.464,dz);
        boundary+=(measured-boundary)*influence;
        notch+=(1-notch)*influence;
      }
      boundary=min(boundary,dz-.159,.457+dz*.231-dy+.371*seat+rise-.681*ramp(.33,.91,ny));
      const bib=ramp(-.047,.048,min(boundary,dy+bibDepth-point)+seam)*notch;
      const whiteAmount=max(bib,sock);
      const heel=distance(x-foot.x,h-.165,z-foot.z);
      const height=max(0,y-hip.y);
      const baseY=hip.y+(chestY-hip.y)*ramp(hip.z,chestZ,z);
      const s=.5-(z-(chestZ+hip.z)*.5)*(.221+.09*seat);
      const v=.5-.344*(y-baseY);
      const flank=patch(f===0?2:1,f===0?1-s:s,v,.32);
      const back=ramp(.1,.89,-nz)*ramp(-.61,.66,hip.z-z);
      const top=ramp(.35,.976,ny)*ramp(0,.993,height);
      const secondary=back>top?patch(3,.5-.38*x,v,.329):patch(4,.5-.39*x,s,.259);
      const onTop=max(back,top);
      const coat=ramp(.043,.341,u)*(1-ramp(.35,.861,sleeve)*(1-ramp(.01,1.15,y)));
      const mass=ramp(-.97,-.413,y-baseY)*(1-ramp(-.22,.584,dz))*(1-whiteAmount);
      const backWeight=seat*max(onTop,.8*ramp(.18,.79,-nz));
      const zone=backWeight>.515?(back>top?rear:dorsal):flankMap[f];
      const transfer=mass*(backWeight>.515?.534*ramp(.515,.792,backWeight):
        .471*ramp(.379,.826,abs(nx))*(1-ramp(.311,.515,backWeight)));
      const visible=transfer>.01?zone?.(hip,chest,x,y,z):undefined;
      const palm=abs(x-foot.x-.011*near.side)-.07;
      const grooves=(1-ramp(.001,.037,abs(palm)))*ramp(.178,.309,z-foot.z+.62*near.raised*h)*
        (1-ramp(.339,.437,heel));
      const crease=(1-ramp(.346,.491,upper))*ramp(.29,.37,upper)*ramp(.71,1.046,y)*(1-ramp(-.42,.12,dy));
      const chin=distance((x-head.x)*.922,(y-head.y)*1.043,(z-head.z)*.94);
      const under=1-ramp(.902,1.479,chin);
      const collar=(1-ramp(-.575,-.026,y-head.y))*(1-ramp(.202,.851,abs(x-head.x)))*
        ramp(.603,1.192,y-head.y+1.61)*ramp(.336,.765,z-chest.z);
      const lap=seat*(1-ramp(.094,.51,u))*(1-ramp(.58,1.236,y))*ramp(.21,.85,z);
      const innerLeg=(1-ramp(.337,.644,distance(x-arm.paw.x,y-arm.paw.y,z-arm.paw.z)))*
        ramp(.543,.818,u);
      const hem=seat*innerLeg*(1-ramp(.091,.239,y));
      const inner=ramp(.18,.48,-Math.sign(x)*nx)*(1-ramp(.868,1.67,y));
      const jawShadow=(1-ramp(.514,1.174,head.y-y))*(1-ramp(.37,.969,abs(x-head.x)))*
        ramp(-.212,.793,z-chest.z);
      const chestShade=ramp(.51,.98,nz)*(1-ramp(.34,.878,abs(x)))*(1-ramp(.3,.97,-dy));
      const lowRim=(1-ramp(.564,1.302,y))*(1-ramp(-.682,.336,dz));
      const nape=(1-ramp(.16,.929,abs(x-head.x)))*(1-ramp(.253,.833,abs(z-head.z+.993)))*
        ramp(-.506,.072,y-chestY)*(1-ramp(.102,.612,z-chestZ));
      const thigh=ramp(.361,.822,abs(nx))*(1-ramp(.094,.359,abs(z-hip.z-.537+.116*height)))*
        ramp(.134,.538,hip.y+.684-y);
      const shade=min(.645,(.189*nape+.127*thigh+.046*under)*(1-whiteAmount)+.327*under+.236*inner+.243*(1-ramp(.003,.21,y))+.131*grooves+.186*crease+
        .232*lap+.223*hem+.143*collar+.127*jawShadow+.063*chestShade+.113*lowRim);
      for(let channel=0;channel<3;channel++) {
        const b=flank[channel]+(secondary[channel]-flank[channel])*onTop;
        const original=gray[channel]+(b-gray[channel])*coat;
        const dark=visible?original+(visible[channel]-original)*transfer:original;
        c[j+channel]=(dark+(white[channel]*(.921+.057*bib)-dark)*whiteAmount)*(1-(.911+.095*channel)*shade);
      }
      const limb=1-ramp(.29,.539,sleeve);
      const ripple=sin(z*11.2+y*3.1)+.49*sin(x*18.13-z*23.23);
      const tu=x*.97-.985*limb*(high.x-foot.x)+.172*ripple;
      const tv=-1.13+min(1,limb*(foot.y-high.y))+.224*sin(8.174*z+12.8*y);
      const tw=-1.14+limb*(1.14+.617*(foot.z-high.z))+.187*sin(x*12.1+y*9.093);
      const normal=tu*nx+tv*ny+tw*nz;
      const bx=tu-normal*nx,by=tv-normal*ny,bz=tw-normal*nz;
      const density=ramp(.003,.052,y);
      const footMask=1-ramp(.24,.55,heel);
      const length=(.058-.029*footMask-.01*limb+.028*bib)*density;
      const lift=(.028-.018*footMask+.006*bib+.005*ripple)*density;
      const r=length/max(.495,sqrt(bx*bx+by*by+bz*bz));
      tuft.setXYZ(i,bx*r+nx*lift,by*r+ny*lift,bz*r+nz*lift);
    }
    tuft.clearUpdateRanges();
    tuft.addUpdateRange(0,skin.vertexCount*3);
    tuft.needsUpdate=true;
  };
}
const mixHeight=(a:number,b:number,t:number)=>a+(b-a)*t;
