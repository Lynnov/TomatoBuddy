import { angles, MASK_SIZE, six, slots, type Box, type PersonalPet, type Photo, type Six, type Slot } from './types';
import { constructSurface, type Surface } from './model';
import { locatePortrait, portraitOverlap, type Registration } from './portrait';
import { photoProblems } from './photos';
import type { PhotoShell } from './shell';
import { hasSubject } from './matte';
import type { Study } from './studio/colors';

export interface PhotoAsset {
  surface: Surface;
  shell: PhotoShell;
  realign: (box:Box)=>PhotoAsset;
  textures: Six<HTMLCanvasElement>;
  face: Box;
  portraitAspect: number;
  registration: Registration;
  avatar: string;
}

export interface StudioAsset {
  study: Study;
  avatar: string;
}

export interface Companion {
  pet: PersonalPet;
  asset: PhotoAsset | StudioAsset;
}

export function validPhotoSource(src: unknown): src is string {
  return typeof src==='string' && src.length<9_000_000 && /^data:image\/(webp|png|jpeg);base64,/i.test(src);
}

export function context2d(width:number, height = width) {
  const surface=document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const ctx=surface.getContext('2d', {willReadFrequently:true});
  if (!ctx) throw new Error('无法处理照片，请重新打开应用。');
  return ctx;
}

export function maskCanvas(mask:Uint8Array) {
  const ctx=context2d(MASK_SIZE);
  const image=ctx.createImageData(MASK_SIZE,MASK_SIZE);
  for (let i=0; i<mask.length; i++) image.data[i*4+3]=mask[i];
  ctx.putImageData(image,0,0);
  return ctx.canvas;
}

export function originalAlpha(image:HTMLImageElement) {
  const ctx=context2d(MASK_SIZE);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,MASK_SIZE,MASK_SIZE);
  const pixels=ctx.getImageData(0,0,MASK_SIZE,MASK_SIZE).data;
  return Uint8Array.from({length:MASK_SIZE**2},(_,i)=>pixels[4*i+3]);
}

// A brush can recover foreground removed by the backdrop detector, but it
// cannot create pixels in a transparent PNG. Recheck on every database load.
export function supportedMask(mask:Uint8Array,alpha:Uint8Array,slot:Slot) {
  let selected=0,missing=0;
  const actual=mask.map((coverage,i)=>{
    if(coverage>=128) {
      selected++;
      if(alpha[i]<128)missing++;
    }
    return Math.min(coverage,alpha[i]);
  });
  if(!hasSubject(actual) || missing>selected*.06) {
    throw new Error(angles[slot]+'的选区包含透明区域，请修正轮廓或重新选图。');
  }
  return actual;
}

export function requireOutline(mask:Uint8Array,slot:Slot) {
  if(slot===5)return;
  let foreground=0;
  for(const a of mask) if(a>=128)foreground++;
  if(foreground>mask.length*.93) {
    throw new Error(angles[slot]+'几乎整张都在选区里。请擦掉背景，或换用与毛色反差明显的背景补拍。');
  }
}

function texture(image:HTMLImageElement,mask:Uint8Array,b:Box) {
  const size = 640;
  const ctx=context2d(size);
  function paint(source:HTMLImageElement | HTMLCanvasElement) {
    const w=source.width,h=source.height;
    ctx.drawImage(source,b.x*w,b.y*h,b.width*w,b.height*h,0,0,size,size);
  }
  ctx.imageSmoothingQuality='high';
  paint(image);
  ctx.globalCompositeOperation='destination-in';
  paint(maskCanvas(mask));
  ctx.globalCompositeOperation='source-over';
  return ctx.canvas;
}

// Different crops and camera distances do not change these aspect ratios.
// Allow for perspective and changes of stance. Only block large conflicts.
export function validateProportions(ratios:number[]) {
  const [front,left,right,rear,top]=ratios;
  const factor=(a:number,b:number)=>Math.max(a/b,b/a);
  if(factor(front,rear)>1.65)throw new Error('正面与背面的宽高差别过大，请检查轮廓或保持相同姿势补拍。');
  if(factor(left,right)>1.65)throw new Error('左侧与右侧的宽高差别过大，请检查轮廓或保持相同姿势补拍。');
  if(factor(top,(front+rear)/(left+right))>1.8)throw new Error('俯视与四面的比例不符。请从正上方拍全身，头朝上、尾巴朝下。');
}

export async function prepareAsset(photos: Six<Photo>, savedFace?:Box): Promise<PhotoAsset> {
  for (const i of slots) if (!validPhotoSource(photos[i]?.src)) {
    throw new Error(angles[i]+'文件不可用，请重新选图。');
  }
  const problems=photoProblems(photos);
  for (const i of slots) if (problems[i]) throw new Error(angles[i]+' · '+problems[i]);
  const images = await Promise.all(photos.map(async (photo,i) => {
    const img = new Image();
    img.src = photo.src;
    try {
      await img.decode();
      if (img.naturalWidth!==photo.width || img.naturalHeight!==photo.height) throw new Error();
    } catch { throw new Error(angles[i]+'读取失败，请重新选图。'); }
    return img;
  }));
  const backed=six(i=>({...photos[i],mask:supportedMask(photos[i].mask,originalAlpha(images[i]),i)}));
  for(const slot of slots) requireOutline(backed[slot].mask,slot);
  const surface = constructSurface(backed);
  const ratio = (i:number) => (photos[i].width*surface.boxes[i].width)/(photos[i].height*surface.boxes[i].height);
  validateProportions(slots.map(ratio));
  const textures = six(i => texture(images[i],backed[i].mask,surface.boxes[i]));
  const portraitAspect = ratio(5)/ratio(0);
  function reduced(i:number) {
    const ctx=context2d(128);
    ctx.drawImage(textures[i],0,0,128,128);
    return ctx.getImageData(0,0,128,128).data;
  }
  const registration={front:reduced(0),detail:reduced(5),n:128};
  const face = savedFace ?? locatePortrait(registration.front,registration.detail,128,portraitAspect);
  if(savedFace && (!portraitOverlap(registration,face) || Math.abs(face.width/face.height/portraitAspect-1)>.01)) {
    throw new Error('正脸特写与全身照没有对齐，请重新核对正面照和特写。');
  }
  const thumb=context2d(144);
  const w=132*Math.min(1,ratio(0)), h=132*Math.min(1,1/ratio(0));
  thumb.drawImage(textures[0],(144-w)/2,(144-h)/2,w,h);
  const avatar=thumb.canvas.toDataURL('image/webp',.9);
  const { prepareShell }=await import('./shell');
  function realign(box:Box):PhotoAsset {
    const shell=prepareShell(surface,box,textures);
    return {surface,textures,face:box,portraitAspect,registration,avatar,shell,realign};
  }
  return realign(face);
}
