import { Group, Mesh, MeshBasicMaterial, type ShaderMaterial } from 'three';
import { bell, type Breed } from './breed';
import { mixColor } from './coat';
import { stroke } from './head';
import { local, ramp, spline, surface } from './surface';
import type { Pose } from './actions';

const {sin,cos,PI,max,abs}=Math;

// Horizontal sections [level, medial edge, lateral edge, depth, fore/aft].
// Each cup fans out into the temporal bone. The bases below the cheek plane
// narrow again *inside* the skull. The two sides share a hinge, not a tip.
const shells = {
  snow: [
    [-13,126,126,0,-9],[-11,117,135,6,-8],[-3,103,143,11,-7],
    [14,82,150,18,-5],[37,59,156,26,-4],[61,38,156,33,-7],
    [86,30,150,38,-8],[109,31,147,40,-8],[128,46,143,39,-9],
    [147,57,122,38,-13],[162,69,108,26,-13],[170,92,92,0,-12],
  ],
  ragdoll: [
    [-22,126,126,0,-4],[-20,117,132,5,-3],[-12,103,136,11,-2],
    [5,81,141,19,-1],[27,56,144,24,-3],[49,39,145,30,-9],
    [78,31,146,37,-13],[109,37,151,45,-17],[133,53,153,46,-12],
    [154,60,121,37,-15],[166,79,107,22,-17],[172,92,92,0,-18],
  ],
  siamese: [
    [-77,167,167,0,-14],[-74,158,174,6,-14],[-63,142,181,12,-13],
    [-40,116,185,20,-10],[-8,88,188,28,-5],[27,60,187,36,-2],
    [65,39,181,41,-4],[103,33,164,44,-8],[134,37,144,45,-13],
    [164,50,116,44,-7],[183,67,106,35,-9],[191,93,93,0,-10],
  ],
  dachshund: [
    [73,106,106,0,-20],[76,93,124,16,-19],[90,93,150,39,-17],
    [117,98,177,61,-14],[165,106,209,81,-8],[221,115,236,94,4],
    [277,113,260,111,15],[331,116,277,115,26],[379,116,274,107,34],
    [417,117,256,91,38],[446,129,235,69,41],[465,152,207,38,43],
    [471,178,178,0,44],
  ],
};

function buildEar(id:Breed,side:number,material:ShaderMaterial,small:boolean,furnishings:boolean) {
  const hound=id==='dachshund',seal=id==='siamese',rag=id==='ragdoll';
  const hinge=local((hound?113:103)*side,hound?110:96,hound?-18:0);
  const shape=shells[id];
  const location=(t:number,l:number,c:number)=>{
    const [v,inside,outside,d,z]=spline(shape,t*(shape.length-1));
    const w=(outside-inside)*.5;
    const cheek=ramp(.08,.484,t)*(1-ramp(.594,.808,t));
    const shift=id==='snow'?side*(9.4*(1-ramp(.05,.726,t))+7.2*cheek):
      seal?6.7*(1-ramp(.151,.681,t))+side*9.57*cheek:rag?side*6.14*cheek:0;
    const x=inside+w*(1+l)+shift;
    if(hound){
      // The upper fold lies back against the skull. The heavy lower lobe
      // turns towards the viewer and hangs with the pull of gravity.
      const fluting=5.1*sin(6*l+t*1.34)+2.3*sin(11*l-3*t)+8.2*l*sin(PI*t);
      const span=side<0?.696:1;
      return local((x-w*l*(1-span)-(side<0?21:15)*sin(t*PI)+(side<0?5:-4)*ramp(.408,.78,t))*side,v+4.5*l*sin(PI*t),z+d*c*span+fluting*sin(PI*t)).sub(hinge);
    }
    const base=ramp(.47,.83,t);
    const arc=ramp(.053,.275,t)*(1-base);
    const hollow=max(0,c)**2.18;
    const lip=bell((abs(l)-.781)/.136,(t-.371)/.31)*max(0,c);
    const tragus=bell((l-.548)/.25,(t-.583)/.097)*max(0,c);
    const scoop=-d*((rag?1.468:1.326)*hollow-(rag?.845:.66)*lip-.526*tragus)*arc;
    const cup=z+d*c+scoop-w*(.121*l+.048)*arc+(seal?9:rag?12:25)*cheek;
    return local(x*side,v-(rag&&side>0?4.2*(1-base):0),cup).sub(hinge);
  };
  const rim=seal?[.121,.071,.067]:rag?[.172,.087,.068]:[1,.979,.971];
  const inside=seal?[.514,.297,.211]:rag?[.441,.267,.211]:[1,.744,.717];
  const base=seal?[.934,.786,.62]:rag?[.614,.369,.287]:rim;
  const geo=surface(small?52:108,small?46:94,(s,t)=>{
    const l=side*sin(s*2*PI),c=cos(s*2*PI);
    const point=location(t,l,c);
    if(hound) {
      const roll=.156*sin(l*6.22-t*1.71)+.083*cos(l*12.31+2.23*t);
      const dark=bell((l+.436)/.45,(t-.258)/.231);
      const velvet=[.222,.166,.158].map(a=>a*(.938+roll+.089*c-.375*dark));
      const inside=ramp(.681,.893,-l+.138*c)*ramp(.024,.153,t)*(1-ramp(.349,.576,t));
      return {point,tint:mixColor(velvet,[.717,.378,.151],inside*.854)};
    }
    const margin=abs(l)+.028*l;
    const shell=ramp(seal?.017:.053,seal?.139:.189,t)*(1-ramp(.558,.783,t));
    const cup=shell*ramp(seal?.34:.405,seal?.529:.654,c);
    const root=ramp(.608,.916,t);
    const shadow=bell((l-.156)/.636,(t-.462)/.233);
    const edge=ramp(seal?.403:rag?.506:.617,seal?.854:rag?.877:.962,margin);
    const gloss=bell((margin-.831)/.077,(t-.335)/.343);
    const reflected=rag?.064*bell(t/.167,(l-.29)/1.88):0;
    const pointColor=mixColor(rim,base,root).map(a=>a*(1+.135*gloss+.043*c)+reflected);
    const pink=inside.map(a=>a*(1.012-(seal?.296:.161)*shadow+.076*sin(3*l+2*t)
      -(seal?.51:rag?.566:.087)*edge-(id==='snow'?.017:.085)*root
      -(seal?.229:rag?.231:.098)*bell((t-.109)/.138,l/.855)));
    return {point,tint:mixColor(pointColor,pink,cup)};
  },true,true);
  const ear=new Mesh(geo,material);
  ear.position.copy(hinge);
  ear.name=(hound?'drop-':'pinna-')+(side<0?'left':'right');
  // Sparse, curled furnishings grow from the ear margin towards the centre.
  if((!small || furnishings) && !hound) {
    const down=new MeshBasicMaterial({color:id==='snow'?0xfff9f3:rag?0xffead9:0xffd9b6,
      transparent:true,opacity:rag?.366:seal?.151:.543,depthWrite:false});
    const count=rag?29:seal?23:54;
    for(let j=0;j<count;j++) {
      const f=j/count,t=(seal?.381:rag?.165:.243)+(seal?.286:rag?.467:.361)*f+.041*sin(j*4.51),l=.804+.111*sin(j*7.27);
      // The short hairs at a pointed tip follow the ear instead of
      // spanning its entire width and sticking past the rim.
      const spread=rag?.508+.492*ramp(.19,.37,t):1;
      const reach=(rag?1.259*spread:seal?1.14:1.238)*(.803+.233*sin(j*3.79));
      const root=location(t,l,Math.sqrt(max(.001,1-l*l)));
      const path=[0,.22,.52,.79,1].map(k=>{
        const u=l-k*reach;
        const p=location(t-k*spread*(.051+.051*f+.036*sin(4.57*j)),u,Math.sqrt(max(.001,1-u*u)));
        p.z=root.z+.165*k+.096*sin(k*PI)-.012;
        p.y+=spread*(.08*sin(PI*k)+k*(.071*sin(j*7.16)+.041));
        return p;
      });
      stroke(ear,path,((seal?.424:.524)+.17*sin(4*j))*spread,down,true);
    }
  }
  return {side,ear};
}

export function expressiveEars(head:Group,id:Breed,material:ShaderMaterial,small:boolean,furnishings=false) {
  const ears=[-1,1].map(side=>buildEar(id,side,material,small,furnishings));
  for(const {ear} of ears)head.add(ear);
  return (pose:Pose,t:number,lookX:number,blend:number)=>{
    const dog=id==='dachshund';
    const happy=pose==='pet'||pose==='fish',sleep=pose==='sleep',running=pose==='run';
    const low=dog&&(sleep||pose==='stretch');
    for(const {ear,side} of ears) {
      const delay=.54*side;
      const step=sin((running?18.4:10.1)*t+delay);
      const listen=max(0,sin(t*(id==='siamese'?1.88:1.35)+delay))**19*sin(t*16.1);
      const waft=sin(3.7*t+delay);
      const x=low?.613:dog?-.048+(running?.157*step:happy?.061*waft:.026*waft):
        .051*listen+(sleep?-.114:happy?-.093:0);
      const y=dog?-side*(.084+.091*lookX+.045*waft):.075*lookX-.084*side*listen;
      const spread=low?.399:dog?.028+(running?.169+.118*step:happy?.071+.065*step:.018*waft):
        -(sleep?.226:happy?.118+.036*waft:running?.084+.056*step:.066*listen);
      const z=side*spread-(dog?.885*head.rotation.z:0);
      ear.scale.y+=((low?.626:dog?.86:1)-ear.scale.y)*blend;
      ear.rotation.x+=(x-ear.rotation.x)*blend;
      ear.rotation.y+=(y-ear.rotation.y)*blend;
      ear.rotation.z+=(z-ear.rotation.z)*blend;
    }
  };
}

