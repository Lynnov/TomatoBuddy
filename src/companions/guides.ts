import { slots, type Six, type Species, type Slot, type Photo } from './types';
import { readPhoto } from './photos';

const views=import.meta.glob<string>('./guides/*.webp',{eager:true,query:'?url',import:'default'});
export const sukiAvatar=views['./guides/suki.webp'];
export function builtInAvatar(id:string) {
  if(id==='suki')return sukiAvatar;
  return views[`./guides/${id}.webp`];
}
export function guide(species:Species, i:Slot) {return views[`./guides/${species}-${i}.webp`];}

// Bundled views are isolated from the personal draft, but use exactly the same
// image checks and renderer. No original photo ever goes into a request.
export async function examplePhotos(species:Species,signal:AbortSignal):Promise<Six<Photo>> {
  const photos = await Promise.all(slots.map(async i=>{
    const response=await fetch(guide(species,i),{signal});
    if(!response.ok) throw new Error('无法读取本机示例，请重新打开应用。');
    const blob=await response.blob();
    return readPhoto(new File([blob],'sample.webp',{type:'image/webp'}),i,signal);
  }));
  return photos as Six<Photo>;
}
