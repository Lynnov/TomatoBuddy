import { Group, Mesh, MeshBasicMaterial, Vector3, type Vector4 } from 'three';
import { ramp, spline, surface } from '../../cat/surface';
import { mix, tint, type RGB, type RigStudy } from './colors';
import { figurineEar } from './figurineEar';
import { type Finishes, lay, locks, tube } from './head';
import { toyEyes, type ToyFace } from './figurineEyes';

const {abs,sqrt,exp,sin,cos,PI,max,min,hypot}=Math;
const bell=(x:number,y:number)=>exp(-x*x-y*y);
const tau=2*PI;

// Sections in units of half a cheek width. The eye line is the origin.
// [height, radius, front depth, back depth]. The small jaw swings back
// under the cheeks. It joins the bib well behind the tip of the nose.
const rings=[
  [.73,0,-.05,.05],[.724,.173,.096,.228],[.708,.326,.23,.351],
  [.655,.471,.399,.509],[.589,.604,.535,.598],[.486,.726,.617,.694],
  [.388,.798,.677,.739],[.286,.842,.712,.778],[.213,.881,.73,.814],
  [.146,.921,.726,.835],[.072,.954,.709,.848],[0,.972,.693,.848],
  [-.096,.981,.723,.833],[-.188,.985,.764,.799],[-.282,.97,.786,.742],
  [-.361,.943,.792,.676],[-.443,.889,.794,.586],[-.502,.818,.79,.497],
  [-.566,.718,.763,.394],[-.618,.583,.734,.249],[-.656,.447,.652,.086],
  [-.695,.288,.55,-.094],[-.707,.145,.455,-.206],[-.713,0,.32,-.32],
];

function profile(study:RigStudy):ToyFace {
  const center=.393+.224*(study.fit.skull[0]-.82);
  const rx=.211,ry=.204;
  function front(x:number,y:number,a:number,b:number,c:number) {
    const z=(a-b)*.5+(a+b)*.5*c;
    if(c<.014)return z;
    const u=abs(x);
    const eye=hypot((u-center)/rx,(y-.041*(u-center))/ry);
    const orb=.628-.419*(u-center)-.047*y;
    const socket=(orb-z-.023*max(0,1-eye*eye))*(1-ramp(.94,1.379,eye));
    const brow=.012*bell((eye-1.192)/.25,(y-.209)/.166);
    const pad=.115*bell((u-.1)/.111,(y+.251+.139*u)/.108);
    const nose=.095*bell(x/.138,(y+.133)/.136);
    const split=.015*bell(x/.017,(y+.257)/.067);
    const lip=.012*bell(x/.137,(y+.32+.46*u)/.025);
    const chin=.039*bell(x/.233,(y+.434)/.075);
    return z+ramp(.014,.41,c)*(socket+brow+pad+nose-split-lip+chin);
  }
  function point(s:number,t:number) {
    const [y,w,a,b]=spline(rings,t*(rings.length-1));
    const x=w*sin(tau*s);
    const z=front(x,y,a,b,cos(tau*s));
    // Lateral pads soften the joins as the outer ear pivots over the crown.
    const brow=.036*bell((abs(x)-.465)/.231,(z+.033)/.285)*ramp(.35,.62,y);
    return new Vector3(x,y+brow,z);
  }
  function depth(x:number,y:number) {
    let lo=0,hi=rings.length-1;
    for(let j=0;j<14;j++) {
      const m=(lo+hi)/2;
      if(spline(rings,m)[0]>y)lo=m;else hi=m;
    }
    const [,w,a,b]=spline(rings,(lo+hi)*.5);
    return front(x,y,a,b,sqrt(max(0,1-(x/max(.001,w))**2)));
  }
  return {center,rx,ry,point,depth};
}

function cheeks(study:RigStudy,f:ToyFace,small:boolean) {
  const {gray,white}=study;
  const aperture=(x:number,y:number)=>hypot((abs(x)-f.center)/f.rx,(y-.065*(abs(x)-f.center))/f.ry);
  const geo=surface(small?126:308,small?78:193,(s,t)=>{
    const p=f.point(s,t);
    const {x,y,z}=p,u=abs(x);
    const front=ramp(.081,.494,z);
    const nose=bell(x/.179,(y+.125)/.105);
    const cheeks=bell((u-.575)/.355,(y+.248)/.222);
    const pad=hypot((u-.1+.23*(y+.263))/.113,(y+.262+.19*(u-.103))/.112);
    const whiskers=(1-ramp(.65,1.21,pad))*(.731+.269*ramp(.001,.012,u));
    const chin=(1-ramp(-.06,.202,u-.06+.846*(y+.351)))*ramp(.28,.36,-y);
    const collar=ramp(.482,.666,-y+.081*x)*(1-ramp(.225,.781,u));
    const bib=max(chin,whiskers,collar);
    const brow=bell((u-f.center)/.263,(y-.211)/.111);
    const shadow=.047*brow+.125*nose;
    const line=.139*bell(x/.014,(y+.251)/.053)+.107*bell(x/.085,(y+.32+.35*u)/.026);
    const corner=bell((u-.609)/.147,(y-.477)/.167)*ramp(.063,.391,z);
    const tuft='patch' in study?study.patch(4,.5+x*.43,.5-z*.43,.061):gray;
    const silver=tint(mix(gray,tuft,.5),.945+.049*cheeks+.123*y-.058*bell(x/.317,(y-.261)/.221)*front+.061*brow*front+.103*front*bell(x/.154,(y+.061)/.168)+.196*ramp(.374,.618,-y));
    const throat=ramp(.495,.672,-y+.146*x)*ramp(-.157,.186,z)*(1-ramp(.33,.85,u));
    const muzzle=mix(silver,tint(white,.912+.049*whiskers),max(throat,bib*front));
    const mouth=mix(muzzle,[.62,.392,.329],.622*bell(x/.05,(y+.326+.392*u)/.021)*front);
    const jaw=ramp(.444,.668,-y+.102*x);
    const contact=.165*ramp(.562,.686,-y)*(1-ramp(.49,.86,u));
    const occlusion=min(.864,front*(shadow+line)+.085*corner+contact-.076*jaw);
    return {point:p,tint:tint(mouth,1-occlusion)};
  },true,true);
  locks(geo,({x,y,z},n)=>{
    const u=abs(x),r=aperture(x,y),front=ramp(.21,.64,z);
    const pad=bell((u-.12)/.158,(y+.264)/.144);
    const nose=ramp(.048,.121,hypot(x,(y+.16)*1.09));
    const mouth=ramp(.005,.058,hypot(x*.407,y+.304+.353*u));
    const size=1-front*(1-min(.39+.61*ramp(.922,1.26,r),nose,mouth));
    const ray=new Vector3(1.8*x,-1+front*(1.93+2.87*y-1.427*ramp(.063,.29,u)),-.561);
    ray.y+=.417*bell((u-.388)/.338,(y-.262)/.136);
    ray.x+=.97*pad*Math.sign(x);ray.y-=.497*pad;
    ray.x+=Math.sign(x)*.11*front*sin(y*15);
    ray.y+=.14*sin(x*12+z*5);
    return lay(n,ray,(.031+.02*pad+.022*ramp(.467,.677,-y))*size,(.022+.01*pad+.015*ramp(.487,.645,-y))*size);
  });
  return geo;
}

function details(head:Group,f:ToyFace,finish:Finishes,small:boolean) {
  const lip=new MeshBasicMaterial({color:0x603f34,transparent:true,opacity:.51,depthWrite:false});
  const silk=new MeshBasicMaterial({color:0xfff8ee,transparent:true,opacity:.706,depthWrite:false});
  const at=(x:number,y:number)=>new Vector3(x,y,f.depth(x,y)+.006);
  tube(head,[at(0,-.215),at(0,-.246),at(0,-.293),at(0,-.314)],.0031,lip,false);
  const hairs=[
    [.221,.211,.431,.211,.816,.213,1.235,.187],
    [.23,.242,.469,.251,.828,.271,1.182,.309],
    [.215,.275,.417,.291,.814,.333,1.075,.503],
    [.201,.287,.378,.332,.703,.412,.895,.683],
  ];
  for(const side of [-1,1]) {
    tube(head,[0,.021,.038,.054,.069].map(x=>at(x*side,-.321-.397*x+.016*ramp(.023,.074,x))),.00291,lip,false);
    const count=small?3:hairs.length;
    for(let i=0;i<count;i++) {
      const [u,v,a,b,c,d,e,g]=hairs[i];
      const root=at(u*side,-v),drift=.01*sin(i*4.54+side);
      const droop=side<0?[.142,.215,.278,.248][i]:0;
      tube(head,[root,new Vector3(a*side,-b+.004-droop*.257,root.z+.093),new Vector3(c*side,-d+drift-droop*.766+(side<0?.018:-.038),root.z+.078),
        new Vector3(e*side,-g+drift-droop-(side<0?0:.036),root.z-.049)],small?.00359:.00245+.00029*(i%3),silk,true);
    }
    if(!small) {
      const a=at(.235*side,.393);
      tube(head,[a,new Vector3(.306*side,.581,a.z+.02),new Vector3(.427*side,.751,a.z-.059),
        new Vector3(.591*side,.897,a.z-.143)],.00196,silk,true);
      const b=at(.266*side,.426);
      tube(head,[b,new Vector3(.341*side,.567,b.z+.034),new Vector3(.497*side,.684,b.z-.075)],.00182,silk,true);
    }
  }
  const rings=[
    [-.084,0,.002],[-.089,.046,.019],[-.1,.081,.031],[-.119,.098,.04],
    [-.137,.103,.047],[-.16,.097,.044],[-.164,.081,.033],[-.175,.056,.023],
    [-.197,.04,.016],[-.221,.019,.016],[-.231,.01,.009],[-.234,0,0],
  ];
  const leather=surface(69,38,(s,t)=>{
    const [y,w,r]=spline(rings,t*(rings.length-1)),x=w*sin(s*tau),c=cos(s*tau);
    const pit=bell((abs(x)-.058)/.023,(y+.154+.272*(abs(x)-.058))/.017)*max(0,c);
    const cleft=bell(x/.006,(y+.189)/.061);
    const z=f.depth(x,y)+r*(c-.063)-.036*pit-.005*cleft+.006;
    const upper=bell(x/.078,(y+.113)/.028);
    const color:RGB=[.211,.175,.161];
    return {point:new Vector3(x,y,z),tint:tint(color,1+.637*upper-1.42*pit-.31*cleft)};
  },true,true);
  const nose=new Mesh(leather,finish.nose);
  nose.name='nose';head.add(nose);
}

// One closed, vertex-painted fish with a forked tail. Parenting it to the
// muzzle keeps the reward in the same place during a head turn on both paths.
function reward(head:Group,finish:Finishes,depth:ToyFace['depth']) {
  const shape=[[-.314,0,0],[-.322,.081,.024],[-.29,.127,.033],[-.25,.114,.041],
    [-.183,.048,.046],[-.116,.087,.061],[.018,.127,.079],[.171,.12,.073],
    [.271,.082,.049],[.316,.038,.021],[.327,0,0]];
  const geo=surface(40,80,(s,t)=>{
    const [u,h,r]=spline(shape,t*(shape.length-1)),a=sin(s*tau);
    const x=u-.065*a*a*(1-ramp(0,.33,t)),y=h*a,z=r*cos(s*tau);
    const eye=1-ramp(.014,.025,hypot(x-.205,y-.015));
    const belly=ramp(.017,.102,-y);
    const base:RGB=x<-.18?[1,.408,.213]:[1.1,.59+.26*belly,.296+.22*belly];
    return {point:new Vector3(x,y,z),tint:mix(base,[.18,.128,.137],eye)};
  },true,true);
  const fish=new Mesh(geo,finish.nose);
  fish.name='fish';
  fish.visible=false;
  fish.position.set(0,-.411,depth(0,-.331)+.067);
  head.add(fish);
  return fish;
}

export function makeFigureHead(study:RigStudy,finish:Finishes,small:boolean,socket:Vector4) {
  const f=profile(study);
  socket.set(f.center,f.rx,f.ry,0);
  const head=new Group();
  head.name='head';
  head.scale.setScalar(1.464);
  const face=new Mesh(cheeks(study,f,small),finish.face);
  face.name='cheeks';
  head.add(face);
  const ears=[-1,1].map(side=>{
    const {geo,pivot,furnishings}=figurineEar(side,study,small);
    const shell=new Mesh(geo,finish.ear);
    shell.position.copy(pivot);
    shell.name=side<0?'pinna-r':'pinna-l';
    shell.add(furnishings);
    head.add(shell);
    return shell;
  });
  details(head,f,finish,small);
  const express=toyEyes(head,f,finish.glass,small);
  return {head,ears,express,fish:'sample' in study?null:reward(head,finish,f.depth)};
}
