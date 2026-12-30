import { DoubleSide, Group, InstancedMesh, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { HouseModel } from '../companions/types';
import { coatDefines, facialFeatures } from './breed';
import { companionLight } from './breedFur';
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
    float w = 1.52*sin(u*.127+y*.08) + 1.13*cos(y*.244+z*.13) + .72*sin(u*.38+z*.1) + tuft*8.5;
    float side = 1. - smoothstep(-64.,92.,z);
    float edge = 108. + 31.*exp(-pow(abs(x-25.)*.035,2.)) + 86.*side + 8.*side*side + w*1.37;
    // Apricot lightning bolt in the dark crown, flanked by two lighter wisps.
    float middle = 8.77 + 6.3*cos((y-65.)*.062) - (y-68.)*.14;
    float bolt = min(18.3 + 0.082*(y-86.), (y-63.)*.619) - abs(u-middle);
    float tuftEdge = min(10.48,(y-99.)*.414) - abs(x - (37.-(y-99.)*.186));
    float cap = min(edge-y, max(75.-z, min(-bolt, -tuftEdge) + w*.7));
    // Small spot over the very top of the head, visible again at the nape.
    float spot = length(vec2((u+17.+.07*z)*2.51,z*(.658+.186*(1.-smoothstep(-69.,-22.,z))))) - 62. + w*1.48;
    cap = min(cap,spot);
    vec3 honey = mix(vec3(.908,.681,.483),vec3(.874,.638,.453),smoothstep(117.,226.,y));
    vec3 dark = vec3(.361,.305,.289);
    float sweep = 168.8 + .181*(x-97.) + .0031*(x-98.)*(x-98.) + 4.15*smoothstep(103.,136.,x)+2.09*(1.-smoothstep(-16.,71.,z));
    float width = (6.62+3.84*smoothstep(109.,139.,x))*smoothstep(-17.,48.,z);
    float stripe = min(width-abs(y-sweep+w*.56),min(x-85.,(z+3.)*.26));
    vec3 marking = mix(honey,dark,smoothstep(-7.3,7.3,cap));
    marking = mix(marking,dark,smoothstep(-4.7,6.11,stripe)*.773);
    // Ivory blaze from the nose bridge into the white bib.
    float d = y-117.;
    float blaze = min(d*.61,d*(.201+max(0.,d)*.00371)-abs(u+.69*sin(y*.09)));
    float jaw = 244.-.00417*(x-105.)*(x-105.);
    float white = max(min(blaze,z-87.),y-mix(jaw,207.,side*.868));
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
    float socket = .312*shadow + .321*brow*(1.-smoothstep(151.,193.,y));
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
    #if defined(RAGDOLL) && defined(PORTRAIT) && defined(FUZZ)
      tip=brushFloor(tip);
    #endif
    #if defined(BREED) && (defined(TAIL) || defined(TORSO))
      tip.y=max(tip.y,0.);
    #endif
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
    #ifdef BREED
      uniform vec4 orbit;
      uniform float tilt;
    #endif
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
    #ifdef BREED
      #ifdef PORTRAIT
        vec2 d=(vec2(abs(point.x),166.-point.y)-orbit.xy)/orbit.zw;
        d.y+=tilt*d.x/orbit.w;
        d.y-=d.x*d.x*(d.x>0.?-.046:.291);
        float eyeShadow=(1.-smoothstep(1.,1.32,length(d)))*smoothstep(45.,85.,point.z);
        float arch=smoothstep(-.317,.33,-d.y);
        float ring=(1.-smoothstep(1.024,1.166,length(d)))*smoothstep(42.,84.,point.z);
        vec3 umber=vec3(.133,.073,.054);
        float brow=arch*ring;
        float corner=smoothstep(.891,1.039,d.x)*(1.-smoothstep(1.07,1.327,d.x))*
          exp(-93.*pow(abs(d.y+.096-.306*(d.x-1.)),2.))*smoothstep(42.,75.,point.z);
        float lash=max(.749*corner,(.097+.143*arch)*eyeShadow+.579*brow);
        #ifdef RAGDOLL
          // Reduce the specular grain where the fine pile meets the eyelids.
          nap*=1.-.87*eyeShadow;
          lash=max(lash,arch*.38*eyeShadow);
        #endif
        paint=mix(paint,umber,lash*(1.-.922*blink));
      #endif
    #elif defined(PUDDING)
      // The puppy has its own per-vertex saddle and mask. Only the eye
      // socket shadow moves as the lids come down.
      #ifdef PORTRAIT
        vec2 d=vec2(abs(point.x)-79.,point.y+13.)/vec2(35.,33.5);
        float socketShade=(1.-smoothstep(.926,1.482,length(d)))*smoothstep(54.,86.,point.z);
        paint*=1.-(.241+.293*smoothstep(-.69,.81,d.y))*socketShade*(1.-.917*blink);
      #endif
    #elif defined(PORTRAIT)
      paint *= markings(point,nap);
    #elif defined(TORSO)
      paint *= coatPattern(point/170.,normalAtRoot,nap);
    #endif

    #ifdef CLOUD
      // Retain the slate eye stripes, pearl forehead and broken tail
      // rings of the six local sample views on the articulated surface.
      float value=dot(paint,vec3(.26,.60,.14));
      float band=1.-smoothstep(.55,.89,value);
      vec3 smoke=vec3(.435,.499,.619)+.248*(value-.26);
      vec3 pearl=vec3(.881,.909,.969)+.288*(value-.79);
      paint=mix(pearl,smoke,band);
      #ifdef PORTRAIT
        float blaze=1.-smoothstep(.01,.571,abs(point.x)/113.-.22*smoothstep(-.1,.7,-point.y/100.));
        paint=mix(paint,vec3(.988,.99,1.),blaze*smoothstep(76.,125.,point.z)*.71);
        vec2 d=vec2(abs(point.x)-67.,point.y+13.)/vec2(35.,33.5);
        float socketShade=(1.-smoothstep(.89,1.36,length(d)))*smoothstep(54.,86.,point.z);
        paint*=1.-(.153+.259*smoothstep(-.7,.94,d.y))*socketShade*(1.-.916*blink);
      #elif defined(EAR)
        paint=mix(paint,vec3(.823,.587,.659),smoothstep(.266,.441,coat.r-coat.b)*.62);
      #endif
    #endif
    #ifdef BREED
      ${companionLight}
    #else
    // The shorter, shaded undercoat shows through the combed guard hairs.
    float light = dot(N,normalize(vec3(-.342,.754,.646)));
    float key = smoothstep(-.94,1.,light);
    float velvet = 1.-smoothstep(.40,.752,paint.r);
    #ifdef PORTRAIT
      float eyebrow = smoothstep(34.,83.,point.z) * smoothstep(-2.,24.,point.y);
      key = mix(key,max(.835,key),eyebrow*(1.-velvet));
      float shade = .121+.224*(1.-smoothstep(-81.,83.,point.z));
      shade *= 1.-.109*smoothstep(88.,138.,point.y);
    #elif defined(EAR)
      float shade = .041+.212*(1.-smoothstep(-31.,64.,point.z));
    #elif defined(TORSO)
      float shade = .117+.183*(1.-smoothstep(-1.27,.05,point.z/170.));
    #else
      float shade = .177+.099*(1.-smoothstep(.18,.615,point.y/170.));
    #endif
    float sheen = (.008+.021*top)*key + rim*(.026+.101*top);
    vec3 col = paint * mix(vec3(.711,.612,.568),vec3(.993,.995,1.),key);
    col *= 1.-shade*velvet;
    col += sheen*vec3(1.,.933,.852);
    col += velvet*vec3(1.,.92,.86)*(.061*pow(top,4.)+.039*rim);
    #ifdef PORTRAIT
      // The chin picks up warm bounce from the white bib as it turns.
      float chin = (1.-smoothstep(-144.,-94.,point.y))*smoothstep(.53,.84,paint.r);
      col = mix(col,paint*vec3(.879,.856,.823),chin*.697);
    #endif
    float contrast = mix(.175,.073,smoothstep(.53,.965,paint.r));
    #ifdef EAR
      contrast *= .911;
    #elif defined(PORTRAIT)
      contrast += .024*(1.-smoothstep(.83,.948,paint.r));
    #endif
    #if defined(CLOUD) || defined(PUDDING)
      contrast += .029+.023*velvet;
    #endif
    col += (nap*contrast + .026*strand.y)*(.554+.446*density);
    #if defined(CLOUD) || defined(PUDDING)
      // Fill the shadow side and pick out the tips against the desktop.
      float edgeLight=pow(1.-clamp(N.z,0.,1.),1.87)*smoothstep(-.71,.14,N.y);
      vec3 edging=mix(vec3(.584,.704,1.),vec3(1.,.893,.761),smoothstep(-.55,.48,-N.x));
      col=col*.952+edgeLight*edging*(.124+.219*top)*(.497+.503*velvet);
      col+=paint*vec3(.061,.084,.102)*(1.-key);
      col+=vec3(.064,.077,.096)*velvet*(.28+.72*key);
      #ifdef PORTRAIT
        col-=vec3(.041,.037,.034)*smoothstep(.54,.97,N.y)*(1.-rim);
      #endif
      #ifdef TORSO
        float baseShade=1.-smoothstep(.02,.28,point.y/170.);
        col*=1.-.077*baseShade;
      #endif
      #ifdef GUARD
        col+=edging*edgeLight*(.086+.235*height);
      #endif
    #endif
    #if defined(GUARD)
      float lit = (variation.z-.506)*(.193-.101*paint.r);
      col += vec3(1.,.943,.879)*(lit+.032*height);
      float alpha = (.278+.118*variation.y+.01*rim)*density*(1.-.45*height);
      gl_FragColor = vec4(col,alpha);
    #elif defined(FUZZ)
      float crown = .013+.055*height;
      float thickness = smoothstep(-.34,.34,nap+.21*strand.y+.204-height*.677);
      float opacity = density*(.35+.24*rim)*thickness*(1.06-.31*height);
      col = mix(col,paint,crown);
      col += vec3(.027,.023,.02)*(height+.29)*(.5+.5*top);
      col += (.023*strand.y+.02*nap);
      gl_FragColor = vec4(col,opacity);
    #else
      gl_FragColor = vec4(col,1.);
    #endif
    #endif
  }`;

export function createCoat(small: boolean, individualHairs: boolean, model:HouseModel='suki') {
  const flock = fibers();
  const style=facialFeatures(model);
  const material = (defines: Record<string, number>) => new ShaderMaterial({
    uniforms: { flock: { value: flock }, ...(style && defines.PORTRAIT?{
      orbit:{value:style.eye.slice(0,4)},tilt:{value:style.eye[4]},
    }:{}) },
    defines:{...defines,...coatDefines(model)},
    vertexShader, fragmentShader, vertexColors: true, side: DoubleSide,
  });
  const torso = material({ TORSO: 1 });
  const seated = { value: 1 };
  function bindJoints(joints: Record<string,Vector3>) {
    for (const [key, value] of Object.entries(joints)) torso.uniforms[key] = { value };
    torso.uniforms.seated = seated;
  }
  function addFuzz(root: Group) {
    const depths = small ? 2 : individualHairs ? (model==='ragdoll'?8:5) : 3;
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
          defines: {...mesh.material.defines, GUARD:1, PER_ROOT:style?(mesh.name==='tail'?(model==='ragdoll'?8:14):9):mesh.name==='tail'?7:5},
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
    model, flock, torso, seated, bindJoints, addFuzz, ear: material({ EAR: 1 }),
    tail: material({ TAIL: 1 }), face: material({ PORTRAIT: 1 }),
  };
}
