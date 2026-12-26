// A small offline synthesiser: FM and subtractive voices, drums, chorus, reverb, mastering.
export const SR = 44100;
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function rng(s) { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Bus { constructor(n) { this.l = new Float32Array(n); this.r = new Float32Array(n); this.n = n; } }

const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
const adsr = (t, len, a, d, s, r) => { let v = t < a ? t / a : s + (1 - s) * Math.exp(-(t - a) / d); if (t > len) v *= Math.exp(-(t - len) / r); return v; };

// Analogue-style voice: detuned saws or pulses through a resonant low-pass with its own envelope.
export function analog(bus, at, len, m, vel, o = {}) {
  const { waves = 3, detune = 0.09, spread = 0.7, pulse = 0, sub = 0, cut = 2200, env = 2600, dec = 0.35, res = 0.25, a = 0.01, d = 0.4, s = 0.7, r = 0.12, vib = 0, vibRate = 5.6, vibDelay = 0.22, from = null, glide = 0.05, pan = 0, gain = 0.2, noise = 0, track = 0.4, seed = 1 } = o, R = rng(seed + m * 31 + Math.round(at * 100));
  const i0 = Math.round(at * SR), N = Math.min(bus.n - i0, Math.round((len + r * 6) * SR)), f0 = hz(m), ph = Array.from({ length: waves }, () => R()), dt = Array.from({ length: waves }, (_, k) => 2 ** ((waves > 1 ? (k / (waves - 1) * 2 - 1) * detune : 0) / 12)), pl = [], pr = []; for (let k = 0; k < waves; k++) { const p = clamp(pan + (waves > 1 ? (k / (waves - 1) * 2 - 1) * spread : 0), -1, 1); pl.push(Math.cos((p + 1) * Math.PI / 4)); pr.push(Math.sin((p + 1) * Math.PI / 4)); }
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0, g = 0, sp = 0, vp = 0; const k = 2 - 2 * clamp(res, 0, 0.95), start = from === null ? 0 : (from - m);
  for (let i = 0; i < N; i++) {
    const t = i / SR; let f = f0; if (start && t < glide * 4) f *= 2 ** (start * Math.exp(-t / glide) / 12); if (vib) { vp += vibRate / SR; f *= 2 ** (vib * Math.sin(TAU * vp) * clamp((t - vibDelay) / 0.35, 0, 1) / 12); }
    let l = 0, rr = 0; for (let q = 0; q < waves; q++) { const inc = f * dt[q] / SR; ph[q] += inc; if (ph[q] >= 1) ph[q] -= 1; let v = 2 * ph[q] - 1 - blep(ph[q], inc); if (pulse) { const p2 = (ph[q] + pulse) % 1; v -= 2 * p2 - 1 - blep(p2, inc); } l += v * pl[q]; rr += v * pr[q]; }
    if (sub) { sp += f * 0.5 / SR; const v = Math.sin(TAU * sp) * sub * waves * 0.7; l += v; rr += v; } if (noise) { const v = (R() * 2 - 1) * noise; l += v; rr += v; }
    if ((i & 15) === 0) { const fc = clamp((cut + env * vel * Math.exp(-t / dec)) * 2 ** ((m - 60) / 12 * track), 60, 17000); g = Math.tan(Math.PI * fc / SR); }
    const h = 1 / (1 + g * (g + k)), v3 = l - a2, v1 = h * (a1 + g * v3), v2 = a2 + g * v1; a1 = 2 * v1 - a1; a2 = 2 * v2 - a2; const w3 = rr - b2, w1 = h * (b1 + g * w3), w2 = b2 + g * w1; b1 = 2 * w1 - b1; b2 = 2 * w2 - b2;
    const e = adsr(t, len, a, d, s, r) * vel * gain / Math.sqrt(waves); bus.l[i0 + i] += v2 * e; bus.r[i0 + i] += w2 * e;
  }
}

// Frequency modulation: [ratio, index, index decay, level, level decay, carrier ratio].
export function fm(bus, at, len, m, vel, ops, { a = 0.002, r = 0.08, gain = 0.3, pan = 0, trem = 0, vib = 0 } = {}) {
  const i0 = Math.round(at * SR), f = hz(m), N = Math.min(bus.n - i0, Math.round((len + r * 7) * SR)), w = TAU * f / SR, gl = Math.cos((clamp(pan, -1, 1) + 1) * Math.PI / 4), gr = Math.sin((clamp(pan, -1, 1) + 1) * Math.PI / 4);
  for (let i = 0; i < N; i++) { const t = i / SR; let y = 0; const pv = vib ? vib * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 3) : 0; for (const [ra, ix, id, lv, ld, ca = 1] of ops) y += lv * Math.exp(-t / ld) * Math.sin(w * ca * i + pv + ix * (0.35 + 0.65 * vel) * Math.exp(-t / id) * Math.sin(w * ra * i)); let e = Math.min(1, t / a); if (t > len) e *= Math.exp(-(t - len) / r); y *= e * vel * gain; const q = trem ? trem * Math.sin(TAU * 5.1 * (at + t)) : 0; bus.l[i0 + i] += y * gl * (1 + q); bus.r[i0 + i] += y * gr * (1 - q); }
}
export const EP = [[1, 1.1, 0.9, 0.7, 1.6], [14, 0.32, 0.09, 0.42, 1.1]], EPB = [[1, 1.8, 0.5, 0.7, 1.2], [14, 0.5, 0.06, 0.4, 0.8]], MARIMBA = [[4, 0.7, 0.05, 0.9, 0.28], [1, 0.3, 0.2, 0.2, 0.5]], STEEL = [[1, 1.3, 0.22, 0.62, 0.65], [2.01, 0.9, 0.3, 0.30, 0.5, 2], [5.4, 0.5, 0.07, 0.14, 0.3]], BELL = [[3.5, 1.6, 0.9, 0.5, 1.5], [1, 0.2, 1, 0.4, 1.2, 2]], SLAP = [[1, 3.2, 0.055, 0.8, 0.55], [2, 1.2, 0.10, 0.35, 0.4], [7, 1.4, 0.018, 0.3, 0.10]], FBASS = [[1, 2.1, 0.12, 0.85, 0.8], [0.5, 0.6, 0.3, 0.3, 0.7]], CLAV = [[3, 1.7, 0.10, 0.6, 0.22], [8, 1.2, 0.03, 0.35, 0.12]];

// Plucked string.
export function pluck(bus, at, len, m, vel, { bright = 0.5, pan = 0, gain = 0.4, seed = 3 } = {}) {
  const i0 = Math.round(at * SR), P = SR / hz(m), L = Math.floor(P - 0.5), fr = P - 0.5 - L, buf = new Float32Array(L + 2), R = rng(seed + i0), N = Math.min(bus.n - i0, Math.round((len + 0.25) * SR)); let lp = 0; for (let i = 0; i < L + 2; i++) { lp += (R() * 2 - 1 - lp) * (0.25 + bright * 0.6); buf[i] = lp; }
  let p = 0, prev = 0; const gl = Math.cos((pan + 1) * Math.PI / 4) * vel * gain, gr = Math.sin((pan + 1) * Math.PI / 4) * vel * gain, n = L + 1;
  for (let i = 0; i < N; i++) { const x = buf[p], y = buf[(p + 1) % n], v = x + (y - x) * fr; buf[p] = (v * 0.5 + prev * 0.5) * 0.9965; prev = v; p = (p + 1) % n; const e = i / SR > len ? Math.exp(-(i / SR - len) / 0.05) : 1; bus.l[i0 + i] += v * gl * e; bus.r[i0 + i] += v * gr * e; }
}

// --- drums: each made once, then stamped in --------------------------------------------------------
const make = (sec, fn) => { const d = new Float32Array(Math.round(sec * SR)); fn(d); return d; };
const R0 = rng(77), noise = () => R0() * 2 - 1;
function hp(d, f) { const a = Math.exp(-TAU * f / SR); let x1 = 0, y = 0; for (let i = 0; i < d.length; i++) { y = a * (y + d[i] - x1); x1 = d[i]; d[i] = y; } return d; }
function lpf(d, f) { const a = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < d.length; i++) { y += (d[i] - y) * a; d[i] = y; } return d; }
const metal = (sec, dec, f) => lpf(lpf(hp(make(sec, (d) => { const fs = [2.0, 3.0, 4.16, 5.43, 6.79, 8.21].map((q) => q * 40 * f), p = fs.map(() => R0()); for (let i = 0; i < d.length; i++) { let v = 0; for (let k = 0; k < 6; k++) { p[k] = (p[k] + fs[k] * 5.3 / SR) % 1; v += p[k] < 0.5 ? 1 : -1; } d[i] = (v / 6 * 0.6 + noise() * 0.5) * Math.exp(-i / SR / dec); } }), 5600), 9500), 11000);
export const KIT = {
  kick: make(0.42, (d) => { let p = 0; for (let i = 0; i < d.length; i++) { const t = i / SR; p += (55 + 125 * Math.exp(-t / 0.028) + 500 * Math.exp(-t / 0.004)) / SR; d[i] = Math.tanh(1.7 * Math.sin(TAU * p) * Math.exp(-t / 0.16)) + noise() * 0.22 * Math.exp(-t / 0.003); } }),
  snare: make(0.34, (d) => { const n = hp(make(0.34, (q) => { for (let i = 0; i < q.length; i++) q[i] = noise() * Math.exp(-i / SR / 0.105); }), 1500); let p = 0; for (let i = 0; i < d.length; i++) { const t = i / SR; p += (182 + 70 * Math.exp(-t / 0.012)) / SR; d[i] = Math.tanh(0.75 * Math.sin(TAU * p) * Math.exp(-t / 0.075) + n[i] * 0.95); } }),
  rim: make(0.07, (d) => { for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] = (Math.sin(TAU * 1680 * t) + Math.sin(TAU * 2350 * t) * 0.7) * Math.exp(-t / 0.009) * 0.8; } }),
  clap: hp(make(0.3, (d) => { for (let i = 0; i < d.length; i++) { const t = i / SR; let e = 0; for (const q of [0, 0.011, 0.022, 0.032]) if (t >= q) e = Math.max(e, Math.exp(-(t - q) / (q === 0.032 ? 0.09 : 0.008))); d[i] = noise() * e; } }), 900),
  hat: metal(0.10, 0.026, 1), open: metal(0.42, 0.15, 1), shaker: hp(make(0.11, (d) => { for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] = noise() * Math.min(1, t / 0.018) * Math.exp(-t / 0.032) * 0.8; } }), 5200), ride: metal(1.1, 0.42, 0.72), crash: metal(2.4, 0.85, 0.82),
  cow: make(0.26, (d) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a = (a + 562 / SR) % 1; b = (b + 845 / SR) % 1; d[i] = ((a < 0.5 ? 1 : -1) + (b < 0.5 ? 1 : -1)) * 0.32 * (Math.exp(-i / SR / 0.012) * 0.6 + Math.exp(-i / SR / 0.075) * 0.5); } }),
};
const skin = (f, dec, slap) => make(dec * 5, (d) => { let p = 0; for (let i = 0; i < d.length; i++) { const t = i / SR; p += f * (1 + 0.35 * Math.exp(-t / 0.013)) / SR; d[i] = Math.sin(TAU * p) * Math.exp(-t / dec) + noise() * slap * Math.exp(-t / 0.007); } });
KIT.congaL = skin(172, 0.13, 0.12); KIT.congaH = skin(236, 0.095, 0.16); KIT.slapC = skin(318, 0.034, 0.65); KIT.tomL = skin(92, 0.2, 0.25); KIT.tomM = skin(128, 0.17, 0.25); KIT.tomH = skin(176, 0.14, 0.25); KIT.timb = skin(405, 0.09, 0.30);
export function hit(bus, at, name, vel = 1, pan = 0) { const d = KIT[name], i0 = Math.round(at * SR), n = Math.min(d.length, bus.n - i0), l = vel * Math.cos((pan + 1) * Math.PI / 4) * 1.3, r = vel * Math.sin((pan + 1) * Math.PI / 4) * 1.3; for (let i = 0; i < n; i++) { bus.l[i0 + i] += d[i] * l; bus.r[i0 + i] += d[i] * r; } }

// --- effects -------------------------------------------------------------------------------------------
export function chorus(b, mix = 0.5, rate = 0.6, depth = 0.0028) { const L = Math.round(0.03 * SR), dl = new Float32Array(L), dr = new Float32Array(L); let p = 0; for (let i = 0; i < b.n; i++) { dl[p] = b.l[i]; dr[p] = b.r[i]; const q = TAU * rate * i / SR, rd = (buf, d) => { let x = p - d * SR; x -= Math.floor(x / L) * L; const k = x | 0, f = x - k; return buf[k] * (1 - f) + buf[(k + 1) % L] * f; }; const wl = rd(dl, 0.011 + depth * Math.sin(q)) + rd(dr, 0.015 + depth * Math.sin(q * 1.31 + 2)) * 0.6, wr = rd(dr, 0.012 + depth * Math.sin(q + 1.8)) + rd(dl, 0.016 + depth * Math.sin(q * 1.27 + 4)) * 0.6; b.l[i] = b.l[i] * (1 - mix * 0.4) + wl * mix * 0.65; b.r[i] = b.r[i] * (1 - mix * 0.4) + wr * mix * 0.65; p = (p + 1) % L; } return b; }
export function delay(b, out, time, fb = 0.36, mix = 0.3) { const L = Math.round(time * SR), l = new Float32Array(L), r = new Float32Array(L); let p = 0, a = 0, c = 0; for (let i = 0; i < b.n; i++) { const x = l[p], y = r[p]; a += (x - a) * 0.42; c += (y - c) * 0.42; out.l[i] += x * mix; out.r[i] += y * mix; l[p] = (b.l[i] + b.r[i]) * 0.5 + c * fb; r[p] = a * fb * 1.6; p = (p + 1) % L; } }
export function reverb(b, out, { size = 1, decay = 1.8, damp = 0.35, mix = 0.2, pre = 0.018, gate = 0 } = {}) {
  const T = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((v) => Math.round(v * size * 1.55)), bufs = T.map((n) => new Float32Array(n)), pt = T.map(() => 0), lp = new Float32Array(8), g = T.map((n) => 10 ** (-3 * n / SR / decay)), PL = Math.max(1, Math.round(pre * SR)), pb = new Float32Array(PL); let pp = 0, h1 = 0, h2 = 0, env = 0; const v = new Float32Array(8);
  for (let i = 0; i < b.n; i++) { const inp = pb[pp]; pb[pp] = (b.l[i] + b.r[i]) * 0.5; pp = (pp + 1) % PL; h1 += (inp - h1) * 0.02; const x = inp - h1; let sum = 0; for (let k = 0; k < 8; k++) { const y = bufs[k][pt[k]]; lp[k] += (y - lp[k]) * (1 - damp); v[k] = lp[k] * g[k]; sum += v[k]; } sum *= 0.25; let l = 0, r = 0; for (let k = 0; k < 8; k++) { bufs[k][pt[k]] = x * (k & 1 ? 0.5 : -0.5) + v[k] - sum; pt[k] = (pt[k] + 1) % T[k]; if (k & 1) l += v[k] * (k & 2 ? 1 : -1); else r += v[k] * (k & 2 ? 1 : -1); } let q = mix; if (gate) { env = Math.max(Math.abs(inp), env * Math.exp(-1 / (gate * SR))); q *= env > 0.04 ? 1 : env / 0.04; } out.l[i] += l * q; out.r[i] += r * q; } void h2;
}
export const add = (out, b, g = 1) => { for (let i = 0; i < out.n; i++) { out.l[i] += b.l[i] * g; out.r[i] += b.r[i] * g; } };
// Ducks a bus under the kick.
export function duck(b, times, depth = 0.35, rel = 0.16) { const e = new Float32Array(b.n).fill(1); for (const t of times) { const i0 = Math.round(t * SR), n = Math.min(b.n - i0, Math.round(rel * 4 * SR)); for (let i = 0; i < n; i++) e[i0 + i] = Math.min(e[i0 + i], 1 - depth * Math.exp(-i / SR / rel)); } for (let i = 0; i < b.n; i++) { b.l[i] *= e[i]; b.r[i] *= e[i]; } }

// Low cut, a little air, glue compression, soft clip, and a look-ahead limiter.
export function master(b, { target = 0.155, air = 0, wide = 1.5, soft = 0.42 } = {}) {
  for (let i = 0; i < b.n; i++) { const m = (b.l[i] + b.r[i]) / 2, d = (b.l[i] - b.r[i]) / 2 * wide; b.l[i] = m + d; b.r[i] = m - d; }
  for (const c of [b.l, b.r]) { let x1 = 0, y = 0, lo = 0, h1 = 0, h2 = 0; const a = Math.exp(-TAU * 42 / SR), q = 1 - Math.exp(-TAU * 6200 / SR); for (let i = 0; i < c.length; i++) { y = a * (y + c[i] - x1); x1 = c[i]; lo += (y - lo) * 0.55; const v = y + (y - lo) * air; h1 += (v - h1) * q; h2 += (h1 - h2) * q; c[i] = h2 + (v - h2) * soft; } } // the shelf takes the fizz off the cymbals
  let e = 0; for (let i = 0; i < b.n; i++) { const p = Math.max(Math.abs(b.l[i]), Math.abs(b.r[i])); e += (p - e) * (p > e ? 0.004 : 0.00012); const g = e > 0.32 ? (0.32 / e) ** 0.42 : 1; b.l[i] *= g; b.r[i] *= g; }
  let s = 0; for (let i = 0; i < b.n; i += 7) s += b.l[i] ** 2 + b.r[i] ** 2; const k = target / Math.sqrt(s / (b.n / 7) / 2); for (const c of [b.l, b.r]) for (let i = 0; i < c.length; i++) { const x = c[i] * k; c[i] = Math.abs(x) < 0.6 ? x : Math.sign(x) * (0.6 + 0.4 * Math.tanh((Math.abs(x) - 0.6) / 0.4)); }
  const LA = 88; let g = 1; for (let i = 0; i < b.n; i++) { let p = 0; for (let q = 0; q <= LA; q += 8) { const j = Math.min(b.n - 1, i + q); p = Math.max(p, Math.abs(b.l[j]), Math.abs(b.r[j])); } const w = p > 0.89 ? 0.89 / p : 1; g += (w - g) * (w < g ? 0.06 : 0.0004); b.l[i] *= g; b.r[i] *= g; }
}
