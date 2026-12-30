import {
  Color, InstancedBufferGeometry, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, Vector3,
} from 'three';
import { facialFeatures } from './breed';
import { createCat } from './rig';
import { createStage, type Frame } from './stage';
import { createRaster, stride, type Lens } from './raster';
import { body, portrait } from './softwarePaint';
import { softwareRagdoll } from './softwareRagdoll';
import { ramp } from './surface';
import { createStudioSoftware } from '../companions/studio/software';
import { tutu } from '../companions/studio/tutu';
import type { HouseModel } from '../companions/types';

type Cat = ReturnType<typeof createCat>;
type Raster = ReturnType<typeof createRaster>;

// Fallback for a WebView with no WebGL 2 context. Keep the same skeleton,
// surface nets, eyelids, ears and tail. Canvas is only the output framebuffer.
function prepare(mesh: Mesh, cat: Cat) {
  const { geometry, material, name } = mesh;
  const { position, normal, color, uv, lid } = geometry.attributes;
  const indices = geometry.index!.array;
  const points = new Float32Array(position.count * stride);
  const pigment = new Float32Array(position.count * 3);
  const uniforms = material instanceof ShaderMaterial ? material.uniforms : {};
  const fibers: Uint8Array | null = uniforms.flock?.value.image.data ?? null;
  const lens: Lens | null = lid ? { gaze: uniforms.gaze.value, blink: 0, model:cat.model, side:uniforms.side?.value } : null;
  const flat = material instanceof MeshBasicMaterial;
  const opacity = flat ? material.opacity : 1;
  const base = flat || material instanceof MeshStandardMaterial
    ? material.color.clone().convertLinearToSRGB() : new Color(1,1,1);
  const head = name === 'cheeks';
  const longhair=head && cat.model==='ragdoll' && !!cat.root.getObjectByName('ruff');
  const ear = name === 'fold' || name.startsWith('drop-') || name.startsWith('pinna-');
  const design=facialFeatures(cat.model);
  const socket = head ? new Float32Array(position.count) : null;
  const dynamic = name === 'sculpt';
  const matrix = new Matrix4(), normals = new Matrix3();
  const joints = dynamic ? {
    spine: uniforms.spine.value, chin: uniforms.chin.value, seated: 1,
    footL: uniforms.footL.value, footR: uniforms.footR.value,
    shoulderR: uniforms.shoulderR.value, tailEnd: uniforms.tailEnd.value,
  } : null;
  let revision = -1;
  for (let i=0; i<position.count && !dynamic; ++i) {
    if (socket && (design || cat.model==='pudding')) {
      const [spacing,level,rx,ry,lift]=design?.eye??[79,179,35,33.5,0];
      const dx=(Math.abs(position.getX(i)*170)-spacing)/rx;
      const dy=(position.getY(i)*170+level-166-dx*lift)/ry;
      const r=Math.hypot(dx,dy);
      socket[i]=(.241+.293*ramp(-.69,.81,dy))*(1-ramp(.926,1.482,r))*ramp(54,86,position.getZ(i)*170);
      pigment[3*i]=color.getX(i);pigment[3*i+1]=color.getY(i);pigment[3*i+2]=color.getZ(i);
    } else if (socket) {
      socket[i] = portrait(pigment, i*3, position.getX(i), position.getY(i), position.getZ(i), color.getX(i));
    } else if (color) {
      pigment[i*3]=color.getX(i); pigment[i*3+1]=color.getY(i); pigment[i*3+2]=color.getZ(i);
    } else base.toArray(pigment,i*3);
  }
  function render(raster: Raster, camera: Matrix4, scale: number, cx: number, cy: number) {
    if (!mesh.visible || !mesh.parent?.visible) return;
    const m = matrix.multiplyMatrices(camera,mesh.matrixWorld).elements;
    const n = normals.getNormalMatrix(matrix).elements;
    const count = dynamic ? cat.vertexCount : position.count;
    if (lens) lens.blink = uniforms.blink.value;
    if (joints && geometry.index!.version !== revision) {
      joints.seated = uniforms.seated.value;
      for (let i=0; i<count; ++i) {
        if(design || cat.model==='pudding') {
          pigment[3*i]=color.getX(i);pigment[3*i+1]=color.getY(i);pigment[3*i+2]=color.getZ(i);
        } else body(pigment,3*i,position.getX(i),position.getY(i),position.getZ(i),joints);
      }
      revision = geometry.index!.version;
    }
    for (let i=0, j=0, p=0; i<count; ++i,j+=stride,p+=3) {
      let x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      if (lens) {
        x += (lid.getX(i)-x)*lens.blink;
        y += (lid.getY(i)-y)*lens.blink;
        z += (lid.getZ(i)-z)*lens.blink;
      }
      points[j] = cx+scale*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      points[j+1] = cy-scale*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      points[j+2] = m[2]*x+m[6]*y+m[10]*z+m[14];
      if (lens) {
        points[j+3] = uv.getX(i);
        points[j+4] = uv.getY(i);
        continue;
      }
      let r = pigment[p], g = pigment[p+1], b = pigment[p+2];
      if (fibers && cat.model==='cloud') {
        const v=.26*r+.6*g+.14*b;
        const band=1-ramp(.55,.89,v), shade=.248*(v-.26),tip=.288*(v-.79);
        const blaze=head?(1-ramp(.01,.571,Math.abs(x)*170/113-.22*ramp(-.1,.7,-y*1.7)))*ramp(76,125,z*170)*.71:0;
        const lining=ear?ramp(.266,.441,r-b)*.62:0;
        const smoke=band*(1-blaze-lining),pearl=1-blaze-lining-smoke;
        r=(.435+shade)*smoke+(.881+tip)*pearl+.988*blaze+.823*lining;
        g=(.499+shade)*smoke+(.909+tip)*pearl+.99*blaze+.587*lining;
        b=(.619+shade)*smoke+(.969+tip)*pearl+blaze+.659*lining;
      }
      let key=1, light=1, sheen=0;
      if (!flat) {
        const a=normal.getX(i), h=normal.getY(i), c=normal.getZ(i);
        const nx=n[0]*a+n[3]*h+n[6]*c, ny=n[1]*a+n[4]*h+n[7]*c, nz=n[2]*a+n[5]*h+n[8]*c;
        const inv = 1/Math.sqrt(Math.max(1e-8,nx*nx+ny*ny+nz*nz));
        key = ramp(-.94,1,(-.326*nx+.717*ny+.614*nz)*inv);
        const top = Math.min(1,Math.max(0,.56+.56*ny*inv));
        const rim = (1-Math.min(1,Math.abs(nz)*inv))**2;
        if (fibers) {
          const velvet = 1-ramp(.4,.752,r);
          light -= velvet*(ear ? .041+.212*(1-ramp(-.182,.376,z)) : .117+.181*(1-ramp(-.89,.37,z)));
          sheen = (.009+.022*top)*key+rim*(.017+.098*top)+velvet*(.046*top**4+.047*rim);
          if (socket) {
            light *= 1-socket[i]*(1-.93*uniforms.blink.value);
            key = Math.max(key,(1-ramp(-.85,-.552,y))*.52);
            if(longhair) {
              // Fade the base coat into the pale nape and the reflected
              // light on the chin, underneath the translucent locks.
              const nape=ramp(.115,.34,-y)*(1-ramp(.17,.54,z));
              r+=.124*nape;g+=.169*nape;b+=.189*nape;
              const chin=ramp(.412,.588,-y)*ramp(.28,.54,z)*ramp(.61,.891,r);
              key=Math.max(key,.735*chin,.752*nape);
            }
            key = Math.max(key,ramp(.2,.49,z)*ramp(-.012,.14,y)*.835*(1-velvet));
          }
          // Anchor the nap to the surface, not to the display or the camera.
          points[j+6] = x*281+2.3*Math.sin(y*29+z*17);
          points[j+7] = y*281+2.2*Math.sin(z*23+x*42);
          points[j+8] = z*281+2.1*Math.sin(x*37+y*27);
          points[j+9] = Math.abs(a)>Math.abs(c) ? Math.abs(h)>Math.abs(a) ? 1 : 0 : Math.abs(h)>Math.abs(c) ? 1 : 2;
        } else light = 1.02;
      }
      points[j+3] = 255*(r*light*(.748+.25*key)+sheen);
      points[j+4] = 255*(g*light*(.626+.374*key)+sheen*.933);
      points[j+5] = 255*(b*light*(.568+.432*key)+sheen*.852);
    }
    if (flat) raster.stroke(points,position.count,opacity);
    else raster.triangles(points,indices,Math.min(indices.length,geometry.drawRange.count),fibers,lens);
  }
  return { render, transparent: opacity < 1 };
}

export function createSoftwareView(canvas: HTMLCanvasElement, small: boolean, model:HouseModel='suki') {
  if(model==='tutu')return createStudioSoftware(canvas,small,tutu);
  // Keep the CPU rasterizer's output in a readable backing store. With the
  // default accelerated canvas, virtual macOS 27 accepts putImageData but
  // loses the pixels when WebKit composites or snapshots the page.
  const context = canvas.getContext('2d', { alpha: true, willReadFrequently: true });
  if (!context) throw new Error('No drawing surface');
  // Both windows use the same local guides. The cursor keeps its compact
  // skin and softwareRagdoll halves the strokes on its 256px backing store.
  const longhair=model==='ragdoll';
  const cat = createCat(small,false,model,longhair?36:0);
  const locks=longhair?softwareRagdoll(cat.root):null;
  const stage = createStage(cat);
  const parts: ReturnType<typeof prepare>[] = [];
  cat.root.traverse(obj => {
    if (obj instanceof Mesh && obj.name!=='nap' && !(obj.geometry instanceof InstancedBufferGeometry))
      parts.push(prepare(obj,cat));
  });
  parts.sort((a,b) => Number(a.transparent)-Number(b.transparent));
  const contact = new Vector3();
  const paws = [...cat.paws, cat.tail];
  let raster: Raster;
  function resize(width: number, height: number, dpr: number) {
    const scale = Math.min(Math.min(2,Math.max(1.6,dpr)),576/Math.max(width,height));
    canvas.width = Math.max(1,Math.round(width*scale));
    canvas.height = Math.max(1,Math.round(height*scale));
    raster = createRaster(context!,canvas.width,canvas.height);
    stage.resize(width,height);
  }
  function draw(frame: Frame, t: number, blend: number) {
    stage.draw(frame,t,blend);
    cat.root.updateMatrixWorld(true);
    stage.camera.updateMatrixWorld(true);
    const camera = stage.camera.matrixWorldInverse;
    const scale = canvas.height*stage.camera.zoom/4;
    const cx=canvas.width/2, cy=canvas.height/2;
    raster.clear();
    contact.set(0,0,0).applyMatrix4(camera);
    raster.shadow(cx,cy-contact.y*scale,1.91*scale,.142*scale,.298);
    for(const paw of paws) {
      contact.copy(paw.position);
      contact.y = .001;
      contact.applyMatrix4(cat.root.matrixWorld).applyMatrix4(camera);
      raster.shadow(cx+scale*contact.x,cy-scale*contact.y,.54*scale,.053*scale,
        paw===cat.tail ? 1.35-paw.position.y*2.82 : .819-paw.position.y*2.22);
    }
    locks?.contact(raster,camera,scale,cx,cy);
    let i=0;
    for(;i<parts.length && !parts[i].transparent;i++)parts[i].render(raster,camera,scale,cx,cy);
    locks?.render(raster,camera,scale,cx,cy);
    for(;i<parts.length;i++)parts[i].render(raster,camera,scale,cx,cy);
    raster.present();
  }
  return { resize, draw, dispose: cat.dispose };
}
