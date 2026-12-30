import { cornea } from './breedEyes';
import { Group, Mesh, ShaderMaterial, Vector2 } from 'three';
import { coatDefines, facialFeatures } from './breed';
import { local, ramp, surface } from './surface';
import type { HouseModel } from '../companions/types';

// Convex cornea fitted to the recessed socket. Gaze moves the pupil behind the
// lens, so a reflection of the studio lights doesn't slide along with it.
const fragmentShader = `
  varying vec2 lens;
  varying vec3 facing;
  uniform vec2 gaze;
  uniform float blink;
  void main() {
    vec2 q = lens;
    float r = length(q);
    float gold = smoothstep(-.98,.56,-q.y+.1*q.x);
    float thread = atan(q.y,q.x);
    float rays = sin(88.*thread + sin(37.*thread)*3.) + .5*sin(147.*thread);
    rays += .74*sin(189.*r+12.*sin(31.*thread))*sin(119.*thread);
    float ring = smoothstep(.49,.78,r) * (1.-smoothstep(.77,.94,r));
    #ifdef CLOUD
      vec3 iris = mix(vec3(.055,.133,.225),vec3(.248,.673,.921),gold);
      vec2 size = vec2(.646,.747);
    #elif defined(PUDDING)
      vec3 iris = mix(vec3(.097,.061,.043),vec3(.301,.208,.157),gold);
      vec2 size = vec2(.821,.852);
    #else
      vec3 iris = mix(vec3(.193,.102,.04),vec3(.851,.569,.178),gold);
      vec2 size = vec2(.577,.72);
    #endif
    float caustic = exp(-22.*pow(abs(r-.823),2.))*smoothstep(.3,.89,-q.y);
    #if defined(CLOUD)
      iris += ring*(.013+.03*rays) + caustic*vec3(.229,.192,.112);
    #else
      iris += ring*(.014+.026*rays) + caustic*vec3(.149,.147,.102);
    #endif
    iris *= 1. - .362*smoothstep(.747,.938,r);
    vec2 p = (q-gaze-vec2(0.,.077)) / size;
    float pupil = length(p);
    // A soft, curved transition between the reflected ceiling and floor.
    float floorReflection = smoothstep(.029,.142,-q.y-.095*q.x*q.x);
    vec3 coffee = mix(vec3(.068,.052,.039),vec3(.164,.119,.088),floorReflection);
    #if defined(CLOUD)
      coffee = mix(vec3(.035,.048,.079),vec3(.117,.145,.182),floorReflection);
    #elif defined(PUDDING)
      coffee = mix(vec3(.046,.038,.043),vec3(.124,.111,.114),floorReflection);
    #endif
    iris = mix(coffee,iris,smoothstep(.97,1.025,pupil));
    // A dark limbal ring and the fine warm edge of the lower eyelid.
    vec3 rim = mix(vec3(.116,.063,.044),vec3(.252,.128,.055),smoothstep(.3,.98,-q.y));
    #if defined(CLOUD)
      rim = mix(vec3(.042,.068,.103),vec3(.09,.172,.23),smoothstep(.3,.98,-q.y));
    #elif defined(PUDDING)
      rim = mix(vec3(.079,.052,.044),vec3(.159,.099,.064),smoothstep(.3,.98,-q.y));
    #endif
    vec3 col = mix(iris,rim,smoothstep(.881-.052*q.y,.956-.024*q.y,r));
    float cover = smoothstep(.29,.98,q.y);
    col *= 1. - .45*cover;
    float edge = 1.-smoothstep(.90,.989,r);
    vec2 light = q - vec2(.253+gaze.x*.46,.428);
    float box = length(vec2(light.x+.334*light.y,1.17*light.y));
    float glaze = .128*exp(-15.*box*box) + .227*(1.-smoothstep(.117,.333,box));
    glaze += .061*smoothstep(-.18,.38,q.y) + .032*pow(max(0.,-q.y),2.);
    col += vec3(1.,.99,.965)*glaze*edge;
    float sparkle = length((q-vec2(-.262+gaze.x*.76,.406))/vec2(.148,.161));
    #ifdef PUDDING
      vec2 windowCoord = (q-vec2(-.369+gaze.x*.56,.348))/vec2(.141,.21);
      windowCoord.x-=.217*windowCoord.y;
      sparkle=length(windowCoord);
      col+=vec3(.368,.349,.325)*(1.-smoothstep(.21,.344,length((q-vec2(.423,.237))/vec2(.421,.792))))*edge;
    #endif
    float gleam = smoothstep(.966,1.06,sparkle);
      col = mix(vec3(1.,.928,.819),col,.126+.874*gleam);
    col += .053*pow(1.-min(1.,abs(normalize(facing).z)),3.)*edge;
    float lowerArc = (1.-smoothstep(.0,.038,abs(r-.859)))*smoothstep(.404,.877,-q.y);
    col += vec3(.032,.026,.014)*lowerArc;
    col += vec3(.054,.052,.041)*(1.-smoothstep(.02,.11,length(q-vec2(-.45,-.57))))*edge;
    #if defined(CLOUD) || defined(PUDDING)
      col+=vec3(.585,.59,.61)*(1.-smoothstep(.032,.085,length(q-vec2(.431,-.365))))*edge;
      col+=.039*vec3(.63,.79,1.)*exp(-91.*pow(abs(q.y+.284+.139*q.x*q.x),2.))*edge;
    #endif
      col = mix(col, vec3(.227,.126,.089),smoothstep(.58,.94,blink));
    gl_FragColor = vec4(col,1.);
  }`;
const vertexShader = `
  varying vec2 lens;
  varying vec3 facing;
  attribute vec3 lid;
  uniform float blink;
  void main() {
    lens = uv;
    facing = normalMatrix*normal;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(mix(position,lid,blink),1.);
  }`;

export function createEyes(head: Group, frontAt: (u: number,v: number) => number, face: ShaderMaterial, small: boolean, model:HouseModel='suki') {
  const design=facialFeatures(model);
  const [spacing,level,rx,ry,lift]=design?.eye??[model==='pudding'?79:67,179,35,33.5,0];
  const blink = {value:0};
  face.uniforms.blink = blink;
  const eyes = [-1,1].map(side => {
    const gaze = new Vector2();
    const lens = new ShaderMaterial({
      defines:coatDefines(model),
      uniforms: {gaze:{value:gaze}, blink, ...(design?{
        side:{value:side},gem:{value:design.iris},pupilSize:{value:design.pupil},
      }:{})}, vertexShader, fragmentShader:design?cornea:fragmentShader,
    });
    const cols = small ? 18 : design ? 58 : 38, rows = small ? 12 : design ? 37 : 26;
    const geo = surface(cols,rows,(s,t) => {
      const a = (s-.5)*Math.PI;
      const x = Math.sin(a), y = Math.cos(a)*(1-2*t);
      const u = spacing*side + x*rx;
      const lidCurve=design ? 1-.081*x*x+.053*y+.051*x*side-.099*Math.max(0,-y)*(1-x*x) : 1;
      const canthus=design ? (x*side>0?-.046:.291)*ry*x*x : 0;
      const v = level - y*ry*lidCurve - side*x*lift + canthus;
      const depth = design?15.4*(1-x*x-y*y)+2.1:12.376*(1-x*x-y*y)+1.06;
      return {point:local(u,v,frontAt(u,v)+depth)};
    });
    const uv = geo.getAttribute('uv'), lid = geo.getAttribute('position').clone();
    for (let i = 0; i < uv.count; ++i) {
      const a = (uv.getX(i)-.5)*Math.PI;
      const x = Math.sin(a), y = Math.cos(a)*(1-2*uv.getY(i));
      uv.setXY(i,x,y);
      const u = spacing*side + rx*x, v = level - 1 + 7*(1-x*x) - 2.45*y - side*x*lift;
      const close = local(u,v,frontAt(u,v)+1.6);
      lid.setXYZ(i,close.x,close.y,close.z);
    }
    geo.setAttribute('lid',lid);
    const glass = new Mesh(geo,lens);
    glass.name = side < 0 ? 'eye-left' : 'eye-right';
    head.add(glass);
    return { gaze, side };
  });
  return (t: number, close: boolean, x: number, y: number) => {
    const phase = (t+.56)%4.18;
    blink.value = close ? 1 : ramp(3.84,3.961,phase)*(1-ramp(4,4.157,phase));
    for (const {gaze,side} of eyes) {
      const centre=design ? (model==='dachshund'?.139:.071)-side*(model==='snow'?.134:.122) : -.096*side;
      if(model==='ragdoll')gaze.set(.17*x+.092-side*.105,.124-.139*y);
      else gaze.set(.136*x+centre,-.113*y+(design?.043:0));
    }
  };
}
