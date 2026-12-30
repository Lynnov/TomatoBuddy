import { Mesh, OrthographicCamera, Vector3 } from 'three';
import type { StudioFrame } from './body';
import type { RigStudy } from './colors';
import type { StudioCat } from './rig';

export interface Frustum {x:number;y:number;half:number;yaw:number;pitch:number}
const {sin,cos,abs,atan2,max,min}=Math;

// The comparison pane contains the whole photograph, even if it is wide.
// Apply the identical letterbox to the lens without changing the stored study.
export function frameAtSource(f:StudioFrame,study:RigStudy,ratio:number):StudioFrame {
  if(f.capture || f.reference===undefined)return f;
  if(!('sample' in study)||study.fit.style==='figurine') {
    // Keep the direction of the photograph with the proportions of the toy.
    const i=f.reference;
    return {...f,detail:i===5,standing:i<3,still:true,
      yaw:[-.239,-1.41,1.373,-2.927,Math.PI,-.057][i],
      pitch:[.138,.166,.363,.407,1.491,.067][i],
      headTurn:[.148,.48,-.933,.55,.188,.054][i],
      headTilt:[-.106,.028,-.104,-.109,0,-.152][i]};
  }
  const ref=study.fit.captures?.[f.reference];
  if(!ref)return f;
  const x=min(1,study.aspect[f.reference]/ratio),y=min(1,ratio/study.aspect[f.reference]);
  const lens=ref.lens.slice();
  lens[4]*=x;
  lens[5]=.5+(lens[5]-.5)*x;
  lens[6]=.5+(lens[6]-.5)*y;
  return {...f,capture:{...ref,lens}};
}

export function makeFraming(cat:StudioCat) {
  const camera=new OrthographicCamera(-2,2,2,-2,.01,36);
  const probes:Mesh[]=[];
  cat.root.traverse(obj=>{
    if(obj instanceof Mesh && (['torso','cheeks','tail','pinna-l','pinna-r','nose'].includes(obj.name) ||
        (cat.figure && obj.name==='whisker')))probes.push(obj);
  });
  let yaw=0,pitch=0,half=2.55,x=0,y=2.18;
  function frame(f:StudioFrame,ratio:number,blend:number):Frustum {
    if(f.capture) {
      const [a,b,roll,d,s,u,v]=f.capture.lens;
      yaw=a;
      pitch=b;
      cat.root.rotation.y=a;
      cat.root.updateMatrixWorld(true);
      camera.position.set(0,2+d*sin(b),d*cos(b));
      camera.up.set(0,cos(b),-sin(b));
      camera.lookAt(0,2,0);
      camera.rotateZ(-roll);
      const near=.01,far=d+10;
      camera.projectionMatrix.set(2*d*s,0,1-2*u,0, 0,2*s*d*ratio,2*v-1,0,
        0,0,-(far+near)/(far-near),-2*far*near/(far-near), 0,0,-1,0);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      return {x:0,y:2,half:1/(2*s*ratio),yaw,pitch};
    }
    const detail=f.detail||f.reference===5;
    yaw+=atan2(sin(f.yaw-yaw),cos(f.yaw-yaw))*blend;
    pitch+=(min(Math.PI/2,max(.034,f.pitch??.067))-pitch)*blend;
    const sp=sin(pitch),cp=cos(pitch);
    cat.root.rotation.y=yaw;
    cat.root.updateMatrixWorld(true);
    let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity;
    let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
    for(const obj of probes) {
      const strand=obj.name==='whisker';
      if(detail && (obj===cat.body||obj===cat.tail||strand))continue;
      const e=obj.matrixWorld.elements,attr=obj.geometry.getAttribute('position');
      const count=obj===cat.body?cat.skin.vertexCount:attr.count;
      const p=attr.array,step=strand?21:count>5000?33:9;
      for(let i=0;i<3*count;i+=step) {
        const a=p[i],u=p[i+1],v=p[i+2];
        const px=e[0]*a+e[4]*u+e[8]*v+e[12];
        const py=(e[1]*a+e[5]*u+e[9]*v+e[13])*cp-(e[2]*a+e[6]*u+e[10]*v+e[14])*sp;
        if(strand) {
          left=min(left,px);right=max(right,px);top=max(top,py);bottom=min(bottom,py);
        } else {
          l=min(l,px);r=max(r,px);t=max(t,py);b=min(b,py);
        }
      }
    }
    // Move the camera slowly during a stance change but enlarge its gate
    // immediately when necessary. Use the full silhouette, not the torso.
    const weight=cat.figure && !detail?cat.state.seat*max(0,cos(yaw))**4*max(0,cos(pitch)):0;
    const targetX=(r+l)*(.5-.455*weight);
    const targetY=(t+b)/2;
    const smooth=blend===1?1:.591*blend;
    x+=(targetX-x)*smooth;
    y+=(targetY-y)*smooth;
    const margin=detail?.084:.136;
    const fill=detail?.032:.051;
    const necessary=max(max(r-x,x-l)/ratio,t-y,y-b)+margin;
    const ideal=max((r-l)/(2*ratio),(t-b)/2)*(1+fill)+margin;
    half=max(necessary,half+(ideal-half)*smooth);
    // Preserve the resting portrait. Only reframe if a moving whisker
    // would cross the gate. Use free space opposite the tip before zooming out.
    if(left<=right && !f.composition) {
      left=min(left-.038,l-margin);
      right=max(right+.038,r+margin);
      half=max(half,(right-left)/(2*ratio),top+.038-y,y-bottom+.038);
      x=max(right-half*ratio,min(left+half*ratio,x));
    }
    if(f.composition) {
      [x,y]=f.composition.center;
      half=f.composition.halfHeight;
    }
    const h=half/(f.zoom??1);
    camera.left=x-h*ratio;camera.right=x+h*ratio;
    camera.bottom=y-h;camera.top=y+h;
    camera.position.set(0,sp*12,cp*12);
    camera.up.set(0,cp,-sp);
    camera.lookAt(new Vector3());
    camera.updateProjectionMatrix();
    return {x,y,half:h,yaw,pitch};
  }
  return {camera,frame};
}
