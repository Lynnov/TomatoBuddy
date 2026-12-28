import {
  DataTexture, DirectionalLight, HemisphereLight, LinearFilter, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OrthographicCamera, PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import type { Pose } from './actions';
import { createCat } from './rig';
import { studioLight } from './studioLight';

export interface Frame {
  pose: Pose;
  yaw: number;
  lookX?: number;
  lookY?: number;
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

export function createView(canvas: HTMLCanvasElement, small: boolean) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const scene = new Scene();
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
  // A software WebGL path can spend more than a second instancing individual
  // hairs. It still gets the groomed, layered coat used by the small window.
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const driver = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  const software = /swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver/i.test(driver);
  const cat = createCat(small,!small && !software);
  const fill = !small && !software ? studioLight(renderer,camera) : undefined;
  const shadow = groundShadow();
  scene.add(shadow, cat.root, new HemisphereLight(0xfff8f1, 0xffe1d1, 1.58));
  const contacts = [...cat.paws,cat.tail].map(paw => {
    const mark = new Mesh(shadow.geometry, shadow.material.clone());
    mark.rotation.x = -Math.PI / 2;
    mark.scale.set(.262, .291, 1);
    cat.root.add(mark);
    return { paw, mark };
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
  let center = 1.68, extent = 2.06;

  function resize(width: number, height: number, dpr: number) {
    renderer.setPixelRatio(Math.min(2, Math.max(dpr, small ? 2 : 1.5)));
    renderer.setSize(width, height, false);
    fill?.resize();
    const aspect = width / height;
    camera.left = -2 * aspect;
    camera.right = 2 * aspect;
    camera.updateProjectionMatrix();
  }
  function draw({ pose, yaw, lookX = 0, lookY = 0 }: Frame, t: number, blend: number) {
    const standing = pose === 'walk' || pose === 'run' || pose === 'stretch';
    center += ((pose === 'sleep' ? 1.01 : standing ? 1.43 : pose === 'both' ? 1.72 : 1.546) - center) * blend;
    extent += ((standing ? 2.31 : pose === 'sleep' ? 1.77 : pose === 'both' || pose === 'fish' ? 1.98 : 1.839) - extent) * blend;
    camera.zoom = 2 / extent;
    camera.updateProjectionMatrix();
    camera.position.set(0, center + .78, 10);
    camera.lookAt(0, center, 0);
    const turn = yaw - cat.root.rotation.y;
    cat.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
    cat.animate(pose, t, lookX, lookY, blend);
    seat.position.set(cat.haunch.x,.001,cat.haunch.z);
    seat.material.opacity = Math.min(.866,Math.max(0,(1.15-cat.haunch.y)*2));
    for (const { paw, mark } of contacts) {
      mark.position.set(paw.position.x, .001, paw.position.z);
      mark.material.opacity = Math.max(0, 1.246 - paw.position.y * 2.9);
      if (paw === cat.tail) mark.material.opacity = Math.max(0, 1.84-paw.position.y*3.16);
    }
    if (fill) fill.draw(scene);
    else renderer.render(scene, camera);
  }
  function dispose() {
    cat.dispose();
    fill?.dispose();
    contacts.forEach(({ mark }) => mark.material.dispose());
    seat.material.dispose();
    shadow.geometry.dispose();
    shadow.material.map?.dispose();
    shadow.material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, dispose, resize };
}
