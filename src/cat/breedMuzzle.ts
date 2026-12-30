import { Group, Mesh, MeshBasicMaterial, ShaderMaterial } from 'three';
import { bell, ragdollMouth, type Breed } from './breed';
import { stroke } from './head';
import { local, ramp, spline, surface } from './surface';

const {abs,sin,cos,PI,max,sqrt}=Math;
const tau=2*PI;
type Depth=(x:number,y:number)=>number;

export const noseLevel=(id:Breed)=>id==='dachshund'?242:id==='siamese'?216:id==='ragdoll'?ragdollMouth.nose:199;
export function lipAt(id:Breed,x:number) {
  if(id==='ragdoll') {
    const {join,width,arch,lift}=ragdollMouth;
    const t=Math.min(1,x/width);
    return join+4*arch*t*(1-t)-lift*t*t;
  }
  return id==='dachshund'?282+.713*x-.01194*x*x :
    noseLevel(id)+(id==='siamese'?26:24)+.777*x-.01235*x*x;
}

function softSurface(wet=false,matte=false) {
  return new ShaderMaterial({
    vertexColors:true,
    vertexShader:`varying vec3 tint,n;
      void main(){
        tint=color; n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    defines:wet?matte?{WET:1,MATTE:1}:{WET:1}:{},
    fragmentShader:`varying vec3 tint,n;
      void main(){
        vec3 N=normalize(n);
        float d=dot(N,normalize(vec3(-.36,.68,.68)));
        float k=pow(max(0.,dot(N,normalize(vec3(-.13,.56,.819)))),59.);
        vec3 col=tint*(.858+.205*d);
        #ifdef WET
          float band=exp(-105.*pow(abs(N.y-.581+.301*N.x*N.x),2.));
          float side=pow(max(0.,dot(N,normalize(vec3(.48,.46,.72)))),38.);
          #ifdef MATTE
            col+=vec3(.038,.051,.059)*(.827*k+.412*band+.158*side)*smoothstep(.18,.637,N.z);
          #else
            col+=vec3(.207,.256,.339)*(.488*k+1.13*band+.753*side)*smoothstep(.07,.61,N.z);
          #endif
          col+=vec3(.069,.057,.061)*pow(max(0.,1.-abs(N.z)),3.);
        #else
          col+=vec3(.078,.069,.079)*k;
        #endif
        gl_FragColor=vec4(col,1.);
      }`,
  });
}

// The leathery rhinarium has two folded alae, an indented nostril on each
// side, and a narrow channel leading into the philtrum.
function rhinarium(head:Group,id:Breed,front:Depth) {
  const dog=id==='dachshund',seal=id==='siamese',rag=id==='ragdoll';
  const level=noseLevel(id);
  const shape=dog?
    [[-32,0,0],[-30,15,9],[-25,27,15],[-15,36,22],[-4,38,27],[8,36,26],
      [20,30,22],[28,20,15],[32,10,7],[33,0,0]]:rag?
    [[-9,0,0],[-8.2,7.3,3],[-6.6,12.8,5.6],[-4.2,15.3,8.5],[-1,16.51,10],
      [2.7,14.28,9.89],[3.8,10.2,9.61],[6.3,7.3,8.53],[10.6,3.9,5],[12.7,0,0]]:
    [[-10,0,0],[-9,8,3],[-7,13,6],[-4,16,8],[0,16.65,9.6],[3,13,8.86],
      [4.8,9,7.9],[9,6,6],[12,2.9,3],[13,0,0]];
  const swatch=dog?[.237,.191,.19]:seal?[.229,.159,.142]:id==='ragdoll'?[1,.696,.71]:[1,.689,.704];
  const base=front(0,level);
  const k=seal?1.292:id==='ragdoll'?1.023:1;
  const nose=new Mesh(surface(92,58,(s,t)=>{
    const [v,w,d]=spline(shape,t*(shape.length-1)),c=cos(tau*s);
    const u=w*sin(tau*s),x=abs(u);
    const dx=(x-(dog?19.45:rag?7.87:8.93))/(dog?9.63:rag?2.28:2.93);
    const dy=(v-(dog?3.58:rag?2.31:1.06))/(dog?9.71:rag?2.35:2.64)+dx*(dog?.097:rag?.409:.483);
    const pit=(1-ramp(rag?.308:.469,rag?1.497:1.256,Math.hypot(dx,dy)))*ramp(.01,.5,c);
    const curl=(rag?bell((dy-.337*dx-.507)/.329,(dx-1.013)/1.265):
      bell((dy+.909*dx-.307)/.238,(dx-1.055)/.879))*max(0,c);
    const wall=bell((Math.hypot(dx,dy)-1.121)/.302,0)*max(0,c);
    const groove=bell(u/(dog?2.14:1.07),(v-(dog?23:7))/(dog?13:5))*max(0,c);
    const depth=base+k*((dog?2:3.7)+d*c-(dog?.0064:.011)*u*u
      -(dog?8.6:rag?1.73:2.76)*pit-(dog?4.4:.86)*curl+(dog?1.27:.4)*wall-1.96*groove);
    const light=dog?.204*bell(u/29,(v+21)/5.88)*max(0,c):seal?.014:rag?.076*bell(u/10,(v+4.8)/2.03)*max(0,c):0;
    const grain=(dog?.035:.012)*cos(3.8*u+sin(v*2))*sin(5.1*v+u);
    const tint=swatch.map((col,index)=>col*max(.089,1-(dog||seal?.869:index===0?rag?.302:.304:rag?.583:.669)*pit-(rag?.227:.544)*curl-(dog?.69:rag?.12:.17)*groove+(rag?.042:.14)*wall)+light+grain);
    if(rag){
      const blush=ramp(-4,6,v)*(.441+.559*max(0,c));
      tint[1]-=.092*blush;
      tint[2]-=.099*blush;
    }
    return {point:local(u*k,level+k*v,depth),tint};
  },true,true),softSurface(true,!dog&&!seal));
  nose.name='nose';head.add(nose);
}

function dogSmile(head:Group,front:Depth) {
  const origin=local(0,282,front(0,282));
  const mouth=new Mesh(surface(112,48,(s,t)=>{
    const f=2*s-1,u=86*f,x=abs(f);
    const top=lipAt('dachshund',abs(u));
    // Lower lip is one uninterrupted U beneath the two whisker pads.
    const low=336-(336-lipAt('dachshund',86))*x**1.81;
    const v=top+(low-top)*t;
    const tooth=ramp(.434,.517,x+.074*t)*(1-ramp(.508,.571,x))
      *(1-ramp(0,.219,t-.48+68*(x-.48)**2));
    const wall=ramp(.819,.938,t),crease=1-ramp(.036,.257,t);
    const lower=bell((t-.861)/.079,(f-.149)/.932);
    const depth=front(u,top)*(1-t)+front(u,low)*t;
    const z=max(front(u,v)+2.84,depth+1.19-8.8*sin(PI*t)*(1-x*x))+2.1*lower;
    const glow=.538*tooth*(1-.361*crease)+.076*lower;
    const red=.187+.079*wall-.061*crease;
    return {point:local(u,v,z).sub(origin),tint:[
      red+glow,.053+.077*wall+.932*glow,.063+.047*wall+.832*glow]};
  }),softSurface());
  mouth.name='smile';mouth.position.copy(origin);head.add(mouth);
  const tongueShape=[[3,0,0],[6,19,5],[10,32,8],[18,34,10],[31,30,10],
    [41,24,9],[47,17,7],[50,10,4],[51,0,0]];
  const tongue=new Mesh(surface(88,63,(s,t)=>{
    const [v,w,d]=spline(tongueShape,t*(tongueShape.length-1));
    const x=w*sin(s*tau),c=cos(s*tau);
    const crease=bell(x/1.9,(v-28)/17)*max(0,c);
    const glow=.412+.515*ramp(12,42,v)-.203*crease;
    const light=.272*bell((v-39)/2.9,(x-22)/3.48)+.179*bell((v-47)/2.26,x/28);
    const z=front(0,281)+d*c+3.3*sin(v*.048)-.003*x*x-1.61*crease-.121*v+3.7+12.9*ramp(15,44,v);
    return {point:local(x+13.2-v*.071,282+v-.00196*x*x,z).sub(origin),
      tint:[.979*glow+light,.504*glow+light,.506*glow+light]};
  },true,true),softSurface());
  tongue.name='tongue';tongue.position.copy(origin);head.add(tongue);
  let pant=0;
  return (amount:number,t:number,blend:number)=>{
    pant+=(amount-pant)*blend;
    tongue.visible=pant>.086;
    tongue.scale.set(1,pant*(1.024+.019*sin(9*t)),pant);
    mouth.visible=pant>.13;
    mouth.scale.y=.74+.26*pant;
    tongue.rotation.z=-.047+.031*sin(t*5.1);
  };
}

// Long whiskers brush the floor in a crouch. Deflect only the segment
// near the ground and always start from the original tube, even mid-blend.
function flexibleWhiskers(head:Group) {
  const whiskers=head.children.filter(o=>o.name==='whisker'&&o instanceof Mesh).map(o=>{
    const pos=(o as Mesh).geometry.attributes.position;
    return {pos,rest:pos.array.slice(),bent:false};
  });
  return ()=>{
    // The rig above the head only turns about the vertical.
    head.updateMatrix();
    const m=head.matrix.elements;
    for(const hair of whiskers) {
      const {pos,rest}=hair;
      if(m[13]>1.88 && !hair.bent)continue;
      let bent=false;
      for(let i=0;i<pos.count;i++) {
        const x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2];
        const gap=.237-(m[1]*x+m[5]*y+m[9]*z+m[13]);
        if(gap<=0&&!hair.bent)continue;
        const lift=gap>0?gap*gap/(gap+.182):0;
        if(lift>0)bent=true;
        pos.setXYZ(i,x+m[1]*lift,y+m[5]*lift,z+m[9]*lift);
      }
      if(bent||hair.bent)pos.needsUpdate=true;
      hair.bent=bent;
    }
  };
}

export function muzzle(head:Group,id:Breed,front:Depth,small:boolean) {
  const dog=id==='dachshund',rag=id==='ragdoll',seal=id==='siamese',dark=dog||seal;
  const outline=new MeshBasicMaterial({
    color:dark?0x260f11:rag?0xae5046:0x9c5349,transparent:true,opacity:rag?.626:.762,
  });
  // Seat the smile in the fold so the far corner stays behind the cheek in profile.
  const at=(u:number,v:number)=>local(u,v,front(u,v)+(seal?4.21:rag?0:1.49));
  const top=noseLevel(id)+(dog?20:9), bottom=lipAt(id,0);
  stroke(head,[at(0,top),at(0,(top+bottom)/2),at(0,bottom)],dog?1.69:id==='siamese'?1.55:1.24,outline);
  const width=dog?86:rag?ragdollMouth.width:39;
  const radius=dog?2.52:seal?1.553:rag?1.25:1.119;
  const arc=new MeshBasicMaterial({
    color:dark?0x1f0e0c:rag?0x9d4443:0xa7504e,transparent:true,opacity:seal?.771:rag?.325:.393,
  });
  const hairs=new MeshBasicMaterial({color:0xfffbf5,transparent:true,opacity:dog?.437:id==='ragdoll'?.517:.531,depthWrite:false});
  for(const side of [-1,1]) {
    const points=Array.from({length:18},(_,i)=>{
      const x=width*i/17;
      return at(side*x,lipAt(id,x));
    });
    stroke(head,points,radius,arc);
    // Diverging whisker follicles and a slightly asymmetric fan.
    for(let i=0;i<(small?3:dog?6:9);i++) {
      const f=i/(id==='ragdoll'&&small?2:dog?5:8);
      const x=side*((dog?48:30)+11*sin(i*17.2+.126*side)+f*10);
      const v=bottom-(dog?36:20)+f*23+5.5*cos(i*1.67);
      const len=(dog?131:id==='ragdoll'?223:198)-45*f+sin(5*i+side)*29;
      const z=front(x,v);
      const bow=id==='ragdoll'?28+sin(i*2.017+side)*6:24+sin(i*2.017+side)*12;
      if(dog) {
        stroke(head,[local(x,v,z-.52),local(x*1.345,v-7+9*f,z+6.9),
          local(x*1.724,v-8+19*f,z+11.1),local(x*(2.39-.486*f),v-1+52*f,z+7.2)],
          small?.873:.666,hairs,true);
        continue;
      }
      const fall=id==='ragdoll'?20+102*f+8.9*sin(i*3.76+side):-16+121*f+19*sin(i*3.76+side);
      const curve=[0,.24,.5,.76,1].map(t=>local(
        x*(1-t)+side*len*t,v+fall*t*t-(1-t)*t*bow*2,
        z+.36+43*t-25*t*t));
      stroke(head,curve,small?.899:.741+.214*sin(i*3.45),hairs,true);
    }
  }
  rhinarium(head,id,front);
  if(id==='ragdoll')return flexibleWhiskers(head);
  return dog?dogSmile(head,front):()=>{};
}
