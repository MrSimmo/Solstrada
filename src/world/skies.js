// Cloudscapes, shared by the bake tool and the game. Angles in degrees; azimuth 0 is straight
// down the road at the start of a stage, positive to the right.
//   cover: share of sky filled · bank: extra towers on the horizon · base, top: cloud heights in metres · fluff: how much the edges are eaten away
export const SKIES = {
  cala: { sun: [52, 47], cover: 0.60, bank: 1.0, base: 1200, top: 10500, fluff: 1.1, scale: 1.5, dense: 0.9, seed: 1 },
  vigna: { sun: [-46, 21], cover: 0.58, bank: 0.7, base: 1500, top: 7000, fluff: 1.2, scale: 1.3, dense: 0.8, seed: 5 },
  redgate: { sun: [96, 58], cover: 0.46, bank: 0.5, base: 2400, top: 5000, fluff: 1.4, scale: 1.3, dense: 0.5, seed: 9 },
  elder: { sun: [24, 40], cover: 0.66, bank: 0.6, base: 1400, top: 5000, fluff: 1.2, scale: 1.4, dense: 0.8, seed: 13 },
  marsh: { sun: [17, 9], cover: 0.62, bank: 0.3, base: 2200, top: 3800, fluff: 1.7, scale: 1.7, dense: 0.32, seed: 17 },
  thunder: { sun: [-28, 24], cover: 1.12, bank: 0.3, base: 1100, top: 6800, fluff: 1.0, scale: 1.8, dense: 1.1, seed: 21 },
  whitecrown: { sun: [-62, 13], cover: 0.60, bank: 0.4, base: 2600, top: 5000, fluff: 1.3, scale: 1.5, dense: 0.5, seed: 25 },
  tramonto: { sun: [-13, 5.5], cover: 0.62, bank: 0.8, base: 1700, top: 9000, fluff: 1.2, scale: 1.5, dense: 0.6, seed: 31 },
  neon: { sun: [34, 38], cover: 0.80, bank: 0.4, base: 1200, top: 6000, fluff: 1.1, scale: 1.5, dense: 0.8, seed: 33 },
};
export const AURORA_SUN = [-40, 32];
export const sunVec = ([az, el]) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
