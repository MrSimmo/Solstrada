// Light, colour and weather for each stage. Colours are linear RGB.
import { AURORA_SUN, SKIES, sunVec } from './skies.js';

const base = {
  sun: [1, 0.93, 0.82], power: 4.2, zenith: [0.035, 0.16, 0.52], mid: [0.12, 0.36, 0.78], horizon: [0.50, 0.68, 0.86], sunHorizon: [0.80, 0.80, 0.78],
  sky: [0.42, 0.62, 0.95], bounce: [0.42, 0.36, 0.26], fill: 1.25, glow: 1, haze: 0.00042, mist: 0, mistTop: 20,
  cloudSun: 1.5, cloudSky: 0.62, exposure: 1, saturation: 1.08, contrast: 1.06, tint: [1.02, 1.0, 0.97], shade: [0.96, 1.0, 1.05],
  wet: 0, rain: 0, snow: 0, dust: 0, wind: 0.5, lamps: 0, stars: 0, aurora: 0, bloom: 0.28, shafts: 0.6,
  water: [0.0, 0.20, 0.26], shallow: [0.05, 0.62, 0.62], waves: 0.55, foam: 1,
  // Ground: verge, main cover, second cover, rock, rock in shade, sand.
  ground: { verge: [0.30, 0.24, 0.14], a: [0.13, 0.17, 0.045], b: [0.25, 0.24, 0.08], rock: [0.62, 0.54, 0.42], rock2: [0.36, 0.29, 0.22], sand: [0.80, 0.68, 0.46], snow: 0, strata: 0.3 },
  grass: { root: [0.05, 0.08, 0.015], tip: [0.30, 0.36, 0.09], tall: 0.5, flowers: 0.25 },
  road: [0.085, 0.086, 0.092], lines: [0.86, 0.85, 0.80],
};
const look = (id, o) => ({ ...base, ...o, dir: sunVec(o.dir || SKIES[id].sun), clouds: SKIES[id] ? id : null, ground: { ...base.ground, ...o.ground }, grass: { ...base.grass, ...o.grass } });

export const LOOKS = {
  cala: look('cala', { shafts: 0.35 }),
  vigna: look('vigna', {
    sun: [1, 0.72, 0.40], power: 4.4, zenith: [0.06, 0.17, 0.42], mid: [0.24, 0.38, 0.58], horizon: [0.76, 0.62, 0.42], sunHorizon: [1.15, 0.74, 0.34],
    sky: [0.46, 0.55, 0.74], bounce: [0.48, 0.34, 0.16], fill: 1.05, haze: 0.00075, tint: [1.06, 1.0, 0.90], shade: [0.98, 0.98, 1.02], saturation: 1.12,
    ground: { a: [0.22, 0.21, 0.05], b: [0.40, 0.31, 0.09], verge: [0.36, 0.27, 0.13] }, grass: { root: [0.10, 0.10, 0.02], tip: [0.58, 0.46, 0.13], tall: 0.75, flowers: 0.6 }, shafts: 0.8,
  }),
  redgate: look('redgate', {
    sun: [1, 0.92, 0.78], power: 4.6, zenith: [0.03, 0.15, 0.50], mid: [0.13, 0.36, 0.76], horizon: [0.66, 0.66, 0.68], sunHorizon: [0.86, 0.76, 0.62],
    bounce: [0.70, 0.34, 0.17], fill: 1.15, haze: 0.0004, dust: 1, wind: 0.35, tint: [1.04, 1.0, 0.95], saturation: 1.12,
    ground: { a: [0.52, 0.23, 0.10], b: [0.62, 0.34, 0.17], verge: [0.56, 0.28, 0.14], rock: [0.62, 0.20, 0.075], rock2: [0.34, 0.095, 0.045], sand: [0.60, 0.29, 0.13], strata: 1 },
    grass: { root: [0.16, 0.12, 0.04], tip: [0.52, 0.42, 0.18], tall: 0.4, flowers: 0.08 }, road: [0.105, 0.092, 0.086], shafts: 0.3,
  }),
  elder: look('elder', {
    sun: [1, 0.90, 0.66], power: 4.4, zenith: [0.08, 0.22, 0.42], mid: [0.22, 0.42, 0.58], horizon: [0.56, 0.68, 0.62], sunHorizon: [0.92, 0.88, 0.62],
    sky: [0.40, 0.56, 0.52], bounce: [0.20, 0.22, 0.09], fill: 1.2, haze: 0.0018, mist: 0.004, mistTop: 34, wind: 0.25, tint: [1.0, 1.02, 0.94], shade: [0.94, 1.02, 1.0], saturation: 1.1,
    ground: { a: [0.075, 0.095, 0.025], b: [0.16, 0.095, 0.045], verge: [0.17, 0.12, 0.06], rock: [0.20, 0.20, 0.17], rock2: [0.09, 0.10, 0.07] },
    grass: { root: [0.02, 0.05, 0.01], tip: [0.16, 0.30, 0.06], tall: 0.55, flowers: 0.12 }, road: [0.075, 0.078, 0.078], shafts: 1.5, bloom: 0.34, wet: 0.12,
  }),
  marsh: look('marsh', {
    sun: [1, 0.60, 0.36], power: 3.0, zenith: [0.10, 0.17, 0.36], mid: [0.32, 0.30, 0.44], horizon: [0.78, 0.44, 0.40], sunHorizon: [1.35, 0.66, 0.34],
    sky: [0.46, 0.46, 0.62], bounce: [0.30, 0.26, 0.24], fill: 1.05, haze: 0.00062, mist: 0.0034, mistTop: 3.2, wind: 0.12, glow: 0.8, tint: [1.05, 0.99, 0.95], shade: [0.97, 0.99, 1.05], saturation: 1.14, contrast: 1.08,
    ground: { a: [0.09, 0.12, 0.04], b: [0.17, 0.16, 0.06], verge: [0.24, 0.19, 0.12], sand: [0.12, 0.11, 0.08] }, grass: { root: [0.06, 0.08, 0.02], tip: [0.46, 0.40, 0.14], tall: 0.95, flowers: 0.1 },
    water: [0.020, 0.036, 0.040], shallow: [0.07, 0.10, 0.075], waves: 0.03, foam: 0, wet: 0.2, shafts: 0.9, bloom: 0.34,
  }),
  thunder: look('thunder', {
    sun: [0.80, 0.86, 1], power: 1.25, zenith: [0.055, 0.075, 0.105], mid: [0.10, 0.13, 0.17], horizon: [0.26, 0.31, 0.35], sunHorizon: [0.44, 0.47, 0.46],
    sky: [0.40, 0.50, 0.62], bounce: [0.12, 0.14, 0.13], fill: 1.0, glow: 0.2, haze: 0.0013, mist: 0.0014, mistTop: 60, wind: 1.6, cloudSun: 0.42, cloudSky: 0.36, wet: 1, rain: 1, tint: [0.97, 1.0, 1.03], shade: [0.94, 1.0, 1.06], saturation: 0.98, contrast: 1.1, exposure: 1.25,
    ground: { a: [0.085, 0.13, 0.04], b: [0.17, 0.16, 0.07], verge: [0.15, 0.13, 0.09], rock: [0.17, 0.18, 0.19], rock2: [0.075, 0.08, 0.088], sand: [0.26, 0.23, 0.18] }, grass: { root: [0.03, 0.06, 0.015], tip: [0.22, 0.31, 0.09], tall: 0.7, flowers: 0.12 },
    water: [0.012, 0.045, 0.055], shallow: [0.08, 0.20, 0.20], waves: 1.6, foam: 1.7, road: [0.055, 0.058, 0.064], shafts: 0.2, bloom: 0.34, lamps: 0.45,
  }),
  whitecrown: look('whitecrown', {
    sun: [1, 0.60, 0.42], power: 3.5, zenith: [0.055, 0.12, 0.36], mid: [0.24, 0.31, 0.56], horizon: [0.76, 0.56, 0.60], sunHorizon: [1.1, 0.66, 0.48],
    sky: [0.44, 0.54, 0.86], bounce: [0.42, 0.42, 0.56], fill: 1.12, haze: 0.0007, wind: 0.4, snow: 1, tint: [1.02, 0.99, 1.0], shade: [0.93, 0.98, 1.09], saturation: 1.05,
    ground: { a: [0.78, 0.82, 0.90], b: [0.86, 0.88, 0.94], verge: [0.60, 0.63, 0.70], rock: [0.24, 0.22, 0.23], rock2: [0.12, 0.115, 0.13], sand: [0.8, 0.8, 0.8], snow: 1, strata: 0.2 },
    road: [0.095, 0.10, 0.115], wet: 0.45, shafts: 0.6, bloom: 0.32, lamps: 0.3,
  }),
  tramonto: look('tramonto', {
    sun: [1, 0.47, 0.17], power: 4.2, zenith: [0.075, 0.075, 0.26], mid: [0.40, 0.18, 0.34], horizon: [1.05, 0.42, 0.22], sunHorizon: [1.9, 0.68, 0.17],
    sky: [0.50, 0.38, 0.62], bounce: [0.44, 0.22, 0.17], fill: 1.0, glow: 1.9, haze: 0.0007, cloudSun: 1.5, cloudSky: 0.42, tint: [1.07, 0.98, 0.93], shade: [1.0, 0.95, 1.08], saturation: 1.14, wind: 0.4,
    water: [0.035, 0.045, 0.10], shallow: [0.18, 0.20, 0.25], waves: 0.45, grass: { root: [0.07, 0.06, 0.02], tip: [0.46, 0.30, 0.10], tall: 0.6, flowers: 0.3 },
    ground: { a: [0.17, 0.14, 0.05], b: [0.30, 0.20, 0.08] }, shafts: 1.1, bloom: 0.42, lamps: 0.7, wet: 0.1,
  }),
  neon: look('neon', {
    sun: [0.55, 0.68, 1], power: 0.5, zenith: [0.006, 0.009, 0.026], mid: [0.018, 0.018, 0.05], horizon: [0.105, 0.055, 0.13], sunHorizon: [0.13, 0.07, 0.15],
    sky: [0.16, 0.18, 0.36], bounce: [0.16, 0.08, 0.15], fill: 0.62, glow: 0.12, haze: 0.0010, mist: 0.0011, mistTop: 70, cloudSun: 0.035, cloudSky: 0.075, wet: 1, rain: 0.45, wind: 0.5, lamps: 1, stars: 0.15, tint: [1.0, 0.99, 1.02], shade: [0.98, 0.98, 1.08], saturation: 1.14, contrast: 1.06, exposure: 1.3,
    ground: { a: [0.05, 0.05, 0.055], b: [0.07, 0.07, 0.075], verge: [0.07, 0.07, 0.075], rock: [0.075, 0.075, 0.082], rock2: [0.05, 0.05, 0.056] },
    water: [0.004, 0.008, 0.018], shallow: [0.01, 0.02, 0.03], waves: 0.3, foam: 0, road: [0.042, 0.043, 0.05], bloom: 0.6, shafts: 0,
  }),
  aurora: look('aurora', {
    dir: AURORA_SUN, sun: [0.55, 0.75, 1], power: 0.75, zenith: [0.006, 0.014, 0.036], mid: [0.010, 0.030, 0.058], horizon: [0.030, 0.085, 0.105], sunHorizon: [0.05, 0.11, 0.13],
    sky: [0.14, 0.32, 0.36], bounce: [0.07, 0.15, 0.17], fill: 0.72, glow: 0.12, haze: 0.00045, stars: 1, aurora: 1, wind: 0.15, lamps: 0.6, tint: [0.98, 1.01, 1.02], shade: [0.94, 1.0, 1.08], saturation: 1.12, contrast: 1.05, exposure: 1.35,
    ground: { a: [0.42, 0.46, 0.50], b: [0.52, 0.55, 0.58], verge: [0.24, 0.26, 0.29], rock: [0.10, 0.11, 0.13], rock2: [0.05, 0.055, 0.07], sand: [0.52, 0.55, 0.58] }, grass: { root: [0.05, 0.05, 0.03], tip: [0.24, 0.22, 0.13], tall: 0.5, flowers: 0 },
    water: [0.006, 0.014, 0.02], shallow: [0.10, 0.13, 0.15], waves: 0.02, foam: 0, wet: 0.35, bloom: 0.5, shafts: 0, road: [0.06, 0.062, 0.07],
  }),
};
