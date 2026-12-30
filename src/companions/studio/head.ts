import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  TubeGeometry, Vector3, type Material,
} from 'three';
import { ramp, spline, surface } from '../../cat/surface';
import { mix, tint, type RGB, type Study } from './colors';
import { furnishings } from './earFurnishings';
import { facialWindow } from './wool';
import { sourceFace, sourceLens } from './camera';
import { createProfile, type Profile } from './portrait';

const {sin,cos,abs,max,min,exp,hypot,PI}=Math;
const bell=(u:number,v:number)=>exp(-(u*u+v*v));

export interface Finishes {
  fur:Material;
  face:Material;
  ear:Material;
  glass:Material;
  nose:Material;
}

// A lock is an object-space vector from the follicle to its tip. It follows
// the true surface normal, even along the rounded edge of the ear.
export function locks(geo:BufferGeometry,at:(p:Vector3,n:Vector3,i:number)=>Vector3) {
  const pos=geo.getAttribute('position'),normal=geo.getAttribute('normal');
  const attr=new Float32BufferAttribute(new Float32Array(pos.count*3),3);
  const p=new Vector3(),n=new Vector3();
  for(let i=0;i<pos.count;i++) {
    const v=at(p.fromBufferAttribute(pos,i),n.fromBufferAttribute(normal,i),i);
    attr.setXYZ(i,v.x,v.y,v.z);
  }
  geo.setAttribute('tuft',attr);
}

export function lay(n:Vector3,comb:Vector3,length:number,lift:number) {
  comb.addScaledVector(n,-n.dot(comb));
  return comb.multiplyScalar(length/max(.31,comb.length())).addScaledVector(n,lift);
}

function makeCranium(study:Study,p:Profile,low:boolean) {
  const {fit,gray,white,sample,aspect}=study;
  const portrait=sourceFace(p,fit.portrait,aspect[5],fit.captures?.[5]);
  const front=sourceFace(p,fit.front,aspect[0],fit.captures?.[0]);
  const above=fit.captures&&sourceLens(fit.captures[4],aspect[4]);
  const frontal=facialWindow(study,0),close=facialWindow(study,5);
  // The eyes are separate convex meshes. Their sockets remain filled by
  // nearby fur when the animal closes its eyes, including during a blink.
  const aperture=(x:number,y:number)=>hypot((x-p.center)/p.rx,(y-.115*(x-p.center))/p.ry);
  function color(pt:Vector3) {
    const {x,y,z}=pt;
    const u=abs(x),d=y+p.drop,eye=aperture(u,y);
    const jaw=bell(x/.232,(d+.412)/.137);
    const nape=study.patch(4,.5+x*.45,.5-z*.48,.28);
    let base=mix(nape,white,.603*jaw*ramp(.29,.706,z));
    if(above && y>.23 && z<.56) {
      const [a,b]=above.face(pt);
      const crown=sample[4](a,b);
      // Exclude both pinnae from the overhead texture, so they can swivel
      // freely without leaving a second, baked ear behind.
      const center=(1-ramp(.314,.586,u))*(1-ramp(.32,.56,z));
      const cover=ramp(.24,.537,y)*center*(1-ramp(.46,.595,crown[1]));
      base=mix(base,crown,.888*cover);
    }
    const face=ramp(.21,.69,z)*(1-ramp(.68,.945,u))*(1-ramp(.38,.684,y))*
      (1-ramp(.644,.831,-y));
    if(face>.00001) {
      const [ax,ay]=portrait.uv(pt),[bx,by]=front.uv(pt);
      const nearMouth=ramp(.23,.48,-y)*(1-ramp(.205,.43,u));
      const detail=ramp(.977,1.314,eye);
      const blend=(.41+.228*ramp(-.35,.44,x))*(1-ramp(.26,.58,-x))*(1-nearMouth*.709);
      const a=sample[5](ax-.014*x*nearMouth,ay-.0036*nearMouth);
      const b=sample[0](bx,by);
      let mapped=mix(tint(a,1.212),tint(b,1.039),blend);
      const spill=bell((eye-1.05)/.438,(y+.126)/.112);
      mapped=mix(mapped,tint(gray,1.031),.685*spill);
      const tip=1-ramp(.136,.214,hypot(.874*x,d*1.43));
      const marble=1-ramp(-.11,-.015,d);
      mapped=mix(mapped,tint(gray,.842),tip*(1-marble));
      const brow=bell((u-p.center)/.229,(y-.113)/.107);
      const shadow=.595*bell((eye-1.07)/.25,(y-.126)/.161)+.215*brow;
      const empty=tint(study.patch(4,.5+.454*x,.52+y*1.51,.387),1.094+.07*ramp(-.16,.13,y));
      mapped=mix(empty,mapped,detail);
      const highlight=.696*bell((u-.099+.209*(d+.156))/.079,(d+.154)/.177)*ramp(.047,.126,-d);
      const tufts=mix(mapped,white,highlight);
      const muzzle=mix(tufts,[.492,.326,.356],.744*bell(x/.047,(d+.238+.502*u)/.035));
      base=mix(base,tint(muzzle,1-shadow),face);
    }
    const fold=bell((u-.65)/.169,(y-.56)/.089)*ramp(-.5,.05,z)*(1-ramp(.228,.5,z));
    const edge=bell((u-.775)/.14,(y-.374)/.146)*ramp(-.347,.251,z);
    return tint(base,1-.38*fold-.122*edge);
  }
  const geo=surface(low?112:352,low?84:198,(s,t)=>{
    const point=p.skull(s,t);
    return {point,tint:color(point)};
  },true,true);
  if(!low) {
    const point=new Vector3(),pos=geo.getAttribute('position');
    const photoUV=new Float32BufferAttribute(new Float32Array(pos.count*4),4);
    const coverage=new Float32BufferAttribute(new Float32Array(pos.count),1);
    for(let i=0;i<pos.count;i++) {
      point.fromBufferAttribute(pos,i);
      const {x,y,z}=point;
      const [a,b]=front.uv(point),[u,v]=portrait.uv(point);
      photoUV.setXYZW(i,(a-frontal[0])/frontal[2],(b-frontal[1])/frontal[3],
        (u-close[0])/close[2],(v-close[1])/close[3]);
      const cheek=ramp(.265,.615,z)*(1-ramp(.744,.922,abs(x)))*
        (1-ramp(.427,.623,y))*(1-ramp(.477,.701,-y));
      const safe=ramp(1.12,1.486,aperture(abs(x),y))*ramp(.12,.236,hypot(.853*x,y+p.drop));
      coverage.setX(i,cheek*safe);
    }
    geo.setAttribute('photoUV',photoUV);
    geo.setAttribute('coverage',coverage);
  }
  locks(geo,({x,y,z},n)=>{
    const a=abs(x), front=ramp(-.2,.6,z);
    const cheek=(1-ramp(-.38,-.06,y))*.5+.5;
    const chin=1-ramp(-.85,-.65,y);
    const eye=ramp(.84,1.21,aperture(a,y));
    const nose=ramp(.092,.288,hypot(.82*x,y+p.drop));
    const lip=ramp(.002,.073,hypot(.29*x,y+p.drop+.224+.62*a));
    const factor=1-front*(1-min(.31+.69*eye,nose,lip));
    const ray=new Vector3(x*(.72+.88*front),-1+front*(1.89+3.1*y-1.31*ramp(.115,.43,a)),-.72);
    ray.y+=.56*front*bell((a-.455)/.24,(y-.243)/.12);
    return lay(n,ray,(.018+.017*cheek+.014*chin)*factor,(.009+.007*cheek+.011*chin)*factor);
  });
  return geo;
}

function pinna(side:number,study:Study,low:boolean) {
  const {gray,fit}=study;
  const offset=side<0?0:8;
  const e=fit.ears.slice(offset,offset+8);
  const index=side<0?4:6;
  const h=fit.skull[index+1], tx=fit.skull[index];
  // Closed horizontal sections. The forward shell is hollow, with a thick
  // inner rim, a thin lateral rim and an outward facing concha at the base.
  const rows=[
    [.214,.611,.142,.084,.076,.10],
    [.316,.611,.197,.081,.15,.211],
    [.42,.629,.222,.068,.224,.29],
    [.531,.639,.248,.053,.233,.274],
    [.65,.667,.241,.045,.215,.234],
    [.765,.695,.223,.023,.19,.217],
    [.88,.742,.198,-.021,.165,.17],
    [.977,.781,.165,-.059,.131,.127],
    [1.055,.814,.125,-.079,.097,.091],
    [1.106,.843,.092,-.092,.069,.045],
    [1.137,.865,.057,-.101,.042,.012],
    [1.153,.879,0,-.105,0,0],
  ];
  const pivot=new Vector3(side*.69,.398,-.03);
  const geo=surface(low?48:104,low?29:64,(s,t)=>{
    const [v,m,w,depth,r,bowl]=spline(rows,(rows.length-1)*(1-t));
    const peak=ramp(.415,1.153,v);
    const y=v+(h-1.153)*peak;
    const a=2*PI*s, q=sin(a)*side, face=cos(a);
    const x=(m+w*q+(tx-.879)*peak)*side;
    const opening=max(0,face);
    const mount=.138*bell((v-.586)/.298,0);
    const z=depth+mount+face*r-bowl*opening**2.71-q*w*(.557+.14*ramp(.84,1.15,v))+.063*bell((q+.703)/.208,(v-.648)/.302)*opening;
    const rim=bell((abs(q)-.892)/.163,(v-.841)/.405)*ramp(0,.27,face);
    const pit=ramp(.416,.719,face);
    const rise=ramp(.43,1.23,v);
    const u=q*.44+.5;
    const along=(lo:number,hi:number)=>lo+(hi-lo)*rise;
    const sx=along(e[0],e[2])*(1-u)+along(e[6],e[4])*u;
    const sy=along(e[1],e[3])*(1-u)+along(e[7],e[5])*u;
    const dark=tint(gray,.83-.18*peak);
    const lining=mix(study.sample[0](sx,sy),[.218,.156,.145],.188);
    const coat=mix(gray,dark,ramp(.3,.79,v));
    const color=mix(tint(coat,.854+.38*rim),tint(lining,.759),pit);
    const shade=pit*(.48*bell((q+.308)/.692,(v-.777)/.346)+.399*(1-ramp(.49,.751,y)));
    return {point:new Vector3(x,y,z).sub(pivot),tint:tint(color,1-shade)};
  },true,true);
  const uv=geo.getAttribute('uv');
  locks(geo,(point,n,i)=>{
    const s=uv.getX(i),t=1-uv.getY(i);
    const lining=ramp(.15,.85,cos(s*2*PI));
    const stream=bell((t-.425)/.18,(sin(s*2*PI)*side-.4)/.49)*lining;
    const ray=new Vector3(side*(.43-1.43*lining),.94-1.02*lining,.4+lining*.71);
    return lay(n,ray,.031+.101*stream,.016+.062*stream);
  });
  return {geo,pivot};
}

export function tube(parent:Group,points:Vector3[],radius:number,material:MeshBasicMaterial,whisker:boolean) {
  const curve=new CatmullRomCurve3(points);
  const n=whisker?23:14;
  const geo=new TubeGeometry(curve,n,radius,6,false);
  const pos=geo.getAttribute('position');
  const v=new Vector3();
  for(let j=0;j<=n;j++) {
    const t=j/n, center=curve.getPointAt(t);
    const w=whisker ? (1-t)**.63 *(.37+.63*ramp(0,.19,t)) : 1-.94*ramp(.4,1,t);
    for(let k=7*j;k<7*j+7;k++){
      v.fromBufferAttribute(pos,k).sub(center).multiplyScalar(w).add(center);
      pos.setXYZ(k,v.x,v.y,v.z);
    }
  }
  const line=new Mesh(geo,material);
  line.name=whisker?'whisker':'lip';
  line.renderOrder=5;
  parent.add(line);
}

function muzzle(parent:Group,p:Profile,study:Study,finish:Finishes,low:boolean) {
  const rose=new MeshBasicMaterial({color:0x452e37,transparent:true,opacity:.471,depthWrite:false});
  const hair=new MeshBasicMaterial({color:0xfffcf3,transparent:true,opacity:.63,depthWrite:false});
  const d=-p.drop;
  const at=(x:number,y:number)=>new Vector3(x,y,p.depth(x,y)+.006);
  tube(parent,[at(0,d-.08),at(0,d-.16),at(0,d-.238),at(0,d-.254)],.0042,rose,false);
  const strands=[
    [.235,.166, .504,.19, .987,.18,1.331,.039],
    [.249,.191, .559,.21, 1.071,.306,1.472,.298],
    [.21,.214, .491,.267,.98,.423,1.425,.594],
    [.171,.222,.51,.289,.904,.504,1.206,.761],
    [.156,.25,.388,.33,.673,.552,.896,.855],
    [.199,.203,.451,.238,.909,.344,1.229,.445],
    [.212,.229,.521,.363,.91,.712,1.027,.897],
    [.172,.253,.396,.44,.523,.672,.659,.88],
    [.201,.165,.404,.175,.764,.111,1.01,.041],
    [.214,.235,.58,.317,.882,.531,1.123,.623],
    [.151,.213,.404,.293,.619,.475,.912,.676],
    [.165,.174,.441,.282,.868,.324,1.331,.368],
  ];
  for(const side of [-1,1]) {
    tube(parent,[0,.023,.063,.099,.144].map(x=>at(x*side,d-.249-.52*x-.006*ramp(.02,.105,x))),.00276,rose,false);
    const subset=low?strands.slice(1,5):strands;
    subset.forEach(([u,v,a,b,c,f,g,h],i)=>{
      const root=at(u*side,d-v);
      const dz=.064*sin(i*4.31+side);
      const dv=.061*sin(i*4.51+.75*side);
      tube(parent,[root,new Vector3(a*side,d-b,root.z+.062),
        new Vector3(c*side,d-f+dv,root.z+.084+dz),
        new Vector3(g*side,d-h+dv*2,root.z-.087+dz*3)],low?.0041:.00202+(i%4)*.00026,hair,true);
    });
    if(!low)for(let i=0;i<3;i++) {
      const a=at((.347+.078*i)*side,.22+.046*i);
      tube(parent,[a,a.clone().add(new Vector3((.01+.024*i)*side,.135,.022)),
        a.clone().add(new Vector3((.105*i-.052)*side,.275+.086*i,-.083))],.00119,hair,true);
    }
  }
  const rings=[
    [.102,0,0],[.092,.041,.021],[.077,.082,.041],[.058,.103,.054],
    [.034,.119,.063],[.014,.145,.055],[.003,.155,.041],[-.008,.143,.034],
    [-.019,.117,.041],[-.04,.09,.044],[-.071,.066,.027],
    [-.084,.053,.02],[-.106,.03,.011],[-.123,.011,.005],[-.125,0,0],
  ];
  const camera=sourceFace(p,study.fit.front,study.aspect[0],study.fit.captures?.[0]);
  const geo=surface(72,37,(s,t)=>{
    const [v,w,r]=spline(rings,t*(rings.length-1)), a=s*2*PI,x=w*sin(a),c=cos(a);
    const y=v+d+.021*ramp(.068,.147,abs(x))+.009*bell((abs(x)-.054)/.042,(v-.061)/.045);
    const pit=bell((abs(x)-.104)/.044,(v-.011+.172*(abs(x)-.106)-3.47*(abs(x)-.109)**2)/.019);
    const seam=bell(x/.009,(v+.011)/.044);
    const z=p.depth(x,y)+r*(c-.155)+.007-.033*pit-.004*seam+.012*ramp(.082,.166,abs(x));
    const point=new Vector3(x,y,z);
    const [u,b]=camera.uv(point);
    const color=study.sample[0](u,b);
    const dark:RGB=[.032,.033,.05];
    const ink=mix(dark,color,.193+.481*bell(x/.079,(v-.042)/.055));
    const gleam=.043*bell((x-.036)/.027,(v-.059)/.022);
    return {point,tint:tint([ink[0]+gleam,ink[1]+gleam,ink[2]+gleam],1-.934*pit-.246*seam)};
  },true,true);
  const nose=new Mesh(geo,finish.nose);
  nose.name='nose';
  parent.add(nose);
}

export function createPortrait(study:Study,finish:Finishes,low:boolean) {
  const p=createProfile(study.fit.skull);
  const head=new Group();
  head.name='head';
  const face=new Mesh(makeCranium(study,p,low),finish.face);
  face.name='cheeks';
  head.add(face);
  const ears=[-1,1].map(side=>{
    const {geo,pivot}=pinna(side,study,low);
    const ear=new Mesh(geo,finish.fur);
    ear.position.copy(pivot);
    ear.add(furnishings(geo,side,low));
    ear.name=side<0?'pinna-r':'pinna-l';
    head.add(ear);
    return ear;
  });
  muzzle(head,p,study,finish,low);
  return {head,ears,p};
}
