import { context2d, maskCanvas, requireOutline, type Companion, type StudioAsset } from '../assets';
import { fingerprint } from '../duplicate';
import { checkHeader } from '../imageHeader';
import { inspectPixels } from '../matte';
import { photoProblems } from '../photos';
import { angles, MASK_SIZE, newPetId, six, slots, type PersonalPet, type Photo, type Six, type Slot } from '../types';
import { usableName } from '../workflow';
import { study } from './colors';
import { decodeFit, traceMask, type Fit } from './fit';

const MAX_BYTES=16*1024*1024;
const prefix='data:image/webp;base64,';
interface Bundle {name:string; fit:Fit; images:Six<string>}

function invalid():never {
  throw new Error('伙伴包无法读取，请选择包含六张照片的 .buddy 文件。');
}
function checkSize(size:number) {
  if(size>MAX_BYTES)throw new Error('伙伴包请控制在 16 MB 以内。');
}
function checkCancelled(signal?:AbortSignal) {
  if(signal?.aborted)throw new DOMException('已取消。','AbortError');
}

// This format only admits one opaque WebP picture per view. Reject animation,
// metadata chunks, unbounded dimensions and URLs before assigning any img.src.
function checkStill(src:unknown,slot:Slot) {
  if(typeof src!=='string'||src.length>=9_000_000||!src.startsWith(prefix))invalid();
  const text=src.slice(prefix.length);
  if(text.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(text))invalid();
  const bytes=atob(text);
  const raw=new Uint8Array(bytes.length);
  for(let i=0;i<bytes.length;i++)raw[i]=bytes.charCodeAt(i);
  if(bytes.slice(0,4)!=='RIFF'||bytes.slice(8,16)!=='WEBPVP8 '||
    bytes.length<30||raw[23]!==157||raw[24]!==1||raw[25]!==42)invalid();
  const data=new DataView(raw.buffer);
  const n=data.getUint32(16,true);
  if(n+20+(n%2)!==bytes.length)invalid();
  checkHeader(raw.buffer);
  const width=data.getUint16(26,true),height=data.getUint16(28,true);
  if(Math.max(width,height)>(slot===0?2450:1200))invalid();
  return {width,height};
}

function checked(raw:unknown):Bundle {
  const obj=raw as Partial<Bundle>&{format?:unknown};
  if(!obj||obj.format!=='TomatoBuddy/studio-1'||typeof obj.name!=='string'||
    !usableName(obj.name)||/[\x00-\x1f]/.test(obj.name))invalid();
  const fit=decodeFit(obj.fit);
  const sources=obj.images;
  if(!Array.isArray(sources)||sources.length!==6||new Set(sources).size!==6)invalid();
  const images=six(i=>{
    checkStill(sources[i],i);
    requireOutline(traceMask(fit.outlines[i]),i);
    return sources[i];
  });
  return {name:obj.name.trim(),images,fit};
}
export function decodeBundle(text:string):Bundle {
  checkSize(text.length);
  try {return checked(JSON.parse(text));}
  catch {return invalid();}
}

async function decode(set:Bundle,signal?:AbortSignal) {
  const {fit}=set;
  const photos:Photo[]=[],pixels:ImageData[]=[];
  let avatar='';
  for(const slot of slots) {
    checkCancelled(signal);
    const src=set.images[slot];
    const {width,height}=checkStill(src,slot);
    const mask=traceMask(fit.outlines[slot]);
    requireOutline(mask,slot);
    const img=new Image();
    img.src=src;
    try {await img.decode();}catch{invalid();}
    checkCancelled(signal);
    if(img.naturalWidth!==width||img.naturalHeight!==height)invalid();
    const full=context2d(width,height);
    full.drawImage(img,0,0);
    pixels.push(full.getImageData(0,0,width,height));
    full.canvas.width=1;
    const small=context2d(MASK_SIZE);
    small.imageSmoothingQuality='high';
    small.drawImage(img,0,0,MASK_SIZE,MASK_SIZE);
    const sample=small.getImageData(0,0,MASK_SIZE,MASK_SIZE).data;
    try {inspectPixels(sample);}
    catch(error) {
      throw new Error(angles[slot]+' · '+(error instanceof Error?error.message:'无法读取图像。'));
    }
    const print=fingerprint(sample);
    photos.push({width,height,src,mask,fingerprint:print,corrected:true});
    if(slot===5) {
      const [ax,ay,bx,by]=fit.portrait;
      const size=(bx-ax)*width*2.84;
      const x=(ax+bx)*width*.5-size*.5,y=(ay+by)*height*.5-size*.596;
      const ctx=context2d(144);
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,x,y,size,size,0,0,144,144);
      ctx.globalCompositeOperation='destination-in';
      ctx.drawImage(maskCanvas(mask),x*MASK_SIZE/width,y*MASK_SIZE/height,
        size*MASK_SIZE/width,size*MASK_SIZE/height,0,0,144,144);
      avatar=ctx.canvas.toDataURL('image/webp',.94);
    }
  }
  const source=six(i=>photos[i]);
  const failures=photoProblems(source);
  for(const i of slots)if(failures[i])throw new Error(angles[i]+' · '+failures[i]);
  return {photos:source,asset:{avatar,study:study(six(i=>pixels[i]),fit)}};
}

export async function readBundle(file:File,signal?:AbortSignal):Promise<Companion> {
  checkSize(file.size);
  checkCancelled(signal);
  const text=await file.text();
  checkCancelled(signal);
  const input=decodeBundle(text);
  const {photos,asset}=await decode(input,signal);
  const [x,y,u,v]=input.fit.front;
  const w=(u-x)*2.84,h=w*asset.study.aspect[0];
  const face={x:(x+u-w)/2,y:(y+v)/2-.596*h,width:w,height:h};
  const pet:PersonalPet={name:input.name,fit:input.fit,species:'cat',photos,face,id:newPetId()};
  return {pet,asset};
}

export async function loadStudio(pet:PersonalPet):Promise<StudioAsset> {
  const fit=decodeFit(pet.fit);
  const {asset}=await decode({name:pet.name,images:six(i=>pet.photos[i].src),fit});
  return asset;
}
