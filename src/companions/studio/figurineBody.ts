import { BufferAttribute, DynamicDrawUsage, Vector3 } from 'three';
import type { createSculpt } from '../../cat/sculpt';
import { ramp } from '../../cat/surface';
import type { BodyState, StudioFrame } from './body';
import type { BodyFit } from './fit';
import type { RigStudy } from './colors';

const {abs,min,max,hypot,sin,cos,exp}=Math;
type Skin=ReturnType<typeof createSculpt>;

// Retarget the same four leg chains. The paw plane stays fixed as the
// spine gets shorter. The wide jaw has to clear the wrists when waving.
export function poseFigure(s:BodyState,f:StudioFrame,t:number) {
  const {head,chest,hip,turn,seat,low,stretch,speed}=s;
  const quiet=f.still||f.reference!==undefined;
  const paw=f.pose==='paw'||f.pose==='other-paw',both=f.pose==='both',held=f.pose==='drag';
  const bow=f.pose==='pet';
  const stand=1-seat-low;
  chest.y=chest.y*.739+.094*stretch+.089*low+.135*stand*(1-stretch);
  chest.z*=.885;
  // The two hindquarters sit just to one side of the tail. Center the
  // mitten pair below the breast as the animal settles down.
  chest.x-=.037*seat;
  hip.x-=.049*seat;
  hip.y=hip.y*.737+.131*seat+.058*low+.094*stand;
  hip.z*=.819;
  head.y=head.y*.82+.351*low+.034*stretch+.244*stand-.066*seat+(held?.213:both?.228:0);
  head.z=head.z*.853-.126*seat-.067*low+.076*stand;
  head.x-=.009*seat;
  const roll=f.pose==='dizzy'||bow?turn.z:paw?(f.pose==='paw'?.126:-.129):
    low?.094:stand?.012:both?-.061:-.217;
  const drift=quiet?0:sin(t*1.38);
  turn.z=f.headTilt??(roll+.029*drift+.066*(f.lookX??0));
  turn.x=f.headBow??(turn.x-.012-.098*stand-.142*low-(both?.134:0));
  turn.y=f.headTurn??(turn.y*.801+.027*drift);
  for(const leg of s.legs) {
    const {side,root,paw:p,front,raised,elbow}=leg;
    const pivot=front?chest:hip;
    const sideOffset=front?(seat?.626:.523):(seat?.701:.541);
    root.y=pivot.y-(front?.112:.128);
    root.x=pivot.x+side*sideOffset;
    root.z=root.z*.84+(front?.129*seat+.098*stand:0);
    p.x=front&&seat?side*(raised?(held?.361:both?.976:.917):.288):p.x;
    p.z=p.z*.914+(front?.12*seat+.176*stand:0);
    if(front)p.x-=.037*seat;
    if(raised) {
      p.z+=held?.235:.263;
      p.y=.883*p.y;
    }
    if(front && low) {
      p.z+=.512;
      p.x*=.922;
    }
    if(!front && seat) {p.x=side*.739+hip.x;p.z=.324;p.y-=.009;}
    if(!front && f.reference===2)p.z+=side*.226;
    if(quiet && f.reference===0 && front)p.z+=side*.093;
    elbow.x=(root.x+p.x)*.5+side*(front?.009-.092*seat*(1-raised):.121);
    elbow.z=(root.z+p.z)*.5+(front?-.07+.196*seat:.132)+(speed && front?-.412*(p.y-.173):0);
    elbow.y=(root.y+p.y)*.5-(raised?.39:speed?.32*(p.y-.173):0);
    if(raised) {
      elbow.x+=side*(held?.024:.069);
      elbow.z-=held?.25:.156;
    }
  }
}

export function sculptFigure(skin:Skin,fit:BodyFit,s:BodyState,small:boolean) {
  const {chest:c,hip:h,head,legs,seat,low,stretch}=s;
  const middle=new Vector3().lerpVectors(c,h,.53);
  const neck=new Vector3().lerpVectors(c,head,.477);
  const standing=1-seat-low;
  const barrel=fit.torso[0]*.48+.484;
  const haunch=fit.torso[1]*.432+.569;
  skin.begin();
  skin.volume(h.x,h.y,h.z,haunch+.046*seat,.956-.143*seat-.256*low,.998-.082*seat,.207);
  skin.volume(h.x,h.y-.31*seat,h.z+.093,.909,.557+.024*seat,.826,.225);
  skin.volume(middle.x,middle.y+.086,middle.z,barrel+.077*seat,.87-.217*low,1.063,.296);
  skin.volume(c.x,c.y,c.z,barrel-.056*low,.808-.093*low-.145*stretch,.88-.081*seat,.223);
  skin.volume(neck.x,neck.y-.07,neck.z,.816+.046*seat,.759-.107*low,.772,.29);
  skin.volume(c.x,c.y+.133-.144*standing,c.z+.368+.106*standing,.757,.872-.247*low,.596,.168);
  if(seat>.002)skin.volume(c.x,c.y-.084,c.z+.517,.657*seat,.689*seat,.586*seat,.194*seat);
  for(const {root,elbow,paw,side,front,raised} of legs) {
    if(!front) {
      skin.volume(root.x,root.y+.084-.021*seat,root.z+.12,.452+.083*seat,.748-.107*seat,.549,.132);
      skin.volume(elbow.x,elbow.y+.161,elbow.z-.125,.34+seat*.074,.506,.474,.13);
    } else {
      skin.volume(root.x,root.y+.022,root.z-.073,.419,.554,.451,.143);
    }
    skin.limb(root,elbow,front?.377:.418,front?.333:.351,.104);
    const wrist=new Vector3().lerpVectors(paw,elbow,.241);
    wrist.z-=.09*(1-raised)+.107*raised;
    if(front) {
      wrist.x-=.056*side*seat*(1-raised);
      wrist.y+=.037*seat*(1-raised);
      wrist.z+=.006*seat*(1-raised);
    }
    skin.limb(elbow,wrist,front?.302:.279,front?.22+.036*seat*(1-raised):.183,.088);
    const m=front?1:1-.089*seat;
    skin.volume(paw.x,paw.y+.008,paw.z+.058,(.313-.003*raised)*m,.222+.031*raised,.388-.092*raised,.048);
    for(let i=-1;i<=1;i++) {
      skin.volume(paw.x+i*(.174-.032*raised)*m+.004*side,paw.y+.019+.163*raised,paw.z+(.294-.045*abs(i))*(1-.64*raised),
        .125*m,.193-(.019+.043*raised)*abs(i),.208+.011*raised,small?.057:.026);
    }
  }
  skin.finish();
}

export function paintFigure(skin:Skin,study:RigStudy) {
  const {fit,gray,white}=study;
  const patch='patch' in study?study.patch:undefined;
  const g=skin.geometry;
  const p=g.getAttribute('position').array,n=g.getAttribute('normal').array,c=g.getAttribute('color').array;
  const tuft=new BufferAttribute(new Float32Array(p.length),3).setUsage(DynamicDrawUsage);
  g.setAttribute('tuft',tuft);
  const v=new Vector3();
  return ({head,chest,hip,legs,seat,low,stretch}:BodyState)=>{
    for(let i=0;i<skin.vertexCount;i++){
      const j=i*3,x=p[j],y=p[j+1],z=p[j+2],nx=n[j],ny=n[j+1],nz=n[j+2];
      const dx=x-chest.x,dy=y-chest.y,dz=z-chest.z;
      let nearest=Infinity,owner=0;
      for(let k=0;k<4;k++) {
        const {paw:a,elbow:b}=legs[k],u=b.x-a.x,r=b.y-a.y,w=b.z-a.z;
        const l=max(0,min(1,((x-a.x)*u+(y-a.y)*r+(z-a.z)*w)/(.001+u*u+r*r+w*w)));
        const e=(x-a.x-l*u)**2+(y-a.y-l*r)**2+(z-a.z-l*w)**2;
        if(e<nearest){nearest=e;owner=k;}
      }
      const {paw,raised,side}=legs[owner],r=Math.sqrt(nearest);
      const ripple=.008*sin(16*x+7*z)+.009*sin(13*z-11*y)+.004*sin(31*x+29*z);
      const heel=hypot(x-paw.x,y-paw.y,z-paw.z);
      const cuffScale=owner<2?.793-(owner===0?.044:.01)*seat:.69-.181*seat;
      const hem=fit.stockings[owner]*cuffScale-.019*min(1,r/.41);
      const cuff=(y-paw.y+.16)*(1-raised)+(.811*heel+.031)*raised+
        .009*max(0,1-abs(x-paw.x)*4)-.162*(x-paw.x-.029)*seat*(owner===0?1:0);
      const mitten=1-ramp(.482,.556,r);
      const dorsum=hypot((x-paw.x)*1.04,y-paw.y);
      const back=1-(owner>=2?seat:0)*ramp(.212,.321,dorsum);
      const footMark=ramp(.157,.354,z-paw.z)*(1-ramp(.293,.407,y-paw.y));
      const sleeve=hem+(min(.422,hem+.049)-hem)*raised;
      const sock=mitten*back*max(1-ramp(sleeve-.042,sleeve+.062,cuff+ripple),footMark);
      const width=fit.torso[3]*1.049+.728*dy-.052*dx-.112*min(dy,0)**2+.12*seat;
      const bibBelow=.89*fit.torso[4]+dy-.493*abs(dx);
      const base=dz-.364+.119*dy+.067*(1-seat);
      const neck=min(width-abs(dx),bibBelow,base, .802+.072*seat-.317*stretch-dy-.396*max(0,ny));
      const bib=ramp(-.107,.13,neck+ripple)*(1-ramp(.18,.698,low)*.179);
      const snow=max(sock,bib);
      const palm=abs(x-paw.x-.005*side)-.087;
      const toe=(1-ramp(.001,.04,abs(palm)))*ramp(.262,.379,z-paw.z+raised*(y-paw.y))*
        (1-ramp(.49,.567,heel));
      const seam=(1-ramp(.002,.09,abs(dx)))*(1-ramp(.448,.793,y))*ramp(.41,1,z)*seat;
      const wristShade=(1-ramp(.001,.069,abs(y-paw.y-.196+.065*abs(x-paw.x))))*
        (1-raised)*ramp(.016,.312,z-paw.z);
      const sideLight=seat*ramp(.436,.729,abs(dx))*ramp(.791,1.125,z)*ramp(.44,.749,y);
      const seamX=abs(dx)-.518-.256*y-.039*(1-ramp(.02,.487,y));
      const outer=(1-ramp(.022,.167,abs(seamX)))*seat*ramp(.011,.403,z)*(1-ramp(.95,1.623,y));
      const between=seat*(1-ramp(.001,.139,abs(dx)))*ramp(.17,.457,y)*(1-ramp(.529,1.027,y));
      const crease=min(1.051,outer+.9*between);
      const floor=1-ramp(.011,.15,y);
      const occlusion=(owner>=2?1:0)*seat*ramp(.21,.421,r)*(1-ramp(-.09,.123,z-paw.z));
      const haunch=(owner>=2?1:0)*seat*(1-ramp(.281,.48,heel))*(1-ramp(.04,.339,abs(x-paw.x)));
      const fold=ramp(.112,.426,heel)*(1-ramp(.398,.638,heel))*ramp(.097,.346,z-paw.z);
      const sidewall=(1-ramp(.06,.174,abs(r-.266)))*ramp(.011,.297,abs(x-paw.x));
      const under=1-ramp(1.127,1.55,hypot((x-head.x)*.863,y-head.y,(z-head.z)*.854));
      const shade=min(.57,.242*floor+.047*toe+.269*seam+.33*crease+.154*under+.021*wristShade+
        .071*ramp(.19,.79,-nx*side)+.057*occlusion+.041*haunch+.061*fold*sidewall+.091*raised*ramp(.277,.499,heel));
      const dorsal=ny>.718 && y>1.32;
      const k=dorsal?4:nz<-.627?3:x<0?2:1;
      const flank=patch?patch(k,.5-.265*(z-(chest.z+hip.z)*.5),.5-.31*(y-chest.y),.141):gray;
      const fill=.179*seat*ramp(.766,1.157,abs(dx))*(1-ramp(.289,.751,z));
      for(let u=0;u<3;u++) {
        const base=(.475*gray[u]+.525*flank[u])*(1+fill);
        c[j+u]=(base*(1-snow)*(.899+.106*sideLight)+white[u]*snow*(.971+.033*sock))*(1-shade*(.97+.082*u))+.056*sideLight;
      }
      const limb=1-ramp(.25,.46,r);
      v.set(.763*x+.088*sin(18*z+13*y),-1.116+.16*cos(15*z+11*x),-1.127+.91*limb+.11*sin(6.3*x-13*y));
      const dot=nx*v.x+ny*v.y+nz*v.z;
      v.x-=nx*dot;v.y-=ny*dot;v.z-=nz*dot;
      const rate=ramp(.004,.054,y);
      const l=(.036-.025*limb+.015*bib)*rate/max(.403,v.length());
      const lift=(.019-.014*limb)*rate;
      tuft.setXYZ(i,v.x*l+nx*lift,v.y*l+ny*lift,v.z*l+nz*lift);
    }
    tuft.clearUpdateRanges();tuft.addUpdateRange(0,skin.vertexCount*3);tuft.needsUpdate=true;
  };
}
