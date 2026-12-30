import { CatmullRomCurve3, Float32BufferAttribute, Mesh, Vector3, type Material } from 'three';
import { ramp, surface } from '../../cat/surface';
import type { RigStudy } from './colors';
import type { BodyState } from './body';

const {sin,cos,abs,sqrt,max,PI}=Math;

// A swept round section along a moving spine. The tip rolls over the back
// when standing. In the seated rear study the tail points away from the hips.
export function createBrush(study:RigStudy,finish:Material,small:boolean) {
  const m=small?13:25,n=small?43:82;
  const geo=surface(m,n,(s,t)=>({point:new Vector3(cos(s*2*PI),sin(s*2*PI),t),tint:[1,1,1]}),true,true);
  const count=(n-1)*m+2;
  const seeds=new Float32Array(count);
  for(let i=0;i<count;i++)seeds[i]=i;
  const pos=geo.getAttribute('position'), normal=geo.getAttribute('normal'),color=geo.getAttribute('color');
  geo.setAttribute('cell',new Float32BufferAttribute(seeds,1));
  const tuft=new Float32BufferAttribute(new Float32Array(count*3),3);
  geo.setAttribute('tuft',tuft);
  const tail=new Mesh(geo,finish);
  tail.name='tail';
  tail.frustumCulled=false;
  const path=new CatmullRomCurve3(Array.from({length:8},()=>new Vector3()));
  const u=new Vector3(),v=new Vector3(),p=new Vector3(),tangent=new Vector3(),last=new Vector3();
  const tip=new Vector3();
  const {gray}=study;
  const figure=study.fit.style==='figurine';
  const radii=(q:number)=>figure?.354-.053*q:.262-.057*q-.036*ramp(.81,.973,q);
  function animate(state:BodyState,t:number,pose?:number[]) {
    const {hip:h,seat,low,speed,extend}=state;
    const wag=sin(1.986*t)*(figure?.539:1),turn=cos(1.421*t);
    const standing=[
      [0,.183,-.61],[.145,.186,-.992],[.29,.233,-1.347],[.489,.351,-1.656],
      [.62,.537,-1.763],[.734,.856,-1.672],[.781,1.008,-1.413],[.813,1.069,-1.084],
    ];
    const curled=figure?[
      [0,h.y,-.642],[-.326,.696,-1.095],[-.914,.411,-1.038],[-1.217,.376,-.624],
      [-1.219,.317,.305],[-1.254,.494,1.069],[-1.354,.311,1.468],[-.687,.111,1.721],
    ]:[
      [0,h.y,-.586],[-.34,.632,-1.076],[-.873,.331,-1.196],[-1.286,.247,-.89],
      [-1.492,.233,-.236],[-1.503,.224,.26],[-1.368,.213,.889],[-1.011,.181,1.284],
    ];
    const long=[
      [0,h.y-.024,-.63],[0,.827,-1.042],[.021,.559,-1.268],[.057,.317,-1.691],
      [.12,.248,-2.157],[.163,.238,-2.566],[.249,.21,-3.059],[.377,.194,-3.376],
    ];
    const rest=seat+low;
    for(let i=0;i<8;i++) {
      const [x,y,z]=standing[i],s=i/7,w=s*s;
      const a=curled[i],b=long[i];
      const sx=x+.15*w*wag;
      const sy=h.y+y+.072*w*turn-(.109+.129*speed)*w;
      const sz=z-.074*w*wag-.166*w*speed;
      path.points[i].set(h.x+sx*(1-rest)+rest*(a[0]+(b[0]-a[0])*extend-.094*w*wag),
        sy*(1-rest)+rest*(a[1]+(b[1]-a[1])*extend+.027*w*(.87+turn)),
        h.z+sz*(1-rest)+rest*(a[2]+(b[2]-a[2])*extend+.181*w*wag*(1-extend)));
    }
    if(pose)for(let i=1;i<8;i++)path.points[i].set(h.x+pose[3*i-3],pose[3*i-2],h.z+pose[3*i-1]);
    tip.copy(path.points[7]);
    let k=0;
    u.set(1,0,0);
    for(let j=0;j<=n;j++) {
      const q=j/n;
      path.getPoint(q,p);
      path.getTangent(q,tangent);
      if(j===0 && abs(tangent.x)>.93)u.set(0,1,0);
      if(j>0)u.applyAxisAngle(v.crossVectors(last,tangent).normalize(),last.angleTo(tangent));
      v.crossVectors(tangent,u).normalize();
      u.crossVectors(v,tangent).normalize();
      last.copy(tangent);
      const cap=Math.max(0,1-(1-q)/(figure?.088:.082));
      const r=radii(q)*sqrt(max(0,1-cap*cap))*ramp(0,.053,q);
      const slope=figure?.796*cap/Math.sqrt(max(.0001,1-cap*cap)):cap/.786;
      for(let i=0;i<(j>0&&j<n?m:1);i++) {
        const a=i*2*PI/m,c=cos(a),s=sin(a);
        const x=u.x*c+v.x*s,y=u.y*c+v.y*s,z=u.z*c+v.z*s;
        const norm=1/Math.hypot(1,slope);
        pos.setXYZ(k,p.x+r*x,max(.004,p.y+r*y),p.z+r*z);
        normal.setXYZ(k,(x+slope*tangent.x)*norm,(y+slope*tangent.y)*norm,(z+slope*tangent.z)*norm);
        tuft.setXYZ(k,.032*tangent.x+.018*x,.032*tangent.y+.018*y,.032*tangent.z+.018*z);
        const light=(figure?1.017-.183*ramp(.69,1,q)+.465*ramp(.763,.825,q)*(1-ramp(.886,.955,q))*ramp(.606,.988,y)*rest*(1-extend):.923-.153*ramp(.24,.885,q))-.148*(1-ramp(.019,.152,p.y+r*y));
        color.setXYZ(k,gray[0]*light,gray[1]*light,gray[2]*light);
        k++;
      }
    }
    pos.needsUpdate=normal.needsUpdate=color.needsUpdate=tuft.needsUpdate=true;
  }
  return {tail,tip,animate};
}
