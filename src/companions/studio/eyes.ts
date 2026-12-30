import { Float32BufferAttribute, Group, Mesh, Vector3 } from 'three';
import { ramp, surface } from '../../cat/surface';
import type { Profile } from './portrait';
import type { Finishes } from './head';
import { mix, tint, type Study, type RGB } from './colors';

const {cos,sin,PI,max,min,abs,hypot}=Math;

// Each lens carries the corresponding real iris, pupil and catchlight.
// Remapping gaze fades to zero at the eyelid. No white sclera is added.
export function makeEyes(head:Group,p:Profile,study:Study,finish:Finishes,low:boolean) {
  const {front}=study.fit;
  const dx=(front[2]-front[0])/p.gap, dy=(front[3]-front[1])/p.gap;
  const a=study.aspect[0];
  const shift=front[4]-.5*(front[0]+front[2])+dy*p.drop/a;
  let irisFrame=0;
  const eyes=[-1,1].map(side=>{
    const offset=side<0?0:2;
    const lensFactor=1+side*min(.18,max(-.18,-shift/dx*.91));
    function iris(u:number,v:number,lookX:number,lookY:number) {
      const r=hypot(u,v);
      const m=1-ramp(.32,.95,r);
      const x=(u-.185*m*lookX)*lensFactor*p.rx*(side<0?.978:1.007);
      const scale=side<0 ? (.842-.126*ramp(-.52,.77,u)*ramp(-.2,.36,-v)) : .938;
      const y=(v*scale+.155*m*lookY)*p.ry+(side<0?-.173:.187)*x;
      const sx=front[offset]+dx*(x+(side<0?.125:-.034)*y+(side<0?-.011:.004))+dy*y/a;
      const sy=front[offset+1]+dy*x-dx*(y+(side<0?.007:-.008))*a;
      let raw=study.sample[0](sx,sy);
      const extra=study.fit.irises;
      if(extra && (irisFrame===2||irisFrame===5)) {
        const k=side<0?0:4;
        const ref=irisFrame===2?extra.side:extra.portrait;
        const du=(u-.163*m*lookX)*.997,dv=-v-.105*m*lookY;
        raw=study.sample[irisFrame](ref[k]+ref[k+2]*du,ref[k+1]+ref[k+3]*(dv-.077*side*du));
      }
      const shade:RGB=[.057,.045,.049];
      const warmth=ramp(.06,.3,raw[1]);
      const light=tint([raw[0]+.025*warmth,raw[1]*.987,raw[2]*(1-.155*warmth)],1.016-.18*ramp(.21,.78,v));
      const limbus=mix(shade,[.112,.092,.076],ramp(.04,.73,-v));
      return mix(light,limbus,ramp(.898,.997,r));
    }
    const geo=surface(low?29:73,low?18:45,(s,t)=>{
      const u=sin((s-.5)*PI),v=cos((s-.5)*PI)*(1-2*t);
      const x=side*p.center+p.rx*u;
      const upper=ramp(-.112,.369,v);
      const corner=ramp(.135,.99,abs(u));
      const open=1-.113*upper*corner-.116*ramp(.292,.953,-u*side);
      const y=p.ry*v*open+.106*side*u*p.rx+.006*(.255-u*u)*upper;
      const point=new Vector3(x,y,p.depth(x,y)+.015+.05*max(0,1-u*u-v*v));
      return {point,tint:iris(u,v,0,0)};
    });
    const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');
    const color=geo.getAttribute('color');
    const rest=pos.clone(),lid=new Float32BufferAttribute(new Float32Array(pos.count*3),3);
    const original=color.clone();
    const aperture=new Float32Array(2*pos.count);
    for(let i=0;i<pos.count;i++) {
      const u=sin((uv.getX(i)-.5)*PI),v=cos((uv.getX(i)-.5)*PI)*(1-2*uv.getY(i));
      aperture[2*i]=u;aperture[2*i+1]=v;
      const x=pos.getX(i),y=-.025*(1-u*u)+.022*u*side+.009*v;
      lid.setXYZ(i,x,y,p.depth(x,y)+.021);
    }
    const mesh=new Mesh(geo,finish.glass);
    mesh.name=side<0?'iris-r':'iris-l';
    head.add(mesh);
    return {pos,rest,lid,color,original,aperture,iris};
  });
  let blink=0,gx=0,gy=0,left=0,right=0;
  return (close:number,lookX:number,lookY:number,reference=0,lids?:number[])=>{
    const a=lids?.[0]??0,b=lids?.[1]??0;
    const change=a!==left||b!==right||Math.max(abs(lookX-gx),abs(lookY-gy))>.015;
    const move=change || abs(blink-close)>=.001 || reference!==irisFrame;
    if(!move)return;
    left=a;right=b;gx=lookX;gy=lookY;irisFrame=reference;
    blink=close;
    const cover=ramp(.794,.994,close);
    for(const [index,{pos,rest,lid,color,original,aperture,iris}] of eyes.entries()) {
      const hood=(index?right:left)*(1-blink);
      for(let i=0;i<pos.count;i++) {
        const k=i*3;
        const u=aperture[2*i],v=aperture[2*i+1];
        // Clip the top of the cornea and resample the covered iris.
        // A lid moves down over the pupil. The pupil keeps its size.
        const mask=hood*(v+Math.sqrt(max(0,1-u*u)));
        const t=v*(1-blink)-.159*(1-u*u)*blink-mask;
        const edge=abs(v)/Math.sqrt(max(.001,1-u*u));
        const shade=1-(.488+.44*blink)*ramp(.875,1,edge);
        original.setXYZ(i,...tint(iris(u,t,gx,gy),shade));
        for(let j=k;j<k+3;j++) {
          pos.array[j]=rest.array[j]+(lid.array[j]-rest.array[j])*blink;
          if(j===k+1)pos.array[j]-=mask*p.ry*(1-.135*abs(u));
          if(j===k+2)pos.array[j]+=.039*(1-u*u)*blink+.036*mask*(v+t);
          color.array[j]=original.array[j]*(1-cover)+.064*cover;
        }
      }
      pos.needsUpdate=true;
      color.needsUpdate=true;
    }
  };
}
