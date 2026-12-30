import type { Box } from './types';

function clamp(v:number, lo:number, hi:number) { return Math.min(hi, Math.max(lo,v)); }

export interface Registration {
  n:number;
  front:Uint8ClampedArray;
  detail:Uint8ClampedArray;
}

// This checks coverage only. The owner still verifies identity and aligns
// both eyes and the nose. Do not accept a portrait placed over the background.
export function portraitOverlap({front,detail,n}:Registration, box:Box) {
  const {x,y,width,height}=box;
  if(![x,y,width,height].every(Number.isFinite) || width<.14 || width>1.45 ||
     height<.09 || height>1.25 || y+height*.5>.72 || y+height*.5<.07) return false;
  let measured=0,covered=0;
  const step=Math.max(1,Math.floor(n/48));
  for(let j=0;j<n;j+=step) for(let i=0;i<n;i+=step) {
    if(detail[4*(j*n+i)+3]<150)continue;
    measured++;
    const u=Math.floor(n*x+(i+.5)*width),v=Math.floor(n*y+(j+.5)*height);
    if(u>=0 && u<n && v>=0 && v<n && front[4*(v*n+u)+3]>=128) covered++;
  }
  return measured>0 && covered>=.66*measured;
}

// A portrait may crop the ears or include a little of the chest. Its centre
// remains inside the front silhouette. The editor never stretches the face.
export function matchBox(cx:number, cy:number, w:number, aspect:number): Box {
  const width = clamp(w, .14, 1.45);
  const height = width / aspect;
  return {x:clamp(cx,.13,.87)-width/2, y:clamp(cy,.1,.87)-height/2, width, height};
}

// Local normalized cross-correlation, first over the upper body, then near the
// best fit. This is a starting point for manual registration, not an identity test.
export function locatePortrait(front: Uint8ClampedArray, close: Uint8ClampedArray, size:number, aspect:number): Box {
  const luminance = (rgba:Uint8ClampedArray, k:number) => .299*rgba[k]+.587*rgba[k+1]+.114*rgba[k+2];
  const values = new Float32Array(size*size);
  for (let i=0; i<values.length; i++) values[i] = luminance(front,4*i);
  const us:number[] = [], vs:number[] = [], colors:number[] = [];
  for (let j=2; j<22; j++) for (let i=1; i<23; i++) {
    const u = i/24, v = j/24;
    const k = 4*(Math.floor(v*size)*size+Math.floor(u*size));
    if (close[k+3]<150) continue;
    us.push(u-.5); vs.push(v-.5); colors.push(luminance(close,k));
  }
  let best=-Infinity, x=.5, y=.32, scale=clamp(.55*aspect,.28,.96);
  function test(cx:number,cy:number,w:number) {
    const h = w/aspect;
    if (cx<.12 || cx>.88 || cy<.1 || cy>.78 || h>.99 || cy-h*.5<-.17) return;
    let a=0, b=0, aa=0, bb=0, ab=0, n=0;
    for (let i=0; i<colors.length; i++) {
      const px = Math.round((cx+w*us[i])*size), py = Math.round((cy+h*vs[i])*size);
      if (px<0 || py<0 || px>=size || py>=size) continue;
      const k=py*size+px;
      if (front[4*k+3]<128) continue;
      const f=values[k], d=colors[i];
      a+=f; b+=d; aa+=f*f; bb+=d*d; ab+=f*d; n++;
    }
    if (!n || n<colors.length*.58) return;
    const corr = (ab-a*b/n)/Math.sqrt(Math.max(1,(aa-a*a/n)*(bb-b*b/n)));
    const score = corr - .55*(1-n/colors.length) - Math.abs(a-b)/(n*480) - .075*Math.abs(cx-.5);
    if (score>best) { best=score; x=cx; y=cy; scale=w; }
  }
  for (let w=.2;w<=1.31;w+=.055) {
    for (let cx=.2;cx<=.82;cx+=.04) for (let cy=.1;cy<.71;cy+=.03) test(cx,cy,w);
  }
  for (const step of [.01,.003]) {
    const xx=x, yy=y, s=scale;
    for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) for (let k=-4;k<=4;k++) {
      test(xx+i*step, yy+j*step, s+k*step*1.5);
    }
  }
  return matchBox(x,y,scale,aspect);
}
