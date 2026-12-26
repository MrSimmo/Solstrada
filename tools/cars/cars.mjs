// The vehicles, all original designs. x across, y up, l along with the nose at +l. Metres.
import { any, ball, bell, capsule, clamp, curve, cylL, cylX, lerp, mirror, rbox, rotated, smax, smin, ss, sub } from './sdf.mjs';

export const MAT = { paint: 0, black: 1, gloss: 2, chrome: 3, glass: 4, leather: 5, dark: 6, tail: 7, head: 8, amber: 9, skin: 10, hair: 11, shirt: 12, dress: 13, plate: 14, tyre: 15, white: 16, pipe: 17, paint2: 18, hair2: 19 };
const M = MAT;

// Body shell from a side profile, a plan and a waistline: three crowned surfaces rounded together.
function shell(p) {
  const top = curve(p.top), plan = curve(p.plan), { axF, axR, rF, rR } = p;
  return (x, y, l) => {
    const ax = Math.abs(x);
    let h = top(l) - p.crown * ax * ax;
    h += p.fenderF * bell(l, axF + 0.02, 0.58) * bell(ax, p.fx ?? 0.72, 0.19) + p.fenderR * bell(l, axR + 0.05, 0.72) * bell(ax, p.rx ?? 0.78, 0.24);
    if (p.extra) h += p.extra(ax, l);
    const dt = (y - h) * 0.95;
    const qF = Math.hypot(l - axF, y - rF), qR = Math.hypot(l - axR, y - rR);
    const w = plan(l) + p.flare * (bell(qF, rF + 0.075, 0.06) + bell(qR, rR + 0.075, 0.06)) * ss(0.08, 0.3, y) - (p.waist ?? 0) * bell(y, 0.42, 0.13) * ss(axR + 1.25, axR + 0.62, l) * ss(axR + 0.36, axR + 0.6, l) * 0;
    const yc = p.crease ?? 0.58, up = (ax - w) * 0.965 + (y - yc) * (p.tumble ?? 0.26), lo = (ax - w) * 0.99 + (yc - y) * (p.tuck ?? 0.10);
    const side = smax(up, lo, 0.05);
    const nose = p.nose(ax, y), tail = p.tail(ax, y);
    const fr = (l - nose) * 0.94, re = (tail - l) * 0.94;
    let d = smax(dt, side, p.kTop ?? 0.10);
    d = smax(d, fr, p.kNose ?? 0.09); d = smax(d, re, p.kTail ?? 0.05);
    return smax(d, (p.floor ?? 0.15) - y, 0.04);
  };
}
const arches = (p, r = 0.055) => mirror(any(cylX(p.rF, p.axF, p.rF + (p.archF ?? r), p.archIn ?? 0.645, 1.4, 0.012), cylX(p.rR, p.axR, p.rR + r, p.archIn ?? 0.62, 1.4, 0.012)));
const liners = (p, skin = null) => { const f = liners0(p); return skin ? (x, y, l) => Math.max(f(x, y, l), skin(x, y, l) + 0.012) : f; };
const liners0 = (p) => mirror(any((x, y, l) => Math.max(Math.abs(Math.hypot(y - p.rF, l - p.axF) - p.rF - 0.062) - 0.012, 0.50 - x, x - (p.lx ?? 0.86), 0.12 - y), (x, y, l) => Math.max(Math.abs(Math.hypot(y - p.rR, l - p.axR) - p.rR - 0.062) - 0.012, 0.50 - x, x - (p.lx ?? 0.88), 0.12 - y), rbox(0.51, 0.40, p.axF, 0.015, 0.26, 0.36, 0.01), rbox(0.51, 0.40, p.axR, 0.015, 0.26, 0.38, 0.01)));

function wheel(r, w, spokes = 5) {
  const R = r * 0.70, hw = w / 2;
  const tyre = (x, y, l) => { const q = Math.hypot(y, l), a = q - (r - 0.006 * Math.abs(x / hw) ** 3), groove = 0.006 * ss(0.5, 0.9, Math.cos(x / w * 38)) * ss(r - 0.03, r - 0.01, q); const side = Math.abs(x) - (hw - 0.012 * bell(q, r * 0.98, 0.03) - 0.010 * ss(r * 0.86, r * 0.70, q)); return Math.max(smax(a + groove, side, 0.045), R - 0.012 - q); };
  // Rim: barrel, lip and split spokes that dish inwards. The outer face is +x.
  const rim = (x, y, l) => { const q = Math.hypot(y, l), barrel = Math.max(Math.abs(q - R + 0.006) - 0.010, Math.abs(x) - hw + 0.004), lip = Math.max(Math.abs(q - R + 0.010) - 0.011, Math.abs(x - hw + 0.014) - 0.010); let a = Math.atan2(l, y), s = 2 * Math.PI / spokes; a = Math.abs(a - s * Math.round(a / s)); const u = q * Math.cos(a), v = q * Math.sin(a), fx = hw - 0.018 - 0.055 * ss(R, 0.03, q) ** 1.5; const gap = lerp(0.012, 0.030, clamp(q / R)), sp = Math.max(Math.abs(v - gap - 0.014) - lerp(0.017, 0.012, clamp(q / R)), Math.abs(x - fx + 0.016) - 0.016, q - R, -u); const hub = Math.max(q - 0.062, Math.abs(x - hw + 0.072) - 0.030), cap = Math.max(q - 0.030, Math.abs(x - hw + 0.050) - 0.022); return Math.min(smin(barrel, lip, 0.01), smin(smin(sp, hub, 0.02), cap, 0.006)); };
  const disc = (x, y, l) => { const q = Math.hypot(y, l); return Math.max(q - R * 0.80, 0.05 - q, Math.abs(x - hw * 0.15) - 0.012); };
  const back = (x, y, l) => Math.max(Math.hypot(y, l) - R + 0.006, Math.abs(x + hw * 0.35) - 0.01);
  return [
    { f: tyre, box: [-hw - 0.02, hw + 0.02, -r - 0.02, r + 0.02, -r - 0.02, r + 0.02], h: 0.011, tris: 900, mat: () => M.tyre },
    { f: rim, box: [-hw - 0.02, hw + 0.02, -R - 0.03, R + 0.03, -R - 0.03, R + 0.03], h: 0.0085, tris: 1500, mat: () => M.chrome },
    { f: any(disc, back), box: [-hw, hw, -R, R, -R, R], h: 0.012, tris: 220, mat: (x) => (x > -hw * 0.2 ? M.pipe : M.black) },
  ];
}

// A person sitting: hips at (cx, cy, cl). Kept simple and friendly.
function person(cx, cy, cl, { wheel = null, long = false, skinM = M.skin, top = M.shirt, hair = M.hair, s = 1 }) {
  const P = (x, y, l) => [cx + x * s, cy + y * s, cl + l * s], H = P(0, 0.66, -0.13), out = [];
  const torso = any(ball(...P(0, 0.17, -0.06), 0.19 * s, 0.24 * s, 0.13 * s), ball(...P(0, 0.37, -0.10), 0.215 * s, 0.13 * s, 0.12 * s)), tors = (x, y, l) => smin(ball(...P(0, 0.17, -0.06), 0.175 * s, 0.25 * s, 0.13 * s)(x, y, l), ball(...P(0, 0.36, -0.10), 0.225 * s, 0.12 * s, 0.115 * s)(x, y, l), 0.09); void torso;
  out.push({ f: tors, mat: () => top, box: [cx - 0.3, cx + 0.3, cy - 0.12, cy + 0.55, cl - 0.3, cl + 0.15], h: 0.016, tris: 260 });
  const head = (x, y, l) => smin(ball(H[0], H[1], H[2], 0.092 * s, 0.115 * s, 0.105 * s)(x, y, l), capsule(P(0, 0.44, -0.11), P(0, 0.58, -0.12), 0.052 * s)(x, y, l), 0.03);
  const hr = long
    ? (x, y, l) => { const cap = ball(H[0], H[1] + 0.022 * s, H[2] - 0.018 * s, 0.112 * s, 0.122 * s, 0.122 * s)(x, y, l), tail = ball(H[0], H[1] - 0.09 * s, H[2] - 0.09 * s, 0.105 * s, 0.17 * s, 0.06 * s)(x, y, l), front = (l - H[2] - 0.035 * s) * 0.8 + (H[1] - y) * 0.35; return smax(smin(cap, tail, 0.06), front, 0.02); }
    : (x, y, l) => { const cap = ball(H[0], H[1] + 0.020 * s, H[2] - 0.012 * s, 0.104 * s, 0.118 * s, 0.115 * s)(x, y, l), front = (l - H[2] - 0.05 * s) * 0.8 + (H[1] + 0.02 * s - y) * 0.75; return smax(cap, front, 0.02); };
  const hbox = [H[0] - 0.16, H[0] + 0.16, H[1] - 0.32, H[1] + 0.18, H[2] - 0.2, H[2] + 0.16];
  out.push({ f: head, mat: () => skinM, box: hbox, h: 0.012, tris: 320 }, { f: hr, mat: () => hair, box: hbox, h: 0.012, tris: 320 });
  // Sunglasses.
  out.push({ f: (x, y, l) => Math.max(Math.abs(y - H[1] - 0.012 * s) - 0.022 * s, Math.abs(x - H[0]) - 0.090 * s, Math.abs(ball(H[0], H[1], H[2], 0.096 * s, 0.12 * s, 0.112 * s)(x, y, l)) - 0.006, H[2] + 0.03 * s - l), mat: () => M.gloss, box: hbox, h: 0.010, tris: 90 });
  for (const sd of [-1, 1]) {
    const sh = P(sd * 0.205, 0.38, -0.09), hand = wheel ? [wheel[0] + sd * 0.135, wheel[1] + 0.03, wheel[2]] : P(sd * 0.13, 0.02, 0.26), el = wheel ? [lerp(sh[0], hand[0], 0.5) + sd * 0.09, lerp(sh[1], hand[1], 0.5) - 0.10, lerp(sh[2], hand[2], 0.45)] : P(sd * 0.27, 0.12, 0.02);
    const bx = [Math.min(sh[0], el[0], hand[0]) - 0.08, Math.max(sh[0], el[0], hand[0]) + 0.08, Math.min(sh[1], el[1], hand[1]) - 0.08, Math.max(sh[1], el[1], hand[1]) + 0.08, Math.min(sh[2], el[2], hand[2]) - 0.08, Math.max(sh[2], el[2], hand[2]) + 0.08];
    out.push({ f: (x, y, l) => smin(capsule(sh, el, 0.052 * s, 0.042 * s)(x, y, l), smin(capsule(el, hand, 0.038 * s, 0.030 * s)(x, y, l), ball(...hand, 0.042 * s, 0.042 * s, 0.042 * s)(x, y, l), 0.02), 0.02), mat: (x, y, l) => (Math.hypot(x - sh[0], y - sh[1], l - sh[2]) < 0.17 * s ? top : skinM), box: bx, h: 0.013, tris: 190 });
  }
  return out;
}

const seat = (cx, cy, cl) => (x, y, l) => { const cush = rbox(cx, cy - 0.02, cl + 0.10, 0.235, 0.07, 0.25, 0.05)(x, y, l), back = rotated(rbox(cx, cy + 0.27, cl - 0.20, 0.215, 0.28, 0.05, 0.045), cx, cy, cl - 0.2, { pitch: -0.20 })(x, y, l), rest = rotated(rbox(cx, cy + 0.615, cl - 0.275, 0.105, 0.062, 0.038, 0.03), cx, cy + 0.7, cl - 0.28, { pitch: -0.12 })(x, y, l), bol = rotated(rbox(cx, cy + 0.26, cl - 0.18, 0.232, 0.22, 0.075, 0.045), cx, cy, cl - 0.2, { pitch: -0.20 })(x, y, l), hollow = rotated(rbox(cx, cy + 0.32, cl - 0.07, 0.165, 0.36, 0.10, 0.05), cx, cy, cl - 0.2, { pitch: -0.20 })(x, y, l); return smin(smin(cush, sub(smin(back, bol, 0.03), hollow, 0.04), 0.03), rest, 0.03); };
const ring = (cx, cy, cl, R, r, tilt) => rotated((x, y, l) => Math.hypot(Math.hypot(x - cx, y - cy) - R, l - cl) - r, cx, cy, cl, { pitch: tilt });

// --- the three cars you can drive -------------------------------------------------------------

// Vela Spider: open two-seat wedge, long humps behind the seats, strakes in the door.
function vela() {
  const p = {
    axF: 1.26, axR: -1.24, rF: 0.325, rR: 0.345, crown: 0.055, fenderF: 0.098, fenderR: 0.050, archF: 0.045, flare: 0.022, crease: 0.585, tumble: 0.30, tuck: 0.13, kTop: 0.075, kNose: 0.06, kTail: 0.045, floor: 0.16,
    top: [[2.20, 0.445], [2.0, 0.515], [1.6, 0.600], [1.2, 0.672], [0.86, 0.735], [0.70, 0.768], [0.3, 0.790], [-0.2, 0.815], [-0.62, 0.850], [-1.0, 0.872], [-1.5, 0.872], [-1.95, 0.868], [-2.12, 0.878]],
    plan: [[2.20, 0.74], [2.05, 0.835], [1.7, 0.905], [1.26, 0.935], [0.7, 0.915], [0.1, 0.905], [-0.45, 0.925], [-0.95, 0.975], [-1.35, 0.990], [-1.8, 0.975], [-2.12, 0.925]],
    nose: (x, y) => 2.19 - 0.30 * x * x - 0.10 * x ** 4 - (y < 0.40 ? (0.40 - y) * 0.32 : 0) - (y > 0.45 ? (y - 0.45) * 0.4 : 0),
    tail: (x, y) => -2.10 + 0.10 * x * x + (y < 0.50 ? (0.50 - y) * 0.28 : 0) + (y > 0.80 ? -(y - 0.80) * 0.35 : 0),
    // Two humps run back from the headrests.
    extra: (x, l) => 0.150 * bell(x, 0.36, 0.17) * ss(-1.95, -0.70, l) * ss(-0.35, -0.60, l),
  };
  const body0 = shell(p), arch = arches(p);
  const cockpit = (x, y, l) => { const ax = Math.abs(x); return smax(smax(Math.max(ax - 0.705, l - 0.70, -0.585 - l), 0.27 - y, 0.05), -1, 0.05); };
  const recess = rbox(0, 0.655, -2.16, 0.86, 0.110, 0.10, 0.03), plateHole = rbox(0, 0.405, -2.12, 0.30, 0.075, 0.09, 0.02), mouth = rbox(0, 0.275, 2.10, 0.60, 0.055, 0.16, 0.025), lamps = mirror(rbox(0.70, 0.300, 2.02, 0.105, 0.045, 0.16, 0.02));
  // The door scoop deepens towards the rear wheel.
  const scoop = mirror((x, y, l) => Math.max(rbox(1.0, 0.475, -0.42, 0.3, 0.135, 0.46, 0.03)(x, y, l), (0.955 - 0.155 * ss(0.05, -0.80, l)) - x));
  const louvre = rbox(0, 0.90, -1.24, 0.215, 0.05, 0.36, 0.02);
  const body = (x, y, l) => { let d = body0(x, y, l); d = smax(d, -cockpit(x, y, l), 0.030); d = smax(d, -arch(x, y, l), 0.014); d = smax(d, -recess(x, y, l - 0.10 * x * x), 0.012); d = smax(d, -plateHole(x, y, l - 0.10 * x * x), 0.010); d = smax(d, -mouth(x, y, l), 0.012); d = smax(d, -lamps(x, y, l), 0.010); d = smax(d, -scoop(x, y, l), 0.016); d = smax(d, -louvre(x, y, l), 0.010); return d; };
  const wheelAt = [-0.36, 0.735, 0.41], parts = [
    { f: body, box: [-1.06, 1.06, 0.1, 1.12, -2.2, 2.26], h: 0.0165, tris: 17000, mat: (x, y, l, n) => (Math.abs(x) < 0.70 && l < 0.69 && l > -0.58 && y < 0.77 && n[1] > -0.5 ? M.dark : M.paint) },
    { f: liners(p, body0), box: [-0.98, 0.98, 0.1, 0.85, -1.75, 1.75], h: 0.022, tris: 700, mat: () => M.dark },
    { f: any(rbox(0, 0.235, 0, 0.90, 0.05, 1.9, 0.02), (x, y, l) => rbox(0, 0.655, -2.046, 0.85, 0.105, 0.02, 0.01)(x, y, l - 0.10 * x * x), rbox(0, 0.275, 1.99, 0.62, 0.055, 0.02, 0.01), mirror(rbox(0.70, 0.30, 1.93, 0.11, 0.05, 0.02, 0.01)), rbox(0, 0.845, -1.24, 0.22, 0.02, 0.37, 0.01)), box: [-0.98, 0.98, 0.14, 0.90, -2.12, 2.1], h: 0.022, tris: 500, mat: () => M.black },
    // Back wall of the door scoop.
    { f: mirror(rbox(0.79, 0.475, -0.52, 0.012, 0.13, 0.38, 0.008)), box: [-0.85, 0.85, 0.3, 0.65, -0.95, -0.08], h: 0.02, tris: 80, mat: () => M.black },
    // Strakes, louvres over the engine, slats over the tail lamps.
    { f: mirror((x, y, l) => { let m = 9; for (let i = 0; i < 4; i++) m = Math.min(m, rbox(0.880, 0.385 + i * 0.060, -0.42, 0.048, 0.0125, 0.43, 0.006)(x, y, l)); return Math.max(m, (0.90 - 0.12 * ss(0.05, -0.80, l)) - x - 0.0); }), box: [-1.0, 1.0, 0.34, 0.60, -0.88, 0.05], h: 0.0125, tris: 1000, mat: () => M.paint },
    { f: (x, y, l) => { let m = 9; for (let i = 0; i < 7; i++) m = Math.min(m, rotated(rbox(0, 0.878, -0.95 - i * 0.096, 0.21, 0.005, 0.040, 0.003), 0, 0.878, -0.95 - i * 0.096, { pitch: 0.42 })(x, y, l)); return m; }, box: [-0.24, 0.24, 0.83, 0.93, -1.62, -0.88], h: 0.0105, tris: 520, mat: () => M.gloss },
    { f: (x, y, l) => { let m = 9; for (let i = 0; i < 5; i++) m = Math.min(m, rbox(0, 0.567 + i * 0.044, -2.092, 0.845, 0.0085, 0.024, 0.005)(x, y, l - 0.10 * x * x)); return m; }, box: [-0.88, 0.88, 0.54, 0.77, -2.14, -1.98], h: 0.010, tris: 700, mat: () => M.gloss },
    { f: mirror((x, y, l) => rbox(0.565, 0.655, -2.062, 0.262, 0.094, 0.012, 0.008)(x, y, l - 0.10 * x * x)), box: [-0.85, 0.85, 0.54, 0.77, -2.08, -1.94], h: 0.016, tris: 420, mat: (x) => { const a = Math.abs(x); return a > 0.72 ? M.amber : a < 0.38 ? M.white : M.tail; } },
    // Number plate, lip spoiler, diffuser, exhausts.
    { f: rbox(0, 0.405, -2.055, 0.26, 0.056, 0.008, 0.004), box: [-0.3, 0.3, 0.32, 0.48, -2.08, -2.03], h: 0.014, tris: 40, mat: () => M.plate },
    { f: (x, y, l) => { let m = rotated(rbox(0, 0.235, -1.93, 0.74, 0.020, 0.20, 0.01), 0, 0.235, -1.93, { pitch: -0.18 })(x, y, l); for (const q of [-0.60, -0.36, -0.12, 0.12, 0.36, 0.60]) m = Math.min(m, rbox(q, 0.205, -1.95, 0.008, 0.055, 0.16, 0.004)(x, y, l)); return m; }, box: [-0.8, 0.8, 0.12, 0.32, -2.18, -1.7], h: 0.014, tris: 420, mat: () => M.black },
    { f: mirror(any(...[0.335, 0.455].map((q) => (x, y, l) => Math.max(Math.abs(Math.hypot(x - q, y - 0.268) - 0.042) - 0.007, Math.abs(l + 2.06) - 0.085)))), box: [-0.55, 0.55, 0.2, 0.34, -2.17, -1.95], h: 0.0095, tris: 700, mat: () => M.chrome },
    { f: mirror(any(...[0.335, 0.455].map((q) => cylL(q, 0.268, 0.037, -2.08, -2.0)))), box: [-0.55, 0.55, 0.2, 0.34, -2.1, -1.98], h: 0.014, tris: 80, mat: () => M.pipe },
    // Front lamps and splitter.
    { f: mirror(rbox(0.70, 0.300, 1.965, 0.10, 0.040, 0.014, 0.008)), box: [-0.84, 0.84, 0.24, 0.36, 1.93, 2.0], h: 0.014, tris: 80, mat: (x) => (Math.abs(x) > 0.735 ? M.amber : M.head) },
    { f: (x, y, l) => Math.max(rbox(0, 0.165, 1.86, 0.88, 0.014, 0.30, 0.008)(x, y, l), l - (2.16 - 0.32 * x * x)), box: [-0.95, 0.95, 0.13, 0.20, 1.5, 2.22], h: 0.014, tris: 200, mat: () => M.black },
    // Mirrors.
    { f: mirror((x, y, l) => smin(ball(1.005, 0.905, 0.50, 0.090, 0.055, 0.065)(x, y, l), capsule([0.89, 0.80, 0.55], [0.98, 0.88, 0.51], 0.016)(x, y, l), 0.025)), box: [-1.12, 1.12, 0.76, 0.98, 0.40, 0.62], h: 0.0125, tris: 420, mat: (x, y, l, n) => (n[2] < -0.85 ? M.chrome : M.paint) },
    // Screen frame.
    { f: mirror((x, y, l) => { const m = capsule([0.735, 0.775, 0.735], [0.600, 1.105, 0.275], 0.016, 0.013)(x, y, l); return Math.min(m, x < 0.62 ? Math.hypot(y - (1.118 - 0.035 * (x / 0.6) ** 2), l - (0.305 - 0.085 * (x / 0.6) ** 2)) - 0.013 : 9); }), box: [-0.78, 0.78, 0.74, 1.15, 0.22, 0.78], h: 0.0115, tris: 900, mat: () => M.gloss },
    // Cabin.
    { f: any(seat(-0.36, 0.40, -0.10), seat(0.36, 0.40, -0.10)), box: [-0.64, 0.64, 0.3, 1.28, -0.62, 0.32], h: 0.0155, tris: 2100, mat: (x, y, l, n) => (Math.abs(Math.abs(x) - 0.36) > 0.175 || y > 1.04 ? M.leather : M.leather) },
    { f: (x, y, l) => { const dash = smax(rbox(0, 0.66, 0.60, 0.69, 0.10, 0.12, 0.05)(x, y, l), -rbox(-0.36, 0.70, 0.46, 0.17, 0.045, 0.05, 0.02)(x, y, l), 0.02), bin = rbox(-0.36, 0.775, 0.55, 0.19, 0.045, 0.10, 0.04)(x, y, l), tun = rbox(0, 0.42, 0.0, 0.075, 0.11, 0.60, 0.03)(x, y, l), stick = capsule([0, 0.52, 0.12], [0, 0.62, 0.10], 0.010, 0.022)(x, y, l); return Math.min(smin(dash, bin, 0.04), smin(tun, stick, 0.02)); }, box: [-0.72, 0.72, 0.28, 0.85, -0.62, 0.75], h: 0.0165, tris: 1100, mat: () => M.dark },
    { f: mirror(rbox(0.690, 0.60, 0.05, 0.022, 0.16, 0.62, 0.018)), box: [-0.74, 0.74, 0.42, 0.8, -0.6, 0.7], h: 0.018, tris: 200, mat: () => M.leather },
    { f: (x, y, l) => { const c = wheelAt; return Math.min(ring(...c, 0.165, 0.0135, 0.42)(x, y, l), rotated(any(rbox(...c, 0.155, 0.012, 0.008, 0.005), rbox(c[0], c[1] - 0.07, c[2], 0.014, 0.075, 0.008, 0.005), ball(...c, 0.045, 0.045, 0.02)), ...c, { pitch: 0.42 })(x, y, l)); }, box: [-0.56, -0.16, 0.54, 0.93, 0.30, 0.52], h: 0.0105, tris: 700, mat: () => M.dark },
    ...person(-0.36, 0.50, 0.02, { wheel: [-0.36, 0.76, 0.37], top: M.shirt, hair: M.hair }),
    ...person(0.36, 0.49, 0.02, { long: true, top: M.dress, hair: M.hair2, s: 0.94 }),
  ];
  const popups = [{ f: (x, y, l) => { const c = rotated(rbox(0, 0.0, 0, 0.140, 0.060, 0.110, 0.022), 0, 0, 0, {})(x, y, l); return sub(c, rbox(0, 0, 0.12, 0.122, 0.044, 0.03, 0.01)(x, y, l), 0.004); }, box: [-0.16, 0.16, -0.08, 0.08, -0.13, 0.13], h: 0.011, tris: 420, mat: () => M.paint }, { f: rbox(0, 0, 0.084, 0.124, 0.046, 0.010, 0.006), box: [-0.14, 0.14, -0.06, 0.06, 0.06, 0.11], h: 0.012, tris: 40, mat: () => M.head }];
  return { name: 'vela', parts, popups, popupAt: [0.60, 0.585, 1.72], p, trackF: 0.800, trackR: 0.810, wF: 0.235, wR: 0.300, glass: { base: [[0.735, 0.775, 0.735], [0.0, 0.792, 0.80]], top: [[0.600, 1.105, 0.275], [0.0, 1.118, 0.305]] } };
}

// Shared pieces for closed cars: a cabin with windows painted by the detail map.
function cabin(c) {
  const roof = curve(c.roof);
  return (x, y, l) => { const ax = Math.abs(x), h = roof(l) - 0.10 * ax * ax, wb = c.w - (y - c.belt) * c.lean - c.taper * ss(c.rearT ?? -0.6, (c.rearT ?? -0.6) - 1.0, l); return smax(smax((y - h) * 0.86, (ax - wb) * 0.93, c.k ?? 0.10), Math.max(c.belt - 0.25 - y, (c.back ?? -9) - l), 0.03); };
}
const tubes = (pts, r) => mirror((x, y, l) => { let m = 9; for (const [a, b] of pts) m = Math.min(m, Math.abs(Math.hypot(x - a, y - b) - r)); return m; });

// Kestrel: mid-engined coupe, all straight lines, tall rear wing.
function kestrel() {
  const p = {
    axF: 1.22, axR: -1.22, rF: 0.315, rR: 0.340, crown: 0.045, fenderF: 0.088, fenderR: 0.045, archF: 0.040, flare: 0.020, crease: 0.545, tumble: 0.36, tuck: 0.12, kTop: 0.050, kNose: 0.045, kTail: 0.035, floor: 0.15,
    top: [[2.18, 0.420], [1.9, 0.500], [1.4, 0.600], [0.95, 0.690], [0.4, 0.745], [-0.3, 0.790], [-0.9, 0.835], [-1.5, 0.865], [-2.05, 0.880]],
    plan: [[2.18, 0.76], [2.0, 0.85], [1.6, 0.900], [1.22, 0.915], [0.5, 0.900], [-0.2, 0.910], [-0.8, 0.945], [-1.3, 0.960], [-1.8, 0.945], [-2.05, 0.915]],
    nose: (x, y) => 2.17 - 0.26 * x * x - (y < 0.38 ? (0.38 - y) * 0.36 : 0) - (y > 0.42 ? (y - 0.42) * 0.5 : 0),
    tail: (x, y) => -2.03 + 0.08 * x * x + (y < 0.46 ? (0.46 - y) * 0.32 : 0),
  };
  const body0 = shell(p), arch = arches(p), cab = cabin({ roof: [[1.0, 0.66], [0.32, 1.055], [0.12, 1.105], [-0.25, 1.115], [-0.7, 1.070], [-1.3, 0.955], [-1.75, 0.86]], w: 0.755, belt: 0.76, lean: 0.52, taper: 0.10, k: 0.070 });
  const recess = rbox(0, 0.660, -2.08, 0.84, 0.105, 0.09, 0.02), plateHole = rbox(0, 0.400, -2.04, 0.28, 0.070, 0.08, 0.015), mouth = rbox(0, 0.265, 2.08, 0.56, 0.048, 0.15, 0.02), scoop = mirror((x, y, l) => Math.max(rbox(0.95, 0.56, -0.72, 0.2, 0.105, 0.16, 0.02)(x, y, l), 0.83 + (l + 0.88) * 0.35 - x));
  const body = (x, y, l) => { let d = smin(body0(x, y, l), cab(x, y, l), 0.035); d = smax(d, -arch(x, y, l), 0.012); d = smax(d, -recess(x, y, l - 0.08 * x * x), 0.010); d = smax(d, -plateHole(x, y, l - 0.08 * x * x), 0.008); d = smax(d, -mouth(x, y, l), 0.010); return smax(d, -scoop(x, y, l), 0.012); };
  const parts = [
    { f: body, box: [-1.04, 1.04, 0.1, 1.18, -2.12, 2.24], h: 0.0165, tris: 15000, mat: () => M.paint },
    { f: liners(p, body0), box: [-0.98, 0.98, 0.1, 0.85, -1.75, 1.75], h: 0.022, tris: 700, mat: () => M.dark },
    { f: any(rbox(0, 0.235, 0, 0.88, 0.05, 1.85, 0.02), (x, y, l) => rbox(0, 0.660, -1.975, 0.83, 0.100, 0.02, 0.01)(x, y, l - 0.08 * x * x), rbox(0, 0.265, 1.96, 0.58, 0.050, 0.02, 0.01), mirror(rbox(0.80, 0.56, -0.76, 0.012, 0.10, 0.12, 0.006))), box: [-0.98, 0.98, 0.14, 0.90, -2.1, 2.1], h: 0.022, tris: 480, mat: () => M.black },
    // Four round lamps in a black panel.
    { f: mirror(any(...[0.45, 0.68].map((q) => cylL(q, 0.660, 0.082, -2.035, -1.98, 0.012)))), box: [-0.8, 0.8, 0.56, 0.76, -2.06, -1.96], h: 0.0125, tris: 700, mat: (x) => (Math.abs(x) > 0.565 ? M.tail : M.tail) },
    { f: mirror(any(...[0.45, 0.68].map((q) => (x, y, l) => Math.max(Math.abs(Math.hypot(x - q, y - 0.660) - 0.088) - 0.006, Math.abs(l + 2.02) - 0.028)))), box: [-0.8, 0.8, 0.55, 0.77, -2.06, -1.98], h: 0.0095, tris: 800, mat: () => M.gloss },
    { f: rbox(0, 0.660, -2.0, 0.28, 0.045, 0.012, 0.006), box: [-0.3, 0.3, 0.6, 0.72, -2.02, -1.98], h: 0.014, tris: 40, mat: () => M.gloss },
    { f: rbox(0, 0.400, -1.985, 0.25, 0.054, 0.008, 0.004), box: [-0.3, 0.3, 0.32, 0.48, -2.01, -1.96], h: 0.014, tris: 40, mat: () => M.plate },
    // Wing on two struts.
    { f: (x, y, l) => { const w = rotated(rbox(0, 1.135, -1.90, 0.86, 0.016, 0.15, 0.012), 0, 1.135, -1.9, { pitch: 0.10 })(x, y, l), e = mirror(rbox(0.862, 1.115, -1.90, 0.010, 0.060, 0.17, 0.006))(x, y, l), s = mirror((a, b, c) => rotated(rbox(0.55, 1.0, -1.84, 0.012, 0.15, 0.06, 0.006), 0.55, 1.0, -1.84, { pitch: 0.12 })(a, b, c))(x, y, l); return Math.min(w, e, s); }, box: [-0.9, 0.9, 0.84, 1.2, -2.1, -1.7], h: 0.0125, tris: 900, mat: (x, y) => (y > 1.10 && Math.abs(x) < 0.85 ? M.paint : M.black) },
    { f: (x, y, l) => { let m = 9; for (let i = 0; i < 8; i++) m = Math.min(m, rotated(rbox(0, 1.045 - i * 0.026, -0.86 - i * 0.105, 0.46 - i * 0.008, 0.006, 0.046, 0.004), 0, 1.045 - i * 0.026, -0.86 - i * 0.105, { pitch: 0.10 })(x, y, l)); return m; }, box: [-0.5, 0.5, 0.82, 1.08, -1.72, -0.78], h: 0.0115, tris: 620, mat: () => M.gloss },
    { f: (x, y, l) => { let m = rotated(rbox(0, 0.225, -1.86, 0.70, 0.018, 0.19, 0.01), 0, 0.225, -1.86, { pitch: -0.2 })(x, y, l); for (const q of [-0.5, -0.25, 0, 0.25, 0.5]) m = Math.min(m, rbox(q, 0.195, -1.88, 0.008, 0.055, 0.15, 0.004)(x, y, l)); return m; }, box: [-0.76, 0.76, 0.11, 0.32, -2.1, -1.62], h: 0.014, tris: 400, mat: () => M.black },
    { f: any(...[-0.075, 0.075].map((q) => (x, y, l) => Math.max(Math.abs(Math.hypot(x - q, y - 0.262) - 0.048) - 0.007, Math.abs(l + 1.99) - 0.09))), box: [-0.16, 0.16, 0.18, 0.34, -2.11, -1.88], h: 0.0095, tris: 420, mat: () => M.chrome },
    { f: any(...[-0.075, 0.075].map((q) => cylL(q, 0.262, 0.043, -2.02, -1.94))), box: [-0.16, 0.16, 0.18, 0.34, -2.04, -1.92], h: 0.014, tris: 60, mat: () => M.pipe },
    { f: mirror(rbox(0.68, 0.40, 2.03, 0.12, 0.034, 0.03, 0.01)), box: [-0.84, 0.84, 0.34, 0.46, 1.96, 2.1], h: 0.014, tris: 100, mat: (x) => (Math.abs(x) > 0.72 ? M.amber : M.head) },
    { f: mirror((x, y, l) => smin(rbox(0.985, 0.865, 0.52, 0.085, 0.045, 0.045, 0.03)(x, y, l), capsule([0.84, 0.79, 0.56], [0.95, 0.85, 0.53], 0.018)(x, y, l), 0.02)), box: [-1.1, 1.1, 0.75, 0.95, 0.42, 0.64], h: 0.0125, tris: 400, mat: (x, y, l, n) => (n[2] < -0.85 ? M.chrome : M.paint) },
  ];
  const popups = [{ f: sub2(rbox(0, 0, 0, 0.130, 0.052, 0.100, 0.014), rbox(0, 0, 0.11, 0.114, 0.038, 0.03, 0.008)), box: [-0.15, 0.15, -0.07, 0.07, -0.12, 0.12], h: 0.011, tris: 400, mat: () => M.paint }, { f: rbox(0, 0, 0.078, 0.116, 0.040, 0.010, 0.006), box: [-0.13, 0.13, -0.05, 0.05, 0.06, 0.10], h: 0.012, tris: 40, mat: () => M.head }];
  return { name: 'kestrel', parts, popups, popupAt: [0.62, 0.548, 1.62], p, trackF: 0.790, trackR: 0.795, wF: 0.215, wR: 0.285 };
}
const sub2 = (a, b) => (x, y, l) => sub(a(x, y, l), b(x, y, l), 0.004);

// Magna: front-engined grand tourer, long bonnet, fastback, muscle in the hips.
function magna() {
  const p = {
    axF: 1.36, axR: -1.30, rF: 0.340, rR: 0.350, crown: 0.075, fenderF: 0.080, fenderR: 0.075, flare: 0.028, crease: 0.62, tumble: 0.24, tuck: 0.10, kTop: 0.115, kNose: 0.09, kTail: 0.055, floor: 0.16, rx: 0.76,
    top: [[2.28, 0.600], [2.1, 0.700], [1.7, 0.780], [1.2, 0.835], [0.7, 0.875], [0.2, 0.895], [-0.5, 0.905], [-1.1, 0.925], [-1.7, 0.915], [-2.18, 0.925]],
    plan: [[2.28, 0.78], [2.1, 0.88], [1.7, 0.935], [1.36, 0.950], [0.7, 0.915], [0.0, 0.905], [-0.6, 0.925], [-1.2, 0.990], [-1.6, 0.985], [-2.0, 0.945], [-2.2, 0.900]],
    nose: (x, y) => 2.27 - 0.24 * x * x - (y < 0.45 ? (0.45 - y) * 0.22 : 0) - (y > 0.55 ? (y - 0.55) * 0.35 : 0),
    tail: (x, y) => -2.19 + 0.12 * x * x + (y < 0.55 ? (0.55 - y) * 0.24 : 0) - (y > 0.86 ? (y - 0.86) * 0.6 : 0),
    extra: (x, l) => 0.040 * bell(x, 0.0, 0.20) * ss(0.55, 0.85, l) * ss(2.15, 1.7, l),
  };
  const body0 = shell(p), arch = arches(p), cab = cabin({ roof: [[0.98, 0.84], [0.30, 1.215], [0.05, 1.270], [-0.35, 1.285], [-0.8, 1.235], [-1.4, 1.080], [-1.95, 0.920]], w: 0.775, belt: 0.88, lean: 0.46, taper: 0.17, k: 0.115 });
  const recess0 = rbox(0, 0.725, -2.24, 0.80, 0.085, 0.09, 0.03), recess = (x, y, l) => recess0(x, y, l - 0.12 * x * x), plateHole = rbox(0, 0.455, -2.19, 0.29, 0.070, 0.08, 0.015), grille = rbox(0, 0.470, 2.25, 0.50, 0.105, 0.14, 0.05), low = rbox(0, 0.255, 2.18, 0.56, 0.045, 0.14, 0.02), eyes = mirror(rbox(0.700, 0.595, 2.14, 0.120, 0.058, 0.16, 0.035)), vent = mirror((x, y, l) => Math.max(rbox(1.0, 0.56, 0.80, 0.2, 0.105, 0.075, 0.02)(x, y, l), 0.865 + (0.88 - l) * 0.55 - x));
  const body = (x, y, l) => { let d = smin(body0(x, y, l), cab(x, y, l), 0.060); for (const [q, k] of [[arch, 0.014], [recess, 0.012], [plateHole, 0.008], [grille, 0.014], [low, 0.010], [eyes, 0.012], [vent, 0.012]]) d = smax(d, -q(x, y, l), k); return d; };
  const parts = [
    { f: body, box: [-1.08, 1.08, 0.1, 1.36, -2.3, 2.34], h: 0.0168, tris: 16000, mat: () => M.paint },
    { f: liners(p, body0), box: [-0.98, 0.98, 0.1, 0.85, -1.85, 1.85], h: 0.022, tris: 700, mat: () => M.dark },
    { f: any(rbox(0, 0.235, 0, 0.90, 0.05, 1.95, 0.02), (x, y, l) => rbox(0, 0.725, -2.125, 0.79, 0.082, 0.02, 0.01)(x, y, l - 0.12 * x * x), rbox(0, 0.470, 2.12, 0.51, 0.105, 0.02, 0.01), rbox(0, 0.255, 2.05, 0.57, 0.046, 0.02, 0.01), mirror(rbox(0.700, 0.595, 2.03, 0.12, 0.058, 0.02, 0.01)), mirror(rbox(0.86, 0.56, 0.77, 0.012, 0.10, 0.06, 0.006))), box: [-0.98, 0.98, 0.14, 0.90, -2.2, 2.2], h: 0.022, tris: 520, mat: () => M.black },
    // Three upright lamps each side.
    { f: mirror((x, y, l) => any(...[0.36, 0.52, 0.68].map((q) => rbox(q, 0.725, -2.165, 0.064, 0.068, 0.018, 0.012)))(x, y, l - 0.12 * x * x)), box: [-0.8, 0.8, 0.63, 0.82, -2.2, -2.05], h: 0.0125, tris: 520, mat: (x) => (Math.abs(x) > 0.6 ? M.amber : M.tail) },
    { f: rbox(0, 0.725, -2.150, 0.24, 0.030, 0.012, 0.006), box: [-0.26, 0.26, 0.68, 0.78, -2.18, -2.12], h: 0.013, tris: 40, mat: () => M.chrome },
    { f: rbox(0, 0.455, -2.135, 0.25, 0.054, 0.008, 0.004), box: [-0.3, 0.3, 0.38, 0.53, -2.16, -2.11], h: 0.014, tris: 40, mat: () => M.plate },
    { f: (x, y, l) => { let m = 9; for (let i = 0; i < 9; i++) m = Math.min(m, rbox(-0.44 + i * 0.11, 0.470, 2.165, 0.006, 0.100, 0.012, 0.004)(x, y, l)); return Math.min(m, rbox(0, 0.470, 2.165, 0.50, 0.006, 0.012, 0.004)(x, y, l)); }, box: [-0.52, 0.52, 0.34, 0.6, 2.13, 2.2], h: 0.0105, tris: 520, mat: () => M.chrome },
    { f: mirror(any(ball(0.665, 0.595, 2.07, 0.052, 0.052, 0.05), ball(0.765, 0.590, 2.045, 0.042, 0.042, 0.045))), box: [-0.84, 0.84, 0.52, 0.67, 1.98, 2.14], h: 0.0115, tris: 480, mat: () => M.head },
    { f: (x, y, l) => { let m = rotated(rbox(0, 0.235, -2.02, 0.74, 0.018, 0.19, 0.01), 0, 0.235, -2.02, { pitch: -0.18 })(x, y, l); for (const q of [-0.3, -0.1, 0.1, 0.3]) m = Math.min(m, rbox(q, 0.205, -2.04, 0.008, 0.055, 0.15, 0.004)(x, y, l)); return m; }, box: [-0.8, 0.8, 0.12, 0.32, -2.26, -1.78], h: 0.014, tris: 360, mat: () => M.black },
    { f: mirror(any(...[0.50, 0.61].map((q) => (x, y, l) => Math.max(Math.abs(Math.hypot(x - q, y - 0.270) - 0.043) - 0.007, Math.abs(l + 2.15) - 0.09)))), box: [-0.7, 0.7, 0.2, 0.34, -2.27, -2.03], h: 0.0095, tris: 760, mat: () => M.chrome },
    { f: mirror(any(...[0.50, 0.61].map((q) => cylL(q, 0.270, 0.038, -2.18, -2.1)))), box: [-0.7, 0.7, 0.2, 0.34, -2.2, -2.08], h: 0.014, tris: 80, mat: () => M.pipe },
    { f: (x, y, l) => rotated(rbox(0, 0.972, -2.10, 0.80 , 0.014, 0.085, 0.01), 0, 0.972, -2.1, { pitch: 0.30 })(x, y, l), box: [-0.85, 0.85, 0.92, 1.03, -2.22, -1.98], h: 0.0125, tris: 260, mat: () => M.paint },
    { f: mirror((x, y, l) => smin(ball(1.00, 1.005, 0.50, 0.090, 0.055, 0.065)(x, y, l), capsule([0.84, 0.92, 0.56], [0.97, 0.985, 0.52], 0.018)(x, y, l), 0.02)), box: [-1.12, 1.12, 0.88, 1.08, 0.40, 0.64], h: 0.0125, tris: 420, mat: (x, y, l, n) => (n[2] < -0.85 ? M.chrome : M.paint) },
  ];
  return { name: 'magna', parts, p, trackF: 0.805, trackR: 0.815, wF: 0.240, wR: 0.310 };
}

// --- everyday traffic -------------------------------------------------------------------------
function hatch() {
  const p = { axF: 1.15, axR: -1.15, rF: 0.290, rR: 0.290, crown: 0.06, fenderF: 0.03, fenderR: 0.0, flare: 0.016, crease: 0.66, tumble: 0.14, tuck: 0.08, kTop: 0.09, kNose: 0.08, kTail: 0.06, floor: 0.17, archIn: 0.45, lx: 0.76,
    top: [[1.85, 0.72], [1.6, 0.80], [1.1, 0.875], [0.7, 0.92], [0, 0.94], [-1.0, 0.95], [-1.75, 0.95]], plan: [[1.85, 0.70], [1.6, 0.77], [1.1, 0.80], [0, 0.805], [-1.1, 0.80], [-1.75, 0.76]], nose: (x, y) => 1.83 - 0.16 * x * x - (y < 0.35 ? (0.35 - y) * 0.2 : 0) - (y > 0.6 ? (y - 0.6) * 0.3 : 0), tail: (x, y) => -1.72 + 0.08 * x * x - (y < 0.45 ? 0.03 : 0) };
  const b0 = shell(p), a = arches(p), c = cabin({ roof: [[0.95, 0.90], [0.42, 1.30], [0.15, 1.375], [-0.5, 1.400], [-1.2, 1.375], [-1.45, 1.32], [-1.78, 0.93]], w: 0.725, belt: 0.93, lean: 0.27, taper: 0.03, k: 0.09, back: -1.74 });
  return traffic('hatch', p, (x, y, l) => smax(smin(b0(x, y, l), c(x, y, l), 0.05), -a(x, y, l), 0.012), [-0.92, 0.92, 0.1, 1.45, -1.85, 1.92], 5200, 0.690, 0.17);
}
function saloon() {
  const p = { axF: 1.34, axR: -1.30, rF: 0.310, rR: 0.310, crown: 0.055, fenderF: 0.03, fenderR: 0.02, flare: 0.016, crease: 0.68, tumble: 0.16, tuck: 0.08, kTop: 0.09, kNose: 0.07, kTail: 0.06, floor: 0.17, archIn: 0.5, lx: 0.82,
    top: [[2.18, 0.71], [1.9, 0.78], [1.3, 0.86], [0.8, 0.925], [0, 0.945], [-1.2, 0.965], [-1.8, 0.96], [-2.2, 0.94]], plan: [[2.18, 0.76], [1.9, 0.84], [1.3, 0.87], [0, 0.87], [-1.3, 0.865], [-1.9, 0.84], [-2.2, 0.80]], nose: (x, y) => 2.16 - 0.15 * x * x - (y < 0.35 ? (0.35 - y) * 0.2 : 0), tail: (x, y) => -2.18 + 0.08 * x * x + (y > 0.6 ? -(y - 0.6) * 0.08 : 0) };
  const b0 = shell(p), a = arches(p), c = cabin({ roof: [[1.05, 0.90], [0.45, 1.30], [0.15, 1.370], [-0.4, 1.385], [-0.95, 1.33], [-1.55, 0.97]], w: 0.775, belt: 0.95, lean: 0.33, taper: 0.06, k: 0.09 });
  return traffic('saloon', p, (x, y, l) => smax(smin(b0(x, y, l), c(x, y, l), 0.05), -a(x, y, l), 0.012), [-0.98, 0.98, 0.1, 1.44, -2.28, 2.24], 5600, 0.745, 0.19);
}
function van() {
  const p = { axF: 1.30, axR: -1.35, rF: 0.325, rR: 0.325, crown: 0.03, fenderF: 0, fenderR: 0, flare: 0.015, crease: 0.95, tumble: 0.055, tuck: 0.05, kTop: 0.16, kNose: 0.16, kTail: 0.09, floor: 0.20, archIn: 0.5, lx: 0.86,
    top: [[2.12, 1.90], [1.6, 1.98], [0, 2.0], [-2.1, 1.98]], plan: [[2.12, 0.84], [1.7, 0.90], [0, 0.915], [-2.1, 0.90]], nose: (x, y) => 2.10 - 0.13 * x * x - (y > 1.0 ? (y - 1.0) * 0.36 : 0) - (y < 0.4 ? (0.4 - y) * 0.15 : 0), tail: (x, y) => -2.08 + 0.05 * x * x + (y > 1.2 ? (y - 1.2) * 0.06 : 0) };
  const b0 = shell(p), a = arches(p);
  return traffic('van', p, (x, y, l) => smax(b0(x, y, l), -a(x, y, l), 0.012), [-1.02, 1.02, 0.12, 2.08, -2.18, 2.2], 4200, 0.785, 0.21);
}
function truck() {
  const p = { axF: 3.05, axR: -2.55, rF: 0.48, rR: 0.48, archIn: 0.7, lx: 1.1 };
  const cab = (x, y, l) => { const ax = Math.abs(x); return smax(smax(smax(ax - 1.16 + (y - 1.2) * 0.02, l - (4.02 - 0.05 * x * x - Math.max(0, y - 1.5) * 0.10), 0.12), y - 2.95 + (l - 3) * 0.05, 0.14), Math.max(2.20 - l, 0.55 - y), 0.05); };
  const trailer = rbox(0, 2.30, -1.35, 1.24, 1.42, 3.35, 0.05), bed = any(rbox(0, 0.80, -0.6, 1.10, 0.09, 4.0, 0.03), mirror(rbox(1.08, 0.55, 0.1, 0.05, 0.28, 1.55, 0.03)), rbox(0, 0.55, -4.60, 1.18, 0.09, 0.05, 0.02));
  const arch = any(mirror(cylX(0.48, 3.05, 0.58, 0.7, 1.5, 0.02)));
  const m = traffic('truck', p, (x, y, l) => smax(Math.min(cab(x, y, l), trailer(x, y, l)), -arch(x, y, l), 0.02), [-1.34, 1.34, 0.45, 3.8, -4.8, 4.15], 2600, 1.0, 0.30, 0.034);
  m.parts.push({ f: bed, box: [-1.3, 1.3, 0.2, 1.0, -4.75, 3.6], h: 0.035, tris: 420, mat: () => M.black });
  m.parts[0].mat = (x, y, l) => (l > 2.05 ? M.paint : M.paint2); m.axles = [3.05, -2.0, -3.1]; return m;
}
function coach() {
  const p = { axF: 3.35, axR: -2.75, rF: 0.48, rR: 0.48, crown: 0.02, fenderF: 0, fenderR: 0, flare: 0.012, crease: 1.4, tumble: 0.02, tuck: 0.03, kTop: 0.22, kNose: 0.24, kTail: 0.16, floor: 0.32, archIn: 0.7, lx: 1.16,
    top: [[4.95, 3.12], [0, 3.22], [-4.9, 3.16]], plan: [[4.95, 1.16], [4, 1.22], [0, 1.235], [-4.9, 1.21]], nose: (x, y) => 4.92 - 0.10 * x * x - (y > 1.3 ? (y - 1.3) * 0.12 : 0), tail: (x, y) => -4.86 + 0.05 * x * x + (y > 1.6 ? (y - 1.6) * 0.05 : 0) };
  const b0 = shell(p), a = arches(p, 0.09);
  return traffic('coach', p, (x, y, l) => smax(b0(x, y, l), -a(x, y, l), 0.02), [-1.36, 1.36, 0.28, 3.34, -5.0, 5.06], 3000, 1.03, 0.30, 0.036);
}
function pickup() {
  const p = { axF: 1.55, axR: -1.45, rF: 0.365, rR: 0.365, crown: 0.035, fenderF: 0.03, fenderR: 0.0, flare: 0.030, crease: 0.80, tumble: 0.08, tuck: 0.06, kTop: 0.07, kNose: 0.08, kTail: 0.05, floor: 0.30, archIn: 0.55, lx: 0.9,
    top: [[2.45, 0.96], [2.2, 1.02], [1.5, 1.07], [0.9, 1.10], [0, 1.11], [-2.4, 1.11]], plan: [[2.45, 0.86], [2.1, 0.92], [1.5, 0.94], [0, 0.93], [-2.4, 0.91]], nose: (x, y) => 2.42 - 0.12 * x * x - (y > 0.9 ? (y - 0.9) * 0.3 : 0), tail: () => -2.40 };
  const b0 = shell(p), a = arches(p, 0.075), c = cabin({ roof: [[1.0, 1.06], [0.55, 1.50], [0.3, 1.575], [-0.1, 1.590], [-0.52, 1.56], [-0.66, 1.05]], w: 0.84, belt: 1.10, lean: 0.24, taper: 0, k: 0.09 }), bed = rbox(0, 1.10, -1.53, 0.76, 0.40, 0.80, 0.03);
  return traffic('pickup', p, (x, y, l) => smax(smax(smin(b0(x, y, l), c(x, y, l), 0.03), -bed(x, y, l), 0.02), -a(x, y, l), 0.014), [-1.06, 1.06, 0.24, 1.66, -2.5, 2.52], 5200, 0.80, 0.22, 0.021);
}
function traffic(name, p, f, box, tris, track, w, h = 0.021) {
  return { name, p, trackF: track, trackR: track, wF: w, wR: w, plain: true, parts: [{ f, box, h, tris, mat: () => M.paint }, { f: liners({ ...p }), box: [-(p.lx ?? 0.9) - 0.1, (p.lx ?? 0.9) + 0.1, 0.1, p.rF * 2 + 0.2, p.axR - p.rR - 0.15, p.axF + p.rF + 0.15], h: 0.03, tris: 400, mat: () => M.dark }] };
}

export const CARS = [vela, kestrel, magna, hatch, saloon, van, pickup, truck, coach];
export { wheel };
