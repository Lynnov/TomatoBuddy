import { Group, Mesh, MeshBasicMaterial, ShaderMaterial, Vector3 } from 'three';
import type { createCoat } from './coat';
import type { Pose } from './actions';
import type { createSculpt } from './sculpt';
import { createEyes } from './eyes';
import { stroke } from './head';
import { local, ramp, spline, surface } from './surface';

const {abs,sin,cos,sqrt,PI,max,exp,hypot}=Math;
const bell=(x:number,y:number)=>exp(-x*x-y*y);
const angle=2*PI;

// Sections of the bundled puppy, measured on the centre line of the
// front and side views. Positive depth faces the viewer. The muzzle,
// spectacles, corneas and eyelid edges all refer to this same surface.
const profile=[
  [16,0,0,0],[18,33,26,32],[25,62,48,67],[38,89,76,93],
  [58,116,101,121],[82,137,116,142],[111,151,128,154],
  [148,160,135,163],[182,165,139,165],[212,170,143,159],
  [236,169,145,151],[256,161,143,139],[275,146,137,122],
  [291,123,126,101],[303,94,112,78],[312,61,88,48],
  [317,33,57,17],[319,0,22,-22],
];
function relief(u:number,v:number,z:number) {
  const x=abs(u);
  const r=hypot((x-79)/35,(v-179)/33.5);
  const socket=(121-.435*(x-79)+.079*(v-179)-z-4*max(0,1-r*r))*(1-ramp(.964,1.58,r));
  const pads=23.2*bell((x-23.6)/31.6,(v-237.1)/22.9);
  const nose=17.6*bell(x/28,(v-214)/25);
  const cleft=2.14*bell(u/2.4,(v-233)/9);
  const mouth=1.93*bell((v-244-.451*x+.0118*x*x)/4.3,x/44);
  return socket+pads+nose-cleft-mouth;
}
function frontAt(u:number,v:number) {
  let lo=0,hi=profile.length-1;
  for(let i=0;i<14;i++) {
    const mid=(lo+hi)*.5;
    if(spline(profile,mid)[0]<v)lo=mid;else hi=mid;
  }
  const [,w,d,b]=spline(profile,.5*(lo+hi));
  const c=sqrt(max(0,1-(u/w)**2)),z=.5*(d-b+(d+b)*c);
  return z+relief(u,v,z)*ramp(.114,.53,c);
}

function cranium(small:boolean) {
  return surface(small?108:244,small?68:162,(s,t)=>{
    const [v,w,d,b]=spline(profile,t*(profile.length-1));
    const u=w*sin(s*angle),c=cos(s*angle),x=abs(u);
    const fore=ramp(.114,.53,c);
    const z=.5*(d-b+(d+b)*c);
    const fur=sin(u*.111+v*.039)+.73*sin(z*.239+u*.063);
    const cheeks=hypot((x-95)/87,(v-162)/76);
    const ribbon=18+64*(1-ramp(49,149,v))+max(0,v-171)*.354;
    const blaze=ramp(-9,10,x-ribbon+fur*1.26);
    const round=1-ramp(.896,1.111,cheeks+.012*fur);
    const side=1-ramp(-46,81,z);
    const saddle=(1-ramp(187,277,v+z*.343))*side;
    const biscuit=max(blaze*max(round,1-ramp(114,166,v))*fore,saddle);
    const edge=bell((x-78)/52,(v-163)/49)*fore;
    const seam=.157*bell((v-244-.451*x+.0118*x*x)/4.1,x/44)+.147*bell(x/4,(v-235)/10);
    const underEar=bell((x-152)/21,(z-22)/99);
    const underLip=.142*bell((x-25)/29,(v-251)/9);
    const shade=1-.358*underEar-.105*edge-.168*ramp(263,326,v)
      -fore*(.312*bell(u/27,(v-216)/13)+seam+underLip);
    const ginger=.886-.123*edge-.047*side;
    return {point:local(u,v,z+relief(u,v,z)*fore),tint:[
      shade*(.996+(ginger-.996)*biscuit),
      shade*(.937+(.641-.937-.102*edge-.009*side)*biscuit),
      shade*(.871+(.428-.871-.083*edge+.034*side)*biscuit),
    ]};
  },true,true);
}

// A pendant ear widens well below the hinge. The inner edge curls
// slightly forwards, separating a thin velvet lining from the outer fur.
const leaf=[
  [53,126,0,0,8],[55,128,14,13,8],[61,131,23,23,9],
  [73,140,32,35,12],[94,154,36,46,16],[119,169,37,56,19],[147,181,38,67,23],
  [185,194,42,79,32],[218,202,44,81,36],[248,211,41,78,33],
  [268,216,36,65,27],[283,218,26,47,22],[289,217,14,25,18],[291,216,0,0,16],
];
function drop(side:number,small:boolean) {
  const pivot=local(side*113,83,12);
  const geometry=surface(small?38:84,small?33:75,(s,t)=>{
    const [v,mid,w,d,z]=spline(leaf,t*(leaf.length-1));
    const l=sin(s*angle),forward=cos(s*angle),inward=-side*l;
    const rim=ramp(.736,.984,inward+.168*forward)*ramp(.089,.289,t)*(1-ramp(.826,.992,t));
    const bend=6.7*rim+.117*w*forward;
    const point=local(mid*side+w*l,v,z+d*forward+bend).sub(pivot);
    const root=.162*(1-ramp(.011,.23,t));
    const edge=1-.16*rim-.139*t+(.138+.107*side*l)*forward-root
      +.123*bell((t-.31)/.267,(side*l-.69)/.421)+.038*sin(7*forward+3*t);
    const tint=[.322*edge+.286*rim,.226*edge+.123*rim,.187*edge+.108*rim];
    return {point,tint};
  },true,true);
  return {geometry,pivot};
}
function muzzle(head:Group) {
  const lips=new MeshBasicMaterial({color:0x532f23,transparent:true,opacity:.862});
  const at=(u:number,v:number)=>local(u,v,frontAt(u,v)+1.2);
  stroke(head,[at(0,228),at(0,236),at(0,244)],1.08,lips);
  for(const side of [-1,1]) {
    stroke(head,[0,6,15,26,35,43,51].map(x=>at(x*side,244+.451*x-.0118*x*x)),1.11,lips);
  }
  const sections=[
    [197,0,0],[199,14,6],[205,23,11],[212,24,12],
    [219,19,11],[227,11,7],[232,5,4],[233,0,0],
  ];
  const nose=surface(64,34,(s,t)=>{
    const [v,r,d]=spline(sections,t*(sections.length-1));
    const u=r*sin(angle*s),c=cos(angle*s);
    const pit=bell((abs(u)-14)/4.6,(v-215+.23*(abs(u)-14))/3)*max(0,c);
    const light=1.01+.256*bell(u/16,(v-203)/7)-.871*pit-.102*bell(u/1.76,(v-226)/9);
    return {point:local(u,v,frontAt(u,v)+1.1+d*c-3.1*pit),tint:[.283*light,.184*light,.169*light]};
  },true,true);
  const leather=new Mesh(nose,new ShaderMaterial({
    vertexColors:true,
    vertexShader:`varying vec3 n,leather;
      void main() {
        n=normalMatrix*normal;leather=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 n,leather;
      void main() {
        vec3 N=normalize(n);
        float beam=dot(N,normalize(vec3(-.37,.57,.76)));
        float shine=pow(max(0.,beam),19.);
        gl_FragColor=vec4(leather*(.77+.34*beam)+vec3(.224,.196,.183)*shine,1.);
      }`,
  }));
  leather.name='nose';head.add(leather);

  // The upper edge tucks behind the lip. The lower end rolls forward
  // and darkens in the centre crease as the pup pants.
  const shape=[[-3,0,0],[-.2,10,3.8],[5,13.7,5.2],[16,14.2,4.7],
    [23,12.3,4.1],[28,7.6,2.9],[30,0,0]];
  const lip=local(0,245,frontAt(0,245)+1.8);
  const tongue=new Mesh(surface(38,26,(s,t)=>{
    const [v,w,d]=spline(shape,t*(shape.length-1));
    const u=w*sin(angle*s),c=cos(angle*s);
    const crease=bell(u/1.67,(v-8)/12)*max(0,c);
    const light=.526+.511*ramp(-1,19,v)-.193*crease;
    const z=frontAt(u,245+v)+2.3+d*c-1.47*crease+5.3*ramp(5,27,v);
    return {point:local(u,245+v,z).sub(lip),tint:[.969*light,.447*light,.458*light]};
  },true,true),leather.material);
  tongue.name='tongue';
  tongue.position.copy(lip);
  tongue.visible=false;
  head.add(tongue);
  let pant=0;
  return (active:boolean,t:number,blend:number)=>{
    pant+=(Number(active)-pant)*blend;
    tongue.visible=pant>.09;
    tongue.scale.set(.73+.27*pant,pant*(.937+.113*sin(9.2*t)),pant);
    tongue.rotation.z=.052*sin(t*4.05);
  };
}
export function puppyHead(coat:ReturnType<typeof createCoat>,small:boolean) {
  const head=new Group();
  head.name='head';
  head.scale.setScalar(1.11);
  const face=new Mesh(cranium(small),coat.face);
  face.name='cheeks';head.add(face);
  const ears=[-1,1].map(side=>{
    const {geometry,pivot}=drop(side,small);
    const ear=new Mesh(geometry,coat.ear);
    ear.name=side<0?'drop-left':'drop-right';
    ear.position.copy(pivot);
    head.add(ear);
    return {ear,side};
  });
  const eyes=createEyes(head,frontAt,coat.face,small,'pudding');
  const pant=muzzle(head);
  function expression(t:number,close:boolean,x:number,y:number,pose:Pose,blend:number) {
    const happy=pose==='pet'||pose==='fish';
    const running=pose==='run';
    pant(happy||running,t,blend);
    eyes(t,close,x*.851,y);
    for(const {ear,side} of ears) {
      const phase=side*.48;
      const swing=sin(3.86*t+phase);
      const flap=running?.116*sin(t*17.77+phase):happy?.081*sin(t*9.2+phase):0;
      const bounce=close?.029:.015;
      const lift=.017+bounce*sin(5.53*t+phase)+flap+(running?.066:0);
      ear.rotation.x+=(-.022+.042*swing-.046*y+.71*flap-ear.rotation.x)*blend;
      ear.rotation.y+=(-side*(.052+.062*x)-ear.rotation.y)*blend;
      ear.rotation.z+=(side*lift-.373*head.rotation.z-ear.rotation.z)*blend;
    }
  }
  return {head,expression};
}

// Paint the fur after the four articulated volumes have been fused. Both
// renderers use the same vertex colours, including during a raised paw.
export function puppyCoat(skin:ReturnType<typeof createSculpt>,spine:Vector3,left:Vector3,right:Vector3,seat:number) {
  const p=skin.geometry.getAttribute('position'),c=skin.geometry.getAttribute('color');
  for(let i=0;i<skin.vertexCount;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const paw=x<0?left:right;
    const sleeve=1-ramp(.177,.408,hypot(x-paw.x,z-paw.z));
    const foot=(1-ramp(.236,.472,y-.036*z))*max(1-seat,ramp(-.618,.14,z));
    const line=z-spine.z-.304+.154*(y-spine.y)-.282*abs(x)+.026*sin(y*9+z*4);
    const coat=(1-ramp(-.136,.156,line))*(1-foot)*(1-sleeve*ramp(-.26,.192,z-spine.z));
    const bib=1-ramp(.366,.712,abs(x));
    const back=coat*(1-.946*bib*ramp(-.276,.316,z)*seat);
    const warmth=ramp(.051,.793,y);
    const hollow=bell((abs(x)-.569)/.125,(z-.344)/.268);
    const chest=bell(x/.186,(z-.497)/.27)*(1-ramp(.87,1.15,y));
    const under=(1-ramp(.318,.67,z-spine.z))*ramp(.86,1.397,y);
    const toe=bell((abs(x-paw.x)-.068)/.024,(z-paw.z-.287)/.091);
    const shadow=1-.153*(1-warmth)-seat*(.156*under+.151*hollow+.239*chest)
      -.207*bell((z-.317)/.747,(y-1.21)/.227)*seat-.094*toe*(1-ramp(.17,.33,y));
    c.setXYZ(i,(.993-.089*back)*shadow,(.945-.296*back)*shadow,(.88-.482*back)*shadow);
  }
  c.needsUpdate=true;
}
