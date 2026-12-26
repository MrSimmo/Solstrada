// The ten stages: where they sit on the route map, their roads, and what lives beside them.
// Shared with the world worker, so no three here. Looks (light, colour, weather) are in world/looks.js.
// Road segments: [length, turn in degrees, rise in metres].

export const STAGES = {
  cala: {
    name: 'Cala Sole', row: 0, col: 0, first: true, land: 'coast', y0: 12, seed: 11, traffic: 0.8,
    about: 'Sea on the right, sun overhead.',
    road: [[240, 0, 0], [300, 25, 5], [160, 0, -5], [360, -45, 2], [120, 0, 8], [130, 0, -8], [320, 38, 0], [200, 0, 3], [300, -40, 6], [110, 0, 7], [120, 0, -8], [380, 50, -4], [180, 0, 0], [320, -44, 4], [240, 20, 0], [160, 0, -4], [300, -4, 0]],
  },
  vigna: {
    name: 'Vigna d\u2019Oro', viaduct: 2330, row: 1, col: 0, land: 'hills', y0: 30, seed: 23, traffic: 0.9,
    about: 'Vineyards and blind crests.',
    road: [[180, 0, 0], [260, -30, 8], [110, 0, 8], [120, 0, -10], [280, 36, 6], [100, 0, 9], [110, 0, -9], [100, 0, 8], [120, 0, -8], [340, -48, 0], [160, 0, 6], [300, 52, -8], [110, 0, 9], [110, 0, -9], [260, -34, 4], [90, 0, 7], [100, 0, -8], [280, 40, 0], [200, 0, 6], [320, -36, -6], [120, 0, 8], [130, 0, -8], [260, 20, 0]],
  },
  redgate: {
    name: 'Red Gate Canyon', arch: 1780, row: 1, col: 1, land: 'canyon', y0: 24, seed: 37, traffic: 0.8,
    about: 'Long straights, sudden corners.',
    road: [[360, 0, 0], [240, 48, 0], [200, 0, 6], [260, -58, 4], [300, 0, -6], [240, 50, 6], [180, 0, 8], [160, 0, -10], [280, -62, 0], [420, 0, 4], [220, 44, -6], [140, 0, 8], [150, 0, -8], [260, -50, 0], [240, 0, 0], [240, 44, 4], [200, -16, 0]],
  },
  elder: {
    name: 'Elder Wood', row: 2, col: 0, land: 'forest', y0: 26, seed: 41, traffic: 0.9,
    about: 'Never straight for long.',
    road: [[160, 0, 0], [220, 40, 4], [200, -54, -4], [140, 0, 8], [120, 0, -8], [240, 58, 2], [200, -40, 4], [180, 46, -6], [160, 0, 0], [240, -62, 4], [120, 0, 9], [120, 0, -9], [220, 50, 0], [180, -44, 4], [200, 40, -4], [240, -52, 0], [200, 0, 4], [260, 46, 0], [220, -28, -4], [200, 0, 0]],
  },
  marsh: {
    name: 'Mirror Marsh', row: 2, col: 1, land: 'marsh', y0: 1.6, seed: 53, traffic: 0.8, tight: true,
    about: 'A causeway over still water.',
    road: [[300, 0, 0], [380, 36, 0], [60, 0, 4], [60, 0, -4], [360, -50, 0], [240, 0, 0], [400, 56, 0], [70, 0, 4.5], [70, 0, -4.5], [340, -60, 0], [200, 0, 0], [60, 0, 4], [60, 0, -4], [380, 54, 0], [420, -36, 0], [400, 0, 0]],
  },
  thunder: {
    name: 'Thunder Head', lighthouse: 1560, row: 2, col: 2, land: 'moor', y0: 24, seed: 61, traffic: 0.8,
    about: 'Wet tarmac above a wild sea.',
    road: [[200, 0, 0], [260, -44, 6], [200, 38, -6], [110, 0, 10], [120, 0, -10], [280, 52, 4], [240, -60, -4], [180, 0, 8], [160, 0, -8], [260, 48, 0], [220, -52, 6], [110, 0, 9], [110, 0, -9], [300, 58, 0], [240, -40, -4], [260, 0, 6], [240, -38, -4], [260, 38, 0], [220, 0, 2]],
  },
  whitecrown: {
    name: 'Whitecrown Pass', bridge: [2960, 3190], row: 3, col: 0, goal: true, land: 'alpine', y0: 40, seed: 71, traffic: 0.7,
    about: 'Up through the snow and down again.', card: 'Greetings from Whitecrown Pass',
    road: [[200, 0, 6], [220, 50, 10], [260, -64, 12], [240, 60, 10], [180, -40, 8], [220, 0, 10], [260, -58, 8], [280, 62, 6], [120, 0, 8], [130, 0, -10], [240, -48, -6], [260, 56, -12], [220, -50, -10], [200, 0, -10], [260, 48, -8], [260, -44, -6], [240, 28, 0], [200, 0, 0]],
  },
  tramonto: {
    name: 'Tramonto Bay', bridge: [3560, 3980], row: 3, col: 1, goal: true, land: 'bay', y0: 11, seed: 83, traffic: 0.9,
    about: 'Straight into the sunset.', card: 'Greetings from Tramonto Bay',
    road: [[260, 0, 0], [360, -38, 4], [320, 44, -4], [120, 0, 8], [130, 0, -8], [380, -52, 0], [240, 0, 4], [340, 60, -4], [300, -46, 2], [120, 0, 8], [130, 0, -8], [400, 56, 0], [360, -50, 0], [260, 26, 0], [260, 0, 0]],
  },
  neon: {
    name: 'Neon Harbour', row: 3, col: 2, goal: true, land: 'city', y0: 4, seed: 97, traffic: 1.1, tight: true,
    about: 'Midnight traffic in the rain.', card: 'Greetings from Neon Harbour',
    road: [[320, 0, 0], [200, 56, 0], [260, 0, 0], [220, -64, 0], [140, 0, 9], [240, 0, 0], [140, 0, -9], [220, 60, 0], [280, 0, 0], [200, -56, 0], [180, 0, 0], [200, 54, 0], [130, 0, 9], [200, -50, 0], [130, 0, -9], [260, 0, 0], [220, -48, 0], [220, 48, 0], [280, 0, 0]],
  },
  aurora: {
    name: 'Aurora Flats', row: 3, col: 3, goal: true, land: 'salt', y0: 1.2, seed: 101, traffic: 0.6,
    about: 'Flat out under the northern lights.', card: 'Greetings from Aurora Flats',
    road: [[420, 0, 0], [480, 40, 0], [300, 0, 0], [440, -60, 0], [80, 0, 4], [80, 0, -4], [360, 56, 0], [400, -58, 0], [300, 0, 0], [380, 60, 0], [80, 0, 4], [80, 0, -4], [420, -38, 0], [300, 0, 0]],
  },
};
for (const id in STAGES) STAGES[id].id = id;

export const ORDER = Object.keys(STAGES);
export const START = 'cala';
export const at = (row, col) => ORDER.find((id) => STAGES[id].row === row && STAGES[id].col === col);
// Variants: `endless` gives every stage a fork and an entry tunnel (Open Road); `race` ends the
// stage at a finish line even where the tour would go on.
export const variant = (id, { endless = false, race = false } = {}) => { const s = STAGES[id]; return endless ? { ...s, goal: false, first: false, endless } : race ? { ...s, race } : s; };
// Fork choices: left keeps the column, right moves one across. Open Road starts again from the top.
export const nextStage = (id, side) => { const s = STAGES[id]; return s.goal ? (side < 0 ? START : 'redgate') : at(s.row + 1, s.col + (side > 0 ? 1 : 0)); };
