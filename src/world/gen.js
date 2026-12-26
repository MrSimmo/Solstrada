// Builds one stage's world as plain arrays: ground mesh, grass band, props, barriers, colliders.
// Runs in a worker; no three (ADR-0001).
//
// The ground is a grid sheared to follow the road: rows are lines of constant z, and each row's
// columns bunch up around the road centre(s). Roads never turn past ±65°, so every (x, z) is hit
// exactly once and there is nothing to stitch.
import { clamp, lerp, noise2, rng, smooth } from '../core/math.js';
import { buildRoads, FORK, HALF, TUNNEL_IN } from '../track/path.js';
import { variant } from '../track/stages.js';
import { BARRIER, inland, LANDS, SCATTER } from './lands.js';

export const DZ = 3, CHUNK = 32, BAND = 128, BAND_STEP = 1.5;
export const BARRIER_E = 1.15;
const REACH = 860;

export function generate(id, { cols = 113, endless = false, race = false } = {}) {
  const stage = variant(id, { endless, race }), roads = buildRoads(stage), { trunk, left, right, split } = roads;
  const land = LANDS[stage.land], seed = stage.seed, R = rng(seed * 7919);
  const branches = left ? [left, right] : null;

  // --- height of the ground at any point -------------------------------------------------
  const c = { x: 0, z: 0, s: 0, d: 0, e: 0, side: 1, ry: 0, base: stage.y0, rock: 0, sand: 0, grass: 0 };
  const P = {}, out = { h: 0, rock: 0, sand: 0, grass: 0, e: 0, tunnel: false };
  const tunnelStart = !stage.first;

  // One road's idea of the ground at (x, z). `branch` is null for the trunk.
  function profile(path, branch, x, z, s, d) {
    path.at(s, P);
    const ad = Math.abs(d), hw = P.hw, e = ad - hw, inner = Math.min(ad, hw + 3) * Math.sign(d);
    const surf = P.y - inner * P.b;
    c.x = x; c.z = z; c.s = branch ? split + s : s; c.d = d; c.side = d < 0 ? -1 : 1; c.e = Math.max(0, e); c.ry = surf; c.rock = c.sand = c.grass = 0;
    let h = e > 0.8 ? land(c, seed) : surf;
    let rock = c.rock, sand = c.sand, grass = c.grass;

    // Forks and tunnel mouths need dry land and a hill to go into.
    const ts = branch ? s : split === undefined ? -1e9 : s - split;
    const hill = Math.max(split === undefined ? 0 : smooth(-300, -60, ts), tunnelStart ? 1 - smooth(TUNNEL_IN - 14, TUNNEL_IN + 74, c.s + c.e * 0.15) : 0);
    let tunnel = false;
    if (hill > 0 && e > 0.8) {
      h = lerp(h, inland(c, seed), hill); rock *= 1 - hill; sand *= 1 - hill; grass = lerp(grass, 1, hill);
    }
    let rise = 0;
    if (branch) rise = smooth(FORK.mouth - 120, FORK.mouth + 30, s);
    if (tunnelStart && !branch) rise = Math.max(rise, 1 - smooth(TUNNEL_IN - 30, TUNNEL_IN + 60, s));
    if (rise > 0) {
      h += rise * smooth(2.5, 34, e) * 30;
      const near = branch ? smooth(FORK.mouth - 46, FORK.mouth + 2, s) : 1 - smooth(TUNNEL_IN - 2, TUNNEL_IN + 46, s), face = surf + 13 + rise * smooth(-HALF, 40, e) * 22;
      h = lerp(h, Math.max(h, face), near * near * smooth(7.5, 14.5, e));
      if ((branch && s > FORK.mouth + 3.5) || (tunnelStart && !branch && s < TUNNEL_IN - 3.5)) {
        tunnel = true;
        h = Math.max(h, surf + 13 + rise * smooth(-HALF, 40, e) * 22 + noise2(x / 16, z / 16, seed) * 1.6);
      }
    }
    // A bridge: the ground falls away under the road as well as beside it.
    const br = stage.bridge && !branch ? smooth(stage.bridge[0] - 4, stage.bridge[0] + 34, s) * smooth(stage.bridge[1] + 4, stage.bridge[1] - 34, s) : 0;
    if (br > 0) { const deep = stage.land === 'bay' ? -9 : c.ry - 66 - noise2(x / 40, z / 40, seed) * 9; h = lerp(h, Math.min(h, deep), br); rock = Math.max(rock, Math.min(1, br * 2)); grass *= 1 - br; sand *= 1 - br; }
    if (!tunnel && br > 0.02) { const q = e < 1.1 ? surf - 0.38 : lerp(surf - 0.14, h, smooth(1.7, 5, e)); h = lerp(q, h, smooth(0.02, 0.10, br)); }
    else if (!tunnel) {
      // Verge: meet the tarmac edge exactly, then ease into the land.
      const k = smooth(1.7, 1.7 + (stage.tight ? 1.6 : 9), e);
      h = e < 1.1 ? surf - 0.38 : lerp(surf - 0.14, h, e < 1.7 ? 0 : k);
      if (e < 1.7) rock = 0;
    }
    out.h = h; out.rock = rock; out.sand = sand; out.grass = tunnel ? 1 : grass; out.e = e; out.tunnel = tunnel;
  }

  const locT = {}, locL = {}, locR = {}, A = {};
  function ground(x, z, guess) {
    trunk.locate(x, z, guess, 4, locT);
    if (!branches || locT.s < split - 1) { profile(trunk, false, x, z, locT.s, locT.d); return out; }
    left.locate(x, z, Math.max(0, locT.s - split), 4, locL); right.locate(x, z, Math.max(0, locT.s - split), 4, locR);
    profile(left, true, x, z, locL.s, locL.d);
    Object.assign(A, out);
    profile(right, true, x, z, locR.s, locR.d);
    const a = 1 / (Math.max(0, A.e) + 1) ** 3, b = 1 / (Math.max(0, out.e) + 1) ** 3, t = b / (a + b);
    // Inside a road's own width that road decides alone.
    const u = A.e < 1.2 ? 0 : out.e < 1.2 ? 1 : t;
    const tun = A.e < out.e ? A.tunnel : out.tunnel;
    out.h = lerp(A.h, out.h, u); out.rock = lerp(A.rock, out.rock, u); out.sand = lerp(A.sand, out.sand, u); out.grass = lerp(A.grass, out.grass, u);
    out.e = Math.min(A.e, out.e); out.tunnel = tun;
    return out;
  }

  // --- grid ---------------------------------------------------------------------------------
  const z0 = 90, zEnd = (left ? Math.min(left.z[left.n - 1], right.z[right.n - 1]) + 120 : trunk.z[trunk.n - 1]) - 420;
  const rows = Math.ceil((z0 - zEnd) / DZ / CHUNK) * CHUNK + 1;
  const mid = (cols - 1) / 2, tight = 0.95, grow = 0.088;
  // Offsets for a single road, from the inverse of the integrated column density 1/(tight + grow·|u|).
  const span = Math.log(1 + (REACH * grow) / tight) / grow;
  const offs = new Float32Array(cols);
  for (let i = 0; i < cols; i++) { const q = ((i - mid) / mid) * span; offs[i] = Math.sign(q) * (tight / grow) * (Math.exp(Math.abs(q) * grow) - 1); }
  const cum = (u) => Math.sign(u) * Math.log(1 + (Math.abs(u) * grow) / tight) / grow;

  const X = new Float32Array(rows * cols), Y = new Float32Array(rows * cols), centre = new Float32Array(rows), rowS = new Float32Array(rows);
  const rock = new Float32Array(rows * cols), sand = new Float32Array(rows * cols), grass = new Float32Array(rows * cols), edge = new Float32Array(rows * cols), level = new Uint8Array(rows * cols), hole = new Uint8Array(rows * cols);
  for (let j = 0; j < rows; j++) {
    const z = z0 - j * DZ, s = trunk.atZ(z); rowS[j] = s;
    trunk.at(s, P); let cx = P.x, a = cx, b = cx;
    if (branches && s > split) {
      left.at(left.atZ(z), P); a = P.x; right.at(right.atZ(z), P); b = P.x; cx = (a + b) / 2;
    }
    centre[j] = cx;
    const w = (b - a) / 2;
    for (let i = 0; i < cols; i++) {
      let x = cx + offs[i];
      if (w > 0.5) {
        // Two roads share the columns: invert the summed density by bisection.
        const q = ((i - mid) / mid) * (cum(REACH + w) + cum(REACH - w)) * 0.5;
        let lo = -REACH, hi = REACH;
        for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if ((cum(m + w) + cum(m - w)) * 0.5 < q) lo = m; else hi = m; }
        x = cx + (lo + hi) / 2;
      }
      const n = j * cols + i, g = ground(x, z, s + (x - cx) * 0.3);
      X[n] = x; Y[n] = g.h; rock[n] = g.rock; sand[n] = g.sand; grass[n] = g.grass; edge[n] = g.e; level[n] = g.tunnel ? 1 : 0;
    }
  }

  // --- chunks -------------------------------------------------------------------------------
  const chunks = [];
  const nx = new Float32Array(rows * cols), ny = new Float32Array(rows * cols), nz = new Float32Array(rows * cols);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const n = j * cols + i, l = i ? n - 1 : n, r = i < cols - 1 ? n + 1 : n, u = j ? n - cols : n, v = j < rows - 1 ? n + cols : n;
    // Tangents across and along the sheared grid.
    const ax = X[r] - X[l], ay = Y[r] - Y[l], bx = X[v] - X[u], by = Y[v] - Y[u], bz = -(v - u) / cols * DZ;
    let px = ay * bz, py = -ax * bz, pz = ax * by - ay * bx;
    const m = 1 / Math.hypot(px, py, pz); nx[n] = px * m; ny[n] = py * m; nz[n] = pz * m;
  }
  const u8 = (v) => Math.round(clamp(v) * 255);
  for (let c0 = 0; c0 < rows - 1; c0 += CHUNK) {
    const nv = (CHUNK + 1) * cols, pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 4), mix = new Uint8Array(nv * 4), idx = [];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let j = 0; j <= CHUNK; j++) for (let i = 0; i < cols; i++) {
      const n = (c0 + j) * cols + i, m = j * cols + i;
      pos[m * 3] = X[n]; pos[m * 3 + 1] = Y[n]; pos[m * 3 + 2] = z0 - (c0 + j) * DZ;
      nrm[m * 4] = nx[n] * 127; nrm[m * 4 + 1] = ny[n] * 127; nrm[m * 4 + 2] = nz[n] * 127;
      mix[m * 4] = u8(1 - edge[n] / 14); mix[m * 4 + 1] = u8(rock[n]); mix[m * 4 + 2] = u8(sand[n]); mix[m * 4 + 3] = u8(grass[n]);
      if (X[n] < x0) x0 = X[n]; if (X[n] > x1) x1 = X[n]; if (Y[n] < y0) y0 = Y[n]; if (Y[n] > y1) y1 = Y[n];
    }
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < cols - 1; i++) {
      const a = (c0 + j) * cols + i, m = j * cols + i, sum = level[a] + level[a + 1] + level[a + cols] + level[a + cols + 1];
      // Open the hillside where a tunnel goes in.
      if (sum > 0 && sum < 4 && Math.min(edge[a], edge[a + 1], edge[a + cols], edge[a + cols + 1]) < 2.2) continue;
      if ((i + j) & 1) idx.push(m, m + 1, m + cols, m + 1, m + cols + 1, m + cols); else idx.push(m, m + 1, m + cols + 1, m, m + cols + 1, m + cols);
    }
    chunks.push({ pos, nrm, mix, idx: new Uint16Array(idx), min: [x0, y0, z0 - (c0 + CHUNK) * DZ], max: [x1, y1, z0 - c0 * DZ] });
  }

  // Height of the ground mesh as drawn, so props never float or sink.
  const gridAt = (x, z, o) => {
    const fj = clamp((z0 - z) / DZ, 0, rows - 1.001), j = fj | 0, t = fj - j;
    const pick = (row) => {
      const b0 = row * cols; let a = 0, b = cols - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (X[b0 + m] < x) a = m; else b = m; }
      const f = clamp((x - X[b0 + a]) / (X[b0 + b] - X[b0 + a])), p = b0 + a, q = b0 + b;
      return [lerp(Y[p], Y[q], f), lerp(rock[p], rock[q], f), lerp(grass[p], grass[q], f), lerp(edge[p], edge[q], f), lerp(ny[p], ny[q], f)];
    };
    const a = pick(j), b = pick(j + 1);
    o.y = lerp(a[0], b[0], t); o.rock = lerp(a[1], b[1], t); o.grass = lerp(a[2], b[2], t); o.e = lerp(a[3], b[3], t); o.up = lerp(a[4], b[4], t);
    return o;
  };

  // --- grass band: height and density in a strip that follows the road ----------------------
  const band = new Float32Array(rows * BAND * 2), G = {};
  for (let j = 0; j < rows; j++) for (let i = 0; i < BAND; i++) {
    const x = centre[j] + (i - BAND / 2 + 0.5) * BAND_STEP; gridAt(x, z0 - j * DZ, G);
    const n = (j * BAND + i) * 2;
    band[n] = G.y; band[n + 1] = G.grass * smooth(1.5, 2.6, G.e) * smooth(0.72, 0.9, G.up);
  }

  // --- barriers -------------------------------------------------------------------------------
  const kind = BARRIER[stage.land];
  const barrierFor = (path, branch, side) => {
    const a = new Uint8Array(path.n);
    if (!kind) return a;
    for (let i = 0; i < path.n; i += 4) {
      path.at(i * 2, P);
      const probe = (e) => { const d = side * (P.hw + e); return ground(P.x + Math.cos(P.h) * d, P.z + Math.sin(P.h) * d, branch ? split + i * 2 : i * 2); };
      let need = kind === 4 || kind === 5;
      if (!need) for (const e of [9, 14, 20]) if (probe(e).h < P.y - (e < 10 ? 1.6 : 3.2)) need = true;
      // The outside of sharp bends gets one too.
      if (P.k * side < -0.0042) need = true;
      if (stage.bridge && !branch && i * 2 > stage.bridge[0] - 24 && i * 2 < stage.bridge[1] + 24) need = true;
      for (let k = i; k < Math.min(path.n, i + 4); k++) a[k] = need ? kind : 0;
    }
    // Close short gaps, drop short pieces, keep fork openings and tunnels clear.
    const run = (v, min) => { let s = 0; for (let i = 1; i <= path.n; i++) if (i === path.n || (a[i] > 0) !== (a[s] > 0)) { if ((a[s] > 0) === v && i - s < min && s > 0 && i < path.n) a.fill(v ? 0 : kind, s, i); s = i; } };
    run(false, 24); run(true, 16);
    if (branch) { for (let i = 0; i < path.n; i++) if (i * 2 > FORK.mouth - 4 || (side === (path === left ? 1 : -1) && i * 2 < 90)) a[i] = 0; } else if (!stage.first) a.fill(0, 0, (TUNNEL_IN + 6) / 2);
    return a;
  };
  const barriers = { trunk: { l: barrierFor(trunk, false, -1), r: barrierFor(trunk, false, 1) } };
  if (branches) for (const [n, p] of [['left', left], ['right', right]]) barriers[n] = { l: barrierFor(p, true, -1), r: barrierFor(p, true, 1) };

  // --- props ----------------------------------------------------------------------------------
  const lists = {}, hits = { trunk: [], left: [], right: [] };
  const put = (sp, x, y, z, w, yaw, tint, a = 0, b = 0) => (lists[sp] || (lists[sp] = [])).push(x, y, z, w, yaw, tint, a, b);
  const bump = (name, s, d, r, hard = 1) => hits[name].push(s, d, r, hard);
  const segments = [{ name: 'trunk', p: trunk, s0: tunnelStart ? TUNNEL_IN + 8 : 20, s1: trunk.len }];
  if (branches) { segments.push({ name: 'left', p: left, s0: 30, s1: FORK.mouth - 6 }, { name: 'right', p: right, s0: 30, s1: FORK.mouth - 6 }); }
  const nearest = (x, z, g) => { // smallest distance beyond the edge of any road
    trunk.locate(x, z, g, 4, locT);
    if (!branches || locT.s < split) { trunk.at(locT.s, P); return Math.abs(locT.d) - P.hw; }
    left.locate(x, z, locT.s - split, 4, locL); right.locate(x, z, locT.s - split, 4, locR);
    return Math.min(Math.abs(locL.d), Math.abs(locR.d)) - HALF;
  };
  const Q = {}, W = {};
  const world = (seg, s, d) => { seg.p.at(s, Q); W.x = Q.x + Math.cos(Q.h) * d; W.z = Q.z + Math.sin(Q.h) * d; W.g = seg.name === 'trunk' ? s : split + s; return W; };
  const span1 = (a) => a[0] + (a[1] - a[0]) * R();

  function place(rule, seg, s, d, opt = {}) {
    if (stage.bridge && seg.name === 'trunk' && s > stage.bridge[0] - 6 && s < stage.bridge[1] + 6 && rule.kind === 'row') return false;
    for (const [at, w] of [[stage.viaduct, 13], [stage.arch, 16]]) if (at && Math.abs(s - at) < w) return false;
    const w = world(seg, s, d), x = w.x, z = w.z;
    const e = nearest(x, z, w.g), k = opt.scale ?? span1(rule.scale);
    // Big solid things keep their whole width off the tarmac.
    if (rule.solid && e < rule.solid * k * 0.8 + 0.7) return false;
    if (e < Math.min(rule.e ? (Array.isArray(rule.e) ? rule.e[0] : rule.e) : 2, 2.2) - 0.4) return false;
    const g = gridAt(x, z, G);
    if (rule.rock !== undefined && g.rock > rule.rock) return false;
    if (rule.h && (g.y < rule.h[0] || g.y > rule.h[1])) return false;
    if (g.up < (rule.up ?? 0.62)) return false;
    // Nothing sits under water unless it is meant to.
    if (!rule.h && !rule.float && g.y < 0.35 && stage.land !== 'city' && stage.land !== 'salt' && stage.land !== 'marsh') return false;
    if (rule.gap) { const l = lists[rule.sp] || []; for (let i = Math.max(0, l.length - 8 * 60); i < l.length; i += 8) if ((l[i] - x) ** 2 + (l[i + 2] - z) ** 2 < rule.gap ** 2) return false; }
    const yaw = opt.yaw ?? R() * 6.2832;
    put(rule.sp, x, rule.float ? 0 : g.y, z, k, yaw, R(), opt.a ?? (R() - 0.5) * 0.12, opt.b ?? (R() - 0.5) * 0.12);
    if (rule.solid && e < 24) {
      const inTrunk = !branches || locT.s < split;
      if (inTrunk) bump('trunk', locT.s, locT.d, rule.solid * k);
      else if (Math.abs(locL.d) < Math.abs(locR.d)) bump('left', locL.s, locL.d, rule.solid * k); else bump('right', locR.s, locR.d, rule.solid * k);
    }
    return true;
  }

  const kinds = {
    spread(rule, seg) {
      const count = Math.round(((seg.s1 - seg.s0) / 100) * rule.per100);
      for (let i = 0; i < count; i++) {
        const s = seg.s0 + R() * (seg.s1 - seg.s0), side = rule.side || (R() < 0.5 ? -1 : 1);
        seg.p.at(s, Q);
        const d = side * (Q.hw + rule.e[0] + (rule.e[1] - rule.e[0]) * R() ** rule.near);
        const w = world(seg, s, d);
        if (rule.mask && noise2(w.x / rule.mask[0], w.z / rule.mask[0], seed + rule.sp.length * 13) + (R() - 0.5) * 0.3 < rule.mask[1]) continue;
        place(rule, seg, s, d);
      }
    },
    row(rule, seg) {
      for (const side of rule.side ? [rule.side] : [-1, 1]) for (let s = Math.ceil(seg.s0 / rule.step) * rule.step + rule.step / 2; s < seg.s1; s += rule.step) {
        if (rule.mask && noise2(s / rule.mask[0], side * 5.5, seed + rule.sp.length * 13) < rule.mask[1]) continue;
        seg.p.at(s, Q);
        place(rule, seg, s + (R() - 0.5) * (rule.jitter || 0), side * (Q.hw + rule.e + (R() - 0.5) * (rule.jitter || 0)), { yaw: rule.jitter ? undefined : -Q.h + (side > 0 ? Math.PI : 0), a: rule.jitter ? undefined : 0, b: rule.jitter ? undefined : 0 });
      }
    },
    village(rule, seg) {
      if (seg.name !== 'trunk') return;
      const usable = seg.s1 - seg.s0 - 420;
      for (let g = 0; g < rule.groups; g++) {
        const s0 = seg.s0 + 160 + ((g + 0.2 + R() * 0.6) / rule.groups) * usable, side = rule.side || (R() < 0.5 ? -1 : 1), e0 = span1(rule.e), placed = [];
        for (let i = 0; i < rule.per * 3 && placed.length < rule.per; i++) {
          const a = R() * 6.2832, q = Math.sqrt(R()) * rule.spread, s = s0 + Math.cos(a) * q * 1.3;
          seg.p.at(s, Q);
          const e = e0 + Math.sin(a) * q * 0.8;
          if (e < 11) continue;
          const d = side * (Q.hw + e), w = world(seg, s, d), k = span1(rule.scale);
          if (placed.some((p) => Math.hypot(p[0] - w.x, p[1] - w.z) < 10.5 * k)) continue;
          if (place({ ...rule, up: 0.5 }, seg, s, d, { scale: k, yaw: -Q.h + Math.round(R() * 3) * Math.PI / 2 + (R() - 0.5) * 0.3, a: 0, b: 0 })) placed.push([w.x, w.z]);
        }
      }
    },
    water(rule, seg) {
      if (seg.name !== 'trunk') return;
      for (let i = 0; i < ((seg.s1 - seg.s0) / 100) * rule.per100; i++) {
        const s = seg.s0 + R() * (seg.s1 - seg.s0), w = world(seg, s, rule.side * (HALF + span1(rule.e)));
        if (gridAt(w.x, w.z, G).y > -3.5) continue;
        put(rule.sp, w.x, 0, w.z, span1(rule.scale), R() * 6.28, R());
      }
    },
    vines(rule, seg) {
      // Fields of trained rows. Each field keeps one direction.
      for (let s = seg.s0 + 60; s < seg.s1 - 60; s += 130) for (const side of [-1, 1]) {
        if (noise2(s / 160, side * 3.1, seed + 5) < -0.12) continue;
        const e0 = 9 + R() * 8, deep = 60 + R() * 70, long = 105, turn = (R() - 0.5) * 0.5;
        for (let r = 0; r < deep; r += 3.1) for (let q = 0; q < long; q += 2.1) {
          const w0 = world(seg, s, side * (HALF + e0)), h = Q.h + turn, along = q - long / 2, x = w0.x + Math.sin(h) * along + Math.cos(h) * r * side, z = w0.z - Math.cos(h) * along + Math.sin(h) * r * side;
          if (nearest(x, z, w0.g) < 7) continue;
          const g = gridAt(x, z, G);
          if (g.up < 0.84) continue;
          put('vine', x, g.y, z, 0.9 + R() * 0.25, -h, R(), 0, 0);
        }
      }
    },
    flowers(rule, seg) {
      for (let s = seg.s0 + 120; s < seg.s1 - 40; s += 170) for (const side of [-1, 1]) {
        if (noise2(s / 210, side * 7.7, seed + 9) < 0.08) continue;
        for (let r = 0; r < 42; r += 1.25) for (let q = 0; q < 120; q += 1.15) {
          const w = world(seg, s + q - 60, side * (HALF + 3.6 + r)), jx = (R() - 0.5) * 0.4, jz = (R() - 0.5) * 0.4, x = w.x + jx, z = w.z + jz;
          if (nearest(x, z, w.g) < 3.2) continue;
          const g = gridAt(x, z, G);
          if (g.up < 0.86) continue;
          put('sunflower', x, g.y, z, 0.8 + R() * 0.4, R() * 0.8 - 0.4, R(), 0, 0);
        }
      }
    },
    blocks(rule, seg) {
      // City blocks: back rows are taller. a and b carry height and depth in metres.
      const end = stage.goal ? seg.s1 : seg.s1 - 200;
      for (const [e, wide, h0, h1, side] of [[13, 24, 9, 34, -1], [50, 32, 26, 84, -1], [104, 40, 50, 170, -1], [190, 60, 80, 250, -1], [15, 20, 5, 12, 1]]) {
        for (let s = seg.s0 + 10; s < end; ) {
          const w = wide * (0.7 + R() * 0.6), gap = R() < 0.18 ? 18 : 3 + R() * 5, d = 14 + R() * 14;
          s += w / 2 + gap;
          if (side > 0 && R() < 0.55) { s += 30; continue; }
          const p = world(seg, s, side * (HALF + e + d / 2)), half = Math.max(w, d) * 0.62;
          if (nearest(p.x, p.z, p.g) > half + 4) put('block', p.x, stage.y0 - 0.2, p.z, w, -Q.h, R(), h0 + (h1 - h0) * R() ** 1.6, d);
          s += w / 2;
        }
      }
    },
  };
  for (const rule of SCATTER[stage.land]) for (const seg of segments) kinds[rule.kind](rule, seg);

  // People line the start and the finish.
  const crowd = (s0, s1, n) => { for (let i = 0; i < n; i++) { const s = s0 + R() * (s1 - s0), side = R() < 0.5 ? -1 : 1; trunk.at(s, Q); const w = world(segments[0], s, side * (Q.hw + (kind === 4 || kind === 5 ? 1.9 : 2.6) + R() ** 1.7 * (kind === 5 ? 0.6 : 4.2))), g = gridAt(w.x, w.z, G); if (g.up < 0.6 || g.y < P.y - 30) continue; put('fan' + ((R() * 4) | 0), w.x, kind === 5 ? Math.max(g.y, Q.y - 0.2) : g.y, w.z, 0.92 + R() * 0.16, -Q.h + (side > 0 ? -1 : 1) * 1.57 + (R() - 0.5), R(), 0, 0); } };
  if (stage.first) crowd(168, 268, 170);
  if (roads.finish) crowd(roads.finish - 70, roads.finish + 90, 320);

  // Balloons drift over the vineyards.
  if (stage.land === 'hills') for (let i = 0; i < 11; i++) { const w = world(segments[0], 420 + i * 360 + R() * 160, (R() < 0.5 ? -1 : 1) * (70 + R() * 210)); put('balloon', w.x, gridAt(w.x, w.z, G).y + 34 + R() * 62, w.z, 0.9 + R() * 0.5, R() * 6.28, R()); }
  if (stage.arch) for (const side of [-1, 1]) for (let q = -5; q <= 5; q += 5) bump('trunk', stage.arch + q, side * (HALF + 5.4), 3.2);

  // Sort props along the road, so drawing can take a contiguous slice.
  const scatter = {};
  for (const sp in lists) {
    const a = lists[sp], order = Array.from({ length: a.length / 8 }, (_, i) => i).sort((p, q) => a[q * 8 + 2] - a[p * 8 + 2]), f = new Float32Array(a.length);
    order.forEach((o, i) => { for (let k = 0; k < 8; k++) f[i * 8 + k] = a[o * 8 + k]; });
    scatter[sp] = f;
  }
  // The crash cushion where the fork divides belongs to both branches.
  if (branches) { const g = forkNose(roads); bump('left', g.sl, g.dl, 1.5, 2); bump('right', g.sr, g.dr, 1.5, 2); }
  const colliders = {};
  for (const n in hits) { const a = hits[n], order = Array.from({ length: a.length / 4 }, (_, i) => i).sort((p, q) => a[p * 4] - a[q * 4]), f = new Float32Array(a.length); order.forEach((o, i) => { for (let k = 0; k < 4; k++) f[i * 4 + k] = a[o * 4 + k]; }); colliders[n] = f; }

  return { id, rows, cols, z0, chunks, band, centre, scatter, colliders, barriers };
}

// Where the two branches have parted enough to hold a crash cushion.
export function forkNose({ left, right, trunk }) {
  const P = {}, a = {}, b = {};
  for (let s = 20; s < 160; s += 1) {
    left.at(s, a); right.at(s, b);
    const lx = a.x + Math.cos(a.h) * HALF, lz = a.z + Math.sin(a.h) * HALF, rx = b.x - Math.cos(b.h) * HALF, rz = b.z - Math.sin(b.h) * HALF;
    if (Math.hypot(rx - lx, rz - lz) > 3.4) {
      const x = (lx + rx) / 2, z = (lz + rz) / 2, l = left.locate(x, z, s, 5, {}), r = right.locate(x, z, s, 5, {});
      trunk.at(trunk.len, P);
      return { x, z, y: a.y, h: P.h, sl: l.s, dl: l.d, sr: r.s, dr: r.d };
    }
  }
  return null;
}
