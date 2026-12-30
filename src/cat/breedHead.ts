import { Group, Mesh } from 'three';
import type { createCoat } from './coat';
import { mixColor } from './coat';
import type { Pose } from './actions';
import { cheekLocks } from './ragdollLocks';
import { createEyes } from './eyes';
import { expressiveEars } from './breedEar';
import { bell, facialFeatures, ragdollMouth, type Breed } from './breed';
import { local, ramp, spline, surface } from './surface';
import { muzzle, lipAt, noseLevel } from './breedMuzzle';

const {abs,sin,cos,exp,PI,max,min,sqrt,hypot}=Math;
const tau=2*PI;
// Horizontal sections [level on the face, half width, muzzle side, nape].
// Distinct jawlines and stops let the same rig carry very different skulls.
const skulls={
  snow:[
    [42,0,0,0],[45,37,27,31],[53,69,61,62],[69,101,87,89],
    [89,124,110,111],[115,139,122,127],[144,153,125,137],
    [166,157,125,139],[189,159,130,136],[211,158,136,130],
    [230,150,133,118],[249,135,123,98],[265,113,113,69],
    [278,78,106,32],[286,49,94,-1],[291,23,77,-24],[292,0,51,-51],
  ],
  ragdoll:[
    [32,0,0,0],[36,35,32,35],[46,62,57,68],[61,91,83,93],
    [84,117,106,118],[112,137,121,132],[141,151,124,141],
    [166,164,124,143],[189,170,131,138],[207,171,135,130],
    [224,167,133,115],[239,154,128,92],[252,133,119,67],
    [264,107,108,37],[274,78,93,7],[282,40,74,-27],[285,0,50,-50],
  ],
  siamese:[
    [40,0,0,0],[42,31,25,29],[50,63,55,65],[65,94,82,92],
    [85,118,103,115],[110,140,119,130],[139,155,124,138],
    [166,157,124,139],[185,154,126,131],[204,147,132,120],
    [224,132,138,109],[242,111,136,86],[257,88,130,57],
    [268,69,121,21],[275,45,106,-11],[278,26,87,-38],[279,0,63,-63],
  ],
  dachshund:[
    [50,0,0,0],[52,29,25,26],[60,56,52,56],[72,81,75,83],
    [87,101,90,107],[111,121,108,129],[137,136,116,141],
    [164,143,115,146],[190,144,117,142],[215,141,123,132],
    [236,135,127,115],[257,126,127,97],[277,109,123,67],
    [294,93,125,21],[313,78,137,-33],[327,61,151,-77],
    [338,46,154,-104],[344,26,148,-123],[346,0,136,-136],
  ],
};

function faceForm(id:Breed) {
  const dog=id==='dachshund', siam=id==='siamese', rag=id==='ragdoll';
  const [spacing,level,rx,ry,lift]=facialFeatures(id)!.eye;
  const profile=skulls[id], nose=noseLevel(id),mouth=lipAt(id,0);
  // Fade both the fold and its colour where the lip disappears into fur.
  const lipFade=(x:number)=>rag?1-ramp(ragdollMouth.width-4,ragdollMouth.width+3,x):1;
  function relief(u:number,v:number,z:number) {
    const x=abs(u),dx=(x-spacing)/rx;
    const r=hypot(dx,(v-level+dx*lift)/ry);
    const plane=(dog?95:siam?107:111)-(dog?.426:.351)*(x-spacing)+.091*(v-level);
    const socket=(plane-z-4.6*max(0,1-r*r))*(1-ramp(.95,1.58,r));
    const arch=(dog?5.13:2.9)*bell((r-1.182)/.18,(v-level+24)/29);
    const crease=-2.11*bell(x/3,(v-mouth+9)/14);
    const fold=bell((v-lipAt(id,x))/4.7,x/(dog?92:37))*lipFade(x);
    if(dog) {
      // Upper lip projects past the recessed mouth. A second bulge under it
      // forms the lower jaw independently of the projecting nose bridge.
      const bridge=39*bell(x/45,(v-218)/58);
      const jowls=75*exp(-((x/94)**3.05)-((v-270)/51)**2);
      const chin=47*bell(x/63,(v-324)/38);
      const pads=19*bell((x-41)/30,(v-269)/25);
      const pocket=22*bell(x/65,(v-305+.0046*x*x)/15);
      return (bridge+jowls+chin+pads-pocket)*ramp(1.013,1.586,r)+crease-6.1*fold+socket+arch;
    }
    const bridge=(siam?29:rag?15:17.7)*bell(x/24,(v-nose+4)/31);
    const pads=rag?23.9*bell((x-26)/34,(v-mouth+5.4)/25):
      (siam?25:20.4)*bell((x-23)/30,(v-mouth+3)/23);
    const chin=rag?19.1*bell(x/63,(v-mouth-23)/24):10*bell(x/32,(v-mouth-20)/14);
    return socket+arch+crease-(siam?4.1:rag?2.4:4.32)*fold+bridge+pads+chin;
  }
  function frontAt(u:number,v:number) {
    let lo=0,hi=profile.length-1;
    for(let i=0;i<13;i++) {
      const mid=(lo+hi)/2;
      if(spline(profile,mid)[0]<v)lo=mid;else hi=mid;
    }
    const [,w,a,b]=spline(profile,(lo+hi)/2);
    const c=sqrt(max(0,1-(u/w)**2)),z=.5*(a-b+(a+b)*c);
    return z+relief(u,v,z)*ramp(.045,.485,c);
  }
  function pigment(u:number,v:number,z:number,c:number) {
    const x=abs(u),fore=ramp(.061,.733,c);
    const tuft=sin(.133*u+.078*v)+.64*sin(.327*u-.283*v)+.55*sin(.24*z+.17*v);
    const eye=bell((x-spacing)/49,(v-level+9)/40);
    const line=bell((v-lipAt(id,x))/4.19,x/(dog?80:rag?39:33))*lipFade(x);
    const under=bell(x/(dog?39:17),(v-nose-2)/(dog?18:12));
    const seam=bell(x/3.16,(v-mouth+9)/10.5);
    const plush=dog?0:bell((x-23)/30,(v-mouth+6)/17);
    const temple=bell((x-(dog?133:115))/41,(v-(dog?161:74))/(dog?79:39));
    const ex=(x-spacing)/rx,ey=(v-level+ex*lift)/ry;
    const edge=bell((hypot(ex,ey)-1.128)/.14,(ey+.776)/.729);
    const lid=bell((hypot(ex,ey)-1.249)/.111,(ey-.851)/.588);
    const tear=bell((ex+.941)/.171,(ey-.213)/.193);
    const freckles=bell((x-(dog?57:33))/(dog?18:12),(v-mouth+10)/12)*
      (max(0,sin(x*.758+v*.237)*cos(v*.582-x*.159))**3);
    const shade=1-(dog?.05:.021)*ramp(243,291,v)-.128*temple*(1-ramp(.36,.773,c))
      -fore*((siam?.356:rag?.164:.207)*line+(siam?.224:rag?.118:.074)*seam+(rag?.168:.141)*under+.019*eye
        +.173*edge+(dog?.368:.119)*lid+.117*tear+(dog?.27:.13)*freckles);
    let paint=[.978,.949,.959];
    if(rag) {
      // The blaze widens between the brows, pinches at the inner canthi
      // and fans into the whisker pads. Keep the seal points below the eyes.
      const width=min(26.1,.376*(v-69))+ramp(141,177,v)*2.8+.864*tuft;
      const bridge=1-ramp(-6.72,6.88,abs(u+2.63*sin(v*.049)-1.15)-width);
      const cheek=ramp(172,244,v-.41*min(112,x)+.0017*(x-73)**2+2.19*tuft);
      const chin=ramp(212,256,v-.128*x+1.63*tuft);
      const pad=1-ramp(54,90,x-.302*(v-210));
      const white=max(bridge,cheek,chin,pad*ramp(171,201,v))*ramp(.022,.515,c);
      const point=bell((x-72)/66,(v-159)/46);
      const brow=bell((x-40)/32,(v-112)/41);
      const lower=bell((x-107)/67,(v-206)/44);
      const arch=bell((x-108+.43*(116-v))/45,(v-106-.491*(x-97))/29);
      const seal=min(1,max(0,.989*point+.857*brow+.83*lower-.222*arch+.026*tuft)*fore);
      const base=mixColor([.807,.674,.592],[.901,.768,.667],arch);
      const sepia=mixColor(base,[.248,.141,.102],seal);
      // The inside corner sits in the shade of the brow, even where
      // it borders the blaze. Let that shadow fade below the cornea.
      const socket=bell((hypot(ex,ey)-1.034)/.197,(ey+.688)/.885);
      const corner=bell((ex+.936)/.169,(ey-.172)/.367);
      // The brow fades out toward the bridge, above the tear duct.
      const innerBrow=bell((ex+.75)/.54,(ey+.90)/.56);
      const occlusion=fore*(.263*socket*(1-.61*innerBrow)+.271*corner);
      paint=mixColor(sepia,[.982,.943,.938],white).map(k=>k*(1-occlusion));
      const warmth=fore*(under*.064+seam*.109+bell(x/18,(v-mouth)/7)*.102);
      paint[0]+=warmth;
      paint[1]-=.19*warmth;
    } else if(siam) {
      const mask=hypot(x/132,(v-181)/79)+.02*tuft;
      const point=(1-ramp(.668,1.155,mask))*ramp(.196,.727,c);
      const stripe=bell(x/40,(v-141)/51)*1.051;
      const blaze=bell(x/68,(v-231)/45);
      const sable=mixColor([.406,.263,.193],[.186,.122,.099],
        .869*eye+.879*bell(x/48,(v-175)/84));
      paint=mixColor([1,.901,.791],sable,min(1,point+.791*stripe*fore+.836*blaze*fore));
    } else if(dog) {
      const spot=hypot((x-55)/18.9,(v-104+.019*(x-55))/18.9);
      const brow=1-ramp(.622,1.147,spot+tuft*.061);
      const cheek=1-ramp(.796,1.04,hypot((x-39)/91,(v-271+.075*x+24*bell((x-42)/24,0))/65)+.019*tuft);
      const lip=ramp(280,312,v)*(1-ramp(54,99,x));
      const ring=bell((x-78)/39,(v-185)/24);
      const biscuit=max(cheek,brow,lip,.548*ring)*fore*(1-ramp(19,49,x)*(1-ramp(210,238,v))*(1-brow)*(1-ring)*.58);
      const tan=mixColor([.754,.414,.181],[.901,.598,.303],.94*brow+.814*cheek);
      paint=mixColor([.203,.15,.149],tan,biscuit);
    }
    if(rag||siam) {
      const base=bell((x-121)/37,(v-76)/42)*bell((z+16)/76,0);
      paint=mixColor(paint,rag?[.437,.274,.195]:[.612,.428,.329],base*.64);
    }
    return paint.map(v=>v*shade*(1+(siam?.204:.05)*plush*fore));
  }
  function cheeks(small:boolean) {
    return surface(small?128:256,small?84:164,(s,t)=>{
      const [v,w,a,b]=spline(profile,t*(profile.length-1));
      const c=cos(tau*s),u=w*sin(tau*s);
      const base=.5*(a-b+(a+b)*c);
      const depth=base+relief(u,v,base)*ramp(.045,.485,c);
      return {point:local(u,v,depth),tint:pigment(u,v,depth,c)};
    },true,true);
  }
  return {frontAt,cheeks};
}

export function portraitHead(id:Breed,coat:ReturnType<typeof createCoat>,small:boolean,lockStride=0) {
  const head=new Group();
  head.name='head';
  const form=faceForm(id);
  const face=new Mesh(form.cheeks(small),coat.face);
  face.name='cheeks';head.add(face);
  if(id==='siamese')head.scale.set(.848,.863,.902);
  if(id==='dachshund')head.scale.setScalar(.824);
  if(id==='ragdoll'&&(!small||lockStride))head.add(cheekLocks(form.frontAt,lockStride||1));
  const ears=expressiveEars(head,id,coat.ear,small,lockStride>0);
  const eyes=createEyes(head,form.frontAt,coat.face,small,id);
  const pant=muzzle(head,id,form.frontAt,small);
  function expression(t:number,close:boolean,x:number,y:number,pose:Pose,blend:number) {
    eyes(t,close,x,y);
    ears(pose,t,x,blend);
    pant(pose==='sit'?.949:pose==='pet'||pose==='run'||pose==='fish'?1:0,t,blend);
  }
  return {head,expression};
}
