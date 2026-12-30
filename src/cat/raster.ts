import type { Vector2 } from 'three';
import { eye } from './softwarePaint';

// A vertex in the orthographic lens needs no perspective divide. The lanes
// hold screen XYZ, lit RGB (or cornea UV), object coordinates and a comb plane.
export const stride = 10;
// A projected strand stores x, y, camera z, radius, opacity and RGB.
export const fiberStride = 8;
export interface Lens { gaze: Vector2; blink: number; side?:number; model?:import('../companions/types').HouseModel }

export function createRaster(context: CanvasRenderingContext2D, width: number, height: number) {
  const image = context.createImageData(width, height);
  const rgba = new Uint8ClampedArray(image.data.length);
  const depth = new Float32Array(width * height);

  function clear() {
    depth.fill(-Infinity);
    rgba.fill(0);
  }

  function shadow(cx: number, cy: number, rx: number, ry: number, strength: number) {
    if (strength <= 0) return;
    for (let y = Math.max(0, Math.floor(cy-ry)); y < Math.min(height, cy+ry); y++) {
      const row = 1 - ((y-cy)/ry)**2;
      for (let x = Math.max(0, Math.floor(cx-rx)); x < Math.min(width, cx+rx); x++) {
        const d = row - ((x-cx)/rx)**2;
        if (d <= 0) continue;
        const k = (y*width+x)*4;
        rgba[k] = 76; rgba[k+1] = 40; rgba[k+2] = 21;
        rgba[k+3] += (255-rgba[k+3])*d*d*strength;
      }
    }
  }

  // The lip and whisker tubes are narrower than one pixel at cursor size.
  // Reconstruct their centreline and radius from opposite vertices and use
  // analytic coverage instead of dropping triangles between sample centres.
  function stroke(points: Float32Array, count: number, opacity: number) {
    let x0=0, y0=0, z0=0, r0=0;
    for (let ring=0; ring<count; ring+=7) {
      const a=ring*stride, b=a+3*stride;
      const x1=(points[a]+points[b])*.5, y1=(points[a+1]+points[b+1])*.5;
      const z1=(points[a+2]+points[b+2])*.5;
      let r1=0;
      for (let j=a; j<b; j+=stride) {
        r1=Math.max(r1,Math.sqrt((points[j]-x1)**2+(points[j+1]-y1)**2));
      }
      const dx=x1-x0, dy=y1-y0, len2=dx*dx+dy*dy;
      if (ring && len2>.000001) {
        const pad = 1+Math.max(r0,r1);
        const left=Math.max(0,Math.floor(Math.min(x0,x1)-pad)), right=Math.min(width-1,Math.max(x0,x1)+pad);
        const top=Math.max(0,Math.floor(Math.min(y0,y1)-pad)), bottom=Math.min(height-1,Math.max(y0,y1)+pad);
        for (let y=top; y<=bottom; y++) for (let x=left; x<=right; x++) {
          const t = ((x-x0)*dx+(y-y0)*dy)/len2;
          if (t<0 || t>1) continue;
          const radius = r0+(r1-r0)*t;
          const p = y*width+x;
          if (depth[p]>z0+(z1-z0)*t+.001) continue;
          const d = Math.sqrt((x-x0-dx*t)**2+(y-y0-dy*t)**2);
          const coverage = Math.min(1,2*radius,radius+.5-d)*opacity;
          if (coverage<=0) continue;
          const k = p*4, alpha = coverage+(1-coverage)*rgba[k+3]/255;
          for (let n=0;n<3;n++) rgba[k+n] += (points[a+3+n]-rgba[k+n])*coverage/alpha;
          rgba[k+3] = alpha*255;
        }
      }
      x0=x1; y0=y1; z0=z1; r0=r1;
    }
  }

  // Long hairs would cover a large empty bounding box when viewed on
  // a diagonal. Walk the major axis, blending only the covered pixels.
  // Test the depth of the opaque model without blocking neighbouring hairs.
  function fiber(knots: Float32Array, count: number) {
    for(let j=0; j<(count-1)*fiberStride; j+=fiberStride) {
      const k=j+fiberStride;
      if(knots[j+4]<=0 && knots[k+4]<=0)continue;
      const vertical=Math.abs(knots[k+1]-knots[j+1])>Math.abs(knots[k]-knots[j]);
      const u=vertical?1:0, v=1-u;
      const a=knots[j+u]<knots[k+u]?j:k, b=j+k-a;
      const start=knots[a+u], end=knots[b+u];
      const lo=Math.max(0,Math.ceil(start)), hi=Math.min(vertical?height:width,Math.ceil(end));
      if(lo>=hi)continue;
      const inv=1/(end-start), slope=(knots[b+v]-knots[a+v])*inv;
      const widen=Math.sqrt(1+slope*slope);
      const step=vertical?1:width, limit=vertical?width:height;
      for(let i=lo;i<hi;i++) {
        const t=(i-start)*inv, s=1-t, center=knots[a+v]+(i-start)*slope;
        const z=s*knots[a+2]+t*knots[b+2];
        const r=widen*(s*knots[a+3]+t*knots[b+3]);
        const opacity=s*knots[a+4]+t*knots[b+4];
        const first=Math.max(0,Math.ceil(center-r-.5)), last=Math.min(limit-1,Math.floor(center+r+.5));
        const red=s*knots[a+5]+t*knots[b+5],green=s*knots[a+6]+t*knots[b+6],blue=s*knots[a+7]+t*knots[b+7];
        let p=(vertical?i*width:i)+first*step;
        for(let d=first;d<=last;d++,p+=step) {
          if(depth[p]>z)continue;
          const weight=opacity*Math.min(1,2*r,r+.5-Math.abs(d-center));
          if(weight<=0)continue;
          const off=p*4;
          let q=weight;
          if(rgba[off+3]!==255) {
            const alpha=weight+(1-weight)*rgba[off+3]/255;
            q/=alpha;
            rgba[off+3]=alpha*255;
          }
          rgba[off]+=q*(red-rgba[off]);
          rgba[off+1]+=q*(green-rgba[off+1]);
          rgba[off+2]+=q*(blue-rgba[off+2]);
        }
      }
    }
  }

  function triangles(points: Float32Array, indices: ArrayLike<number>, count: number,
                     fibers: Uint8Array | null, lens: Lens | null) {
    for (let f = 0; f < count; f += 3) {
      const a = indices[f]*stride, b = indices[f+1]*stride, c = indices[f+2]*stride;
      const ax = points[a], ay = points[a+1];
      const bx = points[b], by = points[b+1], cx = points[c], cy = points[c+1];
      const x0 = Math.max(0, Math.ceil(Math.min(ax,bx,cx)));
      const x1 = Math.min(width-1, Math.floor(Math.max(ax,bx,cx)));
      const y0 = Math.max(0, Math.ceil(Math.min(ay,by,cy)));
      const y1 = Math.min(height-1, Math.floor(Math.max(ay,by,cy)));
      if (x1 < x0 || y1 < y0) continue;
      const area = (bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if (Math.abs(area) < 1e-6) continue;
      // Increment the barycentric coordinates along each scan line. Shared
      // vertices, including moving paws and their pads, use one depth buffer.
      const du = (cy-ay)/area, dv = (ay-by)/area;
      const dyU = (ax-cx)/area, dyV = (bx-ax)/area;
      // Use the same projection for every vertex of a triangle to prevent
      // swirls along the curved haunch and the end of the tail.
      const s = points[a+9] === 0 ? 8 : 6, t = points[a+9] === 1 ? 8 : 7;
      for (let y=y0; y<=y1; ++y) {
        let u=(x0-ax)*du+(y-ay)*dyU, v=(x0-ax)*dv+(y-ay)*dyV;
        for (let x=x0; x<=x1; ++x, u+=du, v+=dv) {
          const w = 1-u-v;
          if (w<-.00001 || u<-.00001 || v<-.00001) continue;
          const z = w*points[a+2]+u*points[b+2]+v*points[c+2];
          const p = x+y*width;
          if (z<=depth[p]) continue;
          depth[p] = z;
          const k = p*4;
          const red = w*points[a+3]+u*points[b+3]+v*points[c+3];
          const green = w*points[a+4]+u*points[b+4]+v*points[c+4];
          if (lens) {
            eye(rgba,k,red,green,lens.gaze,lens.blink,lens.model,lens.side);
          } else {
            let nap = 0;
            if (fibers) {
              const tx = (w*points[a+s]+u*points[b+s]+v*points[c+s]) & 511;
              const ty = (w*points[a+t]+u*points[b+t]+v*points[c+t]) & 511;
              const at = ((ty << 9)+tx)*4;
              nap = (fibers[at]+.35*fibers[at+1]-172)*(.171-.00040*red);
            }
            const blue = w*points[a+5]+u*points[b+5]+v*points[c+5];
            rgba[k] = red+nap;
            rgba[k+1] = green+nap;
            rgba[k+2] = blue+nap;
          }
          rgba[k+3] = 255;
        }
      }
    }
  }
  // Resolve thin edges with a one-pixel cross. Use premultiplied coverage on
  // the silhouette so the transparent window stays clean on light and dark
  // desktops. The common opaque case needs no divisions or temporary arrays.
  function present() {
    const dst = image.data, row = width*4;
    dst.set(rgba);
    for (let y=1;y<height-1;++y) {
      const end=(y+1)*row-4;
      for (let i=y*row+4;i<end;i+=4) {
        const l=i-4, r=i+4, t=i-row, b=i+row;
        const a=rgba[i+3]*6, left=rgba[l+3], right=rgba[r+3], up=rgba[t+3], down=rgba[b+3];
        const sum = a+left+right+up+down;
        if (sum===0) continue;
        if (sum===2550) {
          for (let j=0;j<3;j++) {
            dst[i+j]=.1*(rgba[i+j]*6+rgba[l+j]+rgba[r+j]+rgba[t+j]+rgba[b+j]);
          }
        } else {
          for (let j=0;j<3;j++) {
            dst[i+j]=(rgba[i+j]*a+rgba[l+j]*left+rgba[r+j]*right+rgba[t+j]*up+rgba[b+j]*down)/sum;
          }
          dst[i+3]=sum*.1;
        }
      }
    }
    context.putImageData(image,0,0);
  }
  return { clear, shadow, stroke, fiber, triangles, present };
}
