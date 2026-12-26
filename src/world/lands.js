// Shape of the ground and what grows on it, per land. Pure functions, run in the world worker.
// A land gets a point described by `c` and returns its height. It may also set c.rock, c.sand and
// c.grass (0..1), which steer the ground shader and the grass.
//   c: x, z world · s, d road position · side −1 left, 1 right · e metres beyond the road edge · ry road height
import { cells, clamp, fbm, lerp, noise2, ridge, smooth } from '../core/math.js';

// Ground columns are wide far from the road; noise finer than they can carry would turn into
// ripples. Returns how many octaves of a pattern `size` metres across survive at distance e.
const oct = (size, e, most) => clamp(Math.log2(size / (2.6 * (0.95 + 0.088 * e))) + 1, 1, most);

// Rock terraces: flat treads and steep risers.
const terrace = (t, n, sharp = 0.75) => { const f = t * n, i = Math.floor(f); return (i + smooth(sharp, 1, f - i)) / n; };

function seaSide(c, o) {
  const { s, e, x, z, ry } = c, sd = o.seed;
  const cape = smooth(o.capes ?? 0.0, 0.75, noise2(s / 430, 3.3, sd));
  const shore = o.near + cape * o.cape + noise2(s / 55, 9.1, sd) * o.near * 0.35;
  const knoll = cape * o.knoll * smooth(8, 60, e) * (0.6 + 0.4 * noise2(x / 40, z / 40, sd + 4));
  const top = ry - 0.4 + knoll + noise2(x / 18, z / 18, sd + 5) * 0.7 * smooth(2, 12, e);
  const t = smooth(shore * o.edge, shore, e);
  const rough = fbm(x / 13, z / 13, oct(13, e, 3), sd + 6);
  const h = lerp(top, -9, t) + rough * o.rough * smooth(0.03, 0.4, t) * (1 - smooth(0.92, 1, t));
  c.rock = o.rocky * smooth(0.06, 0.3, t);
  c.sand = o.sandy * smooth(4.2, 1.6, h) * smooth(0.05, 0.3, t);
  c.grass = (1 - smooth(0, 0.12, t)) * o.grass;
  return h;
}

export const LANDS = {
  coast(c, sd) {
    if (c.side > 0) return seaSide(c, { seed: sd, near: 21, cape: 120, capes: 0.30, knoll: 9, edge: 0.34, rough: 5, rocky: 1, sandy: 1, grass: 0.85 });
    const { e, x, z, ry, s } = c;
    // A limestone cutting on the inland side where the hill comes close.
    const cut = smooth(-0.15, 0.35, noise2(s / 190, 1.7, sd + 2));
    const wall = cut * (5 + 6 * noise2(s / 40, 4.4, sd)) * smooth(5, 9 + 2 * noise2(s / 14, 2, sd), e);
    const hills = smooth(14, 300, e) * (34 + 95 * ridge(x / 520, z / 520, oct(520, e, 4), sd)) + smooth(6, 60, e) * 7 * (1 + noise2(x / 70, z / 70, sd));
    c.rock = Math.max(cut * smooth(4, 6, e) * smooth(16, 9, e), smooth(0.45, 0.8, ridge(x / 90, z / 90, oct(90, e, 3), sd + 8)) * 0.6 * smooth(30, 90, e));
    c.grass = 1 - c.rock;
    return ry + wall + hills + fbm(x / 22, z / 22, oct(22, e, 3), sd + 3) * 1.6 * smooth(4, 30, e);
  },
  bay(c, sd) {
    if (c.side < 0) return seaSide(c, { seed: sd, near: 24, cape: 60, capes: 0.25, knoll: 3, edge: 0.16, rough: 1.2, rocky: 0.25, sandy: 1, grass: 0.8 });
    const { e, x, z, ry } = c;
    c.rock = smooth(0.5, 0.85, ridge(x / 80, z / 80, oct(80, e, 3), sd + 8)) * 0.5 * smooth(30, 90, e);
    c.grass = 1 - c.rock;
    return ry + smooth(10, 240, e) * (18 + 70 * ridge(x / 600, z / 600, oct(600, e, 4), sd)) + fbm(x / 60, z / 60, oct(60, e, 3), sd + 1) * 5 * smooth(6, 60, e);
  },
  moor(c, sd) {
    if (c.side > 0) { const h = seaSide(c, { seed: sd, near: 22, cape: 90, capes: 0.2, knoll: 9, edge: 0.5, rough: 9, rocky: 1, sandy: 0.15, grass: 1 }); return h; }
    const { e, x, z, ry } = c;
    const crag = smooth(0.5, 0.75, ridge(x / 130, z / 130, oct(130, e, 4), sd + 8)) * smooth(14, 60, e);
    c.rock = crag; c.grass = 1 - crag;
    return ry + smooth(8, 260, e) * (12 + 85 * ridge(x / 640, z / 640, oct(640, e, 4), sd)) + crag * 9 + fbm(x / 34, z / 34, oct(34, e, 3), sd + 1) * 3 * smooth(4, 40, e);
  },
  hills(c, sd) {
    const { e, x, z, ry } = c;
    const roll = fbm(x / 330, z / 330, oct(330, e, 3), sd) * 46 + 5 + smooth(180, 700, e) * 55 * ridge(x / 700, z / 700, oct(700, e, 3), sd + 3);
    c.rock = 0; c.grass = 1;
    return ry + roll * smooth(8, 210, e) + fbm(x / 80, z / 80, oct(80, e, 2), sd + 1) * 4 * smooth(4, 50, e) - 0.5 * smooth(1, 6, e);
  },
  canyon(c, sd) {
    const { e, x, z, ry, s, side } = c;
    const open = side > 0 ? smooth(0.08, 0.34, noise2(s / 620, 7.7, sd)) : 0;
    const near = 16 + 60 * smooth(-0.25, 0.6, noise2(s / 240 + side * 31, 2.2, sd)) + fbm(x / 26, z / 26, oct(26, e, 3), sd + 2) * 9;
    const tall = 48 + 62 * smooth(-0.5, 0.6, noise2(s / 330 + side * 9, 5.1, sd + 1));
    const t = clamp((e - near) / 95);
    const walls = terrace(t, 3) * tall;
    // Free-standing buttes further out.
    const q = cells(x / 330, z / 330, sd + 5), butte = q.id > 0.45 ? terrace(smooth(0.42, 0.16, q.d1 + fbm(x / 60, z / 60, oct(60, e, 2), sd) * 0.05), 3) * (70 + 90 * q.id) : 0;
    const floor = fbm(x / 40, z / 40, oct(40, e, 3), sd + 3) * 2.2 * smooth(3, 30, e);
    const drop = -78 * smooth(16, 62, e + fbm(x / 20, z / 20, oct(20, e, 3), sd) * 9);
    const closed = ry + floor + walls + butte * smooth(near + 60, near + 160, e);
    const opened = ry + floor + drop + butte * 1.6 * smooth(170, 300, e);
    c.rock = lerp(smooth(0.0, 0.06, t), smooth(14, 24, e), open);
    c.sand = 1 - c.rock; c.grass = 0.5 * (1 - c.rock) * smooth(-0.1, 0.4, noise2(x / 30, z / 30, sd));
    return lerp(closed, opened, open);
  },
  forest(c, sd) {
    const { e, x, z, ry } = c;
    c.rock = smooth(0.62, 0.85, ridge(x / 60, z / 60, oct(60, e, 3), sd + 8)) * smooth(6, 20, e) * 0.8; c.grass = 1 - c.rock;
    return ry + fbm(x / 46, z / 46, oct(46, e, 3), sd) * 6 * smooth(3, 40, e) + smooth(5, 90, e) * 9 * (0.6 + noise2(x / 160, z / 160, sd + 2)) + smooth(90, 420, e) * 70 * ridge(x / 480, z / 480, oct(480, e, 3), sd + 1) + c.rock * 2.5;
  },
  marsh(c, sd) {
    const { e, x, z, ry } = c;
    const isle = smooth(0.12, 0.42, fbm(x / 95, z / 95, oct(95, e, 3), sd)) * smooth(12, 34, e);
    const far = smooth(420, 760, e);
    const h = lerp(ry - 0.3, -1.7, smooth(0.6, 5.5, e));
    c.rock = 0; c.sand = smooth(0.9, 0.2, isle) * 0.6; c.grass = Math.max(smooth(0.35, 0.7, isle), smooth(3.4, 1.4, e));
    return Math.max(h, lerp(h, 0.75 + noise2(x / 14, z / 14, sd) * 0.3, isle)) + far * (3 + 26 * ridge(x / 500, z / 500, oct(500, e, 3), sd + 1));
  },
  alpine(c, sd) {
    const { e, x, z, ry, s, side } = c;
    // The mountain is on one side and the valley on the other; which is which changes along the pass.
    const up = smooth(-0.42, 0.42, noise2(s / 900, 8.8, sd) * -side + 0.02);
    const crag = ridge(x / 210, z / 210, oct(210, e, 5), sd);
    const peak = ry + smooth(5, 26, e) * (5 + 9 * crag) + smooth(18, 360, e) * (56 + 140 * crag) + smooth(260, 640, e) * 150 * ridge(x / 700, z / 700, oct(700, e, 4), sd + 3);
    const vale = ry - smooth(6, 170, e) * (78 + 30 * noise2(x / 160, z / 160, sd)) + smooth(330, 720, e) * (120 + 210 * ridge(x / 560, z / 560, oct(560, e, 5), sd + 4)) + crag * 10 * smooth(10, 60, e);
    c.rock = smooth(0.42, 0.74, crag) * smooth(6, 22, e); c.grass = 0;
    return lerp(vale, peak, up);
  },
  city(c, sd) {
    const { e, side, base, ry } = c;
    c.rock = 1; c.grass = 0; c.sand = 0;
    // Ramps stand on an embankment wall; the city stays at street level.
    const street = lerp(ry - 0.12, base - 0.15, smooth(2.2, 3.4, e));
    if (side > 0) return lerp(street, -5, smooth(40, 41.5, e));
    return street;
  },
  salt(c, sd) {
    const { e, x, z, ry } = c;
    const isle = smooth(0.32, 0.5, fbm(x / 140, z / 140, oct(140, e, 3), sd)) * smooth(50, 90, e);
    c.rock = smooth(0.1, 0.5, isle); c.sand = 1 - c.rock; c.grass = 0;
    return lerp(ry - 0.25, -0.35 + noise2(x / 24, z / 24, sd) * 0.14, smooth(0.8, 5, e)) + isle * (4 + 16 * ridge(x / 60, z / 60, oct(60, e, 4), sd)) + smooth(480, 800, e) * 130 * ridge(x / 420, z / 420, oct(420, e, 4), sd + 2);
  },
};

// Ground that tunnels run through, whatever the land.
export const inland = (c, sd) => c.ry + smooth(3, 60, c.e) * 16 + smooth(40, 320, c.e) * (30 + 70 * ridge(c.x / 420, c.z / 420, oct(420, c.e, 4), sd + 40)) + fbm(c.x / 30, c.z / 30, oct(30, c.e, 3), sd + 41) * 3 * smooth(3, 24, c.e);

// Where a barrier stands and what kind. Placed wherever the ground falls away.
export const BARRIER = { coast: 2, bay: 2, moor: 1, hills: 3, canyon: 1, forest: 1, marsh: 5, alpine: 1, city: 4, salt: 0 };

// Props. kind 'spread' scatters by density per 100 m of road; kind 'row' repeats at a fixed step.
//   e: distance beyond the road edge · side: −1, 1 or 0 for both · near: >1 crowds them to the road
//   solid: collision radius · mask: [noise scale, threshold] · h: allowed height range · rock: max rockiness
export const SCATTER = {
  coast: [
    { sp: 'palm', kind: 'row', step: 27, e: 3.6, side: 1, jitter: 1.2, scale: [0.9, 1.25], solid: 0.45, mask: [260, -0.12] },
    { sp: 'palm', kind: 'row', step: 34, e: 4.2, side: -1, jitter: 1.4, scale: [0.85, 1.2], solid: 0.45, mask: [230, 0.08] },
    { sp: 'palm', kind: 'spread', per100: 7, e: [6, 90], near: 1.6, side: 0, scale: [0.7, 1.3], solid: 0.45, mask: [90, 0.0], h: [1.5, 90], rock: 0.4 },
    { sp: 'pine', kind: 'spread', per100: 16, e: [18, 260], near: 1.3, side: -1, scale: [0.8, 1.35], mask: [120, -0.1], rock: 0.5 },
    { sp: 'cypress', kind: 'spread', per100: 9, e: [12, 200], near: 1.2, side: -1, scale: [0.7, 1.2], mask: [70, 0.15], rock: 0.5 },
    { sp: 'olive', kind: 'spread', per100: 14, e: [7, 150], near: 1.4, side: 0, scale: [0.7, 1.2], h: [2.5, 140], mask: [60, -0.05], rock: 0.5 },
    { sp: 'bush', kind: 'spread', per100: 60, e: [2.4, 110], near: 1.8, side: 0, scale: [0.6, 1.5], h: [2, 120], mask: [34, -0.2] },
    { sp: 'oleander', kind: 'spread', per100: 16, e: [2.2, 14], near: 1.2, side: 0, scale: [0.8, 1.4], h: [2, 120], mask: [80, 0.05], rock: 0.6 },
    { sp: 'agave', kind: 'spread', per100: 10, e: [2, 24], near: 1.4, side: 0, scale: [0.7, 1.4], h: [1.5, 120], mask: [40, 0] },
    { sp: 'rock', kind: 'spread', per100: 24, e: [9, 120], near: 1.4, side: 0, scale: [0.6, 3.2], mask: [50, 0.05], solid: 1.0 },
    { sp: 'villa', kind: 'village', groups: 4, per: 26, e: [34, 170], side: -1, scale: [0.9, 1.25], spread: 85 },
    { sp: 'villa', kind: 'village', groups: 3, per: 20, e: [44, 120], side: 1, scale: [0.9, 1.2], spread: 60, h: [4, 80] },
    { sp: 'yacht', kind: 'water', per100: 1.7, e: [150, 640], side: 1, scale: [0.8, 1.7] },
    { sp: 'marker', kind: 'row', step: 200, e: 1.5, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  bay: [
    { sp: 'palm', kind: 'row', step: 23, e: 3.8, side: -1, jitter: 1, scale: [1, 1.35], solid: 0.45, mask: [300, -0.25] },
    { sp: 'palm', kind: 'spread', per100: 11, e: [8, 60], near: 1.2, side: -1, scale: [0.7, 1.4], h: [1.2, 60], solid: 0.45, mask: [70, 0] },
    { sp: 'pine', kind: 'spread', per100: 24, e: [9, 260], near: 1.5, side: 1, scale: [0.9, 1.5], mask: [120, -0.15], solid: 0.6 },
    { sp: 'cypress', kind: 'spread', per100: 6, e: [12, 200], near: 1.2, side: 1, scale: [0.8, 1.3], mask: [70, 0.1] },
    { sp: 'bush', kind: 'spread', per100: 60, e: [2.4, 110], near: 1.8, side: 0, scale: [0.6, 1.5], h: [2, 120], mask: [34, -0.2] },
    { sp: 'oleander', kind: 'spread', per100: 18, e: [2.2, 14], near: 1.2, side: 1, scale: [0.8, 1.4], mask: [80, -0.05] },
    { sp: 'agave', kind: 'spread', per100: 12, e: [2, 24], near: 1.4, side: 0, scale: [0.7, 1.4], h: [1.5, 120], mask: [40, 0] },
    { sp: 'rock', kind: 'spread', per100: 9, e: [14, 90], near: 1.2, side: 0, scale: [0.6, 2.4], mask: [50, 0.1], solid: 1.0 },
    { sp: 'villa', kind: 'village', groups: 5, per: 18, e: [28, 170], side: 1, scale: [0.9, 1.25], spread: 80 },
    { sp: 'yacht', kind: 'water', per100: 2.6, e: [120, 620], side: -1, scale: [0.8, 1.7] },
    { sp: 'lamp', kind: 'row', step: 46, e: 1.9, side: 1, scale: [1, 1], solid: 0.25 },
    { sp: 'marker', kind: 'row', step: 200, e: 1.5, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  hills: [
    { sp: 'cypress', kind: 'row', step: 13, e: 4.4, side: 0, jitter: 0.5, scale: [0.85, 1.2], solid: 0.6, mask: [340, 0.1] },
    { sp: 'cypress', kind: 'spread', per100: 12, e: [20, 330], near: 1.2, side: 0, scale: [0.7, 1.4], mask: [80, 0.2] },
    { sp: 'oak', kind: 'spread', per100: 11, e: [8, 300], near: 1.5, side: 0, scale: [0.7, 1.35], mask: [130, 0.05], solid: 0.7 },
    { sp: 'olive', kind: 'spread', per100: 20, e: [6, 170], near: 1.4, side: 0, scale: [0.7, 1.2], mask: [110, 0.1], solid: 0.5 },
    { sp: 'vine', kind: 'vines' },
    { sp: 'sunflower', kind: 'flowers' },
    { sp: 'bush', kind: 'spread', per100: 26, e: [2.6, 120], near: 1.8, side: 0, scale: [0.6, 1.3], mask: [34, 0] },
    { sp: 'farm', kind: 'village', groups: 9, per: 2, e: [40, 230], side: 0, scale: [1, 1.3], spread: 26 },
    { sp: 'bale', kind: 'spread', per100: 5, e: [12, 140], near: 1.2, side: 0, scale: [0.9, 1.1], mask: [130, 0.05], solid: 0.9 },
    { sp: 'pole', kind: 'row', step: 48, e: 9, side: 1, scale: [1, 1], solid: 0.3 },
    { sp: 'marker', kind: 'row', step: 200, e: 1.5, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  canyon: [
    { sp: 'saguaro', kind: 'spread', per100: 11, e: [6, 90], near: 1.4, side: 0, scale: [0.7, 1.4], rock: 0.3, solid: 0.5, mask: [70, -0.1] },
    { sp: 'scrub', kind: 'spread', per100: 80, e: [2.2, 80], near: 1.6, side: 0, scale: [0.5, 1.3], rock: 0.35, mask: [30, -0.25] },
    { sp: 'agave', kind: 'spread', per100: 12, e: [2.5, 40], near: 1.4, side: 0, scale: [0.7, 1.5], rock: 0.3 },
    { sp: 'redrock', kind: 'spread', per100: 34, e: [6, 110], near: 1.4, side: 0, scale: [0.5, 3.6], solid: 1.0, mask: [40, -0.05] },
    { sp: 'boulder', kind: 'spread', per100: 5, e: [11, 80], near: 1.1, side: 0, scale: [0.8, 1.7], rock: 0.6, solid: 3.2, mask: [60, 0] },
    { sp: 'deadtree', kind: 'spread', per100: 2.4, e: [6, 70], near: 1.4, side: 0, scale: [0.7, 1.2], rock: 0.3, solid: 0.4 },
    { sp: 'pole', kind: 'row', step: 52, e: 8, side: -1, scale: [1, 1], solid: 0.3 },
    { sp: 'marker', kind: 'row', step: 200, e: 1.5, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  forest: [
    { sp: 'redwood', kind: 'spread', per100: 30, e: [4.2, 150], near: 1.7, side: 0, scale: [0.75, 1.35], solid: 2.0, gap: 7 },
    { sp: 'spruce', kind: 'spread', per100: 62, e: [5, 190], near: 1.3, side: 0, scale: [0.7, 1.5], mask: [60, -0.2], solid: 0.5 },
    { sp: 'oak', kind: 'spread', per100: 14, e: [5, 60], near: 1.4, side: 0, scale: [0.6, 1.0], mask: [60, 0.05], solid: 0.6 },
    { sp: 'fern', kind: 'spread', per100: 150, e: [1.6, 50], near: 1.7, side: 0, scale: [0.6, 1.5] },
    { sp: 'bush', kind: 'spread', per100: 34, e: [2.4, 60], near: 1.6, side: 0, scale: [0.6, 1.4], mask: [30, 0] },
    { sp: 'rock', kind: 'spread', per100: 16, e: [4, 60], near: 1.4, side: 0, scale: [0.5, 2.6], solid: 1.0, mask: [40, 0] },
    { sp: 'log', kind: 'spread', per100: 5, e: [6, 50], near: 1.2, side: 0, scale: [0.8, 1.3], solid: 1.2 },
    { sp: 'marker', kind: 'row', step: 200, e: 1.5, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  marsh: [
    { sp: 'reed', kind: 'spread', per100: 420, e: [2.6, 46], near: 1.7, side: 0, scale: [0.7, 1.5], h: [-1.3, 1.4], mask: [26, -0.1] },
    { sp: 'mangrove', kind: 'spread', per100: 34, e: [6.5, 230], near: 1.3, side: 0, scale: [0.7, 1.4], h: [-1.9, 2], mask: [90, 0.0], solid: 0.7 },
    { sp: 'spruce', kind: 'spread', per100: 14, e: [60, 420], near: 1, side: 0, scale: [0.6, 1.1], h: [0.4, 40], mask: [80, 0] },
    { sp: 'deadtree', kind: 'spread', per100: 4, e: [7, 120], near: 1.3, side: 0, scale: [0.8, 1.5], h: [-1.9, 3], mask: [70, 0], solid: 0.4 },
    { sp: 'lily', kind: 'spread', per100: 110, e: [6, 70], near: 1.3, side: 0, scale: [0.6, 1.4], h: [-1.8, -0.5], mask: [36, 0.1], float: true },
    { sp: 'stilt', kind: 'village', groups: 8, per: 5, e: [20, 90], side: 0, scale: [0.9, 1.2], spread: 34, float: true },
    { sp: 'marker', kind: 'row', step: 200, e: 1.2, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  moor: [
    { sp: 'bush', kind: 'spread', per100: 60, e: [2.4, 150], near: 1.6, side: 0, scale: [0.6, 1.4], h: [6, 160], mask: [44, -0.05], rock: 0.5 },
    { sp: 'darkrock', kind: 'spread', per100: 34, e: [5, 150], near: 1.5, side: 0, scale: [0.6, 3.6], solid: 1.0, mask: [50, -0.05] },
    { sp: 'windpine', kind: 'spread', per100: 12, e: [7, 180], near: 1.4, side: 0, scale: [0.7, 1.3], h: [8, 160], mask: [90, 0.05], solid: 0.5, rock: 0.5 },
    { sp: 'turbine', kind: 'spread', per100: 0.75, e: [60, 300], near: 1, side: -1, scale: [0.9, 1.2], gap: 90 },
    { sp: 'cottage', kind: 'village', groups: 5, per: 3, e: [22, 120], side: -1, scale: [0.9, 1.1], spread: 32 },
    { sp: 'pole', kind: 'row', step: 50, e: 8, side: -1, scale: [1, 1], solid: 0.3 },
    { sp: 'marker', kind: 'row', step: 200, e: 1.5, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  alpine: [
    { sp: 'snowspruce', kind: 'spread', per100: 66, e: [6, 260], near: 1.5, side: 0, scale: [0.65, 1.5], mask: [90, -0.2], rock: 0.45, solid: 0.5 },
    { sp: 'snowrock', kind: 'spread', per100: 26, e: [5, 110], near: 1.4, side: 0, scale: [0.6, 3.2], solid: 1.0, mask: [50, -0.05] },
    { sp: 'chalet', kind: 'village', groups: 7, per: 4, e: [20, 110], side: 0, scale: [0.9, 1.2], spread: 40, rock: 0.5 },
    { sp: 'snowpole', kind: 'row', step: 24, e: 1.7, side: 0, scale: [1, 1] },
    { sp: 'marker', kind: 'row', step: 200, e: 1.6, side: 1, scale: [1, 1], solid: 0.3 },
  ],
  city: [
    { sp: 'block', kind: 'blocks' },
    { sp: 'lampneon', kind: 'row', step: 38, e: 1.9, side: 0, scale: [1, 1], solid: 0.3 },
    { sp: 'palm', kind: 'row', step: 19, e: 6.5, side: 1, jitter: 0.6, scale: [0.8, 1.05], solid: 0.45 },
    { sp: 'yacht', kind: 'water', per100: 2.6, e: [70, 380], side: 1, scale: [0.9, 2.0] },
  ],
  salt: [
    { sp: 'darkrock', kind: 'spread', per100: 14, e: [12, 300], near: 1.3, side: 0, scale: [0.5, 3.2], solid: 1.0, mask: [60, 0.1] },
    { sp: 'spire', kind: 'spread', per100: 3, e: [24, 320], near: 1.1, side: 0, scale: [0.6, 1.8], solid: 2, mask: [140, 0], gap: 16 },
    { sp: 'reed', kind: 'spread', per100: 40, e: [4, 60], near: 1.4, side: 0, scale: [0.5, 1.0], mask: [40, 0.2] },
    { sp: 'snowpole', kind: 'row', step: 30, e: 1.7, side: 0, scale: [1, 1] },
    { sp: 'marker', kind: 'row', step: 200, e: 1.6, side: 1, scale: [1, 1], solid: 0.3 },
  ],
};
