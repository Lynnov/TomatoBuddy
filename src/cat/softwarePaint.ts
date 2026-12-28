import type { Vector2, Vector3 } from 'three';
import { ramp } from './surface';

// Software equivalents of the principal colour fields in coat.ts and bib.ts.
// Cache the many fixed markings in local coordinates. Only the skin between
// the moving joints needs repainting when a new surface net is extracted.
const { abs, cos, sin, min, max, sqrt, exp } = Math;
const mix = (a: number, b: number, k: number) => a + (b-a)*k;
const sq = (v: number) => v*v;

export function portrait(out: Float32Array, i: number, px: number, py: number, pz: number, shade: number) {
  const u = px*170, x = abs(u), y = 166-py*170, z = pz*170;
  const side = 1-ramp(-64,92,z);
  const w = 1.65*sin(u*.127+y*.08)+1.13*cos(y*.244+z*.13)+.72*sin(u*.38+z*.1);
  const edge = 108+31*exp(-sq((x-25)*.035)) + 86*side+8*sq(side)+w*1.37;
  const middle = 9+5*cos((y-61)*.061)-(y-68)*.157;
  const bolt = min(19+.085*(y-86),(y-62)*.577)-abs(u-middle);
  const tuft = min(11,(y-98)*.46)-abs(x-(37-(y-99)*.186));
  const spot = sqrt(sq((u+17+.07*z)*2.92)+sq(z*.696))-65+w*2;
  const crown = min(edge-y, max(75-z,min(-bolt,-tuft)+w*.58),spot);
  const sweep = 169+.181*(x-97)+.0031*sq(x-98)+3.74*ramp(103,136,x);
  const width = (6.5+3.25*ramp(109,139,x))*ramp(12,52,z);
  const stripe = min(width-abs(y-sweep+w*.56),x-85,(z-31)*.42);
  const brown = max(ramp(-6,6,crown),.836*ramp(-4,5,stripe));
  const d = y-117;
  const blaze = min(d*.61,d*(.201+max(0,d)*.00371)-abs(u+.69*sin(y*.09)),z-87);
  const jaw = mix(246-.0044*sq(x-105),202,side*.911);
  const cream = ramp(-10,10,min(max(blaze,y-jaw),111+z+.0014*sq(x)+w)+w*.71);
  const eye = sqrt(sq((x-67)/35)+sq((y-179)/33.5));
  out[i]   = shade*mix(mix(.926,.355,brown),.991,cream);
  out[i+1] = shade*mix(mix(.693,.297,brown),.922,cream);
  out[i+2] = shade*mix(mix(.475,.282,brown),.835,cream);
  return .424*(1-ramp(.89,1.27,eye))*ramp(54,85,z);
}

interface Joints {
  spine: Vector3;
  chin: Vector3;
  footL: Vector3;
  footR: Vector3;
  shoulderR: Vector3;
  tailEnd: Vector3;
  seated: number;
}

export function body(out: Float32Array, i: number, px: number, py: number, pz: number, rig: Joints) {
  const { spine, chin, footL, footR, shoulderR, tailEnd, seated } = rig;
  const x = px-spine.x, y = py-spine.y, z = pz-spine.z;
  const w = .023*sin(y*8-z*5)+.011*sin(x*21+z*11);
  const side = min(px-.798+.057*sin(6*z),y-.291+.503*(px-.8));
  const rump = min(px-.641+.059*sin(8*y),-.438-y+.263*x-.172*z);
  const border = .037+.287*x+.303*y-z;
  const bib = ramp(.44,.785,-x)*ramp(.02,.476,.336+z-.32*y-.117*sin(3*y));
  const shawl = ramp(.318,.524,y-.69*(x+.724)+.085*z+w)*ramp(.07,.32,-x)*ramp(-1,-.42,z+.62*y);
  const left = .75*(1-ramp(.031,.082,sq((x+.957)*.885)+sq(y-.118)+sq((z-.319)*.877)));
  let saddle = ramp(-.035,.035,max(border,max(side,rump)+2*seated-2)+w);
  saddle = max(saddle*(1-max(bib,shawl)*seated),seated*left);
  saddle *= (1-ramp(.8,1.071,z))*(1-(1-ramp(.16,.37,py))*max(1-seated,ramp(.18,.54,z)*(1-ramp(.56,.88,abs(x)))));
  const back = min(.415-sqrt(sq(x+.349-.414*(y-.837))+sq(1.458*(y-.848-.064*z+.084*x))),-.34-z);
  const slash = min(.114-abs(y-.341+.661*z-.086*x),x-.742,z+.054+.41*(x-.894));
  const rear = ramp(.17,1.16,-pz);
  const rise = .239+.056*rear+.141*max(0,-pz-.63);
  const band = min(.092+.158*rear-abs(py-rise-(1-seated)*.166),px-.432+.137*(.28-py),.182-pz-.437*(1.133-px));
  const orange = ramp(-.047,.047,max(back,slash,band)+w);
  saddle = max(saddle,ramp(-.035,.035,back+w));
  const spot = sq((px-mix(shoulderR.x,footR.x,.351)-.105)*1.025)
    + sq((py-mix(shoulderR.y,footR.y,.351)-.037)*.93) + sq((pz-mix(shoulderR.z,footR.z,.351)-.287)*.67);
  const biscuit = 1-ramp(.021,.052,spot-.177*w);
  const under = sq((chin.x-px)*.759)+sq(chin.y-py)+sq((chin.z-pz)*.719);
  const tail = sq(px-tailEnd.x)+sq(py-tailEnd.y)+sq(pz-tailEnd.z);
  const split = (1-ramp(.012,.112,abs(px+.055)))*seated*(1-ramp(.181,.86,py))*ramp(.34,.72,pz);
  const paw = abs(px-footL.x)<abs(px-footR.x) ? footL : footR;
  const toes = (1-ramp(.003,.022,abs(abs(px-paw.x)-.067)))*ramp(.16,.26,pz-paw.z)*(1-ramp(.1,.26,py));
  const shade = .259*(1-ramp(.57,1.526,under))+.44*(1-ramp(.03,.325,tail))
    +.27*split+.172*(1-ramp(-.025,.097,py))+.165*toes;
  out[i] = (1-.75*shade)*mix(mix(.98,mix(.378,.882,orange),saddle),.904,biscuit);
  out[i+1] = (1-.96*shade)*mix(mix(.889,mix(.309,.633,orange),saddle),.663,biscuit);
  out[i+2] = (1-1.1*shade)*mix(mix(.81,mix(.286,.424,orange),saddle),.442,biscuit);
}

// The same curved cornea, pupil displacement and eyelid interpolation as the
// GPU path. Interpolating the lens coordinates keeps the pupil round up close.
export function eye(dst: Uint8ClampedArray, i: number, u: number, v: number, gaze: Vector2, blink: number) {
  const radius = sqrt(u*u+v*v);
  const gold = ramp(-.98,.56,-v+.1*u);
  const pupil = ramp(.934,1.055,sq((u-gaze.x)/.588)+sq((v-gaze.y-.077)/.706));
  const rim = ramp(.879-.04*v,.966-.025*v,radius);
  const lower = ramp(.11,.98,-v);
  const warm = exp(-22*sq(radius-.823))*lower;
  const shade = (1-.45*ramp(.29,.98,v))*(1-.362*ramp(.747,.938,radius));
  const floor = ramp(-.023,.204,-v-.153*u*u);
  const box = sq(u-.276-gaze.x*.46+.37*(v-.458))+sq((v-.458)*1.24);
  const glow = (.129*exp(-11*box)+.232*(1-ramp(.031,.105,box))+.061*ramp(-.18,.38,v))*(1-rim);
  const gleam = .855*(1-ramp(.78,1.216,sq((u+.25-gaze.x*.76)/.16)+sq((v-.384)/.174)));
  const closed = ramp(.58,.94,blink);
  const channel = (black: number, iris: number, edge: number, light: number, lid: number) =>
    255*mix(mix(mix(mix(black,iris,pupil)*shade,edge,rim)+glow,light,gleam),lid,closed);
  dst[i] = channel(.065+.083*floor,.193+.659*gold+.127*warm,.116+.136*lower,1,.227);
  dst[i+1] = channel(.049+.058*floor,.102+.472*gold+.14*warm,.063+.065*lower,.928,.126);
  dst[i+2] = channel(.036+.042*floor,.04+.147*gold+.086*warm,.044+.011*lower,.819,.089);
}
