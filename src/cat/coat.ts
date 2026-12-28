import { DoubleSide, Group, InstancedMesh, Mesh, ShaderMaterial, Vector3 } from 'three';
import { bib } from './bib';
import { fibers, groomFragment, groomVertex } from './groom';
import { guardHairs, guardVertex } from './guard';

// Display-referred swatches from the painted turnaround. Both the live sculpt
// and the static parts use the same studio light and the same scale of flock.
export const apricot = [0.903, 0.657, 0.429];
export const sable = [0.359, 0.296, 0.278];

export function mixColor(a: number[], b: number[], t: number) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

const portrait = `
  uniform float blink;
  // u and v are measured from the centre line and top of the design sheet.
  vec3 markings(vec3 p, float tuft) {
    float u = p.x;
    float x = abs(u);
    float y = 166. - p.y;
    float z = p.z;
    float w = 1.65*sin(u*.127+y*.08) + 1.13*cos(y*.244+z*.13) + .72*sin(u*.38+z*.1) + tuft*8.5;
    float side = 1. - smoothstep(-64.,92.,z);
    float edge = 108. + 31.*exp(-pow(abs(x-25.)*.035,2.)) + 86.*side + 8.*side*side + w*1.37;
    // Apricot lightning bolt in the dark crown, flanked by two lighter wisps.
    float middle = 9. + 5.*cos((y-61.)*.061) - (y-68.)*.157;
    float bolt = min(19. + 0.085*(y-86.), (y-62.)*.577) - abs(u-middle);
    float tuftEdge = min(11.,(y-98.)*.46) - abs(x - (37.-(y-99.)*.186));
    float cap = min(edge-y, max(75.-z, min(-bolt, -tuftEdge) + w*.58));
    // Small spot over the very top of the head, visible again at the nape.
    float spot = length(vec2((u+17.+.07*z)*2.92,z*.696)) - 65. + w*2.;
    cap = min(cap,spot);
    vec3 honey = mix(vec3(.929,.705,.507),vec3(.883,.653,.456),smoothstep(125.,228.,y));
    vec3 dark = vec3(.355,.297,.282);
    float sweep = 169. + .181*(x-97.) + .0031*(x-98.)*(x-98.) + 3.74*smoothstep(103.,136.,x);
    float width = (6.5+3.25*smoothstep(109.,139.,x))*smoothstep(12.,52.,z);
    float stripe = min(width-abs(y-sweep+w*.56),min(x-85.,(z-31.)*.42));
    vec3 marking = mix(honey,dark,smoothstep(-7.,7.,cap));
    marking = mix(marking,dark,smoothstep(-5.,6.,stripe)*.783);
    // Ivory blaze from the nose bridge into the white bib.
    float d = y-117.;
    float blaze = min(d*.61,d*(.201+max(0.,d)*.00371)-abs(u+.69*sin(y*.09)));
    float jaw = 246.-.0044*(x-105.)*(x-105.);
    float white = max(min(blaze,z-87.),y-mix(jaw,202.,side*.911));
    white = min(white, 111.+z+.0014*x*x + w);
    vec3 ivory = mix(vec3(.965,.885,.814), vec3(1.,.936,.824),smoothstep(177.,263.,y));
    vec3 fur = mix(marking,ivory,smoothstep(-11.,11.,white + w*.71));
    vec2 freckle = vec2(x-32., y-227.-.169*(x-32.));
    vec2 pore = mod(freckle+3.,6.)-3.;
    float muzzle = 1.-smoothstep(2.,19.,length(freckle));
    fur *= 1.-.084*(1.-smoothstep(.32,1.72,length(pore)))*muzzle*smoothstep(89.,115.,z);
    float dist = length(vec2((x-67.)/35.,(y-179.)/33.5));
    float shadow = 1. - smoothstep(.90,1.23,dist);
    float brow = 1. - smoothstep(.8,1.49,dist);
    float socket = .275*shadow + .293*brow*(1.-smoothstep(151.,193.,y));
    float tear = exp(-.015*pow(abs(x-34.),2.)-.004*pow(abs(y-197.),2.));
    socket += .155*tear;
    return fur * (1. - socket*smoothstep(54.,85.,z)*(1.-.88*blink));
  }`;

const vertexShader = `
  varying vec3 coat, point, facing, axis, brush;
  varying float density, height;
  ${groomVertex}
  void main() {
    coat = color;
    point = position * 170.;
    axis = normal;
    facing = normalMatrix * normal;
    brush = lay(point,normal,density);
    height = 0.;
    #ifdef FUZZ
      height = (float(gl_InstanceID)+1.)/float(DEPTHS);
    #endif
    vec3 tip = position + brush * (height/170.);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(tip,1.);
  }`;

const fragmentShader = `
  varying vec3 coat, point, facing, axis, brush;
  varying float density, height;
  #ifdef GUARD
    varying vec3 variation;
  #endif
  ${groomFragment}
  #ifdef PORTRAIT
    ${portrait}
  #elif defined(TORSO)
    ${bib}
  #endif
  void main() {
    vec3 N = normalize(facing);
    #ifndef GUARD
      if (!gl_FrontFacing) N = -N;
    #endif
    vec3 normalAtRoot = normalize(axis);
    #ifdef GUARD
      vec2 strand = (variation.zy-.5)*.783;
    #else
      vec2 strand = filaments(point,normalAtRoot,brush);
    #endif
    float nap = strand.x + .132*strand.y;
    float rim = pow(1.-clamp(N.z,0.,1.),2.25);
    float top = clamp(.56+.56*N.y,0.,1.);
    vec3 paint = coat;
    #ifdef PORTRAIT
      paint *= markings(point,nap);
    #elif defined(TORSO)
      paint *= coatPattern(point/170.,normalAtRoot,nap);
    #endif

    // The shorter, shaded undercoat shows through the combed guard hairs.
    float light = dot(N,normalize(vec3(-.342,.754,.646)));
    float key = smoothstep(-.94,1.,light);
    float velvet = 1.-smoothstep(.40,.752,paint.r);
    #ifdef PORTRAIT
      float eyebrow = smoothstep(34.,83.,point.z) * smoothstep(-2.,24.,point.y);
      key = mix(key,max(.835,key),eyebrow*(1.-velvet));
      float shade = .131+.24*(1.-smoothstep(-81.,83.,point.z));
      shade *= 1.-.109*smoothstep(88.,138.,point.y);
    #elif defined(EAR)
      float shade = .065+.239*(1.-smoothstep(-31.,64.,point.z));
    #elif defined(TORSO)
      float shade = .126+.183*(1.-smoothstep(-1.27,.05,point.z/170.));
    #else
      float shade = .173+.083*(1.-smoothstep(.18,.615,point.y/170.));
    #endif
    float sheen = (.009+.022*top)*key + rim*(.017+.098*top);
    vec3 col = paint * mix(vec3(.748,.631,.552),vec3(.993,.995,1.),key);
    col *= 1.-shade*velvet;
    col += sheen*vec3(1.,.933,.852);
    col += velvet*vec3(1.,.92,.86)*(.046*pow(top,4.)+.047*rim);
    #ifdef PORTRAIT
      // The chin picks up warm bounce from the white bib as it turns.
      float chin = (1.-smoothstep(-139.,-89.,point.y))*smoothstep(.53,.84,paint.r);
      col = mix(col,paint*vec3(.88,.85,.816),chin*.694);
    #endif
    float contrast = mix(.213,.076,smoothstep(.53,.965,paint.r));
    #ifdef EAR
      contrast *= 1.146;
    #elif defined(PORTRAIT)
      contrast += .038*(1.-smoothstep(.83,.948,paint.r));
    #endif
    col += (nap*contrast + .026*strand.y)*(.554+.446*density);
    #if defined(GUARD)
      float lit = (variation.z-.506)*(.259-.139*paint.r);
      col += vec3(1.,.943,.879)*(lit+.032*height);
      float alpha = (.279+.137*variation.y+.01*rim)*density*(1.-.45*height);
      gl_FragColor = vec4(col,alpha);
    #elif defined(FUZZ)
      float crown = .014+.058*height;
      float thickness = smoothstep(-.34,.34,nap+.21*strand.y+.204-height*.677);
      float opacity = density*(.35+.24*rim)*thickness*(1.06-.31*height);
      col = mix(col,paint,crown);
      col += vec3(.027,.023,.02)*(height+.29)*(.5+.5*top);
      col += (.033*strand.y+.028*nap);
      gl_FragColor = vec4(col,opacity);
    #else
      gl_FragColor = vec4(col,1.);
    #endif
  }`;

export function createCoat(small: boolean, individualHairs: boolean) {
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
    const depths = small ? 2 : individualHairs ? 5 : 3;
    const layers = new Map<ShaderMaterial,ShaderMaterial>();
    const hairs = new Map<ShaderMaterial,ShaderMaterial>();
    const updates: { body: boolean; update: (n:number)=>void }[] = [];
    const base: Mesh[] = [];
    root.traverse(item => {
      if (item instanceof Mesh && item.material.uniforms?.flock?.value === flock) base.push(item);
    });
    for (const mesh of base) {
      if (!(mesh.material instanceof ShaderMaterial)) continue;
      if (!layers.has(mesh.material)) {
        layers.set(mesh.material, new ShaderMaterial({
          vertexShader, fragmentShader, vertexColors: true, transparent: true, depthWrite: false,
          defines: {...mesh.material.defines,FUZZ:1,DEPTHS:depths}, uniforms:mesh.material.uniforms,
        }));
      }
      const nap = new InstancedMesh(mesh.geometry,layers.get(mesh.material)!,depths);
      nap.name = 'nap';
      nap.frustumCulled = false;
      nap.renderOrder = 1;
      mesh.add(nap);
      if (!individualHairs) continue;
      if (!hairs.has(mesh.material)) {
        hairs.set(mesh.material,new ShaderMaterial({
          vertexShader: guardVertex, fragmentShader, vertexColors:true,
          transparent:true, depthWrite:false, side:DoubleSide, forceSinglePass:true,
          defines: {...mesh.material.defines, GUARD:1, PER_ROOT:mesh.name==='tail'?7:5},
          uniforms:mesh.material.uniforms,
        }));
      }
      const update = guardHairs(mesh,hairs.get(mesh.material)!);
      if (update) updates.push({body: mesh.name==='sculpt',update});
    }
    return (n: number, rebuild: boolean) => {
      for (const entry of updates) if (!entry.body || rebuild) entry.update(n);
    };
  }
  return {
    flock, torso, seated, bindJoints, addFuzz, ear: material({ EAR: 1 }),
    tail: material({ TAIL: 1 }), face: material({ PORTRAIT: 1 }),
  };
}
