import type { Fit } from './studio/fit';

export const angles = ['正面全身', '左侧全身', '右侧全身', '背面全身', '俯视全身', '正脸特写'] as const;
export type Species = 'cat' | 'dog';
export type Slot = 0 | 1 | 2 | 3 | 4 | 5;
export type Six<T> = [T, T, T, T, T, T];
export type Box = { x: number; y: number; width: number; height: number };
export const MASK_SIZE = 256;

// Source is a locally re-encoded, bounded image without the original file name or metadata.
// The alpha mask covers the entire source in normalized coordinates, independent of aspect.
export interface Photo {
  src: string;
  width: number;
  height: number;
  mask: Uint8Array;
  fingerprint: Uint8Array;
  warning?: string;
  corrected?: boolean;
}

export interface Draft {
  species: Species;
  photos: Six<Photo | null>;
  checked: Six<boolean>;
  name: string;
  // Where to map the face portrait within the front photo, relative to the animal's bounds.
  face?: Box;
}

export interface PersonalPet {
  id: string;
  species: Species;
  name: string;
  photos: Six<Photo>;
  face: Box;
  fit?: Fit;
  example?: boolean;
}

export interface PetCard {
  id: string;
  name: string;
  species: Species;
  avatar?: string;
  example?: boolean;
}

export const SUKI = { id: 'suki', name: '寿喜', species: 'cat' } as const satisfies PetCard;
// These IDs select local rigs. A personal pet may have the same display name.
export const builtIns = [
  SUKI,
  { id: 'tutu', name: '图图', species: 'cat' },
  { id: 'cloud', name: '云朵', species: 'cat' },
  { id: 'pudding', name: '布丁', species: 'dog' },
  { id: 'snow', name: '雪团', species: 'cat' },
  { id: 'ragdoll', name: '绵绵', species: 'cat' },
  { id: 'siamese', name: '摩卡', species: 'cat' },
  { id: 'dachshund', name: '可可', species: 'dog' },
] as const;
export type HouseModel = typeof builtIns[number]['id'];
export const isBuiltIn = (id:string):id is HouseModel => builtIns.some(card=>card.id===id);
export const breedNames:Record<HouseModel,string>={
  suki:'三花猫',tutu:'蓝白猫',cloud:'蓝白折耳猫',pudding:'垂耳小狗',
  snow:'蓝眼白猫',ragdoll:'布偶猫',siamese:'暹罗猫',dachshund:'腊肠狗',
};
// Degrees at rest. The elongated back is most legible in three-quarter view.
const portraits = new Map<string,number>([
  ['tutu',0], ['snow',-23], ['ragdoll',-26], ['siamese',-25], ['dachshund',-57],
]);
export const portraitAngle = (id:string, fallback=-16) => portraits.get(id) ?? fallback;
export function portraitYaw(id:string, fallback:number) {
  const degrees = portraits.get(id);
  return degrees === undefined ? fallback : degrees * Math.PI / 180;
}
export function newPetId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
}
export const slots: Slot[] = [0, 1, 2, 3, 4, 5];
export function six<T>(fn: (i: Slot) => T): Six<T> {
  return slots.map(fn) as Six<T>;
}
