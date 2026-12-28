import {
  DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ShaderMaterial,
  Group, Mesh, Vector3,
} from 'three';
import { bib } from './bib';

// Display-referred swatches from the painted turnaround. Both the live sculpt
// and the static parts use the same studio light and the same scale of flock.
export const apricot = [0.903, 0.657, 0.429];
export const sable = [0.359, 0.296, 0.278];

export function mixColor(a: number[], b: number[], t: number) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

function fibers() {
  // Tileable brushed noise. Its mip chain turns the short fibres into a soft
  // nap at cursor sizes, without crawling when the cat moves by one pixel.
  const n = 256;
  let seed = 12467;
  const noise = new Float32Array(n * n);
  for (let i = 0; i < noise.length; ++i) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = (seed >>> 24);
  }
  const get = (x: number, y: number) => noise[((y & 255) << 8) | (x & 255)];
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) {
    const p = 4 * (y * n + x);
    const l = x + Math.round(2 * Math.sin(y * Math.PI / 16 + Math.sin(x * Math.PI / 32)));
    data[p] = 128 + (get(l, y-2) + get(l, y-1) + get(l, y)*1.5 + get(l, y+1) + get(l, y+2) - 704) * 0.37;
    data[p+1] = get(x + 73, y + 41);
    data[p+2] = get(x, y);
    data[p+3] = 255;
  }
  const tex = new DataTexture(new Uint8Array(data.buffer), n, n);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = tex.needsUpdate = true;
  return tex;
}

const portrait = `
  uniform float blink;
  // u and v are measured from the centre line and top of the design sheet.
  vec3 markings(vec3 p, float tuft) {
    float u = p.x;
    float x = abs(u);
    float y = 166. - p.y;
    float z = p.z;
    float w = 1.56*sin(u*.127+y*.08) + .96*cos(y*.244+z*.13) + .7*sin(u*.38+z*.1) + tuft*6.5;
    float side = 1. - smoothstep(-64.,92.,z);
    float edge = 108. + 38.*exp(-pow(abs(x-25.)*.035,2.)) + 89.*side + 11.*side*side + w*1.45;
    // Apricot lightning bolt in the dark crown, flanked by two lighter wisps.
    float middle = 9. + 5.*cos((y-61.)*.061) - (y-68.)*.17;
    float bolt = min(18. + 0.12*(y-86.), (y-62.)*.65) - abs(u-middle);
    float tuftEdge = min(8.,(y-101.)*.42) - abs(x - (38.-(y-100.)*.22));
    float cap = min(edge-y, max(75.-z, min(-bolt, -tuftEdge) + w*.58));
    // Small spot over the very top of the head, visible again at the nape.
    float spot = length(vec2((u+17.+.07*z)*2.92,z*.696)) - 65. + w*2.;
    cap = min(cap,spot);
    vec3 honey = mix(vec3(.892,.688,.486),vec3(.866,.624,.418),smoothstep(125.,228.,y));
    vec3 dark = vec3(.355,.297,.282);
    float sweep = 168. + .188*(x-97.) + .0037*(x-98.)*(x-98.) + 3.8*smoothstep(103.,136.,x);
    float width = (6.+3.1*smoothstep(109.,139.,x))*smoothstep(23.,68.,z);
    float stripe = min(width-abs(y-sweep+w*.56),min(x-85.,(z-31.)*.42));
    vec3 marking = mix(honey,dark,smoothstep(-8.,8.,cap));
    marking = mix(marking,dark,smoothstep(-5.,6.,stripe)*.783);
    // Ivory blaze from the nose bridge into the white bib.
    float d = y-124.;
    float blaze = min(d*.58,d*(.153+max(0.,d)*.00428)-abs(u+.68*sin(y*.09)));
    float jaw = 245.-.0047*(x-105.)*(x-105.);
    float white = max(min(blaze,z-87.),y-mix(jaw,204.,side*.917));
    white = min(white, 111.+z+.0014*x*x + w);
    vec3 fur = mix(marking,vec3(.995,.919,.84),smoothstep(-10.,10.,white + w*.62));
    vec2 freckle = vec2(x-32., y-227.-.169*(x-32.));
    vec2 pore = mod(freckle+3.,6.)-3.;
    float muzzle = 1.-smoothstep(2.,19.,length(freckle));
    fur *= 1.-.084*(1.-smoothstep(.32,1.72,length(pore)))*muzzle*smoothstep(89.,115.,z);
    float dist = length(vec2((x-67.)/35.,(y-179.)/33.5));
    float shadow = 1. - smoothstep(.90,1.23,dist);
    float brow = 1. - smoothstep(.8,1.49,dist);
    float socket = .429*shadow + .173*brow*(1.-smoothstep(147.,198.,y));
    return fur * (1. - socket*smoothstep(54.,85.,z)*(1.-.88*blink));
  }`;

const vertexShader = `
  varying vec3 coat, point, facing, axis;
  void main() {
    coat = color;
    point = position * 170.;
    axis = normal;
    facing = normalMatrix * normal;
    vec3 tuft = position;
    #ifdef FUZZ
      // A short displaced surface catches grazing light and softens the join
      // between the freely turning head, folded ear and chest.
      vec3 brush = vec3(.21*position.x,-.45,.035);
      #ifdef PORTRAIT
        brush += vec3(.46*position.x,.43*position.y,0.);
      #endif
      tuft += .00755*(normal + brush);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(tuft,1.);
  }`;

const fragmentShader = `
  uniform sampler2D flock;
  varying vec3 coat, point, facing, axis;
  #ifdef PORTRAIT
  ${portrait}
  #elif defined(TORSO)
  ${bib}
  #endif
  void main() {
    vec3 N = normalize(facing);
    if (!gl_FrontFacing) N = -N;
    vec3 weights = pow(abs(normalize(axis)),vec3(4.));
    weights /= max(dot(weights, vec3(1.)),.001);
    vec3 p = point;
    #ifdef PORTRAIT
      p.x *= 1. + .0016*p.y;
      p.y -= .0008*p.x*p.x;
    #else
      p.x += .085*p.y;
    #endif
    p += 1.2*sin(p.yzx*.17+p.xyz*.081);
    vec3 grain = texture2D(flock,p.zy*.0055).rgb*weights.x
               + texture2D(flock,p.xz*.0055).rgb*weights.y
               + texture2D(flock,p.xy*.0055).rgb*weights.z - .5;
    float nap = grain.x + .14*grain.y;
    vec3 paint = coat;
    #ifdef PORTRAIT
      paint *= markings(point,nap);
    #elif defined(TORSO)
      paint *= coatPattern(point/170.,normalize(axis),nap);
    #endif
    // Diffuse softbox, warm bounce from the ground, grazing velvet sheen.
    float light = dot(N, normalize(vec3(-.302,.794,.612)));
    float key = smoothstep(-.94,.85,light);
    float rim = pow(1.-clamp(N.z,0.,1.),3.);
    float top = clamp(.55+.55*N.y,0.,1.);
    vec3 col = paint * mix(vec3(.746,.677,.612),vec3(1.015,1.004,.992),key);
    col += (.019*key*key + (.038+.148*top)*rim) * vec3(1.,.92,.85);
    col += (nap*(.077+.049*top) + grain.z*.017)*(1.-.44*paint.r);
    #ifdef FUZZ
      float opacity = smoothstep(-.187,.227,nap+.116*grain.z)*(.374+.196*rim)*smoothstep(.012,.19,N.z);
      #ifdef PORTRAIT
        // Keep the wet parts of the muzzle and eyes clear of the outer nap.
        vec2 face = vec2(abs(point.x),point.y);
        float eye = length(face-vec2(67.,-13.));
        float muzzle = length(face-vec2(0.,-52.));
        opacity *= mix(1.,smoothstep(30.,37.,eye)*smoothstep(17.,24.,muzzle),smoothstep(56.,97.,point.z));
      #endif
      gl_FragColor = vec4(col+.039*top,opacity);
    #else
      gl_FragColor = vec4(col,1.);
    #endif
  }`;

export function createCoat() {
  const flock = fibers();
  const material = (defines: Record<string, number>) => new ShaderMaterial({
    uniforms: { flock: { value: flock } }, defines,
    vertexShader, fragmentShader, vertexColors: true, side: DoubleSide,
  });
  const torso = material({ TORSO: 1 });
  const seated = { value: 1 };
  function bindJoints(joints: Record<string,Vector3>) {
    for (const [key, value] of Object.entries(joints)) torso.uniforms[key] = { value };
    torso.uniforms.seated = seated;
  }
  function addFuzz(root: Group) {
    const layers = new Map<ShaderMaterial,ShaderMaterial>();
    const base: Mesh[] = [];
    root.traverse(item => {
      if (item instanceof Mesh && item.material.uniforms?.flock?.value === flock) base.push(item);
    });
    for (const mesh of base) {
      if (!(mesh.material instanceof ShaderMaterial)) continue;
      if (!layers.has(mesh.material)) {
        layers.set(mesh.material, new ShaderMaterial({
          vertexShader, fragmentShader, vertexColors: true, transparent: true, depthWrite: false,
          defines: {...mesh.material.defines,FUZZ:1}, uniforms:mesh.material.uniforms,
        }));
      }
      const nap = new Mesh(mesh.geometry,layers.get(mesh.material)!);
      nap.name = 'nap';
      nap.frustumCulled = mesh.frustumCulled;
      nap.renderOrder = 1;
      mesh.add(nap);
    }
  }
  return { flock, torso, seated, bindJoints, addFuzz, body: material({}), face: material({ PORTRAIT: 1 }) };
}
