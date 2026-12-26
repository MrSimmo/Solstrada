// Numbers that decide winning and losing.
import { STAGES } from '../track/stages.js';

// Seconds the built-in driver needs in the Vela with an empty road: to the checkpoint, to the end.
// From tools/sim.mjs; tests check that they still hold.
export const PACE = {
  cala: [28.8, 61.0], vigna: [29.3, 62.8], redgate: [29.6, 63.7], elder: [28.7, 62.0], marsh: [27.0, 58.3], thunder: [28.8, 62.0],
  whitecrown: [30.0, 60.1], tramonto: [28.4, 56.7], neon: [30.8, 61.9], aurora: [29.3, 58.4],
};
export const LEVELS = {
  relaxed: { label: 'Relaxed', time: 1.62, traffic: 0.65, rivals: 0.84, assist: 0.48 },
  standard: { label: 'Standard', time: 1.27, traffic: 1, rivals: 0.88, assist: 0.38 },
  expert: { label: 'Expert', time: 1.10, traffic: 1.25, rivals: 0.935, assist: 0.34 },
};
export const budget = (id, level) => { const [a, b] = PACE[id], k = LEVELS[level].time; return [Math.round(a * k), Math.round((b - a) * k)]; };

export const POINTS = { metre: 1, near: 250, pass: 100, drift: 1, air: 400, draft: 60, second: 1000, goal: 20000 };
export const grade = (points, stages) => { const p = points / Math.max(1, stages); return p > 34000 ? 'S' : p > 26000 ? 'A' : p > 18000 ? 'B' : p > 10000 ? 'C' : 'D'; };

export const PAINTS = [
  { name: 'Rosso', c: [0.50, 0.020, 0.004] }, { name: 'Sole', c: [0.80, 0.42, 0.012] }, { name: 'Laguna', c: [0.0, 0.26, 0.30] }, { name: 'Notte', c: [0.012, 0.030, 0.16] },
  { name: 'Bianco', c: [0.74, 0.75, 0.74] }, { name: 'Nero', c: [0.010, 0.010, 0.012] }, { name: 'Verde', c: [0.006, 0.11, 0.045] }, { name: 'Viola', c: [0.17, 0.020, 0.26] },
];
export const stageCount = Object.keys(STAGES).length;
