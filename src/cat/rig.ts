import {
  Group, InstancedMesh, Material, Mesh, MeshStandardMaterial, SphereGeometry, Vector3,
} from 'three';
import type { Pose } from './actions';
import { createSculpt } from './sculpt';
import { createCoat } from './coat';
import { createHead } from './head';
import { createTail } from './tail';

const { sin, cos, max, abs, PI } = Math;

export function createCat(small = false, individualHairs = !small) {
  const root = new Group();
  const sphere = new SphereGeometry(1, small ? 14 : 28, small ? 10 : 20);
  const coat = createCoat(small,individualHairs);
  const materials = new Map<number, MeshStandardMaterial>();
  function surface(color: number) {
    if (!materials.has(color)) {
      materials.set(color, new MeshStandardMaterial({ color, roughness: 0.84 }));
    }
    return materials.get(color)!;
  }
  function group(parent: Group, name: string, x = 0, y = 0, z = 0) {
    const g = new Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function ball(parent: Group, color: number, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
    const mesh = new Mesh(sphere, surface(color));
    mesh.scale.set(rx, ry, rz);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const { head, expression } = createHead(coat,small || !individualHairs);
  root.add(head);
  const skin = createSculpt(small ? .084 : .047);
  const body = new Mesh(skin.geometry, coat.torso);
  body.name = 'sculpt';
  body.frustumCulled = false;
  root.add(body);
  const belly = new Vector3(), chest = new Vector3(), haunch = new Vector3();
  let lastPose: Pose | undefined, settled = 0;
  const sides = [-1,1].map(side => {
    const label = side < 0 ? 'left' : 'right';
    const limbs = [true, false].map(front => {
      const paw = group(root, (front ? 'front-' : 'hind-') + label);
      const pads = group(paw, 'pads');
      if (front) {
        for (const toe of [-1, 0, 1]) {
          ball(pads, 0xe8978c, toe * 0.109, -0.15, 0.143 - abs(toe) * 0.04, 0.05, 0.045, 0.054);
        }
        ball(pads, 0xd8817b, 0, -0.193, -0.024, 0.12, 0.037, 0.101);
      }
      return { front, paw, pads, shoulder: new Vector3(), elbow: new Vector3() };
    });
    return { side, limbs };
  });

  const fish = group(head, 'fish', 0,-.469,.913);
  ball(fish, 0xee8745, 0.035, 0, 0, 0.33, 0.15, 0.079);
  for (const sign of [-1, 1]) {
    ball(fish, 0xdf6031, -0.31, 0.065 * sign, 0, 0.129, 0.065, 0.048).rotation.z = -0.55 * sign;
  }
  ball(fish, 0x2c2025, 0.218, 0.025, 0.065, 0.028, 0.028, 0.015);
  const tail = createTail(root,coat.tail,small);
  const [left, right] = sides.map(({limbs}) => limbs[0]);
  coat.bindJoints({
    chin:head.position,spine:belly,hip:haunch,tailEnd:tail.tip.position,
    shoulderL:left.shoulder,shoulderR:right.shoulder,footL:left.paw.position,footR:right.paw.position,
  });
  const updateHair = coat.addFuzz(root);
  const target = new Vector3();
  function animate(pose: Pose, t: number, lookX: number, lookY: number, blend: number) {
    const run = pose === 'run', moving = run || pose === 'walk';
    const sleep = pose === 'sleep', stretch = pose === 'stretch', low = sleep || stretch;
    const pet = pose === 'pet', dizzy = pose === 'dizzy', carrying = pose === 'fish';
    const reach = pose === 'drag', both = pose === 'both';
    const step = (run ? 16.5 : 9) * t;
    const breath = sin(2.75 * t) * 0.023;
    const spring = moving ? (run ? 0.18 : 0.053) * abs(sin(step)) : carrying ? 0.13 * abs(sin(4 * t)) : 0;
    const bow = stretch ? 0.12 * cos(2.9 * t) : 0;
    const h = low ? (stretch ? 1.08 + bow : 1.01) : moving ? 1.832 : both ? 2.614 : reach ? 2.26 : pet ? 2.298 : 2.437;
    const z = low ? 0.81 : moving ? 0.905 : both ? 0.19 : 0.24;
    const sway = dizzy ? 0.23 * sin(8 * t) : pet ? 0.115 * sin(4.8 * t) : 0;
    const smooth = (a: number, b: number) => a + (b - a) * blend;
    const bob = pet ? sin(4 * t) * 0.055 : 0;
    head.position.lerp(target.set(sway, h + spring + breath + bob, z), blend);
    head.rotation.x = smooth(head.rotation.x, sleep ? 0.18 : pet ? -0.225 : -0.075 + lookY * 0.18 + (moving ? sin(step * 2) * 0.04 : bow));
    head.rotation.y = smooth(head.rotation.y, sleep ? -0.26 : dizzy ? sin(9 * t) * 0.39 : lookX * 0.34 + 0.044 * sin(t * 1.64));
    head.rotation.z = smooth(head.rotation.z, dizzy ? 0.36 * cos(8 * t) : pet ? 0.21 * sin(4.8 * t) : sleep ? 0.12 : carrying ? 0.13 : -0.035 * sin(1.73 * t));
    settled = pose === lastPose ? settled + blend : 0;
    lastPose = pose;
    const rebuild = moving || stretch || carrying || both || pose === 'paw' || pose === 'other-paw' || settled < 4;
    if (rebuild) {
      const horizontal = low || moving;
      coat.seated.value = smooth(coat.seated.value,Number(!horizontal));
      chest.lerp(target.set(0,(low ? .58 : moving ? 1.06 : both ? 1.453 : 1.284)+spring, horizontal ? .39 : .075),blend);
      haunch.lerp(target.set(horizontal ? 0 : .177,(sleep ? .602 : stretch ? 1.29 : moving ? 1.07 : .637)+spring,horizontal ? -.69 : -.543),blend);
      belly.lerpVectors(chest,haunch,.51);
      skin.begin();
      // Blend the anatomical volumes as well as joint positions. Replacing
      // all four radii in one frame causes a pop when cursor motion starts.
      const mix = (walking: number, sitting: number) => walking + (sitting-walking)*coat.seated.value;
      skin.volume(haunch.x,haunch.y,haunch.z,mix(.667,1.088),mix(.628,.954),mix(.699,.936),.20);
      skin.volume(belly.x,belly.y,belly.z+mix(0,-.106),mix(.632,.986),mix(.603,1.034),mix(.753,.979),mix(.27,.274));
      skin.volume(chest.x,chest.y,chest.z,mix(.672,.889),mix(.627,.689),mix(.637,.798),mix(.24,.231));
      skin.volume(0,chest.y+mix(.295,.355),chest.z+mix(.127,-.117),
        mix(.566,.752),mix(.589,.634),mix(.479,.82),mix(.183,.212));
    }
    fish.visible = carrying;
    fish.rotation.z = sin(5.5 * t) * 0.13;

    expression(t,sleep || pet || (dizzy && sin(t*11)>0),lookX,lookY);
    for (const { side, limbs } of sides) {
      if (!rebuild) continue;
      for (const { front, paw, pads, shoulder, elbow } of limbs) {
        const raised = front && (both || reach || (side === -1 ? pose === 'paw' : pose === 'other-paw'));
        const beat = step + (side === 1 ? (run ? 0.78 : PI) : 0) + (front ? 0 : PI + 0.6);
        const stride = moving ? -(run ? 0.505 : 0.37) * cos(beat) : 0;
        const lift = moving ? (run ? 0.38 : 0.24) * max(0, sin(beat)) : 0;
        const swing = 0.5 + 0.5 * sin(8 * t + 0.2);
        const px = raised ? (reach ? 0.24 : both ? 0.81 : 0.875) : moving || low ? 0.321 : front ? .212 : .546;
        const py = raised ? (reach ? 1.08 : (both ? 1.448 : 1.274) + 0.258 * swing) : .134 + lift;
        const pz = raised ? (reach ? 1.306 : 0.993 + 0.21 * swing) :
          front ? (stretch ? 1.833 : sleep ? 1.39 : moving ? .548 : .64) : moving || low ? -.79 : .197;
        paw.position.lerp(target.set(px * side - (!moving && !low && !raised && front ? .054 : 0), py, pz + stride), blend);
        paw.rotation.x = smooth(paw.rotation.x, raised ? (reach ? -0.75 : -1.67) : lift * 0.7);
        paw.rotation.z = smooth(paw.rotation.z, raised ? -side * (0.28 + 0.25 * sin(8 * t)) : 0);
        const sx = front ? (moving || low ? .36 : .442) : moving || low ? .353 : .608;
        const sy = front ? (low ? 0.61 : 1.081) : stretch ? 1.32 : sleep ? 0.61 : moving ? 1.09 : 0.827;
        const sz = front ? (low || moving ? .44 : .614) : moving || low ? -.72 : -.294;
        shoulder.lerp(target.set(sx * side, sy + spring + breath, sz), blend);
        elbow.lerpVectors(shoulder, paw.position, 0.55);
        elbow.z += front ? (raised ? .12 : -.026) : (moving ? .155 : .121);
        elbow.x += side * (front ? -.025 : .064);
        skin.limb(shoulder, elbow, front ? .314 : .303+.065*coat.seated.value, front ? .206 : .243, .174);
        skin.limb(elbow, paw.position, front ? .206 : .23, front ? .138 : .157, .092);
        const p = paw.position;
        pads.visible = raised;
        skin.volume(p.x, p.y, p.z, raised ? .233 : .224, raised ? .242 : .179, raised ? .192 : .255, .049);
        if (!small && !raised) {
          for (const toe of [-1, 0, 1]) {
            skin.volume(p.x + toe*.131,p.y-.003,p.z+.191-abs(toe)*.031,.094,.156,.135,.041);
          }
        }
      }
    }
    if (rebuild) skin.finish();
    tail.animate(t,blend,moving || stretch,run,sleep,spring);
    updateHair(skin.vertexCount,rebuild);
  }

  function dispose() {
    const geometries = new Set<Mesh['geometry']>();
    const surfaces = new Set<Material>();
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return;
      if (obj instanceof InstancedMesh) obj.dispose();
      geometries.add(obj.geometry);
      for (const mat of [obj.material].flat()) surfaces.add(mat);
    });
    geometries.forEach(geometry => geometry.dispose());
    surfaces.forEach(surface => surface.dispose());
    coat.flock.dispose();
  }
  const paws = sides.flatMap(side => side.limbs.map(limb => limb.paw));
  return { root, paws, tail: tail.tip, haunch, get vertexCount() { return skin.vertexCount; }, animate, dispose };
}
