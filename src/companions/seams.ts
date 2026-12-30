import { projection } from './model';
import type { Slot } from './types';

export interface CameraPixels {n:number; data:Uint8ClampedArray}

export function pixels(canvas:HTMLCanvasElement):CameraPixels {
  const n=canvas.width;
  return {n,data:canvas.getContext('2d')!.getImageData(0,0,n,n).data};
}

// UV borders can open narrow cracks at grazing angles. Use the low-frequency
// colour of neighbouring, directly visible surface samples only on those cracks.
// Never project an occluder's texel or the close-up into a missing region.
export function seamColours(base:Float32Array,normals:Float32Array,indices:Uint32Array,
                            width:number,depth:number,layers:CameraPixels[],seen:Float32Array[]) {
  const count=base.length/3;
  const output=new Float32Array(count*4);
  const strength=new Float32Array(count);
  const distance=new Float32Array(count).fill(Infinity);
  for(let i=0;i<count;i++) {
    const p=i*3, q=i*4;
    const x=base[p]/width+.5, y=base[p+1], z=base[p+2]/depth+.5;
    const facing=[normals[p+2],normals[p],-normals[p],-normals[p+2],normals[p+1]];
    let total=0;
    for(let k=0;k<5;k++) {
      if(!seen[k][i]) continue;
      const {n,data}=layers[k];
      const [u,v]=projection(k as Slot,x,y,z);
      if(Math.min(u,v,1-u,1-v)<0) continue;
      const j=(Math.min(n-1,Math.floor(v*n))*n+Math.min(n-1,Math.floor(u*n)))*4;
      if(data[j+3]<105)continue;
      const weight=seen[k][i]*data[j+3]*(.003+Math.max(0,facing[k])**3);
      for(let c=0;c<3;c++) output[q+c]+=data[j+c]*weight;
      total+=weight;
    }
    if(total>0) {
      for(let c=0;c<3;c++) output[q+c]/=total*255;
      output[q+3]=1;
      distance[i]=0;
      strength[i]=Math.max(0,Math.min(1,(total-32)/135));
    }
  }
  // Interpolate along short mesh edges only, never across the air between
  // two feet. No source beyond this band means no colour or surface detail.
  const band=.106;
  const weight=new Float32Array(count);
  const pending=new Float32Array(count);
  const offer=(a:number,b:number)=>{
    if(!Number.isFinite(distance[a]) || Number.isFinite(distance[b])) return;
    const i=3*a,j=3*b;
    const length=Math.sqrt((base[i]-base[j])**2+(base[i+1]-base[j+1])**2+(base[i+2]-base[j+2])**2);
    const path=distance[a]+length;
    if(path>band) return;
    const w=1/Math.max(.002,path);
    for(let c=0;c<3;c++) output[4*b+c]+=w*output[4*a+c];
    weight[b]+=w;
    pending[b]=Math.min(pending[b],path);
  };
  for(let pass=0;pass<11;pass++) {
    pending.fill(Infinity);
    for(let k=0;k<indices.length;k+=3) {
      const a=indices[k],b=indices[k+1],c=indices[k+2];
      offer(a,b);offer(b,a);offer(a,c);offer(c,a);offer(b,c);offer(c,b);
    }
    let changed=false;
    for(let i=0;i<count;i++) if(weight[i]!==0) {
      for(let c=0;c<3;c++) output[i*4+c]/=weight[i];
      output[i*4+3]=1;
      distance[i]=pending[i];
      weight[i]=0;
      changed=true;
    }
    if(!changed) break;
  }
  // Diffuse the seam tint, never the direct photo samples. This prevents a
  // single visible pixel from extending as a stripe around a grazing edge.
  const sums=new Float32Array(output.length),measured=output.slice();
  // Keep well-observed samples anchored. Bias ambiguous seams towards the
  // neighbouring camera with a clear view, without growing the support band.
  const trust=strength.map(value=>.016+value**3);
  for(let pass=0;pass<32;pass++) {
    sums.fill(0);
    for(let j=0;j<indices.length;j++) {
      const a=indices[j]*4,b=indices[j%3===2?j-2:j+1]*4;
      if(!output[a+3] || !output[b+3])continue;
      const weight=trust[b/4];
      for(let c=0;c<3;c++) sums[a+c]+=output[b+c]*weight;
      sums[a+3]+=weight;
    }
    for(let i=0;i<output.length;i+=4) if(sums[i+3]) {
      const pin=.25*strength[i/4]**2;
      for(let c=0;c<3;c++) {
        const average=.16*output[i+c]+.84*sums[i+c]/sums[i+3];
        output[i+c]=pin*measured[i+c]+(1-pin)*average;
      }
    }
  }
  return output;
}
