import type { Box } from './types';

export function ramp(a:number,b:number,x:number) {
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

interface Direction { x:number; y:number; z:number }
export type CameraBlend=ReturnType<typeof createBlend>;

// View selection is shared by the desktop GPU and the software renderer.
// Keep portrait detail on a frontal turn. At the feet, prefer the two profile
// views early, before the frontal photograph stretches between the legs.
export function createBlend(base:Float32Array,normals:Float32Array,width:number,height:number,
                            seen:Float32Array[],face:Box,visible=seen,standing=false) {
  const count=base.length/3;
  const sides=new Float32Array(count*4),top=new Float32Array(count);
  const confidence=new Float32Array(count*5),head=new Float32Array(count);
  const ground=new Float32Array(count),rim=new Float32Array(count);
  const profile=new Float32Array(2*count);
  const square=(v:number)=>v*v;
  for(let i=0;i<count;i++) {
    const p=i*3;
    const x=base[p]/width+.5,y=base[p+1]/height;
    const u=(x-face.x)/face.width,v=(1-y-face.y)/face.height;
    const nx=normals[p],ny=normals[p+1],nz=normals[p+2];
    head[i]=ramp(.035,.15,Math.min(u,1-u))*ramp(.08,.24,Math.min(v,1-v))*ramp(-.38,.33,nz);
    ground[i]=1-ramp(.34,.48,y);
    rim[i]=ramp(.28,.46,Math.abs(x-.5))*ramp(.1,.24,y);
    const facing=[nz,nx,-nx,-nz,ny];
    for(let c=0;c<5;c++) {
      const incidence=(c===4?.045:.012)+Math.max(0,facing[c])**2.45;
      confidence[5*i+c]=square(incidence*seen[c][i]);
      if((c===1 || c===2) && !seen[c][i]) profile[2*i+c-1]=square(incidence*visible[c][i]);
    }
  }
  let x=NaN,y=NaN,z=NaN;
  function update(direction:Direction) {
    if(Math.abs(direction.x-x)+Math.abs(direction.y-y)+Math.abs(direction.z-z)<.0001) return false;
    ({x,y,z}=direction);
    const [front,left,right,rear,above]=[z,x,-x,-z,y].map(d=>square(.003+Math.max(0,d)**4));
    const turn=ramp(.34,.53,z);
    const feetSide=standing ? ramp(.10,.56,Math.abs(x)) : ramp(.21,.57,Math.abs(x));
    const feetFront=ramp(standing?.79:.76,1,Math.abs(z));
    const edge=ramp(.24,.70,Math.abs(x));
    // At a profile view the photograph itself resolves the overlap.
    // True ray occlusions still have zero weight in both arrays.
    const lateral=square(ramp(.949,.998,Math.abs(x)));
    for(let i=0;i<count;i++){
      const f=z>0 ? head[i] : 0;
      const feet=ground[i]*feetSide;
      const side=(1-.995*turn*f)*(1-.75*ground[i]*feetFront)*(1+3*rim[i]*edge)*(standing?1+3.8*feet:1);
      const end=(1-(standing?.993:.984)*feet)*(1-.96*rim[i]*edge);
      const k=5*i, q=4*i;
      sides[q]=confidence[k]*front*square(end*(1+f*(6*turn-.98)));
      sides[q+1]=confidence[k+1]*left*square(side);
      sides[q+2]=confidence[k+2]*right*square(side);
      sides[q+3]=confidence[k+3]*rear*square(end);
      if(lateral) {
        sides[q+1]+=profile[2*i]*lateral*left;
        sides[q+2]+=profile[2*i+1]*lateral*right;
      }
      top[i]=confidence[k+4]*above;
    }
    return true;
  }
  return {sides,top,update};
}
