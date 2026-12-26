// Turns the solid models in tools/cars/ into compact meshes: assets/data/cars.bin
//   node tools/bake-cars.mjs [name ...]   (named cars are rebuilt, the rest are kept)
// Format: "SCAR", u32 header length, JSON header, then per mesh: int16 xyz+pad, int8 normal+material,
// u8 occlusion+3 spare, u16 indices. Positions are quantised over ±QUANT metres.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CARS, wheel } from './cars/cars.mjs';
import { mesh, simplify } from './cars/sdf.mjs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const QUANT = 6.5, file = new URL('../assets/data/cars.bin', import.meta.url), only = process.argv.slice(2);

function build(parts, scale, solids) {
  const P = [], N = [], A = [], I = [];
  for (const q of parts) {
    const m = simplify(mesh(q.f, q.box, q.h), Math.max(12, Math.round(q.tris * scale))), seen = new Map(), nv = m.P.length / 3, ao = new Float32Array(nv).fill(-1);
    // Occlusion: walk out along the normal and see how much solid is close by.
    const occ = (i) => { if (ao[i] >= 0) return ao[i]; const x = m.P[i * 3], y = m.P[i * 3 + 1], l = m.P[i * 3 + 2], n = [m.N[i * 3], m.N[i * 3 + 1], m.N[i * 3 + 2]]; let o = 0, w = 1; for (const t of [0.02, 0.05, 0.1, 0.18, 0.3]) { let d = 9; for (const s of solids) d = Math.min(d, s(x + n[0] * t, y + n[1] * t, l + n[2] * t)); o += w * Math.max(0, t - d) / t; w *= 0.72; } return (ao[i] = Math.max(0, 1 - o / 2.6) * (n[1] < 0 ? 1 + n[1] * 0.45 * Math.max(0, 1 - y) : 1)); };
    // Material is decided per triangle and vertices are split along the border, so edges stay crisp.
    const put = (i, id) => { const k = i * 32 + id; let v = seen.get(k); if (v === undefined) { v = P.length / 3; seen.set(k, v); P.push(m.P[i * 3], m.P[i * 3 + 1], -m.P[i * 3 + 2]); N.push(m.N[i * 3], m.N[i * 3 + 1], -m.N[i * 3 + 2]); A.push(id, occ(i)); } return v; };
    for (let t = 0; t < m.I.length; t += 3) {
      const v = [m.I[t], m.I[t + 1], m.I[t + 2]], c = [0, 1, 2].map((k) => (m.P[v[0] * 3 + k] + m.P[v[1] * 3 + k] + m.P[v[2] * 3 + k]) / 3), n = [0, 1, 2].map((k) => (m.N[v[0] * 3 + k] + m.N[v[1] * 3 + k] + m.N[v[2] * 3 + k]) / 3), id = q.mat(...c, n);
      I.push(put(v[0], id), put(v[2], id), put(v[1], id)); // forward is −z in the game, which mirrors the mesh
    }
  }
  return { P, N, A, I };
}
function pack({ P, N, A, I }) {
  const n = P.length / 3, pos = new Int16Array(n * 4), nrm = new Int8Array(n * 4), aux = new Uint8Array(n * 4), idx = new Uint16Array(I.length + (I.length & 1));
  if (n > 65535) throw new Error('too many vertices: ' + n);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { pos[i * 4 + k] = Math.round(P[i * 3 + k] / QUANT * 32767); nrm[i * 4 + k] = Math.round(N[i * 3 + k] * 127); } aux[i * 4] = A[i * 2]; aux[i * 4 + 1] = Math.round(Math.min(1, A[i * 2 + 1]) * 255); }
  idx.set(I);
  return { n, m: I.length, data: Buffer.concat([pos, nrm, aux, idx].map((a) => Buffer.from(a.buffer))) };
}

// One car per worker thread: the shapes do not depend on each other.
function bakeCar(i) {
  const c = CARS[i](), out = [], add = (name, g, extra = {}) => { const p = pack(g); out.push({ name, n: p.n, m: p.m, data: p.data, ...extra }); };
  const solids = c.parts.map((q) => q.f), info = { info: { axF: c.p.axF, axR: c.p.axR, rF: c.p.rF, rR: c.p.rR, trackF: c.trackF, trackR: c.trackR, popupAt: c.popupAt, glass: c.glass, axles: c.axles } };
  add(c.name, build(c.parts, 1, solids), info);
  add(c.name + '/lo', build(c.parts.filter((q) => q.tris > 300 || c.plain), c.plain ? 0.28 : 0.13, solids));
  if (c.popups) add(c.name + '/popup', build(c.popups, 1, c.popups.map((q) => q.f)));
  const spokes = c.name === 'vela' ? 5 : c.name === 'kestrel' ? 6 : c.name === 'magna' ? 5 : 8;
  for (const [k, r, w] of [['wheelF', c.p.rF, c.wF], ['wheelR', c.p.rR, c.wR]]) { const q = wheel(r, w, spokes); add(`${c.name}/${k}`, build(q, c.plain ? 0.35 : 1, q.map((s) => s.f))); }
  return out;
}
if (!isMainThread) { parentPort.postMessage(bakeCar(workerData)); process.exit(0); }

const old = new Map();
if (only.length && existsSync(file)) { const b = readFileSync(file), len = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + len)); for (const m of h.meshes) old.set(m.name, { ...m, data: b.subarray(8 + len + m.at, 8 + len + m.at + m.size) }); }
const names = CARS.map((f) => f.name), results = await Promise.all(names.map((name, i) => {
  if (only.length && !only.includes(name) && old.has(name)) return [...old].filter(([k]) => k === name || k.startsWith(name + '/')).map(([, m]) => m);
  return new Promise((res, rej) => new Worker(new URL(import.meta.url), { workerData: i }).once('message', (r) => res(r.map((m) => ({ ...m, data: Buffer.from(m.data) })))).once('error', rej));
}));
const meshes = results.flat();
for (const r of results) console.log(r[0].name, r.map((m) => `${m.name.split('/')[1] || 'body'}:${m.m / 3}`).join(' '));
let at = 0; const head = { quant: QUANT, meshes: meshes.map(({ data, ...m }) => { const o = { ...m, at, size: data.length }; at += data.length; return o; }) };
let json = JSON.stringify(head); while (json.length % 4) json += ' ';
const h = Buffer.alloc(8); h.write('SCAR'); h.writeUInt32LE(json.length, 4);
mkdirSync(new URL('../assets/data/', import.meta.url), { recursive: true });
writeFileSync(file, Buffer.concat([h, Buffer.from(json), ...meshes.map((m) => m.data)]));
console.log('cars.bin', (at / 1024).toFixed(0), 'KB');
