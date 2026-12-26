// Shared maths and deterministic noise. Must not import three: the world worker uses this file,
// and workers have no import map (ADR-0001).

export const TAU = Math.PI * 2, DEG = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const approach = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
export const wrapAngle = (a) => a - TAU * Math.round(a / TAU);
export const mod = (a, n) => ((a % n) + n) % n;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Gradient noise, roughly −1..1.
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (ix, iy, dx, dy) => { const a = hash2(ix, iy, seed) * TAU; return Math.cos(a) * dx + Math.sin(a) * dy; };
  const a = g(xi, yi, xf, yf), b = g(xi + 1, yi, xf - 1, yf), c = g(xi, yi + 1, xf, yf - 1), d = g(xi + 1, yi + 1, xf - 1, yf - 1);
  return 1.5 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}

export function fbm(x, y, oct = 4, seed = 0, gain = 0.5) {
  // `oct` may be fractional: the last octave fades in, so detail can thin out smoothly.
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oct; i++) { const f = Math.min(1, oct - i); s += a * f * noise2(x, y, seed + i * 17); n += a; a *= gain; x = x * 2.03 + 11.7; y = y * 2.03 - 7.3; }
  return s / n;
}

// Sharp crests, 0..1.
export function ridge(x, y, oct = 4, seed = 0) {
  let s = 0, a = 1, n = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let r = 1 - Math.abs(noise2(x, y, seed + i * 31)); r *= r;
    const f = Math.min(1, oct - i); s += a * lerp(0.45, r, f) * w; n += a; w = clamp(r * 1.6); a *= 0.5; x = x * 2.1 + 5.2; y = y * 2.1 + 1.3;
  }
  return s / n;
}

// Cell noise: distance to the nearest feature point and that cell's random value.
export function cells(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const px = xi + i + hash2(xi + i, yi + j, seed), py = yi + j + hash2(xi + i, yi + j, seed + 7);
    const d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; id = hash2(xi + i, yi + j, seed + 13); } else if (d < d2) d2 = d;
  }
  return { d1, d2, id };
}
