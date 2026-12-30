import { six } from '../types';
import type { Fit } from './fit';

export function sampleFit():Fit {
  return {
    kind:'shorthair-v1',
    // Synthetic, normalized coordinates, never an actual customer's photos.
    outlines:six(()=>[.04,.04,.48,.03,.97,.04,.96,.8,.7,.98,.1,.91]),
    portrait:[.31,.34,.67,.34,.48,.55],
    front:[.33,.35,.55,.32,.4,.44],
    ears:[.26,.21,.3,.25,.46,.21,.55,.32,.56,.34,.7,.19,.73,.18,.68,.36],
    swatches:six(()=>[.29,.27,.12,.15]),stockings:[.42,.52,.54,.56],
    skull:[.81,.17,.149,.38,.9,1.1,.95,1.16],torso:[1.2,1.16,1.9,.74,1.1],
  };
}
