import {
  DataTexture, DirectionalLight, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import { createStage, type Frame } from './stage';
export type { Frame } from './stage';
import { createCat } from './rig';
import { createStudioView } from '../companions/studio/scene';
import { tutu } from '../companions/studio/tutu';
import type { HouseModel } from '../companions/types';
import { isBreed } from './breed';
import { studioLight } from './studioLight';

// Keep the longhair silhouette at cursor scale and on software WebGL
// without paying for the full guard coat. Software drivers also use the
// compact skin, leaving more of the frame budget for the moving locks.
export function createWebGLCat(small:boolean,software:boolean,model:Exclude<HouseModel,'tutu'>) {
  const compact=small || (software && model==='ragdoll');
  const stride=model==='ragdoll' && compact ? (software?24:6) : 0;
  const cat=createCat(compact,!small && !software,model,stride);
  // The skin already carries the short nap. Skip the two extra
  // full-surface passes on this software path, retaining the locks.
  if(software && model==='ragdoll')cat.root.traverse(part=>{
    if(part.name==='nap')part.visible=false;
  });
  return cat;
}

function groundShadow() {
  const data = new Uint8Array(64 * 64 * 4);
  for (let j = 0; j < 64; j++) {
    for (let i = 0; i < 64; i++) {
      const radius = Math.hypot(i - 31.5, j - 31.5) / 32;
      data.set([255, 255, 255, Math.round(Math.max(0, 1 - radius ** 2) ** 2 * 185)], (64 * j + i) * 4);
    }
  }
  const map = new DataTexture(data, 64, 64);
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const plane = new Mesh(new PlaneGeometry(3.85, 3.64), new MeshBasicMaterial({
    map, color: 0x4c2815, transparent: true, opacity: .364, depthWrite: false,
  }));
  plane.rotation.x = -Math.PI / 2;
  return plane;
}

export function createView(canvas: HTMLCanvasElement, small: boolean, model:HouseModel='suki') {
  if(model==='tutu')return createStudioView(canvas,small,tutu);
  const options: WebGLContextAttributes = { alpha: true, antialias: true, powerPreference: 'low-power' };
  // Some virtual Macs expose the WebGL 2 interface but immediately return a
  // lost context. Reject it before Three reads a null shader precision table.
  const gl = canvas.getContext('webgl2',options);
  if (!gl || gl.isContextLost() || !gl.getContextAttributes() ||
      !gl.getShaderPrecisionFormat(gl.VERTEX_SHADER,gl.HIGH_FLOAT)) {
    throw new Error('No usable WebGL 2 context');
  }
  const renderer = new WebGLRenderer({ canvas, context: gl, ...options });
  const scene = new Scene();
  // A software WebGL path can spend more than a second instancing individual hairs.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const driver = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  const software = /swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver/i.test(driver);
  const cat = createWebGLCat(small,software,model);
  const stage = createStage(cat);
  const nape = model==='ragdoll' ? cat.root.getObjectByName('head') : undefined;
  const fill = !small && !software ? studioLight(renderer,stage.camera,isBreed(model),nape) : undefined;
  let useFill = !!fill;
  let checkFrame = true;
  let shaderFailed = false;
  renderer.debug.onShaderError = () => { shaderFailed = true; };
  const shadow = groundShadow();
  scene.add(shadow, cat.root, new HemisphereLight(0xfff8f1, 0xffe1d1, 1.58));
  const contacts = [...cat.paws,cat.tail].map(paw => {
    const mark = new Mesh(shadow.geometry, shadow.material.clone());
    mark.rotation.x = -Math.PI / 2;
    const foot = paw!==cat.tail;
    const ragdollFoot = model==='ragdoll' && foot;
    const offset = isBreed(model) && foot ? (ragdollFoot ? .183 : .086) : 0;
    // Tucked hind toes sit partly inside the haunch shadow.
    const strength = ragdollFoot ? (paw.name.startsWith('hind-') ? .62 : 1.08) : 1;
    if (ragdollFoot) mark.scale.set(.216,.29,1);
    else mark.scale.set(.262,.291,1);
    cat.root.add(mark);
    return { paw, mark, offset, strength };
  });
  function light(x: number, y: number, z: number, color: number, strength: number) {
    const lamp = new DirectionalLight(color, strength);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  }
  light(-4, 6, 4, 0xfff5e3, 2.01);
  const seat = new Mesh(shadow.geometry, shadow.material.clone());
  seat.rotation.x = -Math.PI/2;
  seat.scale.set(.859,.692,1);
  cat.root.add(seat);
  light(4, 1, 3, 0xe3edff, 0.66);
  light(2, 3, -4, 0xffe4c0, 3.22);
  if (fill) {
    // Custom shaders already output display colours. Make the built-in pad,
    // fish and whisker shaders do the same before the intermediate pass.
    scene.traverse(item => {
      if (!(item instanceof Mesh)) return;
      const material = item.material;
      if (material instanceof MeshBasicMaterial || material instanceof MeshStandardMaterial) {
        material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <colorspace_fragment>',
            'gl_FragColor = sRGBTransferOETF(gl_FragColor);');
        };
      }
    });
  }

  // A WebGL 2 object can exist even when the WebView cannot draw to its
  // framebuffer. Check only our own canvas on the first frame after sizing.
  function painted() {
    if (!gl || shaderFailed || gl.isContextLost()) return false;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const side = Math.min(96,Math.floor(Math.min(w,h)*.55));
    if (side < 2) return true;
    const pixels = new Uint8Array(side*side*4);
    gl.readPixels((w-side)>>1, (h-side)>>1, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let count = 0;
    for (let i=0; i<pixels.length; i+=4) {
      if (pixels[i+3]>144 && pixels[i]>21 && ++count>side*side*.018) return true;
    }
    return false;
  }
  function resize(width: number, height: number, dpr: number) {
    renderer.setPixelRatio(Math.min(2, Math.max(dpr, small ? 2 : 1.5)));
    renderer.setSize(width, height, false);
    fill?.resize();
    stage.resize(width,height);
    checkFrame = true;
  }
  function draw(frame: Frame, t: number, blend: number) {
    stage.draw(frame, t, blend);
    seat.position.set(cat.haunch.x,.001,cat.haunch.z);
    seat.material.opacity = Math.min(.866,Math.max(0,(1.15-cat.haunch.y)*2));
    for (const { paw, mark, offset, strength } of contacts) {
      mark.position.set(paw.position.x+offset*Math.sin(paw.rotation.y), .001, paw.position.z+offset);
      mark.material.opacity = paw === cat.tail
        ? Math.max(0, 1.84-paw.position.y*3.16)
        : strength * Math.max(0, 1.246 - paw.position.y * 2.9);
    }
    if (useFill && fill) {
      fill.draw(scene);
      if (checkFrame && !painted()) useFill = false;
    }
    if (!useFill) {
      renderer.render(scene, stage.camera);
      if (checkFrame && !painted()) throw new Error('WebGL could not draw the cat');
    }
    checkFrame = false;
  }
  function dispose() {
    // The rig owns the seat and contacts, including their shared plane
    // geometry. Only the original material and texture live outside it.
    cat.dispose();
    fill?.dispose();
    shadow.material.map?.dispose();
    shadow.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, dispose, resize };
}
