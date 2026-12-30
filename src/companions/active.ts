import { createContext, useContext } from 'react';
import type { Companion } from './assets';
import { SUKI, type HouseModel, type PetCard } from './types';

export type DisplayCompanion = Companion | {
  model: Exclude<HouseModel,'suki'>;
  pet: PetCard;
  asset: {avatar:string};
};
export const ActiveCompanion = createContext<DisplayCompanion|null>(null);
export function usePet(): PetCard {
  return useContext(ActiveCompanion)?.pet ?? SUKI;
}
