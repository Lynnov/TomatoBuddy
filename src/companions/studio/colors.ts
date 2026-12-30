import { ramp } from '../../cat/surface';
import type { Fit } from './fit';
import { six, type Six, type Slot } from '../types';

export type RGB=[number,number,number];
export function tint(a:RGB,m:number):RGB {return [a[0]*m,a[1]*m,a[2]*m];}
export function mix(a:RGB,b:RGB,m:number):RGB {
  return [a[0]+(b[0]-a[0])*m,a[1]+(b[1]-a[1])*m,a[2]+(b[2]-a[2])*m];
}
function light(a:RGB) {return .25*a[0]+.55*a[1]+.2*a[2];}

function sampler({data,width:w,height:h}:ImageData) {
  return (u:number,v:number):RGB=>{
    const x=Math.min(w-1.001,Math.max(0,u*w-.5)), y=Math.min(h-1.001,Math.max(0,v*h-.5));
    const i=x|0, j=y|0, k=(i+w*j)*4, l=k+w*4;
    const a=x-i,b=y-j;
    const channel=(s:number)=>(
      (1-b)*((1-a)*data[k+s]+a*data[k+s+4])+b*((1-a)*data[l+s]+a*data[l+s+4])
    )/255;
    return [channel(0),channel(1),channel(2)];
  };
}

// The exposed coats in the six views are photographed in different light.
// Normalize their common gray value, keeping real local color and grain.
// The bib never uses the gray swatches.
export function study(colors:Six<ImageData>,fit:Fit) {
  const sample=six(i=>sampler(colors[i]));
  const patches=six(i=>{
    const [x,y,w,h]=fit.swatches[i];
    return (u:number,v:number)=>sample[i](x+u*w,y+v*h);
  });
  const median=six(i=>{
    const patchesAt:RGB[]=[];
    for(let y=0;y<25;y++) for(let x=0;x<25;x++)patchesAt.push(patches[i]((x+.5)/25,(y+.5)/25));
    patchesAt.sort((a,b)=>light(a)-light(b));
    let mean:RGB=[0,0,0];
    for(let j=125;j<500;j++)mean=mix(mean,patchesAt[j],1/(j-124));
    return mean;
  });
  const flank=mix(median[1],median[2],.5);
  const base=mix(flank,mix(median[3],median[4],.66),.33);
  const shade=tint(mix(base,median[4],.36),Math.max(1,Math.min(1.25,.348/Math.max(.05,light(base)))));
  const cream=tint(median[0],Math.min(1.241,.902/Math.max(.05,light(median[0]))));
  const gray=fit.style==='figurine'?mix(shade,[.501,.426,.392],.642):shade;
  const white=fit.style==='figurine'?mix(cream,[1,.931,.881],.757):cream;
  const gain=median.map(m=>Math.min(2,light(gray)/Math.max(.05,light(m))));
  function patch(id:Slot,u:number,v:number,detail=.41) {
    const c=patches[id](Math.min(1,Math.max(0,u)),Math.min(1,Math.max(0,v)));
    return mix(gray,tint(c,gain[id]),detail);
  }
  return {fit,gray,white,patch,sample,median,aspect:six(i=>colors[i].width/colors[i].height)};
}
export type Study=ReturnType<typeof study>;

// An authored figurine needs only its measured proportions and coat colours.
// It cannot carry photographs, source landmarks, masks or camera data.
export type FigurinePreset = Pick<Study,'gray'|'white'> & {
  fit:Pick<Fit,'skull'|'stockings'|'torso'> & {style:'figurine'};
};
export type RigStudy = Study | FigurinePreset;
