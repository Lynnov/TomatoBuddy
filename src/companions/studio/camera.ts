import { Euler, Matrix4, Vector3 } from 'three';
import { registerFace, type Profile } from './portrait';
import type { CapturePose } from './body';

export function sourceLens(capture:CapturePose,aspect:number) {
  const {lens:[yaw,pitch,roll,distance,scale,cx,cy],head:[turn,tilt,nod,x,y,z]}=capture;
  const rotation=new Matrix4().makeRotationFromEuler(new Euler(pitch,yaw,roll,'ZXY'));
  const skull=new Matrix4().makeRotationFromEuler(new Euler(nod,turn,tilt,'ZXY')).setPosition(x,y,z);
  const q=new Vector3();
  const project=()=>{
    q.y-=2;
    q.applyMatrix4(rotation);
    const m=scale*distance/Math.max(.1,distance-q.z);
    return [cx+q.x*m,cy-q.y*m*aspect];
  };
  return {
    world:(p:Vector3)=>{q.copy(p);return project();},
    face:(p:Vector3)=>{q.copy(p).applyMatrix4(skull);return project();},
  };
}

// Anchor the measured eye centers and nose in the original perspective.
// The correction decays away from each landmark, preserving the cheek outline.
export function sourceFace(p:Profile,marks:number[],aspect:number,capture?:CapturePose) {
  if(!capture)return registerFace(p,marks,aspect);
  const {face}=sourceLens(capture,aspect);
  const points=[new Vector3(-p.center,0,p.eyeDepth),new Vector3(p.center,0,p.eyeDepth),
    new Vector3(0,-p.drop,p.noseDepth)];
  const residuals=points.map((q,i)=>{
    const [x,y]=face(q);
    return [marks[i*2]-x,marks[i*2+1]-y];
  });
  function uv(q:Vector3) {
    const [x,y]=face(q);
    let dx=0,dy=0,sum=2.2;
    for(let i=0;i<3;i++) {
      const k=1/Math.max(1e-10,q.distanceToSquared(points[i]));
      dx+=residuals[i][0]*k;dy+=residuals[i][1]*k;sum+=k;
    }
    return [x+dx/sum,y+dy/sum];
  }
  return {uv};
}
