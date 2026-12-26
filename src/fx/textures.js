// Small tiling textures computed once at start-up.
import * as THREE from 'three/webgpu';
import { hash2, TAU } from '../core/math.js';

const N = 256;

// Tiling gradient noise.
function perlin(x, y, p, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, w = (v) => ((v % p) + p) % p;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g = (ix, iy, dx, dy) => { const a = hash2(w(ix), w(iy), seed) * TAU; return Math.cos(a) * dx + Math.sin(a) * dy; };
  const a = g(xi, yi, xf, yf), b = g(xi + 1, yi, xf - 1, yf), c = g(xi, yi + 1, xf, yf - 1), d = g(xi + 1, yi + 1, xf - 1, yf - 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const tileFbm = (x, y, p, oct, seed) => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * perlin(x * p, y * p, p, seed + i * 9); a *= 0.5; p *= 2; } return s; };
function tileCell(x, y, p, seed) {
  x *= p; y *= p; const xi = Math.floor(x), yi = Math.floor(y); let d = 9; const w = (v) => ((v % p) + p) % p;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) d = Math.min(d, Math.hypot(xi + i + hash2(w(xi + i), w(yi + j), seed) - x, yi + j + hash2(w(xi + i), w(yi + j), seed + 3) - y));
  return d;
}
const finish = (data) => {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
};
const b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

// r: broad fbm · g: mid fbm · b: cells · a: fine grain
const noiseData = new Uint8Array(N * N * 4), hgt = new Float32Array(N * N), wav = new Float32Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const u = x / N, v = y / N, i = (y * N + x) * 4;
  const g = tileFbm(u, v, 16, 4, 77);
  noiseData[i] = b8(0.5 + tileFbm(u, v, 4, 5, 1) * 1.15); noiseData[i + 1] = b8(0.5 + g * 1.2); noiseData[i + 2] = b8(tileCell(u, v, 12, 5)); noiseData[i + 3] = b8(0.5 + (hash2(x, y, 3) - 0.5) * 0.7 + g * 0.5);
  // Aggregate for tarmac and stone: packed cells with grit.
  hgt[y * N + x] = Math.min(1, tileCell(u, v, 42, 21) * 1.1) * 0.7 + hash2(x, y, 8) * 0.3;
  wav[y * N + x] = tileFbm(u, v, 6, 5, 31);
}
const normalFrom = (h, k) => {
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y - 1) - at(x, y + 1)) * k, l = 1 / Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    d[i] = b8(nx * l * 0.5 + 0.5); d[i + 1] = b8(ny * l * 0.5 + 0.5); d[i + 2] = b8(l * 0.5 + 0.5); d[i + 3] = b8(at(x, y));
  }
  return finish(d);
};

export const noiseTex = finish(noiseData);
export const gritTex = normalFrom(hgt, 1.3);     // rgb normal, a height
export const waveTex = normalFrom(wav, 9);       // rgb normal, a height

// Soft round and wispy sprites for particles.
export function puffTexture() {
  const S = 128, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r = Math.hypot(u, v), n = tileFbm(x / S, y / S, 5, 4, 61);
    const a = Math.max(0, 1 - r - n * 0.75 * r) ** 1.35, i = (y * S + x) * 4;
    // Shading from the upper left, so puffs read as round.
    const l = 0.72 + 0.28 * (-u * 0.4 - v * 0.7) + n * 0.5;
    d[i] = d[i + 1] = d[i + 2] = b8(l); d[i + 3] = b8(Math.min(1, a * 1.5));
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
