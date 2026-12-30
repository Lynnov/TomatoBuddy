import type { PhotoAsset } from './assets';
import { ramp, type CameraBlend } from './cameraBlend';
import type { CameraPixels } from './seams';

// Orthographic CPU fallback. Interpolate the measured 3D point and the same
// camera weights as the GPU, then sample the photos at every covered pixel.
// Interpolating vertex colours alone would blur small irises and markings.
export function photoSoftware(canvas:HTMLCanvasElement,asset:PhotoAsset,base:Float32Array,
                              cameras:CameraBlend,seams:Float32Array,layers:CameraPixels[]) {
  const ctx=canvas.getContext('2d');
  if (!ctx) throw new Error('无法使用画布。');
  const {width,depth,indices}=asset.surface;
  const {face}=asset;
  const {sides,top}=cameras;
  const screen=new Float32Array(base.length);
  const uv=new Float32Array(base.length);
  for(let p=0;p<base.length;p+=3) {
    uv[p]=base[p]/width+.5;
    uv[p+1]=1-base[p+1];
    uv[p+2]=base[p+2]/depth+.5;
  }
  let image:ImageData, rgba:Uint8ClampedArray, zBuffer:Float32Array;
  let w=0,h=0;
  function resize(cw:number,ch:number,dpr:number) {
    const scale=Math.min(2,Math.max(1.5,dpr),720/Math.max(cw,ch));
    w=canvas.width=Math.max(1,Math.round(cw*scale));
    h=canvas.height=Math.max(1,Math.round(ch*scale));
    image=ctx!.createImageData(w,h);
    rgba=image.data;
    zBuffer=new Float32Array(w*h);
  }
  const weights=new Float32Array(5);
  const pixel=new Float32Array(4);
  function sample(camera:number,u:number,v:number) {
    const {n,data}=layers[camera];
    const x=Math.min(n-1,Math.max(0,u*n-.5)), y=Math.min(n-1,Math.max(0,v*n-.5));
    const i=x|0,j=y|0;
    const a=(j*n+i)*4,b=i+1<n?a+4:a,offset=j+1<n?n*4:0;
    const l=x-i,t=y-j;
    for(let k=0;k<4;k++) {
      const c=a+k,d=b+k;
      pixel[k]=(1-t)*((1-l)*data[c]+l*data[d])+t*((1-l)*data[c+offset]+l*data[d+offset]);
    }
  }
  function shade(p:number,i:number,j:number,k:number,a:number,b:number,c:number) {
    const x=a*uv[3*i]+b*uv[3*j]+c*uv[3*k];
    const y=a*uv[3*i+1]+b*uv[3*j+1]+c*uv[3*k+1];
    const z=a*uv[3*i+2]+b*uv[3*j+2]+c*uv[3*k+2];
    weights[4]=a*top[i]+b*top[j]+c*top[k];
    i*=4;j*=4;k*=4;
    for(let m=0;m<4;m++) weights[m]=a*sides[i+m]+b*sides[j+m]+c*sides[k+m];
    let r=0,g=0,blue=0,total=0;
    for(let m=0;m<5;m++) {
      const gain=weights[m];
      if(gain<1e-12 || gain<total*.0002) continue;
      sample(m,m===0?x:m===1?1-z:m===2?z:1-x,m===4?1-z:y);
      const alpha=pixel[3]/255;
      const strength=gain*(m===4?alpha:ramp(.27,.84,alpha))**2;
      if(!strength)continue;
      let red=pixel[0],green=pixel[1],navy=pixel[2];
      if(m===0) {
        const u=(x-face.x)/face.width,v=(y-face.y)/face.height;
        const edge=Math.min(u,v,1-u,1-v);
        if(edge>.025) {
          sample(5,u,v);
          const t=ramp(.025,.175,edge)*pixel[3]/255;
          red+=(pixel[0]-red)*t;green+=(pixel[1]-green)*t;navy+=(pixel[2]-navy)*t;
        }
      }
      r+=red*strength;g+=green*strength;blue+=navy*strength;
      total+=strength;
    }
    const alpha=a*seams[i+3]+b*seams[j+3]+c*seams[k+3];
    if(alpha<.01 && total<1e-15) return false;
    const source=alpha<.01 ? 1 : ramp(.0000003,.000019,total);
    const tint=255*(1-source)/Math.max(.01,alpha);
    const gain=source/Math.max(total,1e-15);
    rgba[p]=r*gain+tint*(a*seams[i]+b*seams[j]+c*seams[k]);
    rgba[p+1]=g*gain+tint*(a*seams[i+1]+b*seams[j+1]+c*seams[k+1]);
    rgba[p+2]=blue*gain+tint*(a*seams[i+2]+b*seams[j+2]+c*seams[k+2]);
    rgba[p+3]=255;
    return true;
  }
  function draw(positions:Float32Array,yaw:number,pitch:number,cx:number,cy:number,half:number) {
    const sy=Math.sin(yaw), cyaw=Math.cos(yaw), sp=Math.sin(pitch), cp=Math.cos(pitch);
    const zoom=h/(half*2);
    rgba.fill(0);
    zBuffer.fill(-Infinity);
    for (let p=0;p<positions.length;p+=3) {
      const x=positions[p]*cyaw+positions[p+2]*sy;
      const z=-positions[p]*sy+positions[p+2]*cyaw;
      screen[p]=w*.5+(x-cx)*zoom-.5;
      screen[p+1]=h*.5-(cp*(positions[p+1]-cy)-sp*z)*zoom-.5;
      screen[p+2]=z*cp+positions[p+1]*sp;
    }
    for(let f=0;f<indices.length;f+=3) {
      const i=indices[f],j=indices[f+1],k=indices[f+2];
      const ax=screen[3*i],ay=screen[3*i+1],bx=screen[3*j],by=screen[3*j+1];
      const cx=screen[3*k],cy=screen[3*k+1];
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(area>=-.000001) continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
      const du=(cy-ay)/area,dv=(ay-by)/area;
      for(let y=y0;y<=y1;y++) {
        let b=(x0-ax)*du+(y-ay)*(ax-cx)/area,c=(x0-ax)*dv+(y-ay)*(bx-ax)/area;
        for(let x=x0;x<=x1;x++,b+=du,c+=dv) {
          const a=1-b-c;
          if(a<-.00001 || b<-.00001 || c<-.00001) continue;
          const p=x+w*y,z=a*screen[3*i+2]+b*screen[3*j+2]+c*screen[3*k+2];
          if(z<=zBuffer[p])continue;
          if(shade(4*p,i,j,k,a,b,c))zBuffer[p]=z;
        }
      }
    }
    ctx!.putImageData(image,0,0);
  }
  return {resize,draw};
}
