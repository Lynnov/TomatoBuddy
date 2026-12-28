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
  const w = 1.52*sin(u*.127+y*.08)+1.13*cos(y*.244+z*.13)+.72*sin(u*.38+z*.1);
  const edge = 108+31*exp(-sq((x-25)*.035)) + 86*side+8*sq(side)+w*1.37;
  const middle = 8.77+6.3*cos((y-65)*.062)-(y-68)*.14;
  const bolt = min(18.3+.082*(y-86),(y-63)*.619)-abs(u-middle);
  const tuft = min(10.48,(y-99)*.414)-abs(x-(37-(y-99)*.186));
  const spot = sqrt(sq((u+17+.07*z)*2.51)+sq(z*(.658+.186*(1-ramp(-69,-22,z)))))-62+w*1.48;
  const crown = min(edge-y, max(75-z,min(-bolt,-tuft)+w*.7),spot);
  const sweep = 168.8+.181*(x-97)+.0031*sq(x-98)+4.15*ramp(103,136,x)+2.09*(1-ramp(-16,71,z));
  const width = (6.62+3.84*ramp(109,139,x))*ramp(-17,48,z);
  const stripe = min(width-abs(y-sweep+w*.56),x-85,(z+3)*.26);
  const brown = max(ramp(-7,7,crown),.79*ramp(-4,6,stripe));
  const d = y-117;
  const blaze = min(d*.61,d*(.201+max(0,d)*.00371)-abs(u+.69*sin(y*.09)),z-87);
  const jaw = mix(244-.00417*sq(x-105),207,side*.868);
  const cream = ramp(-10,10,min(max(blaze,y-jaw),111+z+.0014*sq(x)+w)+w*.71);
  const eye = sqrt(sq((x-67)/35)+sq((y-179)/33.5));
  out[i]   = shade*mix(mix(.907,.361,brown),.988,cream);
  out[i+1] = shade*mix(mix(.678,.305,brown),.914,cream);
  out[i+2] = shade*mix(mix(.471,.289,brown),.831,cream);
  return (.301*(1-ramp(.9,1.23,eye))+.311*(1-ramp(.8,1.5,eye))*(1-ramp(151,193,y)))*ramp(54,85,z);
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
  const side = min(px-.758+.033*sin(6*z),y-.316+.555*(px-.8));
  const rump = min(px-.642+.058*sin(8*y),-.514-y+.278*x-.151*z);
  const border = .06+.263*x+.347*y-z;
  const bib = ramp(.44,.785,-x)*ramp(.02,.476,.336+z-.32*y-.117*sin(3*y));
  const shawl = ramp(.318,.524,y-.69*(x+.724)+.085*z+w)*ramp(.07,.32,-x)*ramp(-1,-.42,z+.62*y);
  const left = .75*(1-ramp(.031,.082,sq((x+.957)*.885)+sq(y-.118)+sq((z-.319)*.877)));
  let saddle = ramp(-.055,.055,max(border,max(side,rump)+2*seated-2)+w);
  saddle = max(saddle*(1-max(bib,shawl)*seated),seated*left);
  const throat = y+.334*z-.054*ramp(.478,.777,z);
  saddle *= 1-.87*seated*ramp(.846,1.041,throat+w*.42)*ramp(-.473,.07,z);
  saddle *= (1-ramp(.794,1.023,z))*(1-(1-ramp(.16,.37,py))*max(1-seated,ramp(.18,.54,z)*(1-ramp(.56,.88,abs(x)))));
  const crest = min(.168-abs(x-.106-.256*(.794-y)),.179-abs(z+.798+.879*(.773-y)),.976-y,y-.568,x+.127);
  const spot = .376-sqrt(sq(x+.299-.487*(y-.837))+sq(1.479*(y-.873-.064*z+.084*x)));
  const corner = .084+max(0,y-.731)*.269-sqrt(sq((x+.516)*1.21)+sq((y-.651)*.654));
  const back = min(-.34-z,max(spot,corner,crest,.175-sqrt(sq((x-.018)*1.34)+sq((y-.775)*1.32)+sq((z+.82)*.46))));
  const slash = min(.102-abs(y-.378+.644*z-.089*x),x-.747,z+.122+.41*(x-.894));
  const rear = ramp(.17,1.16,-pz);
  const rise = .239+.019*rear+.11*max(0,-pz-.63)+.045*ramp(.82,1.18,-pz);
  const band = min(.049+.078*rear+.139*ramp(.892,1.27,-pz)-abs(py-rise-(1-seated)*.166),
    px-.514-.13*abs(.41-py),.228-pz-.314*(1.133-px));
  const lower = min(.775-.921*(x-.366)-py,x-.368,-pz-1.11-.262*abs(py-.447));
  const haunch = max(band,lower,min(.462-py,-pz-.912,x-.402)-.051);
  const orange = ramp(-.052,.052,max(back,slash,haunch)+w);
  saddle = max(saddle,ramp(-.052,.052,back+w),seated*ramp(-.052,.052,haunch+w+.035));
  const dx = px-mix(shoulderR.x,footR.x,.351)-.112;
  const dz = pz-mix(shoulderR.z,footR.z,.351)-.246;
  const curl = ramp(-.085,.237,dx)*seated*(1-ramp(.553,.899,footR.y));
  const dy = py-mix(shoulderR.y,footR.y,.351)-.045-.111*curl*(1-ramp(-.2,.045,dz));
  const biscuit = 1-ramp(.017,.052,sq((dx-.085*curl)*1.185)+sq(dy*.896)+sq((dz+.183*curl)*.502)-.177*w);
  const under = sq((chin.x-px)*.759)+sq(chin.y-py)+sq((chin.z-pz)*.719);
  const tail = sq(px-tailEnd.x)+sq(py-tailEnd.y)+sq(pz-tailEnd.z);
  const split = (1-ramp(.012,.112,abs(px+.055)))*seated*(1-ramp(.181,.86,py))*ramp(.34,.72,pz);
  const paw = abs(px-footL.x)<abs(px-footR.x) ? footL : footR;
  const toes = (1-ramp(.003,.022,abs(abs(px-paw.x)-.067)))*ramp(.16,.26,pz-paw.z)*(1-ramp(.1,.26,py));
  const shade = .287*(1-ramp(.57,1.526,under))+.44*(1-ramp(.03,.325,tail))
    +.33*split+.172*(1-ramp(-.025,.097,py))+.165*toes;
  out[i] = (1-.734*shade)*mix(mix(.98,mix(.378,.882,orange),saddle),.904,biscuit);
  out[i+1] = (1-.96*shade)*mix(mix(.889,mix(.309,.633,orange),saddle),.663,biscuit);
  out[i+2] = (1-1.1*shade)*mix(mix(.81,mix(.286,.424,orange),saddle),.442,biscuit);
}

// The same curved cornea, pupil displacement and eyelid interpolation as the
// GPU path. Interpolating the lens coordinates keeps the pupil round up close.
export function eye(dst: Uint8ClampedArray, i: number, u: number, v: number, gaze: Vector2, blink: number) {
  const radius = sqrt(u*u+v*v);
  const gold = ramp(-.98,.56,-v+.1*u);
  const pupil = ramp(.934,1.055,sq((u-gaze.x)/.577)+sq((v-gaze.y-.077)/.72));
  const rim = ramp(.879-.04*v,.966-.025*v,radius);
  const lower = ramp(.11,.98,-v);
  const warm = exp(-22*sq(radius-.823))*lower;
  const shade = (1-.45*ramp(.29,.98,v))*(1-.362*ramp(.747,.938,radius));
  const floor = ramp(.029,.142,-v-.095*u*u);
  const box = sq(u-.253-gaze.x*.46+.334*(v-.428))+sq((v-.428)*1.17);
  const glow = (.128*exp(-15*box)+.227*(1-ramp(.015,.111,box))+.061*ramp(-.18,.38,v))*(1-rim);
  const gleam = .874*(1-ramp(.86,1.17,sq((u+.262-gaze.x*.76)/.148)+sq((v-.406)/.161)));
  const closed = ramp(.58,.94,blink);
  const channel = (black: number, iris: number, edge: number, light: number, lid: number) =>
    255*mix(mix(mix(mix(black,iris,pupil)*shade,edge,rim)+glow,light,gleam),lid,closed);
  dst[i] = channel(.068+.096*floor,.193+.659*gold+.127*warm,.116+.136*lower,1,.227);
  dst[i+1] = channel(.052+.067*floor,.102+.472*gold+.14*warm,.063+.065*lower,.928,.126);
  dst[i+2] = channel(.039+.049*floor,.04+.147*gold+.086*warm,.044+.011*lower,.819,.089);
}
