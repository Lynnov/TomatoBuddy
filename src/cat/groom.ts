import { companionGroom } from './breedFur';
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

// A tileable set of four narrow, combed fibre fields. Their axes are 45°
// apart. Blending between them lets each region have its own growth pattern
// without stretching a single UV chart over the face, paws and ears.
let swatches: Uint8Array | undefined;
const side = 512;

function combFields() {
  const mask = side-1;
  const data = new Uint8ClampedArray(side*side*4);
  const grain = new Float32Array(side*side);
  let seed = 14671;
  for (let i=0; i<grain.length; i++) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    grain[i] = (seed >>> 16)/65536 - .5;
  }
  for (const [channel,u,v] of [[0,0,1],[1,1,1],[2,1,0],[3,1,-1]]) {
    const length = u && v ? 5 : 7;
    const weights = Array.from({length:2*length+1}, (_,i) => {
      const f = Math.abs(i-length)/(length+1);
      return 1-f*f;
    });
    const scale = 173/Math.sqrt(weights.reduce((a,w)=>a+w*w,0));
    for (let y=0; y<side; y++) for (let x=0; x<side; x++) {
      let streak = 0;
      for (let j=-length; j<=length; j++) {
        streak += grain[((y+j*v)&mask)*side + ((x+j*u)&mask)] * weights[j+length];
      }
      data[(y*side+x)*4+channel] = 127.5+streak*scale;
    }
  }
  return new Uint8Array(data.buffer);
}

export function fibers() {
  const texture = new DataTexture(swatches ??= combFields(), side, side);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// Return the displacement to the tip of a lock in object space. The same
// vectors guide the fine shafts in the base coat and the outer layers.
export const groomVertex = `
  #if defined(TORSO)
    uniform vec3 spine, shoulderL, shoulderR, footL, footR;
    #ifdef BREED
      uniform float seated;
    #endif
  #elif defined(TAIL)
    attribute vec3 comb;
  #endif
  #if defined(PORTRAIT) && defined(BREED)
    uniform vec4 orbit;
    uniform float tilt;
  #endif
  #ifdef BREED
    ${companionGroom}
    vec3 lay(vec3 p, vec3 n, out float density) {return style(p,n,density);}
  #else
  vec3 lay(vec3 p, vec3 n, out float density) {
    vec3 brush;
    float lengthAlong, lift;
    density = 1.;
    #if defined(PORTRAIT)
      float cheek = 1.-smoothstep(5.,85.,abs(p.y+19.));
      float front = smoothstep(-34.,89.,p.z);
      float part = smoothstep(-14.,45.,p.y);
      vec3 face = vec3(p.x*(.010+.007*cheek),.034*(p.y+4.)-.13,-.46);
      face.y += .61*exp(-.0005*pow(abs(abs(p.x)-73.),2.))*part;
      vec3 nape = vec3(.003*p.x,-1.,-.54);
      brush = mix(nape,face,front);
      // The eyelid, lip and nose retain a narrow line of bare skin.
      vec2 q=vec2(abs(p.x),p.y);
      #ifdef PUDDING
        float eye=length((q-vec2(79.,-13.))*vec2(1.,1.043));
      #else
        float eye=length((q-vec2(67.,-13.))*vec2(1.,1.043));
      #endif
      float nose = length((q-vec2(0.,-49.))*vec2(.72,1.));
      float lip = max(abs(p.y+70.+.72*q.x)-1.,q.x-23.);
      float wet = min(smoothstep(34.4,41.,eye),smoothstep(10.,19.,nose));
      wet *= smoothstep(.2,7.4,min(lip,max(q.x,-69.-p.y)));
      density = mix(1.,wet,smoothstep(49.,92.,p.z));
      float fold = length((q-vec2(145.,52.))*vec2(.039,.062));
      #ifdef PUDDING
        float smile=abs(q.y+78.+.451*q.x-.0118*q.x*q.x);
        density*=mix(1.,smoothstep(.71,6.2,max(smile,q.x-51.)),smoothstep(84.,123.,p.z));
      #else
        density *= mix(.03,1.,smoothstep(.43,1.19,fold));
      #endif
      // The down under the jaw is a continuation of the long chest fur.
      float ruff = 1.-smoothstep(-140.,-98.,p.y);
      lengthAlong = mix(3.75,6.18,cheek)*(.56+.44*smoothstep(18.,87.,length(p.xy)))+5.4*ruff;
      lift = mix(2.37,3.46,cheek)+5.27*ruff;
    #elif defined(EAR)
      brush = vec3(.48+.006*p.x,-.80-.005*p.y,.25+.012*p.z);
      density = (.15+.85*smoothstep(.622,.776,color.g/max(color.r,.01))) *
        (1.-.76*smoothstep(.53,.72,uv.y));
      #ifdef PUDDING
        brush=vec3(.008*p.x,-1.24,.124+.007*p.z);
        density=.94;
        lengthAlong=7.63;
        lift=3.37;
      #else
        lengthAlong=4.13;
        lift=2.32;
      #endif
    #elif defined(TORSO)
      vec3 q = p/170.;
      bool left = q.x<0.;
      vec3 nearFoot = left ? footL : footR;
      vec3 shoulder = left ? shoulderL : shoulderR;
      vec3 foreleg = nearFoot-shoulder;
      float u = clamp(dot(q-shoulder,foreleg)/max(dot(foreleg,foreleg),.001),0.,1.);
      float sleeve = 1.-smoothstep(.236,.414,distance(q,shoulder+foreleg*u));
      brush = vec3(1.46*q.x,-1.3,-.47);
      brush = mix(brush,foreleg+vec3(.14*q.x,0.,.11),sleeve);
      float toes = smoothstep(.13,.48,q.y);
      lengthAlong = mix(1.83,6.97,toes)*mix(1.,.69,sleeve);
      lift = mix(1.35,3.74,toes);
      density = smoothstep(.004,.057,q.y);
    #else
      brush = comb+vec3(.56,-.73,0.)*smoothstep(.69,.96,abs(comb.z));
      lengthAlong = 5.4;
      lift = 3.52;
      density *= smoothstep(.001,.058,p.y/170.);
    #endif
    vec3 waves = sin(p.zxy*.091+p.yzx*.054)+.67*sin(p.yzx*.24+p*.168);
    brush += .12*waves;
    vec3 tangent = brush - n*dot(n,brush);
    tangent /= max(.38,length(tangent));
    return density*(tangent*lengthAlong+n*lift)*(1.+.093*waves.x+.054*waves.z);
  }
  #endif
`;

export const groomFragment = `
  uniform sampler2D flock;
  float field(vec2 p, vec2 brush) {
    vec2 d = brush*inversesqrt(max(.015,dot(brush,brush)));
    vec4 w = abs(vec4(d.y,.7071*(d.x+d.y),d.x,.7071*(d.x-d.y)));
    w *= w; w *= w; w *= w;
    vec4 yarn = texture2D(flock,p)-.5;
    return dot(yarn,w)*inversesqrt(max(dot(w,w),.0001));
  }
  vec2 filaments(vec3 p, vec3 n, vec3 brush) {
    vec3 tangent = brush-n*dot(brush,n);
    vec3 weights = abs(n);
    weights *= weights; weights *= weights; weights *= weights;
    weights /= sqrt(max(dot(weights,weights),.0001));
    // Bend neighbouring fibres together, then separate just their fine tips.
    vec3 waves = sin(p.zxy*.113+p*.056)+.48*sin(p.yzx*.199-p*.076);
    #ifdef BREED
      vec3 fiber=(p+.962*waves+.272*sin(p*.317+p.zxy*.246))*.00207;
    #else
      vec3 fiber = (p + 1.62*waves + .55*sin(p*.437+p.zxy*.29))*.00395;
    #endif
    float grain = field(fiber.zy,tangent.zy)*weights.x +
      field(fiber.xz,tangent.xz)*weights.y + field(fiber.xy,tangent.xy)*weights.z;
    float loose = texture2D(flock,(p.xy+vec2(.733,-.51)*p.z)*.00571).b-.5;
    return vec2(grain,loose);
  }
`;
