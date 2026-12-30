import type { CapturePose } from './body';
import { hasSubject } from '../matte';
import { MASK_SIZE as N, six, type Six } from '../types';

// This is a manually measured rig, not an automatic fallback for an incomplete
// scan. A profile has no code, URLs, shader source, or arbitrary mesh topology.
// All image coordinates are fractions of the independent, EXIF-oriented shot.
export interface Fit {
  kind:'shorthair-v1';
  style?:'figurine';
  outlines:Six<number[]>;
  portrait:number[];     // centers of left/right iris, then nose
  front:number[];        // same landmarks, in the separate front view
  ears:number[];         // two ordered quadrilaterals in that front photo
  swatches:Six<number[]>;// rectangles contained entirely in the coat
  // Measurements in half head widths, starting on the viewer's left.
  stockings:number[];    // two front legs, then two hind legs
  skull:number[];        // pupil spacing, aperture radii, bridge drop, ear tips
  captures?:Six<CapturePose>;
  frontBib?:{front:[number[],number[]];portrait:[number[],number[]]};
  bib?:[number[],number[]]; // descending edge in each side view
  irises?:{portrait:number[];side:number[]}; // two pairs of center, radius in separate lighting
  torso:number[];        // chest, rump, shoulder to hip, bib width and depth
}

export type BodyFit=Pick<Fit,'style'|'torso'>;

function invalid():never {throw new Error('伙伴包的轮廓或测量数据无效。');}
function values(raw:unknown,min:number,max:number,count?:number) {
  if(!Array.isArray(raw) || (count!==undefined && raw.length!==count) || raw.length>512)invalid();
  return Array.from(raw,(v:unknown)=>typeof v==='number' && Number.isFinite(v) && v>=min && v<=max ? v : invalid());
}
function sixArrays(raw:unknown,read:(v:unknown)=>number[]) {
  if(!Array.isArray(raw)||raw.length!==6)invalid();
  return six(i=>read(raw[i]));
}
function points(raw:unknown) {
  const p=values(raw,0,1,6);
  const gap=p[2]-p[0];
  if(gap<.05 || gap>.63 || Math.abs(p[1]-p[3])>gap*.62 || p[5]<=Math.max(p[1],p[3])
     || p[4]<p[0]-.22*gap || p[4]>p[2]+.22*gap)invalid();
  return p;
}

function capture(raw:unknown):CapturePose {
  const src=raw as Partial<CapturePose>|null;
  if(!src)invalid();
  const lens=values(src.lens,-6.3,48,7);
  if(Math.abs(lens[0])>6.3||Math.abs(lens[1])>1.608||Math.abs(lens[2])>1.68||
    lens[3]<5||lens[4]<.027||lens[4]>.65||lens.slice(5).some(x=>x<0||x>1))invalid();
  const head=values(src.head,-1.618,3.89,6);
  if(head.slice(0,3).some(x=>Math.abs(x)>1.618)||Math.abs(head[3])>.61||head[4]<1.6||
    head[5]<.3||head[5]>2.7)invalid();
  const spine=values(src.spine,-.72,.72,6);
  if(Math.abs(spine[0])>.342||Math.abs(spine[3])>.25)invalid();
  const stride=values(src.stride,-.87,1.8,8);
  if(stride.slice(4).some(x=>Math.abs(x)>.39))invalid();
  const tail=values(src.tail,-4.62,4.6,21);
  if(tail.some((x,i)=>i%3===1&&x<0))invalid();
  const gaze=src.gaze===undefined?undefined:values(src.gaze,-1,1,2);
  const lids=src.lids===undefined?undefined:values(src.lids,0,.72,2);
  const earBase=src.earBase===undefined?undefined:values(src.earBase,-.33,.133,3);
  if(earBase && (earBase[0]<-.27 || earBase[0]>.068 || earBase[1]<-.1))invalid();
  return {lens,head,spine,stride,ear:values(src.ear,-1.7,1.7,6),earBase,tail,gaze,lids};
}
function eyePair(value:unknown) {
  const eye=values(value,0,1,8);
  for(const i of [0,1,4,5]) {
    const r=eye[i+2];
    if(r<.004||r>.142||eye[i]-r<0||eye[i]+r>1)invalid();
  }
  if(eye[0]+eye[2]>=eye[4]-eye[6])invalid();
  return eye;
}

function bibLines(input:unknown):[number[],number[]] {
  if(!Array.isArray(input)||input.length!==2)invalid();
  function curve(raw:unknown) {
    const xy=values(raw,0,1);
    if(xy.length<6||xy.length>112||xy.length%2)invalid();
    for(let i=3;i<xy.length;i+=2)if(xy[i]-xy[i-2]<.00001)invalid();
    return xy;
  }
  return [curve(input[0]),curve(input[1])];
}

export function decodeFit(raw:unknown):Fit {
  const f=raw as Partial<Fit>|null;
  if(!f || f.kind!=='shorthair-v1')invalid();
  if(f.style!==undefined && f.style!=='figurine')invalid();
  const skull=values(f.skull,.1,1.42,8),torso=values(f.torso,.4,2.48,5);
  if(skull[0]<.7||skull[0]>.97||skull[1]>.208||skull[2]>.19||skull[3]<.3||skull[3]>.46 ||
    skull[4]<.65||skull[4]>1.03||skull[6]<.65||skull[6]>1.03||skull[5]<.97||skull[7]<.97 ||
    torso[0]<.8||torso[0]>1.26||torso[1]<.88||torso[1]>1.37||torso[2]<1.52||
    torso[3]>1.1||torso[4]>1.55)invalid();
  let captures:Six<CapturePose>|undefined;
  if(f.captures!==undefined) {
    const items=f.captures;
    if(!Array.isArray(items)||items.length!==6)invalid();
    captures=six(i=>capture(items[i]));
  }
  const irises=f.irises===undefined?undefined:
    {portrait:eyePair(f.irises?.portrait),side:eyePair(f.irises?.side)};
  return {
    frontBib:f.frontBib===undefined?undefined:{
      front:bibLines(f.frontBib?.front),portrait:bibLines(f.frontBib?.portrait),
    },
    captures,irises,bib:f.bib===undefined?undefined:bibLines(f.bib),
    kind:f.kind,style:f.style,skull,torso,stockings:values(f.stockings,.17,1.16,4),
    portrait:points(f.portrait),front:points(f.front),ears:values(f.ears,0,1,16),
    outlines:sixArrays(f.outlines,v=>{
      const a=values(v,0,1);
      if(a.length<6 || a.length%2)invalid();
      return a;
    }),
    swatches:sixArrays(f.swatches,v=>{
      const a=values(v,0,1,4);
      if(a[2]<.01 || a[3]<.01 || a[0]+a[2]>1 || a[1]+a[3]>1)invalid();
      return a;
    }),
  };
}

// Scan at pixel centers. No attempt to extend a clipped tail or derive one
// side from the other. Transparent pixels are checked separately on decode.
export function traceMask(path:number[]) {
  const mask=new Uint8Array(N*N);
  const cuts:number[]=[];
  for(let j=0;j<N;j++) {
    const y=(j+.5)/N;
    cuts.length=0;
    for(let a=path.length-2,b=0;b<path.length;a=b,b+=2) {
      const ya=path[a+1],yb=path[b+1];
      if((ya>y)===(yb>y))continue;
      const u=path[a]+(path[b]-path[a])*(y-ya)/(yb-ya);
      cuts.push(Math.ceil(u*N-.5));
    }
    cuts.sort((a,b)=>a-b);
    for(let c=1;c<cuts.length;c+=2)mask.fill(255,j*N+cuts[c-1],j*N+cuts[c]);
  }
  if(!hasSubject(mask))invalid();
  return mask;
}
