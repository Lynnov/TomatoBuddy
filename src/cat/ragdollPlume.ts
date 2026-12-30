import {
  DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, type Vector3,
} from 'three';
import { strandCoverage } from './breedLocks';

const perLock=24;
const {sin,PI}=Math;

// The usual paw-sized shadow only follows the last joint. A resting plume
// touches along the whole bend. Keep these soft marks on the floor as it wags.
function contactShadow(tail:Mesh,spine:Vector3[]) {
  const contact=[.425,.56,.705,.84].map(t=>spine[Math.round(t*(spine.length-1))]);
  const geometry=new InstancedBufferGeometry();
  geometry.setIndex([0,1,2,2,3,0]);
  geometry.setAttribute('position',new Float32BufferAttribute([
    -1,0,-1, 1,0,-1, 1,0,1, -1,0,1,
  ],3));
  geometry.instanceCount=contact.length;
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{contact:{value:contact}},
    vertexShader:`
      uniform vec3 contact[4];
      varying vec2 p;
      varying float weight;
      void main() {
        vec3 joint=contact[gl_InstanceID];
        weight=1.-smoothstep(.46,.66,joint.y);
        p=position.xz;
        vec3 q=vec3(joint.x+.137+.716*p.x,.001,joint.z+.094-.835*p.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying float weight;
      void main() {
        float shadow=max(0.,1.-dot(p,p));
        gl_FragColor=vec4(.185,.116,.103,.206*weight*shadow*shadow);
      }`,
  });
  const mesh=new Mesh(geometry,material);
  mesh.name='plume-contact';
  mesh.frustumCulled=false;
  tail.add(mesh);
  return ()=>{mesh.visible=contact.some(joint=>joint.y<.66);};
}

// Each lock follows five landmarks on the moving skin. Sample across the
// welded seam as well as along the spine so the part stays on the same side
// when the tail comes off the floor.
export function ragdollPlume(tail:Mesh,spine:Vector3[],sides:number,sampleStride=1) {
  const fibres=Math.ceil(perLock/sampleStride);
  const steps=sampleStride>=12?6:14;
  const {width,opacity}=strandCoverage(sampleStride);
  const rings=spine.length-1;
  const shadow=contactShadow(tail,spine);
  const geometry=new InstancedBufferGeometry();
  const vertices=[],index=[];
  for(let i=0;i<=steps;i++) {
    const t=i/steps;
    vertices.push(-1,t,0,1,t,0);
    const k=2*i;
    if(i<steps)index.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  geometry.setIndex(index);
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));

  const locks:number[]=[],hairs:number[]=[];
  const samples=Array.from({length:5},()=>[] as number[]);
  let seed=8917463;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;

  // Draw the back of the curl first, then both sides of the whorl and its
  // shorter crest. The long side combs towards the tip, the short side turns
  // back over the haunch. Each lock has a common bend and a little variation.
  for(let i=0;i<540;i++) {
    const back=i<105,crest=i>=504,front=crest||(i>=105&&i<355);
    const q=random(),fan=3.15*q-1.33;
    const start=back?.084+random()*.317:(crest?.091:.59)*random()**2;
    const end=back?Math.min(.633,start+.174+.22*random()):
      Math.min(.91+.13*random(),start+.44+.51*random());
    const angle=2*PI*random();
    const part=.606+.012*(random()-.5);
    const height=(crest?.066:back?.067:front?.048:.076)+.064*random();
    const tone=.154*(random()-.5)+(crest?.009:0);
    let rootU=0,rootAngle=0;
    for(let j=0;j<5;j++) {
      const t=j*.25,v=start+(end-start)*t;
      const spread=1-Math.exp(-5.2*v);
      const wave=.095*sin(8.7*v+angle)+.05*sin(4.8*v+angle*2);
      let u,theta;
      if(back) {
        u=v;
        theta=(i<57?angle:.08+angle*.268)+.514*t+.107*sin(4.81*t+angle);
      } else if(front) {
        u=part+(crest?.356*v-.031:.444*v);
        theta=crest?.812-(.429-.317*fan)*spread+.154*v*v+wave-.096*sin(7.83*v):
          1.076+fan*spread-.131*sin(6.75*v)-.064*sin(9.6*v+.91)+.42*v*v+wave+.068*sin(12*v+angle);
      } else if(q<.4) {
        const d=q/.4;
        u=part+(.418+.059*d-part)*v;
        theta=1.076+(-1.648+1.91*d)*sin(1.72*v)-.21*sin(PI*v)+wave;
      } else {
        const d=(q-.4)/.6;
        u=part+(.477+.224*d-part)*v-.016*sin(PI*v);
        theta=1.076+(.276+1.42*d)*v-.05*sin(PI*v)+wave;
      }
      // From the same follicle, raised strands sweep along the spine.
      // Blend around the tube, keeping the guide knots on the skin.
      if(j===0){rootU=u;rootAngle=theta;}
      const highU=rootU+t*Math.min(1.085-rootU,.246+.084*sin(angle));
      const highAngle=rootAngle+.24*t*sin(angle+2.3*t);
      samples[j].push(theta/(2*PI),u,(highAngle-theta)/(2*PI),highU-u);
    }
    // The final channel carries the distance from the part. Its sign
    // distinguishes the two sides. The rear coat has no part.
    locks.push(height,angle,tone,back?2:front?start:-start-.001);
    for(let k=0;k<perLock;k++) {
      const x=random()-.5,y=random()-.5,z=random()-.5,w=random();
      if(k%sampleStride===0)hairs.push(x,y,z,w);
    }
  }
  const count=locks.length/4;
  geometry.instanceCount=count*fibres;
  geometry.setAttribute('guide',new InstancedBufferAttribute(new Float32Array(locks),4,false,fibres));
  geometry.setAttribute('hair',new InstancedBufferAttribute(new Float32Array(hairs),4));

  // One record per lock, shared across its strands. Reuse the skin's live
  // arrays rather than calculating a second, approximate bend for the hair.
  const stride=sides*3;
  function bind(name:string,key:string,knot:number) {
    const anchors=samples[knot],src=tail.geometry.getAttribute(key).array;
    const dst=new Float32Array(count*3);
    const attribute=new InstancedBufferAttribute(dst,3,false,fibres).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name,attribute);
    return (lifted:number)=>{
      let j=0;
      for(let i=0;i<anchors.length;i+=4) {
        const phi=anchors[i]+lifted*anchors[i+2],v=rings*(anchors[i+1]+lifted*anchors[i+3]);
        const u=sides*(phi-Math.floor(phi));
        const col=Math.floor(u),row=(Math.floor(v)-1)*sides+1;
        const a=3*(row+col),b=3*(row+(col+1)%sides);
        const x=u-col,y=v-Math.floor(v);
        for(let c=0;c<3;c++) {
          const first=src[a+c]*(1-x)+src[b+c]*x;
          const next=src[a+stride+c]*(1-x)+src[b+stride+c]*x;
          dst[j++]=first+(next-first)*y;
        }
      }
      attribute.needsUpdate=true;
    };
  }
  const channels=[
    ...['root','shoulder','middle','bend','tip'].map((key,i)=>bind(key,'position',i)),
    ...['baseN','midN','tipN'].map((key,i)=>bind(key,'normal',2*i)),
  ];
  const lift={value:0};
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true,
    uniforms:{lift,coverage:{value:new Vector2(width,opacity)}},
    vertexShader:`
      attribute vec3 root, shoulder, middle, bend, tip, baseN, midN, tipN;
      attribute vec4 guide, hair;
      uniform float lift;
      uniform vec2 coverage;
      varying vec4 strand;
      vec3 spline(vec3 a,vec3 b,vec3 c,vec3 d,float t) {
        return b+.5*t*((c-a)+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));
      }
      vec3 path(float h) {
        float u=4.*h;
        if(u<1.)return spline(2.*root-shoulder,root,shoulder,middle,u);
        if(u<2.)return spline(root,shoulder,middle,bend,u-1.);
        if(u<3.)return spline(shoulder,middle,bend,tip,u-2.);
        return spline(middle,bend,tip,2.*tip-bend,u-3.);
      }
      vec3 curve(float h,vec3 n) {
        vec3 p=path(h);
        vec3 axis=cross(n,path(h+.01)-p);
        axis/=max(.0004,length(axis));
        float right=1.-step(0.,guide.w);
        float flare=sin((2.06-.61*right)*h);
        float wave=sin(8.66*h+guide.y+hair.x*.51);
        float fan=.093*hair.x*(1.-.679*h)+.064*hair.y*h+.021*sin(7.2*h+hair.w*5.)*h;
        // Near the whorl, the shorter down peeks through groups of
        // longer hairs. Keep the bends attached to their moving guide.
        float tuft=sin(14.3*h+guide.y*2.41+1.25*hair.y);
        fan+=(1.-lift)*(.015*tuft+.011*sin(18.3*h+hair.z*5.71))*flare;
        float outer=max(right,step(1.5,guide.w))*(1.-lift)*pow(max(0.,n.x),2.);
        float silk=smoothstep(.397,.49,hair.y)*(1.-lift);
        float shell=(guide.x+.077*hair.y+.083*silk)*flare*(1.-.49*lift-.22*outer);
        float whorl=(1.-smoothstep(.014,.122,abs(guide.w)))*(1.-lift);
        shell+=whorl*flare*(.036*wave+.039*silk);
        float free=smoothstep(0.,.13,h);
        p+=axis*(fan*free+(.045*wave+.007*sin(15.6*h+guide.y)+.044*silk*sin(8.26*h+hair.w*4.))*flare)*(1.-.48*lift)+n*shell;
        float fall=right*(1.-lift);
        float top=smoothstep(.14,.83,n.y);
        float back=step(1.5,guide.w)*(1.-lift);
        p.z+=sin(h*2.31)*(.126-.076*right)*(1.-lift-back)*smoothstep(.42,.946,p.x);
        p.x+=(fall*(.048+.057*hair.y+.021*wave)+.036*back)*h;
        p.y+=(.023*wave+.043*top*fall)*h;

        p.y-=(.016+.142*hair.w+.234*fall*(1.-.79*top)+.154*outer+.262*back)*h*h*(1.-.4*lift);
        // Ease into a sideways curl near the floor. Vary the height so that
        // the ends of the fibres do not form one sharp horizontal line.
        float touch=free*(1.-smoothstep(-.038,.31,p.y));
        p.x-=touch*(.039+.076*hair.w)*smoothstep(.79,1.31,p.x)*(1.-.418*outer);
        p.z+=touch*(.13+.21*hair.w)*smoothstep(.59,1.142,p.x)*(1.-.24*fall-.28*outer);
        float compression=.001+.032*hair.w-p.y;
        p.y+=.5*free*(compression+sqrt(compression*compression+.0023));
        p.y=max(.001,p.y);
        return p;
      }
      void main() {
        float t=position.y,h=t*(.952+.234*hair.y-.316*smoothstep(.25,.5,hair.x)*(1.-lift));
        vec3 n=normalize(mix(mix(baseN,midN,min(2.*h,1.)),tipN,max(2.*h-1.,0.)));
        vec3 center=curve(h,n);
        vec4 view=modelViewMatrix*vec4(center,1.);
        vec3 dir=mat3(modelViewMatrix)*(curve(h+.011,n)-center);
        vec2 side=vec2(dir.y,-dir.x)/max(.0003,length(dir.xy));
        float width=(.00171+.00152*hair.w)*coverage.x*pow(1.-t,.56);
        view.xy+=side*width*position.x;
        gl_Position=projectionMatrix*view;
        vec3 N=normalize(normalMatrix*n);
        float right=1.-step(0.,guide.w);
        float crown=mix(smoothstep(.32,.866,center.y),smoothstep(-.16,.972,N.y),.51+.49*lift);
        vec3 paint=mix(vec3(.283,.18,.147),vec3(.661,.506,.443),crown);
        float gold=pow(max(0.,hair.z+.5),6.);
        float gleam=.049*sin(h*3.142)-.03*N.x+1.172*guide.z+.466*hair.z+
          .03*right-.101*abs(hair.x)-.006*crown+.029*sin(9.511*h+guide.y);
        float socket=1.-smoothstep(.01,.134,abs(guide.w)+.633*h);
        float floorShade=1.-smoothstep(.01,.297,center.y);
        float rim=.133*pow(max(0.,N.x),6.);
        float warm=.086*crown*(1.-lift)*(smoothstep(.79,1.285,center.x)-.64);
        paint+=vec3(1.,.962,.924)*(gleam-.134*socket-.027*floorShade+rim+warm)+gold*vec3(.211,.189,.17);
        float fade=(.234+.128*hair.w+.106*gold)*(1.-smoothstep(.622,1.,t))*smoothstep(-.02,.16,t);
        float under=step(1.5,guide.w);
        fade*=1.-under*(.906-.815*smoothstep(-.15,.54,N.z))*(1.-lift);
        strand=vec4(paint,fade*coverage.y*smoothstep(-.34,.062,N.z));
      }`,
    fragmentShader:`
      varying vec4 strand;
      void main(){gl_FragColor=strand;}`,
  });
  const mesh=new Mesh(geometry,material);
  mesh.name='plume';
  mesh.frustumCulled=false;
  // Draw the long strands over the body's guard hairs, then the white cheek
  // fringe. A fixed order avoids a flash as the plume swings behind the head.
  mesh.renderOrder=2.1;
  tail.add(mesh);
  return (lifted:number)=>{
    lift.value=lifted;
    shadow();
    for(const update of channels)update(lifted);
  };
}
