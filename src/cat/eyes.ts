import { Group, Mesh, ShaderMaterial, Vector2 } from 'three';
import { local, ramp, surface } from './surface';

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
    vec3 iris = mix(vec3(.205,.111,.038),vec3(.908,.668,.259),gold);
    iris += ring*(.039+.033*rays);
    iris *= 1. - .29*smoothstep(.75,.933,r);
    vec2 p = (q-gaze-vec2(0.,.086)) / vec2(.564,.704);
    float pupil = length(p);
    vec3 coffee = mix(vec3(.065,.043,.034),vec3(.157,.096,.041),smoothstep(.22,.78,-q.y));
    iris = mix(coffee,iris,smoothstep(.97,1.025,pupil));
    // A dark limbal ring and the fine warm edge of the lower eyelid.
    vec3 rim = mix(vec3(.116,.063,.044),vec3(.252,.128,.055),smoothstep(.3,.98,-q.y));
    vec3 col = mix(iris,rim,smoothstep(.874-.028*q.y,.945-.025*q.y,r));
    float cover = smoothstep(.29,.98,q.y);
    col *= 1. - .45*cover;
    float edge = 1.-smoothstep(.91,.99,r);
    vec2 light = q - vec2(.275+gaze.x*.46,.435);
    float box = length(vec2(light.x+.37*light.y,1.24*light.y));
    float glaze = .284*exp(-9.2*box*box) + .051*smoothstep(-.28,.36,q.y);
    col += vec3(1.,.99,.965)*glaze*edge;
    float sparkle = length((q-vec2(-.244+gaze.x*.76,.365))/vec2(.148,.162));
    float gleam = smoothstep(.906,1.083,sparkle);
    col = mix(vec3(1.,.928,.819),col,.145+.855*gleam);
    col += .065*pow(1.-abs(normalize(facing).z),3.)*edge;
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

export function createEyes(head: Group, frontAt: (u: number,v: number) => number, face: ShaderMaterial, small: boolean) {
  const blink = {value:0};
  face.uniforms.blink = blink;
  const eyes = [-1,1].map(side => {
    const gaze = new Vector2();
    const lens = new ShaderMaterial({
      uniforms: { gaze: {value:gaze}, blink }, vertexShader, fragmentShader,
    });
    const cols = small ? 18 : 38, rows = small ? 12 : 26;
    const geo = surface(cols,rows,(s,t) => {
      const a = (s-.5)*Math.PI;
      const x = Math.sin(a), y = Math.cos(a)*(1-2*t);
      const u = 67*side + x*35, v = 179 - y*33.5;
      const depth = 12.376*(1-x*x-y*y) + 1.06;
      return {point:local(u,v,frontAt(u,v)+depth)};
    });
    const uv = geo.getAttribute('uv'), lid = geo.getAttribute('position').clone();
    for (let i = 0; i < uv.count; ++i) {
      const a = (uv.getX(i)-.5)*Math.PI;
      const x = Math.sin(a), y = Math.cos(a)*(1-2*uv.getY(i));
      uv.setXY(i,x,y);
      const u = 67*side + 35*x, v = 178 + 7*(1-x*x) - 2.45*y;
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
    for (const {gaze,side} of eyes) gaze.set(.136*x-.096*side,-.113*y);
  };
}
