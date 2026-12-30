import { Group, Mesh, MeshBasicMaterial, CatmullRomCurve3, TubeGeometry, Vector3, ShaderMaterial } from 'three';
import type { createCoat } from './coat';
import { foldedEars } from './ears';
import { createEyes } from './eyes';
import { local, ramp, spline, surface } from './surface';

const { exp, abs, max, sin, cos, sqrt, PI } = Math;

// Horizontal sections, traced at the same height in front and profile.
// Each row is [height on sheet, half width, anterior depth, posterior depth].
const rings = [
  [24,0,0,0],[25.8,31,25,26],[31,57,48,48],[39,82,67,66],
  [51,103,84,86],[65,119,99,102],[83,134,113,117],[104,147,123,128],
  [125,157,126,136],[150,165,120,140],[174,169.5,115,141],[191,170,118,139],
  [211,167,130,134],[228,161,133,124],[244,153,135,111],[260,142,134,96],
  [275,126,126,78],[289,100,110,56],[301,67,80,31],[308,36,62,3],[310,0,38,-38],
];

const gaussian = (x: number, y: number) => exp(-(x*x + y*y));

function details(u: number, v: number, depth: number) {
  const x = abs(u);
  const eye = Math.hypot((x-67)/34.8,(v-179)/33);
  const plane = 102.7 - .505*(x-67) + .111*(v-179);
  const socket = (plane-depth-4.2*max(0,1-eye*eye))*(1-ramp(.97,1.62,eye)) +
    2.23*gaussian((eye-1.133)/.211, (v-155)/41);
  const muzzle = 16.8*gaussian((x-22)/25,(v-227)/22);
  const bridge = 14.65*gaussian(x/18,(v-203)/31);
  const groove = -1.85*gaussian(u/3.2,(v-232)/11);
  const smile = -1.929*gaussian((v-236-x*.72)/4,x/27);
  return socket + muzzle + bridge + groove + smile;
}

// Use the same cross sections under the separate lens, lip and whisker roots.
function frontAt(u: number, v: number) {
  let lo = 0, hi = rings.length-1;
  for (let i = 0; i < 15; ++i) {
    const middle = (lo+hi)/2;
    if (spline(rings,middle)[0] < v) lo = middle;
    else hi = middle;
  }
  const [,width,depth] = spline(rings,(lo+hi)/2);
  const c = sqrt(max(0,1-(u/width)**2));
  return depth*c + details(u,v,depth*c)*ramp(.03,.4,c);
}

function skull(small: boolean) {
  return surface(small ? 88 : 208, small ? 60 : 130, (s,t) => {
    const [v,width,anterior,posterior] = spline(rings,t*(rings.length-1));
    const angle = 2*PI*s;
    const c = cos(angle), u = width*sin(angle);
    const x = abs(u), front = ramp(.03,.4,c);
    const z = (anterior+posterior)*.5*c + (anterior-posterior)*.5 + details(u,v,anterior*c)*front;
    // The cheek and the jaw have more volume behind the mouth than the brow.
    const f = ramp(258,310,v);
    const depth = z + (1-f)*(anterior-posterior)*.5*(abs(c)-1);

    const rim = 64 + 51*ramp(78,136,x);
    const underEar = ramp(58,80,x) * gaussian((v-rim)/16, (depth-59)/59);
    const temple = gaussian((x-142)/23, (v-106)/20)*ramp(-46,24,depth);
    const crease = gaussian((x-82)/15,(v-61)/11)*ramp(24,71,depth);
    const mouth = .292*gaussian((v-236-x*.72)/6,x/24) + .156*gaussian(u/4,(v-231)/10);
    const nose = .31*gaussian(x/17,(v-214)/10);
    const shade = Math.max(.182,1 - .656*underEar - .277*temple - .489*crease -
      (mouth+nose)*front - .022*ramp(258,307,v));
    const hollow = 7.91 * gaussian((v-120)/16,(depth-15)/30)*ramp(125,148,x);
    // The folded leaf rests in a shallow recess. Without it, the rounded
    // temple cuts through the rolled hem at the outer end of the ear.
    const socket = ramp(69,116,x)*ramp(36,64,v)*(1-ramp(106,143,v));
    const well = socket*ramp(-17,27,depth);
    const drop = 11.56*well*ramp(64,96,x)*(1-ramp(124,163,x));
    return { point: local(u-Math.sign(u)*(hollow+4.69*well),v,depth-drop), tint: [shade,shade,shade] };
  }, true, true);
}

// A tapered curve, including a fine disappearing tip rather than a blunt tube.
export function stroke(parent: Group | Mesh, points: Vector3[], radius: number, material: MeshBasicMaterial, whisker = false) {
  const path = new CatmullRomCurve3(points);
  const steps = whisker ? 24 : 14, sides = 6;
  const geo = new TubeGeometry(path, steps, radius/170, sides, false);
  const pos = geo.getAttribute('position');
  const p = new Vector3();
  for (let j = 0; j <= steps; ++j) {
    const t = j / steps;
    const center = path.getPointAt(t);
    const w = whisker ? (1-t)**.61 * (.34+.66*ramp(0,.17,t)) : 1-.97*ramp(.25,1,t);
    for (let i = 0; i <= sides; ++i) {
      const k = j*(sides+1) + i;
      p.fromBufferAttribute(pos,k).sub(center).multiplyScalar(w).add(center);
      pos.setXYZ(k,p.x,p.y,p.z);
    }
  }
  const strand = new Mesh(geo,material);
  strand.name = whisker ? 'whisker' : 'lip';
  if (whisker) strand.renderOrder = 3;
  parent.add(strand);
}

function muzzle(head: Group, small: boolean) {
  const outline = new MeshBasicMaterial({color: 0x743e29,transparent:true,opacity:.766});
  const whisker = new MeshBasicMaterial({color: 0xfffcf1, transparent: true, opacity: .648, depthWrite: false});
  const lip = (u: number, v: number) => local(u,v,frontAt(u,v)+.6);
  stroke(head,[lip(0,222),lip(0,228),lip(0,233),lip(0,237)],.833,outline);
  for (const side of [-1,1]) {
    const points = [[0,235],[4,240],[10,245],[18,250],[26,253]];
    stroke(head,points.map(([u,v]) => lip(u*side,v)),.829,outline);
    const hairs = [
      [25,226, 75,228, 129,237, 160,255],
      [34,232, 91,242, 133,270, 151,289],
      [32,237, 70,252, 108,280, 126,301],
      [25,240, 56,257, 79,279, 96,302],
    ];
    for (const [u,v,a,b,c,d,e,f] of hairs.slice(0,small ? 2 : 4)) {
      const base = frontAt(u,v);
      stroke(head,[local(u*side,v,base-1.2),local(a*side,b,base+14),local(c*side,d,base+31),
        local(e*side,f,base+41)],small ? 1.11 : .586,whisker,true);
    }
  }

  const keys = [[205,0,1],[206,11,4],[210,17,8],[214,16,9],[217,12,8],[220,7,7],[225,3,4],[226,0,1]];
  const leather = surface(56,28,(s,t) => {
    const [v,w,depth] = spline(keys,t*(keys.length-1));
    const c = cos(s*2*PI), u = w*sin(s*2*PI);
    const pit = gaussian((abs(u)-10.4)/4.4,(v-215.4-.17*(abs(u)-10.4))/1.72)*max(0,c);
    const cleft = gaussian(u/1.36,(v-220)/5)*max(0,c);
    const tint = 1 - 1.049*pit - .203*cleft - .132*ramp(213,227,v);
    return {point:local(u,v,143.15+(depth+1.91)*c-2.06*pit-cleft),tint:[.938*tint,.565*tint,.444*tint]};
  },true,true);
  const material = new ShaderMaterial({
    vertexColors:true,
    vertexShader: `varying vec3 n, pink;
      void main() {
        n = normalMatrix*normal; pink=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 n, pink;
      void main() {
        vec3 N = normalize(n);
        float l = dot(N,normalize(vec3(-.38,.76,.5)));
        float glow = pow(max(dot(N,normalize(vec3(-.33,.52,.83))),0.),18.);
        gl_FragColor = vec4(pink*(.91+.126*l) + glow*vec3(.073,.115,.102),1.);
      }`,
  });
  const nose = new Mesh(leather,material);
  nose.name = 'nose';
  head.add(nose);
}

export function createHead(coat: ReturnType<typeof createCoat>, small: boolean) {
  const head = new Group();
  head.name = 'head';
  const face = new Mesh(skull(small),coat.face);
  face.name = 'cheeks';
  head.add(face);
  const ears = foldedEars(head,coat.ear,small);
  const eyes = createEyes(head,frontAt,coat.face,small,coat.model);
  muzzle(head,small);
  function expression(t: number, close: boolean, lookX: number, lookY: number) {
    ears(t,close);
    eyes(t,close,lookX,lookY);
  }
  return {head, expression};
}
