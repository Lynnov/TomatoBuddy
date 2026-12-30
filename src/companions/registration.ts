import type { Box } from './types';
import type { CameraPixels } from './seams';

interface Spot { u:number; v:number; r:number; contrast:number }

// Measure compact, high-contrast features in the photographs. The surround
// samples have to agree on both axes, excluding long coat stripes and edges.
// Transparent pixels are missing evidence, not dark points.
function findSpot({n,data}:CameraPixels, x0:number,x1:number,y0:number,y1:number,
                  span:number, unit:number, horizontal:number) {
  const value=(x:number,y:number)=>{
    const i=((y|0)*n+(x|0))*4;
    if(x<0 || x>=n || y<0 || y>=n || data[i+3]<160) return NaN;
    return .299*data[i]+.587*data[i+1]+.114*data[i+2];
  };
  const rays=Array.from({length:12},(_,k)=>[Math.cos(Math.PI*k/6),Math.sin(Math.PI*k/6)]);
  let best:Spot|undefined;
  function score(x:number,y:number,r:number) {
    const centre=value(x,y);
    if(!Number.isFinite(centre))return;
    const rx=r*horizontal/unit;
    let inner=0,outer=0,low=0,ok=0;
    for(const [u,v] of rays) {
      const a=value(x+u*rx*.58,y+v*r*.58);
      const b=value(x+u*rx*1.43,y+v*r*1.43);
      if(!Number.isFinite(a+b))continue;
      inner+=a;outer+=b;
      if(b-a<21)low++;
      ok++;
    }
    if(ok<8 || low>ok*.49)return;
    const contrast=(outer-inner)/ok*(1-low/ok*.57)*(.82+.18*ok/12);
    if(contrast>35 && (!best || contrast>best.contrast)) best={u:x/n,v:y/n,r:r/n,contrast};
  }
  for(const size of [.044,.062,.083,.106,.13]) {
    const r=size*span*n;
    const step=Math.max(1,r*.255);
    for(let y=y0*n;y<=y1*n;y+=step) for(let x=x0*n;x<=x1*n;x+=step) score(x,y,r);
  }
  if(!best) return;
  for(const offset of [.12,.045]) {
    const {u,v,r}:Spot=best;
    for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) for(let k=-1;k<=1;k++) {
      score((u+r*i*offset/unit)*n,(v+r*j*offset)*n,r*n*(1+k*offset));
    }
  }
  return best;
}

const ramp=(a:number,b:number,v:number)=>{
  const t=Math.max(0,Math.min(1,(v-a)/(b-a)));
  return t*t*(3-2*t);
};

// A silhouette alone cannot locate a marking in depth. Match measurements
// along the same row in two cameras, then adjust only the local curved shell.
// No texture is moved between photos, and a missing pair leaves the hull alone.
export function registerFeatures(base:Float32Array,width:number,depth:number,face:Box,photos:CameraPixels[]) {
  const matches=[];
  for(const sign of [1,-1]) {
    const left=sign===1;
    const {x,y,width:w,height:h}=face;
    const front=findSpot(photos[0],x+w*(left?.575:.14),x+w*(left?.86:.425),y+h*.22,y+h*.66,h,width,1);
    if(!front) continue;
    const px=(front.u-.5)*width, py=1-front.v;
    let z=-Infinity,centre=-Infinity;
    for(let i=0;i<base.length;i+=3) {
      if(Math.abs(base[i+1]-py)>.018) continue;
      if(Math.abs(base[i]-px)<.014*width) z=Math.max(z,base[i+2]);
      if(Math.abs(base[i])<.032*width) centre=Math.max(centre,base[i+2]);
    }
    if(!Number.isFinite(z+centre) || z<0 || px*sign<.035*width) continue;
    const expected=.5-sign*z/depth;
    const range=Math.min(.14,.14*h/depth);
    const side=findSpot(photos[left?1:2],expected-range,expected+range,front.v-.052*h,front.v+.052*h,h,depth,.69);
    if(!side || side.r<front.r*.39 || side.r>front.r*1.67) continue;
    const target=sign*(.5-side.u)*depth;
    const dz=target-z;
    if(Math.abs(dz)>.15*h || Math.abs(front.v-side.v)>.065*h) continue;
    matches.push({px,py,z,dz});
    // A locally flat hull stamps one profile pixel across the cheek. Use the
    // centreline and the observed depth as a short quadratic cross section.
    const a=Math.abs(px);
    const slope=Math.max(.44,Math.min(.61,(centre-target)*1.92/a));
    for(let i=0;i<base.length;i+=3) {
      const dx=base[i]-px,dy=base[i+1]-py;
      if(Math.abs(dx)>.26*h || Math.abs(dy)>.223*h)continue;
      const u=base[i]*sign;
      const taper=ramp(0,Math.max(.03,a*.82),u)*ramp(z-.36*h,z-.08*h,base[i+2]);
      const vertical=1-ramp(.091*h,.223*h,Math.abs(dy));
      const horizontal=1-ramp(.10*h,.26*h,Math.abs(dx));
      const fit=target-slope*(u*u-a*a)/(2*a);
      const delta=Math.min(.096*h,Math.max(-.096*h,fit-base[i+2]))*taper*vertical*horizontal*.86;
      base[i+2]=Math.min(depth*.5,base[i+2]+delta);
    }
  }
  return matches;
}
