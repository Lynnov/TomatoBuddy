import { Vector3 } from 'three';
import { ramp, spline } from '../../cat/surface';

// Horizontal sections through crown, bridge, cheek pads and lower jaw.
// Coordinates use the eye line as zero and the half cheek width as a unit.
// The jaw closes on the underside of the muzzle, ahead of the neck pivot.
const rings=[
  [.75,0,-.103,.103],[.742,.161,.065,.258],[.71,.323,.23,.419],
  [.657,.468,.356,.534],[.568,.619,.472,.628],[.456,.743,.57,.705],
  [.343,.834,.653,.768],[.23,.891,.726,.815],[.11,.932,.759,.847],
  [0,.962,.75,.864],[-.108,.985,.752,.875],[-.204,.996,.785,.871],
  [-.30,.991,.826,.856],[-.4,.971,.874,.831],[-.49,.933,.906,.775],
  [-.575,.882,.9,.728],[-.646,.822,.871,.648],[-.713,.751,.817,.576],
  [-.77,.651,.76,.443],[-.814,.533,.705,.268],[-.855,.417,.633,.115],
  [-.885,.327,.572,-.032],[-.903,.211,.491,-.133],[-.91,0,.34,-.34],
];
const {hypot,exp,abs,cos,sin,sqrt,max}=Math;
const bell=(x:number,y:number)=>exp(-(x*x+y*y));

export function createProfile(skull:number[]) {
  const [gap,rx,ry,drop]=skull;
  const center=gap/2;
  function height(x:number,y:number,c:number,front:number,back:number) {
    const depth=(front-back)*.5+(front+back)*.5*c;
    if(c<=0) return depth;
    const u=abs(x), d=y+drop;
    const radius=hypot((u-center)/rx,(y-.113*(u-center))/ry);
    const orb=.685-.516*(u-center)-.044*y;
    const socket=(orb-depth-.034*max(0,1-radius*radius))*(1-ramp(.91,1.58,radius));
    const brow=.04*bell((radius-1.14)/.31,(y-.136)/.112);
    const duct=-.038*bell((u-center+rx)/.052,(y+.084)/.095);
    const muzzle=.147*bell((u-.126)/.159,(d+.177)/.177);
    const bridge=.129*bell(u/.186,(d-.022)/.256);
    const split=.033*bell(x/.025,(d+.16)/.085);
    const mouth=.019*bell(u/.166,(d+.257+.68*u)/.024);
    const lower=.049*bell(x/.238,(d+.378)/.081);
    const chin=.062*bell(x/.284,(d+.48)/.056);
    return depth+(socket+brow+duct+muzzle+bridge-split-mouth+lower+chin)*ramp(0,.32,c);
  }
  function earRoot(x:number,y:number) {
    return .065*bell((abs(x)-.49)/.175,(y-.611)/.194)*ramp(.34,.622,y);
  }
  function depth(x:number,y:number) {
    if(y>.34) {
      const mark=y;
      for(let j=0;j<9;j++)y=mark-earRoot(x,y);
    }
    let l=0,h=rings.length-1;
    for(let i=0;i<17;i++) {
      const t=(l+h)*.5;
      if(spline(rings,t)[0]>y)l=t;else h=t;
    }
    const [,w,f,b]=spline(rings,.5*(l+h));
    return height(x,y,sqrt(max(0,1-(x/max(.001,w))**2)),f,b);
  }
  function skullPoint(s:number,t:number) {
    const [y,w,f,b]=spline(rings,t*(rings.length-1));
    const a=2*Math.PI*s,x=w*sin(a);
    const base=earRoot(x,y);
    return new Vector3(x,y+base,height(x,y,cos(a),f,b));
  }
  return {center,gap,rx,ry,drop,skull:skullPoint,depth,
    eyeDepth:depth(center,0)+.063,noseDepth:depth(0,-drop)+.04};
}
export type Profile=ReturnType<typeof createProfile>;

// Solve a weak-perspective camera at the two corneas and the nose.
// The last basis vector accounts for the actual tilt and head turn in
// each photo. It is never shared between portrait and full-body images.
export function registerFace(p:Profile,xy:number[],aspect=.75) {
  const x=(xy[0]+xy[2])*.5, y=(xy[1]+xy[3])*.5;
  const u=(xy[2]-xy[0])/p.gap, v=(xy[3]-xy[1])/p.gap;
  const upX=v/aspect, upY=-u*aspect;
  const dz=p.noseDepth-p.eyeDepth;
  const k=(xy[4]-x+upX*p.drop)/dz, l=(xy[5]-y+upY*p.drop)/dz;
  function uv(point:Vector3) {
    const z=point.z-p.eyeDepth;
    return [x+u*point.x+upX*point.y+k*z,y+v*point.x+upY*point.y+l*z];
  }
  return {uv};
}
