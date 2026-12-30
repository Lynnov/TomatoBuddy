import type { FigurinePreset } from './colors';

// Tutu's finished sculpt. Distances are measured in half head widths,
// colours are sRGB. No photo coordinates or source textures are needed.
export const tutu = {
  fit: {
    style:'figurine',
    skull:[.819,.159,.141,.346,.878,1.195,.938,1.135],
    stockings:[.586,.948,.796,.903],
    torso:[1.01,1.145,2.212,.626,1.186],
  },
  gray:[.4231,.372,.3497],
  white:[.974,.9265,.8818],
} satisfies FigurinePreset;
