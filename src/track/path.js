// A road as a table of poses every DS metres. Forward is −Z at heading 0; heading grows to the
// right; `d` is the distance from the centre line, positive to the right. Shared with the worker.
import { clamp, DEG, smooth } from '../core/math.js';

export const DS = 2;
export const HALF = 7;          // half width of a normal three-lane road
export const LANE = 4.2;
const RAMP = 0.3;               // share of a bend spent easing in, and again easing out

export class Path {
  constructor(n) {
    this.n = n; this.len = (n - 1) * DS;
    for (const k of ['x', 'y', 'z', 'h', 'k', 'g', 'b', 'hw']) this[k] = new Float32Array(n);
  }

  // Interpolated pose. Reuses `o` to avoid garbage in the frame loop.
  at(s, o = {}) {
    const f = clamp(s / DS, 0, this.n - 1.0001), i = f | 0, t = f - i, j = i + 1;
    o.x = this.x[i] + (this.x[j] - this.x[i]) * t; o.y = this.y[i] + (this.y[j] - this.y[i]) * t; o.z = this.z[i] + (this.z[j] - this.z[i]) * t;
    o.h = this.h[i] + (this.h[j] - this.h[i]) * t; o.k = this.k[i] + (this.k[j] - this.k[i]) * t; o.g = this.g[i] + (this.g[j] - this.g[i]) * t;
    o.b = this.b[i] + (this.b[j] - this.b[i]) * t; o.hw = this.hw[i] + (this.hw[j] - this.hw[i]) * t;
    // Before the start and past the end the road carries on straight.
    const over = s < 0 ? s : s > this.len ? s - this.len : 0;
    if (over) { o.x += Math.sin(o.h) * over; o.z -= Math.cos(o.h) * over; o.y += o.g * over; }
    return o;
  }

  // Closest road position to a world point, searched from a first guess.
  locate(x, z, s, iters = 4, o = LOC) {
    let d = 0;
    for (let i = 0; i < iters; i++) {
      this.at(s, POSE);
      const sh = Math.sin(POSE.h), ch = Math.cos(POSE.h), dx = x - POSE.x, dz = z - POSE.z;
      const along = dx * sh - dz * ch;
      d = dx * ch + dz * sh;
      s += clamp(along / clamp(1 - POSE.k * d, 0.35, 3), -60, 60);
    }
    o.s = s; o.d = d;
    return o;
  }

  // Road position whose z equals the given one. Roads never turn past ±65°, so z always falls along s.
  atZ(z) {
    let a = 0, b = this.n - 1;
    if (z >= this.z[0]) return (this.z[0] - z) / Math.cos(this.h[0]);
    if (z <= this.z[b]) return this.len + (this.z[b] - z) / Math.cos(this.h[b]);
    while (b - a > 1) { const m = (a + b) >> 1; if (this.z[m] > z) a = m; else b = m; }
    return (a + (this.z[a] - z) / (this.z[a] - this.z[b])) * DS;
  }
}
const LOC = {}, POSE = {};

// Bends: [length, turn in degrees (right is positive), rise in metres]. Height eases between
// segments, so an up followed by a down makes a crest.
export function buildPath(segs, from = {}, width = () => HALF) {
  const total = segs.reduce((a, s) => a + s[0], 0), n = Math.round(total / DS) + 1;
  const p = new Path(n);
  let x = from.x || 0, y0 = from.y || 0, z = from.z || 0, h = from.h || 0, si = 0, start = 0;
  p.segs = [];
  let acc = 0;
  for (const s of segs) { p.segs.push({ s0: acc, s1: acc + s[0], turn: s[1], rise: s[2] || 0 }); acc += s[0]; }
  for (let i = 0; i < n; i++) {
    const s = i * DS;
    while (si < segs.length - 1 && s >= start + segs[si][0]) { y0 += segs[si][2] || 0; start += segs[si][0]; si++; }
    const [l, turn, rise = 0] = segs[si], t = clamp((s - start) / l);
    const K = (turn * DEG) / (l * (1 - RAMP));
    const k = K * smooth(0, RAMP, t) * smooth(0, RAMP, 1 - t);
    p.x[i] = x; p.z[i] = z; p.h[i] = h; p.k[i] = k; p.hw[i] = width(s);
    p.y[i] = y0 + rise * (0.5 - 0.5 * Math.cos(Math.PI * t));
    const hm = h + k * DS * 0.5;
    x += Math.sin(hm) * DS; z -= Math.cos(hm) * DS; h += k * DS;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    p.g[i] = (p.y[b] - p.y[a]) / ((b - a) * DS);
    p.b[i] = clamp(p.k[i] * 16, -0.085, 0.085);
  }
  return p;
}

// Tunnel lamps repeat every 12 m, so tunnel distances are multiples of 12: the world can then be
// swapped inside one without a visible step. SWAP: branch position where the next stage takes over,
// and how far back its own road position is.
export const FORK = { widen: 180, hold: 130, bend: 230, angle: 36, tunnel: 420, mouth: 252 };
export const TUNNEL_IN = 170;   // metres of tunnel before a stage opens out
export const SWAP = { at: 402, back: 384 };

// Roads of one stage: a trunk, and for stages that fork, a left and a right branch.
export function buildRoads(stage) {
  const lead = stage.first ? [[260, 0, 0]] : [[TUNNEL_IN + 60, 0, 0]];
  const y = stage.y0 || 0;
  if (stage.goal) {
    // The run-out is long enough to stop in, then the finish scene.
    const main = buildPath([...lead, ...stage.road, [360, 0, 0], [420, 0, 0]], { y });
    return { trunk: main, finish: main.len - 420, len: main.len };
  }
  const body = [...lead, ...stage.road].reduce((a, s) => a + s[0], 0);
  const split = body + FORK.widen + FORK.hold;
  const trunk = buildPath([...lead, ...stage.road, [FORK.widen, 0, 0], [FORK.hold, 0, 0]], { y }, (s) => HALF + HALF * smooth(body, body + FORK.widen, s));
  const e = trunk.at(trunk.len);
  const branch = (side) => {
    const p = buildPath([[FORK.bend, FORK.angle * side, 0], [22, 0, 0], [FORK.tunnel, 0, 0]],
      { x: e.x + Math.cos(e.h) * HALF * side, z: e.z + Math.sin(e.h) * HALF * side, y: e.y, h: e.h });
    p.mouth = FORK.mouth;
    return p;
  };
  return { trunk, left: branch(-1), right: branch(1), split, len: split + FORK.mouth };
}
