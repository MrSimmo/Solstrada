// Every plant, rock and building, built from code. Vertex data:
//   aC: rgb colour, a = how far it bends in the wind (values above 5 mean "spins", for turbines)
//   aK: x light shining through, y glow at night, z shading in the crevices, w = texture cell used
import * as THREE from 'three/webgpu';
import { DEG, hash2, lerp, noise2, rng, smooth, TAU } from '../core/math.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// --- leaf atlas -------------------------------------------------------------------------------
// Four by two cells, drawn once with canvas. Cell 7 is solid white, for things that are not leaves.
export const CELL = { leaf: 0, needle: 1, spruce: 2, fern: 3, reed: 4, flower: 5, palm: 6, solid: 7 };
const CS = 256;

export function leafAtlas() {
  const c = document.createElement('canvas'); c.width = CS * 4; c.height = CS * 2;
  const g = c.getContext('2d', { willReadFrequently: true }), R = rng(42);
  const cell = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * CS + 2, (i >> 2) * CS + 2, CS - 4, CS - 4); g.clip(); g.translate((i % 4) * CS + CS / 2, (i >> 2) * CS + CS / 2); fn(); g.restore(); };
  const shade = (v, warm = 0) => { const q = Math.round(255 * v); return `rgb(${Math.min(255, q + warm)},${q},${Math.round(q * 0.92)})`; };
  const blade = (x, y, a, l, w, v, warm) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = shade(v, warm);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill();
    g.strokeStyle = shade(v * 1.18, warm); g.lineWidth = Math.max(0.7, w * 0.16); g.beginPath(); g.moveTo(l * 0.08, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore();
  };
  // Depth comes from drawing dark leaves first and light ones last.
  cell(CELL.leaf, () => { for (let i = 0; i < 240; i++) { const t = i / 240, r = Math.sqrt(R()) * 100, a = R() * TAU; blade(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, R() * TAU, 24 + R() * 16, 6 + R() * 4, 0.42 + t * 0.5 + R() * 0.08, R() * 26); } });
  cell(CELL.needle, () => { for (let i = 0; i < 46; i++) { const t = i / 46, r = Math.sqrt(R()) * 84, a = R() * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r; for (let k = 0; k < 26; k++) { g.strokeStyle = shade(0.34 + t * 0.55 + R() * 0.12, R() * 16); g.lineWidth = 1.7; const b = R() * TAU, l = 18 + R() * 18; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); } } });
  cell(CELL.spruce, () => {
    // A bough seen from above: stem left to right, twigs either side.
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 15; i++) { const x = -116 + i * 14.5 + R() * 5, t = 1 - i / 16.5, l = 92 * t ** 0.7 * (0.62 + R() * 0.5); for (const s of [-1, 1]) { const a = s * (0.75 + R() * 0.35); for (let k = 0; k < 15; k++) { const q = k / 15, px = x + Math.cos(a) * l * q, py = Math.sin(a) * l * q; for (const w of [-1, 1]) { g.strokeStyle = shade(0.36 + pass * 0.24 + q * 0.30 + R() * 0.12, R() * 12); g.lineWidth = 2.0; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + w * 0.7) * (13 - q * 4), py + Math.sin(a + w * 0.7) * (13 - q * 4)); g.stroke(); } } } }
    g.strokeStyle = 'rgb(120,96,74)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-124, 0); g.lineTo(96, 0); g.stroke();
  });
  cell(CELL.fern, () => { for (let i = 0; i < 25; i++) { const x = -120 + i * 9.6, t = 1 - i / 26, l = 100 * Math.sin(Math.min(1, t * 1.25 + 0.05) * Math.PI * 0.62); for (const s of [-1, 1]) blade(x, 0, s * 1.15, l, 8 + t * 5, 0.60 + (1 - t) * 0.30 + R() * 0.08, 8); } g.strokeStyle = shade(0.62); g.lineWidth = 4; g.beginPath(); g.moveTo(-124, 0); g.lineTo(120, 0); g.stroke(); });
  cell(CELL.reed, () => { for (let i = 0; i < 44; i++) { const x = -96 + R() * 192, l = 130 + R() * 110, lean = (R() - 0.5) * 60, v = 0.45 + i / 44 * 0.45; g.strokeStyle = shade(v, 22); g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, 126); g.quadraticCurveTo(x + lean * 0.2, 126 - l * 0.6, x + lean, 126 - l); g.stroke(); if (R() < 0.35) { g.strokeStyle = `rgb(${150 + R() * 40},${104 + R() * 20},70)`; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + lean * 0.94, 126 - l * 0.97); g.lineTo(x + lean, 126 - l + 24); g.stroke(); } } });
  cell(CELL.flower, () => { for (let i = 0; i < 120; i++) { const r = Math.sqrt(R()) * 96, a = R() * TAU; blade(Math.cos(a) * r, Math.sin(a) * r, R() * TAU, 26, 6, 0.30 + R() * 0.25); } for (let i = 0; i < 52; i++) { const r = Math.sqrt(R()) * 98, a = R() * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r, k = 0.75 + R() * 0.25, hue = R(); for (let q = 0; q < 5; q++) { g.fillStyle = `rgb(${255 * k},${(hue < 0.75 ? 70 : 200) * k},${(hue < 0.75 ? 130 : 205) * k})`; g.beginPath(); g.ellipse(x + Math.cos(q * 1.257) * 6, y + Math.sin(q * 1.257) * 6, 7, 5, q * 1.257, 0, TAU); g.fill(); } g.fillStyle = '#ffe680'; g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); } });
  cell(CELL.palm, () => { for (let i = 0; i < 46; i++) { const x = -122 + i * 5.2, t = i / 46, l = 112 * Math.sin(Math.min(1, (1 - t) * 1.6 + 0.12) * 1.45); for (const s of [-1, 1]) blade(x, 0, s * (1.05 - t * 0.55), l, 4.6, 0.55 + t * 0.3 + R() * 0.12, 10); } g.strokeStyle = shade(0.8, 30); g.lineWidth = 5; g.beginPath(); g.moveTo(-126, 0); g.lineTo(116, 0); g.stroke(); });
  cell(CELL.solid, () => { g.fillStyle = '#fff'; g.fillRect(-CS, -CS, CS * 2, CS * 2); });

  // Bleed leaf colour into the clear gaps so mipmaps do not pick up dark fringes.
  const im = g.getImageData(0, 0, c.width, c.height), a = im.data, W = c.width, H = c.height;
  for (let ci = 0; ci < 8; ci++) { let r = 0, gg = 0, b = 0, n = 0; const x0 = (ci % 4) * CS, y0 = (ci >> 2) * CS; for (let y = y0; y < y0 + CS; y += 3) for (let x = x0; x < x0 + CS; x += 3) { const i = (y * W + x) * 4; if (a[i + 3] > 200) { r += a[i]; gg += a[i + 1]; b += a[i + 2]; n++; } } for (let y = y0; y < y0 + CS; y++) for (let x = x0; x < x0 + CS; x++) { const i = (y * W + x) * 4, k = a[i + 3] / 255; a[i] = lerp(r / n, a[i], k); a[i + 1] = lerp(gg / n, a[i + 1], k); a[i + 2] = lerp(b / n, a[i + 2], k); } }
  // Mipmaps by hand: each level keeps the share of the cell that passes the alpha test, so
  // crowns do not thin out with distance.
  const base = new Uint8Array(a.buffer.slice(0)), mips = [{ data: base, width: W, height: H }];
  const cover = (d, w, h, ci, k) => { const s = w / 4; let n = 0; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) if (d[(((ci >> 2) * s + y) * w + (ci % 4) * s + x) * 4 + 3] * k > 0.42 * 255) n++; return n / (s * s); };
  const goal = Array.from({ length: 8 }, (_, i) => cover(base, W, H, i, 1));
  for (let w = W / 2, h = H / 2; h >= 2; w /= 2, h /= 2) {
    const p = mips.at(-1).data, pw = w * 2, d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { const i = (y * 2 * pw + x * 2) * 4 + k; d[(y * w + x) * 4 + k] = (p[i] + p[i + 4] + p[i + pw * 4] + p[i + pw * 4 + 4]) >> 2; }
    const scaled = new Uint8Array(d), s = w / 4;
    for (let ci = 0; ci < 7; ci++) { let lo = 0.5, hi = 4; for (let q = 0; q < 9; q++) { const m = (lo + hi) / 2; if (cover(d, w, h, ci, m) < goal[ci]) lo = m; else hi = m; } for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (((ci >> 2) * s + y) * w + (ci % 4) * s + x) * 4 + 3; scaled[i] = Math.min(255, d[i] * hi); } }
    mips.push({ data: scaled, width: w, height: h });
  }
  const t = new THREE.DataTexture(base, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.mipmaps = mips; t.generateMipmaps = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// --- builder ----------------------------------------------------------------------------------
class B {
  constructor(seed = 1) { this.p = []; this.n = []; this.t = []; this.c = []; this.k = []; this.i = []; this.R = rng(seed); this.count = 0; }
  v(p, n, c, u = 0.5, w = 0.5, cell = CELL.solid, flex = 0, thru = 0, glow = 0, ao = 1) {
    const pad = 0.012; u = pad + u * (1 - 2 * pad); w = pad + w * (1 - 2 * pad);
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push((cell % 4 + u) / 4, ((cell >> 2) + w) / 2); this.c.push(c[0], c[1], c[2], flex); this.k.push(thru, glow, ao, cell); return this.count++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // Round limb through points with a radius at each.
  tube(pts, rad, sides, col, { flex = 0, cap = false, ao0 = 0.6, ribs = 0, glow = 0 } = {}) {
    let prev = null; const N = pts.length;
    for (let i = 0; i < N; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], t = b.clone().sub(a).normalize();
      const x = (Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(t).normalize(), y = t.clone().cross(x), row = [];
      const c = typeof col === 'function' ? col(i / (N - 1)) : col;
      for (let s = 0; s <= sides; s++) { const q = s / sides * TAU, rr = rad[i] * (1 + (ribs ? ribs * Math.cos(q * sides / 2) : 0)), n = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); row.push(this.v(pts[i].clone().addScaledVector(n, rr), n, c, 0.5, 0.5, CELL.solid, flex * (i / (N - 1)) ** 2, 0, glow, lerp(ao0, 1, Math.min(1, i / (N - 1) * 3)))); }
      if (prev) for (let s = 0; s < sides; s++) this.quad(prev[s], prev[s + 1], row[s + 1], row[s]);
      prev = row;
    }
    if (cap) { const c = this.v(pts[N - 1], pts[N - 1].clone().sub(pts[N - 2]).normalize(), typeof col === 'function' ? col(1) : col, 0.5, 0.5, CELL.solid, flex); for (let s = 0; s < sides; s++) this.tri(prev[s], prev[s + 1], c); }
  }
  // Textured card. `n` overrides the shading normal so a crown shades as one soft shape.
  card(at, x, y, cell, col, n, { flex = 0, thru = 0.5, ao = 1, flip = 0, tip = null } = {}) {
    const f = flip ? [[-1, -1, 1, 1], [1, -1, 0, 1], [1, 1, 0, 0], [-1, 1, 1, 0]] : [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]];
    const q = f.map(([a, b, u, w]) => this.v(at.clone().addScaledVector(x, a).addScaledVector(y, b), n || x.clone().cross(y).normalize(), tip && a > 0 ? tip : col, u, w, cell, flex, thru, 0, tip && a > 0 ? 1 : ao)); this.quad(...q);
  }
  // Crown of cards over an ellipsoid, darker inside and below.
  crown(o, r, count, size, cell, col, { flex = 0.4, thru = 0.55, fill = 0.55, seed } = {}) {
    const R = this.R;
    for (let i = 0; i < count; i++) {
      const y = 1 - 2 * (i + 0.5) / count, a = i * 2.39996, q = Math.sqrt(1 - y * y), dir = V(Math.cos(a) * q, y, Math.sin(a) * q), depth = fill + (1 - fill) * R() ** 0.5;
      const at = V(o.x + dir.x * r.x * depth, o.y + dir.y * r.y * depth, o.z + dir.z * r.z * depth);
      const n = V(dir.x / r.x, dir.y / r.y * 1.1 + 0.25 / r.y, dir.z / r.z).normalize();
      const face = dir.clone().add(V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(1.3)).normalize(), x = (Math.abs(face.y) > 0.9 ? V(1, 0, 0) : UP.clone()).cross(face).normalize(), up = face.clone().cross(x), sp = R() * TAU, s = size * (0.75 + R() * 0.5);
      const xx = x.clone().multiplyScalar(Math.cos(sp)).addScaledVector(up, Math.sin(sp)).multiplyScalar(s / 2), yy = up.clone().multiplyScalar(Math.cos(sp)).addScaledVector(x, -Math.sin(sp)).multiplyScalar(s / 2);
      const t = R(), ao = lerp(0.42, 1, smooth(-1, 0.7, dir.y)) * lerp(0.55, 1, (depth - fill) / (1 - fill + 1e-6));
      this.card(at, xx, yy, cell, [lerp(col[0][0], col[1][0], t), lerp(col[0][1], col[1][1], t), lerp(col[0][2], col[1][2], t)], n, { flex: flex * (0.5 + 0.5 * depth), thru, ao });
    }
  }
  // Dark solid inside a crown, so you never see straight through it.
  core(o, r, col, det = 1, ao = 0.5) { this.blob(o, r, det, (n) => 1, () => col, { ao }); }
  blob(o, r, det, shape, col, { ao = 1, flex = 0, flat = false } = {}) {
    const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, map = new Map(), ids = [], q = [];
    for (let i = 0; i < p.count; i++) { const n = V().fromBufferAttribute(p, i).normalize(), key = `${n.x.toFixed(3)},${n.y.toFixed(3)},${n.z.toFixed(3)}`; let id = map.get(key); if (id === undefined) { const k = shape(n); id = q.length; q.push({ at: V(o.x + n.x * r.x * k, o.y + n.y * r.y * k, o.z + n.z * r.z * k), n: V(), dir: n }); map.set(key, id); } ids.push(id); }
    for (let i = 0; i < ids.length; i += 3) { const [a, b, c] = [q[ids[i]], q[ids[i + 1]], q[ids[i + 2]]], f = b.at.clone().sub(a.at).cross(c.at.clone().sub(a.at)); a.n.add(f); b.n.add(f); c.n.add(f); if (flat) { const nn = f.clone().normalize(), m = [a, b, c].map((v) => this.v(v.at, nn, col(nn, v.at), 0.5, 0.5, CELL.solid, flex, 0, 0, ao)); this.tri(...m); } }
    if (!flat) { const out = q.map((v) => { v.n.normalize(); return this.v(v.at, v.n, col(v.n, v.at), 0.5, 0.5, CELL.solid, flex, 0, 0, typeof ao === 'function' ? ao(v.n, v.at) : ao); }); for (let i = 0; i < ids.length; i += 3) this.tri(out[ids[i]], out[ids[i + 1]], out[ids[i + 2]]); }
    g.dispose();
  }
  box(x, y, z, sx, sy, sz, col, { yaw = 0, glow = 0, ao = 1, tilt = 0 } = {}) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, yaw, 0, 'YXZ')).setPosition(x, y, z);
    for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const u = (ax + 1) % 3, w = (ax + 2) % 3, d = [sx / 2, sy / 2, sz / 2], n = V().setComponent(ax, sg).transformDirection(m); const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const c = V().setComponent(ax, sg * d[ax]).setComponent(u, a * d[u]).setComponent(w, b * d[w]); const low = ax !== 1 && c.y < 0 ? 0.72 : 1; return this.v(c.applyMatrix4(m), n, col, 0.5, 0.5, CELL.solid, 0, 0, glow, ao * low); }); this.quad(...q); }
  }
  poly(pts, col, { ao = 1, glow = 0, flex = 0, thru = 0 } = {}) { const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize(), ids = pts.map((p) => this.v(p, n, typeof col === 'function' ? col(p) : col, 0.5, 0.5, CELL.solid, flex, thru, glow, ao)); for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0], ids[i], ids[i + 1]); }
  // Hipped or gabled roof over a rectangle.
  roof(x, y, z, w, d, h, over, col, { gable = false, yaw = 0, thick = 0.12 } = {}) {
    const W = w / 2 + over, D = d / 2 + over, rl = gable ? D : Math.max(0, D - W), c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b, e) => V(x + a * c + e * s, y + b, z - a * s + e * c);
    const A = P(-W, 0, -D), Bb = P(W, 0, -D), C = P(W, 0, D), DD = P(-W, 0, D), r0 = P(0, h, -rl), r1 = P(0, h, rl), dark = col.map((v) => v * 0.8);
    this.poly([A, DD, r1, r0], col); this.poly([C, Bb, r0, r1], col); this.poly([Bb, A, r0], gable ? dark : col); this.poly([DD, C, r1], gable ? dark : col); this.poly([A, Bb, C, DD], dark, { ao: 0.5 });
    // Rows of tiles read as thin ridges down the slope.
    void thick;
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 4)); g.setIndex(this.i);
    return g;
  }
}

// --- plants -----------------------------------------------------------------------------------
const bark = [0.15, 0.10, 0.07], barkGrey = [0.24, 0.20, 0.17];

function palm(lod) {
  const b = new B(7), R = b.R, H = 8.2, pts = [], rad = [], N = lod ? 5 : 11;
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(V(Math.sin(t * 1.35) * 1.15, H * t, Math.sin(t * 2.2) * 0.25)); rad.push(lerp(0.27, 0.145, t ** 0.6) * (t < 0.05 ? 1.45 : 1) + (lod ? 0 : (i & 1) * 0.012)); }
  b.tube(pts, rad, lod > 1 ? 4 : lod ? 5 : 9, (t) => { const k = 0.8 + 0.3 * Math.sin(t * 90); return [0.30 * k, 0.235 * k, 0.165 * k]; }, { flex: 0.5 });
  const top = pts[N], count = lod > 1 ? 9 : lod ? 15 : 24;
  if (lod < 2) b.blob(top.clone().add(V(0, -0.1, 0)), V(0.34, 0.42, 0.34), 1, () => 1, () => [0.22, 0.15, 0.07], { flex: 0.5, ao: 0.7 });
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + R() * 0.3, t = i / count, rise = lerp(1.25, -0.55, t ** 0.85), L = lerp(2.6, 3.9, Math.min(1, t * 2)) * (0.92 + R() * 0.16), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    const segs = lod > 1 ? 2 : lod ? 4 : 8, line = [], young = [0.16, 0.26, 0.055], old = [0.22, 0.24, 0.06], dry = [0.36, 0.27, 0.12], col = t > 0.92 ? dry : young.map((v, k) => lerp(v, old[k], t));
    let ang = rise, at = top.clone();
    for (let k = 0; k <= segs; k++) { line.push(at.clone()); const st = L / segs; at = at.clone().addScaledVector(out, Math.cos(ang) * st).addScaledVector(UP, Math.sin(ang) * st); ang -= lerp(1.55, 1.05, t) / segs * (0.6 + k / segs); }
    if (lod) {
      // A folded ribbon carrying the frond texture.
      let p0 = null; for (let k = 0; k <= segs; k++) { const u = k / segs, w = 0.62 * Math.sin(Math.min(1, u * 1.5 + 0.25) * 2.2) + 0.12, f = 0.5 + 0.5 * u, droop = -0.28 * w, n = UP.clone().addScaledVector(out, 0.35).normalize(); const row = [-1, 0, 1].map((s) => b.v(line[k].clone().addScaledVector(side, s * w).add(V(0, s ? droop : 0, 0)), n.clone().addScaledVector(side, s * 0.35).normalize(), col, u, 0.5 + s * 0.48, CELL.palm, f, 0.6, 0, lerp(0.6, 1, u))); if (p0) { b.quad(p0[0], p0[1], row[1], row[0]); b.quad(p0[1], p0[2], row[2], row[1]); } p0 = row; }
    } else {
      b.tube(line, line.map((_, k) => lerp(0.035, 0.008, k / segs)), 3, [0.30, 0.30, 0.10], { flex: 0.9 });
      const leaves = 25;
      for (let q = 1; q < leaves; q++) { const u = q / leaves, f = u * segs, k = Math.min(segs - 1, f | 0), base = line[k].clone().lerp(line[k + 1], f - k), dir = line[k + 1].clone().sub(line[k]).normalize(), up = side.clone().cross(dir).normalize(); if (up.y < 0) up.negate();
        for (const s of [-1, 1]) { const l = 0.86 * Math.sin(Math.min(1, (1 - u) * 1.5 + 0.18) * 1.5) * (0.9 + R() * 0.2), d = side.clone().multiplyScalar(s * 0.86).addScaledVector(dir, 0.62).addScaledVector(up, 0.10).normalize(), tip = base.clone().addScaledVector(d, l).add(V(0, -0.30 * l * (0.6 + R() * 0.6), 0)), mid = base.clone().addScaledVector(d, l * 0.5).add(V(0, 0.02, 0)), w = dir.clone().multiplyScalar(0.036), n = up.clone().addScaledVector(side, s * 0.35).normalize(), sh = 0.85 + R() * 0.3, c = col.map((v) => v * sh), fx = 0.5 + 0.5 * u, ao = lerp(0.62, 1, u);
          const m0 = b.v(mid.clone().sub(w), n, c, 0.5, 0.5, 7, fx, 0.6, 0, ao), m1 = b.v(mid.clone().add(w), n, c, 0.5, 0.5, 7, fx, 0.6, 0, ao), r0 = b.v(base.clone().addScaledVector(dir, -0.015), n, c, 0.5, 0.5, 7, fx * 0.95, 0.6, 0, ao * 0.8), r1 = b.v(base.clone().addScaledVector(dir, 0.015), n, c, 0.5, 0.5, 7, fx * 0.95, 0.6, 0, ao * 0.8), e = b.v(tip, n, c.map((v) => v * 1.15), 0.5, 0.5, 7, fx * 1.1, 0.6, 0, 1); b.quad(r0, r1, m1, m0); b.tri(m0, m1, e); } }
    }
  }
  return b.done();
}

function broadleaf(lod, { h = 6.5, r = 2.6, col, trunk = bark, cell = CELL.leaf, flat = 0.75, blobs = 5, size = 1.5, lean = 0, seed = 3, thru = 0.55 }) {
  const b = new B(seed), R = b.R, th = h - r * flat * 1.15, fork = V(lean * th * 0.6, th * 0.62, 0), pts = [V(), V(lean * th * 0.2, th * 0.33, 0.08), fork];
  b.tube(pts, [r * 0.115, r * 0.082, r * 0.07], lod ? 4 : 7, trunk, {});
  const cs = [];
  for (let i = 0; i < blobs; i++) { const a = i / blobs * TAU + R(), q = i ? r * 0.58 : 0; cs.push([V(lean * th + Math.cos(a) * q, h - r * flat + (R() - 0.5) * r * 0.35 + (i ? 0 : r * flat * 0.35), Math.sin(a) * q), r * lerp(0.52, 0.68, R())]); }
  for (const [c, rr] of cs) { if (lod < 2) b.tube([fork, fork.clone().lerp(c, 0.6)], [r * 0.055, r * 0.028], 4, trunk, { flex: 0.1 }); b.core(c, V(rr * 0.60, rr * 0.60 * flat, rr * 0.60), col[0].map((v) => v * 0.8), lod ? 0 : 1, 0.75); b.crown(c, V(rr, rr * flat, rr), Math.round([34, 13, 6][lod]), size * [1, 1.55, 2.2][lod] * (r / 2.6), cell, col, { flex: 0.35, thru }); }
  return b.done();
}

function cypress(lod) {
  const b = new B(5), H = 8.6, col = [[0.040, 0.080, 0.026], [0.090, 0.145, 0.044]];
  b.tube([V(), V(0, 0.9, 0)], [0.17, 0.13], 5, bark);
  b.blob(V(0, H * 0.46, 0), V(0.52, H * 0.41, 0.52), lod ? 1 : 2, () => 1, () => col[0].map((v) => v * 0.9), { ao: 0.8, flex: 0.1 });
  const n = [92, 34, 14][lod], sz = [0.95, 1.45, 2.2][lod];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = lerp(0.35, H, t), r = 0.98 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) ** 0.75 * (1 - t * 0.25), a = i * 2.39996, d = V(Math.cos(a), 0, Math.sin(a)), s = sz * (1 - t * 0.35), k = b.R(); b.card(V(d.x * r * 0.72, y, d.z * r * 0.72), V(-d.z, 0, d.x).multiplyScalar(s * 0.50), V(d.x * 0.10, 1, d.z * 0.10).multiplyScalar(s * 0.85), CELL.needle, col[0].map((v, q) => lerp(v, col[1][q], k)), d.clone().add(V(0, 0.3, 0)).normalize(), { flex: 0.25 * t, thru: 0.25, ao: lerp(0.6, 1, t) }); }
  return b.done();
}

function conifer(lod, { H = 11, R0 = 2.6, tiers = 19, snow = 0, col, seed = 9, bare = 0.10 }) {
  const b = new B(seed), R = b.R;
  b.tube([V(), V(0, H * 0.5, 0), V(0, H * 0.97, 0)], [H * 0.020, H * 0.012, 0.02], lod ? 4 : 6, bark, { flex: 0.05 });
  const T = [tiers, Math.round(tiers * 0.62), Math.round(tiers * 0.4)][lod], per = [8, 6, 5][lod];
  b.blob(V(0, H * (0.5 + bare * 0.5), 0), V(R0 * 0.30, H * 0.40, R0 * 0.30), 1, (n) => 0.75 - n.y * 0.45, () => col[0].map((v) => v * 0.6), { ao: 0.6 });
  for (let i = 0; i < T; i++) { const t = i / T, y = lerp(H * bare, H * 0.97, t ** 0.92), r = R0 * (1 - t) ** 0.85 + 0.16;
    for (let k = 0; k < per; k++) { const a = (k + i * 0.5 + R() * 0.35) / per * TAU, d = V(Math.cos(a), 0, Math.sin(a)), droop = lerp(-0.42, 0.25, t) - R() * 0.1, dir = d.clone().multiplyScalar(Math.cos(droop)).add(V(0, Math.sin(droop), 0)), side = V(-d.z, 0, d.x), w = r * 0.62, q = R(), leaf = col[0].map((v, c) => lerp(v, col[1][c], q)), n = d.clone().multiplyScalar(0.55).add(V(0, 0.85, 0)).normalize();
      const at = V(0, y, 0).addScaledVector(dir, r * 0.5), white = [0.80, 0.85, 0.93];
      const x = dir.clone().multiplyScalar(r * 0.55), z = side.clone().multiplyScalar(w * 0.62);
      b.card(at, x, z, CELL.spruce, leaf, n, { flex: 0.22 * (0.4 + t), thru: 0.3, ao: lerp(0.62, 1, t), tip: snow ? white.map((v) => v * (0.55 + R() * 0.45)) : null });
      if (!lod) b.card(at.clone().add(V(0, -r * 0.05, 0)), x.clone().multiplyScalar(0.94), z.clone().multiplyScalar(0.5).add(V(0, w * 0.42 * (k & 1 ? 1 : -1), 0)), CELL.spruce, leaf.map((v) => v * 0.8), n, { flex: 0.22 * (0.4 + t), thru: 0.3, ao: lerp(0.5, 0.9, t) });
      if (snow) { const s = snow * (0.7 + R() * 0.3); b.card(at.clone().add(V(0, 0.05 + r * 0.015, 0)), x.clone().multiplyScalar(0.90), z.clone().multiplyScalar(0.80), CELL.spruce, white.map((v) => v * 1.25 * s), n, { flex: 0.22 * (0.4 + t), thru: 0.15, ao: 1 }); }
    } }
  return b.done();
}

function redwood(lod) {
  const b = new B(12), R = b.R, H = 44, pts = [], rad = [], N = lod ? 4 : 9, red = [0.215, 0.105, 0.062];
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(V(0, H * t, 0)); rad.push(lerp(1.62, 0.32, t ** 0.75) + 0.95 * Math.exp(-t * 26)); }
  b.tube(pts, rad, lod > 1 ? 6 : lod ? 9 : 20, (t) => { const m = Math.exp(-t * 20); return [lerp(red[0], 0.09, m * 0.7), lerp(red[1], 0.10, m * 0.7), lerp(red[2], 0.04, m * 0.7)]; }, { ribs: lod ? 0 : 0.055, ao0: 0.5 });
  const n = [84, 40, 18][lod], c = [[0.032, 0.075, 0.026], [0.085, 0.155, 0.042]];
  for (let i = 0; i < n; i++) { const t = i / n, y = lerp(H * 0.24, H, t), a = i * 2.39996, d = V(Math.cos(a), 0, Math.sin(a)), L = lerp(7.0, 1.8, t) * (0.7 + R() * 0.5) * [1, 1.2, 1.5][lod], dr = -0.25 - R() * 0.25, dir = V(d.x * Math.cos(dr), Math.sin(dr), d.z * Math.cos(dr)), side = V(-d.z, 0, d.x), q = R(); b.card(V(0, y, 0).addScaledVector(dir, L * 0.5 + 0.2), dir.clone().multiplyScalar(L * 0.55), side.multiplyScalar(L * 0.42), CELL.spruce, c[0].map((v, k) => lerp(v, c[1][k], q)), d.clone().multiplyScalar(0.5).add(V(0, 0.9, 0)).normalize(), { flex: 0.25, thru: 0.6, ao: lerp(0.65, 1, t) }); }
  return b.done();
}

function bush(lod, { cell = CELL.leaf, col, r = 0.8, h = 0.75, n = 22, size = 0.95, seed = 4, thru = 0.5 }) {
  const b = new B(seed); b.core(V(0, h * 0.45, 0), V(r * 0.52, h * 0.5, r * 0.52), col[0].map((v) => v * (cell === CELL.flower ? 0.12 : 0.85)), lod ? 0 : 1, 0.7);
  b.crown(V(0, h * 0.5, 0), V(r, h * 0.8, r), [n, Math.round(n * 0.45), 5][lod], size * [1, 1.35, 1.9][lod], cell, col, { flex: 0.25, thru }); return b.done();
}

function blades(lod, { n = 18, l = 0.95, w = 0.10, col, tip, up = 0.9, curl = 0.5 }) { // agave and friends
  const b = new B(6), R = b.R; n = [n, Math.round(n * 0.6), 6][lod];
  for (let i = 0; i < n; i++) { const a = i * 2.39996, t = i / n, e = lerp(up + 0.45, 0.22, t), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = l * (0.75 + R() * 0.4), p = (u) => V(d.x * Math.cos(e) * L * u, Math.sin(e) * L * u + (curl * u * u * 0.22 * (t < 0.5 ? 1 : -0.4)) * l, d.z * Math.cos(e) * L * u), nn = d.clone().multiplyScalar(-Math.sin(e)).add(V(0, Math.cos(e) + 0.3, 0)).normalize(); let pr = null; for (const [u, q] of [[0, 0.7], [0.45, 1], [0.8, 0.55], [1, 0.02]]) { const c = col.map((v, k) => lerp(v, tip[k], u)), row = [-1, 0, 1].map((k) => b.v(p(u).addScaledVector(s, k * w * q * l).add(V(0, k ? 0.03 * l * q : 0, 0)), nn.clone().addScaledVector(s, -k * 0.5).normalize(), c, 0.5, 0.5, 7, 0.05 * u, 0.15, 0, lerp(0.5, 1, u))); if (pr) { b.quad(pr[0], pr[1], row[1], row[0]); b.quad(pr[1], pr[2], row[2], row[1]); } pr = row; } }
  return b.done();
}

const rockShape = (seed, k = 0.45) => (n) => { const a = noise2(n.x * 1.4 + seed, n.y * 1.4 + n.z * 1.1, 5), c = noise2(n.x * 3.3 - seed, n.z * 3.3 + n.y * 2.1, 9); return 1 + a * k + c * k * 0.45 - Math.max(0, -n.y) * 0.25; };
function rock(lod, { cap = null, seed = 2, r = V(1, 0.72, 0.85), flat = true, col = [0.42, 0.37, 0.31] } = {}) {
  const b = new B(seed); b.blob(V(0, r.y * 0.42, 0), r, [3, 2, 1][lod], rockShape(seed), (n) => { if (cap && n.y > 0.45) return cap; const v = 0.75 + 0.5 * hash2(Math.round(n.x * 9), Math.round(n.z * 9 + n.y * 40), 3); return col.map((c) => c * v); }, { flat, ao: 0.95 }); return b.done();
}

function saguaro(lod) {
  const b = new B(8), g = [0.115, 0.165, 0.070], s = [12, 7, 4][lod], arm = (pts, r) => { const top = pts.at(-1).clone(); b.tube([...pts, top.clone().add(V(0, r * 0.7, 0))], [...pts.map(() => r), r * 0.55], s, g, { ribs: lod ? 0 : 0.10, cap: true, ao0: 0.7 }); };
  arm([V(), V(0, 1.4, 0), V(0.03, 3, 0), V(0, 4.9, 0)], 0.25); arm([V(0.1, 2.0, 0), V(0.75, 2.15, 0.05), V(0.92, 2.6, 0.05), V(0.92, 3.9, 0.05)], 0.16); arm([V(-0.1, 2.5, 0), V(-0.62, 2.6, 0), V(-0.80, 3.0, 0), V(-0.80, 3.75, 0)], 0.15); return b.done();
}

function deadtree(lod) {
  const b = new B(15), R = b.R, c = [0.33, 0.27, 0.22];
  const grow = (p, d, l, r, k) => { const m = p.clone().addScaledVector(d, l * 0.5).add(V((R() - 0.5) * l * 0.2, 0, (R() - 0.5) * l * 0.2)), e = p.clone().addScaledVector(d, l); b.tube([p, m, e], [r, r * 0.8, r * 0.55], k > 1 ? 6 : 4, c, { flex: 0.02 }); if (k) for (let i = 0; i < 3 - (k < 2 ? 1 : 0); i++) grow(e, d.clone().add(V((R() - 0.5) * 1.7, R() * 0.7, (R() - 0.5) * 1.7)).normalize(), l * (0.55 + R() * 0.25), r * 0.55, k - 1); };
  grow(V(), V(0.08, 1, 0).normalize(), 2.1, 0.20, lod ? 2 : 3); return b.done();
}

function mangrove(lod) {
  const b = new B(18), R = b.R, col = [[0.045, 0.085, 0.030], [0.105, 0.150, 0.050]];
  for (let i = 0; i < [11, 6, 4][lod]; i++) { const a = i / 11 * TAU * (lod ? 11 / 6 : 1) + R() * 0.4, r = 1.1 + R() * 0.9; b.tube([V(Math.cos(a) * r, -1.9, Math.sin(a) * r), V(Math.cos(a) * r * 0.8, 0.0, Math.sin(a) * r * 0.8), V(Math.cos(a) * 0.25, 1.35, Math.sin(a) * 0.25), V(0, 2.0, 0)], [0.05, 0.06, 0.08, 0.10], 4, barkGrey); }
  b.tube([V(0, 1.7, 0), V(0.1, 3.0, 0), V(0, 3.9, 0)], [0.17, 0.13, 0.08], 5, barkGrey);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4, c = V(Math.cos(a) * 1.25, 3.9 + R() * 0.8, Math.sin(a) * 1.25); b.core(c, V(1.0, 0.65, 1.0), col[0].map((v) => v * 0.5), 0, 0.6); b.crown(c, V(1.5, 0.95, 1.5), [26, 11, 5][lod], [1.15, 1.8, 2.6][lod], CELL.leaf, col, { flex: 0.2 }); }
  return b.done();
}

function fern(lod) {
  const b = new B(19), n = [9, 6, 4][lod], R = b.R;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), L = 0.95 * (0.8 + R() * 0.4), c = [[0.055, 0.12, 0.025], [0.12, 0.21, 0.05]], q = R(), col = c[0].map((v, k) => lerp(v, c[1][k], q)); let pr = null; for (let k = 0; k <= (lod ? 2 : 4); k++) { const u = k / (lod ? 2 : 4), p = V(d.x * L * u * 0.85, 0.05 + Math.sin(u * 2.2) * 0.42 * L, d.z * L * u * 0.85), row = [-1, 1].map((e) => b.v(p.clone().addScaledVector(s, e * 0.21), V(d.x * 0.3, 1, d.z * 0.3).normalize(), col, u, 0.5 + e * 0.48, CELL.fern, 0.2 * u, 0.6, 0, lerp(0.45, 1, u))); if (pr) b.quad(pr[0], pr[1], row[1], row[0]); pr = row; } }
  return b.done();
}

function crossCards(lod, { cell, n = 3, w = 0.7, h = 1.7, col, y0 = 0, thru = 0.5 }) {
  const b = new B(21); n = [n, Math.max(2, n - 1), 1][lod];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI + 0.3, x = V(Math.cos(a), 0, Math.sin(a)), r = b.R(), c = col[0].map((v, k) => lerp(v, col[1][k], r)), o = V((b.R() - 0.5) * 0.5, 0, (b.R() - 0.5) * 0.5); const q = [[-1, 0, 0, 1], [1, 0, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]].map(([e, u, s, t]) => b.v(o.clone().addScaledVector(x, e * w).add(V(0, y0 + u * h, 0)), V(0, 1, 0), c, s, t, cell, u * 0.7, thru, 0, u ? 1 : 0.45)); b.quad(...q); }
  return b.done();
}

function lily() { const b = new B(23), R = b.R; for (let i = 0; i < 7; i++) { const x = (R() - 0.5) * 2.6, z = (R() - 0.5) * 2.6, r = 0.22 + R() * 0.24, c = [0.07 + R() * 0.03, 0.15 + R() * 0.05, 0.05], o = b.v(V(x, 0.025, z), UP, c), a0 = R() * TAU, ring = []; for (let k = 0; k <= 9; k++) { const a = a0 + k / 9 * 5.7; ring.push(b.v(V(x + Math.cos(a) * r, 0.03, z + Math.sin(a) * r), UP, c.map((v) => v * 1.15))); } for (let k = 0; k < 9; k++) b.tri(o, ring[k + 1], ring[k]); if (R() < 0.4) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; b.poly([V(x, 0.05, z), V(x + Math.cos(a) * 0.05 - Math.sin(a) * 0.03, 0.13, z + Math.sin(a) * 0.05 + Math.cos(a) * 0.03), V(x + Math.cos(a) * 0.13, 0.19, z + Math.sin(a) * 0.13), V(x + Math.cos(a) * 0.05 + Math.sin(a) * 0.03, 0.13, z + Math.sin(a) * 0.05 - Math.cos(a) * 0.03)], [0.92, 0.62, 0.74], { thru: 0.5 }); } } return b.done(); }

function vine(lod) { const b = new B(25), c = [[0.10, 0.155, 0.030], [0.24, 0.28, 0.055]]; if (!lod) b.tube([V(0, 0, 0), V(0.04, 0.75, 0)], [0.045, 0.03], 4, bark); if (lod < 2) b.crown(V(0, 0.98, 0), V(0.34, 0.46, 1.15), [20, 7][lod], [0.62, 1.05][lod], CELL.leaf, c, { flex: 0.12, fill: 0.7 }); else for (const s of [-1, 1]) b.card(V(s * 0.16, 0.92, 0), V(0, 0, 1.12), V(-s * 0.12, 0.58, 0), CELL.leaf, c[1].map((v, k) => (v + c[0][k]) / 2), V(s * 0.7, 0.7, 0).normalize(), { flex: 0.1 }); return b.done(); }

function sunflower(lod) {
  const b = new B(27), g = [0.13, 0.20, 0.045]; if (!lod) b.tube([V(), V(0.02, 0.9, 0), V(0.0, 1.5, 0.06)], [0.026, 0.022, 0.018], 3, g, { flex: 0.5 });
  const f = V(0, 0.42, 0.9).normalize(), x = V(1, 0, 0), y = f.clone().cross(x), o = V(0, 1.55, 0.10), n = [13, 7, 5][lod], yel = [1.0, 0.66, 0.03]; const ring = (r, z) => Array.from({ length: n }, (_, k) => o.clone().addScaledVector(x, Math.cos(k / n * TAU) * r).addScaledVector(y, Math.sin(k / n * TAU) * r).addScaledVector(f, z));
  const mid = ring(0.115, 0.02), out = Array.from({ length: n }, (_, k) => o.clone().addScaledVector(x, Math.cos((k + 0.5) / n * TAU) * 0.36).addScaledVector(y, Math.sin((k + 0.5) / n * TAU) * 0.36));
  const c = b.v(o.clone().addScaledVector(f, 0.03), f, [0.10, 0.045, 0.015], 0.5, 0.5, 7, 0.5), m = mid.map((p) => b.v(p, f, [0.16, 0.07, 0.02], 0.5, 0.5, 7, 0.5)); for (let k = 0; k < n; k++) b.tri(c, m[k], m[(k + 1) % n]);
  for (let k = 0; k < n; k++) { const p = [mid[k], out[k], mid[(k + 1) % n]].map((q, i) => b.v(q, f, i === 1 ? yel : yel.map((v) => v * 0.8), 0.5, 0.5, 7, 0.5, 0.7)); b.tri(...p); }
  for (let i = 0; i < (lod > 1 ? 2 : 5); i++) { const a = i * 2.4, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), at = V(0, 0.35 + i * 0.22, 0); b.poly([at, at.clone().addScaledVector(d, 0.2).addScaledVector(s, 0.13).add(V(0, 0.08, 0)), at.clone().addScaledVector(d, 0.42).add(V(0, -0.05, 0)), at.clone().addScaledVector(d, 0.2).addScaledVector(s, -0.13).add(V(0, 0.08, 0))], g.map((v) => v * (0.8 + i * 0.08)), { flex: 0.3, thru: 0.6 }); }
  return b.done();
}

// --- buildings --------------------------------------------------------------------------------
const WARM = 0.5; // window glow at night
function openings(b, x, y, z, w, d, floors, { step = 2.2, win = [0.62, 1.05], frame, shutter, yaw = 0, skip = () => false }) {
  for (let f = 0; f < floors; f++) for (const [sx, sz, len, ry] of [[0, 1, w, 0], [0, -1, w, Math.PI], [1, 0, d, Math.PI / 2], [-1, 0, d, -Math.PI / 2]]) { const n = Math.max(1, Math.floor((len - 0.8) / step)); for (let i = 0; i < n; i++) { if (skip(f, i, sx, sz)) continue; const o = (i - (n - 1) / 2) * step, px = x + sx * (w / 2 + 0.02) + (sx ? 0 : o), pz = z + sz * (d / 2 + 0.02) + (sx ? o : 0), py = y + 1.5 + f * 2.8; b.box(px, py, pz, win[0], win[1], 0.06, [0.06, 0.08, 0.10], { yaw: ry, glow: WARM }); if (frame) b.box(px, py - win[1] / 2 - 0.05, pz, win[0] + 0.24, 0.09, 0.22, frame, { yaw: ry }); if (shutter) for (const s of [-1, 1]) { const q = s * (win[0] / 2 + 0.2); b.box(px + (sx ? 0 : q), py, pz + (sx ? q : 0), 0.34, win[1] + 0.08, 0.08, shutter, { yaw: ry }); } } }
}
function villa(lod) {
  const b = new B(31), wall = [0.86, 0.83, 0.76], tile = [0.58, 0.215, 0.10], blue = [0.05, 0.22, 0.40];
  b.box(0, 2.6, 0, 8, 6.4, 6.4, wall); b.roof(0, 5.8, 0, 8, 6.4, 1.5, 0.5, tile, { yaw: Math.PI / 2 * 0 });
  b.box(5.2, 1.1, 0.8, 4, 4.4, 4.8, [0.88, 0.80, 0.68]); b.roof(5.2, 3.3, 0.8, 4, 4.8, 1.0, 0.4, tile);
  b.box(-2.4, 6.6, -1.6, 2.4, 3.0, 2.4, wall); b.roof(-2.4, 8.1, -1.6, 2.4, 2.4, 0.8, 0.35, tile);
  if (lod < 2) openings(b, 0, 0, 0, 8, 6.4, 2, { frame: lod ? null : [0.9, 0.88, 0.84], shutter: blue, skip: (f, i, sx) => sx === 1 && f === 0 });
  if (!lod) { openings(b, 5.2, 0, 0.8, 4, 4.8, 1, { shutter: blue }); b.box(0, -0.2, 4.6, 8.4, 0.3, 3, [0.62, 0.55, 0.46]); for (const x of [-3.8, -1.2, 1.4, 4]) b.box(x, 1.15, 5.8, 0.22, 2.5, 0.22, wall); b.box(0.1, 2.5, 4.6, 8.6, 0.12, 3.2, [0.30, 0.20, 0.12]); for (let i = 0; i < 6; i++) b.box(-0.4 + i * 0.0, 0.0 - i * 0.02, 0, 0.01, 0.01, 0.01, wall); b.crown(V(3.9, 2.4, 5.7), V(1.1, 0.8, 0.8), 14, 0.95, CELL.flower, [[0.8, 0.6, 0.8], [1, 1, 1]], { flex: 0.1 }); }
  b.box(0, -3, 0, 8.2, 5, 6.6, [0.50, 0.44, 0.36]); b.box(5.2, -3, 0.8, 4.2, 5, 5, [0.50, 0.44, 0.36]);
  return b.done();
}
function house(lod, { w = 9, d = 7, floors = 2, wall, tile, gable = true, h = 2.4, shutter, chimney = true, snow = 0, stone = [0.44, 0.38, 0.31], balcony = null, wing = false }) {
  const b = new B(33), H = floors * 2.8 + 0.3;
  b.box(0, H / 2, 0, w, H, d, wall); b.box(0, -2.2, 0, w + 0.2, 5, d + 0.2, stone);
  b.roof(0, H, 0, w, d, h, balcony ? 1.3 : 0.55, tile, { gable }); if (gable) for (const s of [-1, 1]) b.poly([V(-w / 2, H, s * d / 2), V(w / 2, H, s * d / 2), V(0, H + h * 0.92, s * d / 2)], wall);
  if (snow) b.roof(0, H + 0.24, 0, w, d, h, balcony ? 1.25 : 0.5, [0.86, 0.90, 0.96], { gable });
  if (wing) { b.box(w / 2 + 2.4, 1.5, 0.6, 5, 3.4, d * 0.75, wall); b.roof(w / 2 + 2.4, 3.2, 0.6, 5, d * 0.75, 1.3, 0.4, tile); }
  if (chimney) { b.box(w * 0.22, H + h * 0.85, d * 0.1, 0.8, h + 0.6, 0.8, stone); }
  if (lod < 2) openings(b, 0, 0, 0, w, d, floors, { shutter: lod ? null : shutter, frame: lod ? null : wall.map((v) => Math.min(1, v * 1.1)) });
  if (balcony && lod < 2) { b.box(0, 2.9, d / 2 + 0.7, w * 0.96, 0.14, 1.4, balcony); b.box(0, 3.5, d / 2 + 1.35, w * 0.96, 0.10, 0.08, balcony); for (let i = 0; i <= 12; i++) b.box(-w * 0.47 + i * w * 0.078, 3.2, d / 2 + 1.35, 0.10, 0.6, 0.05, balcony); }
  return b.done();
}
function stilt(lod) { const b = new B(35), wood = [0.23, 0.16, 0.11]; for (const x of [-2.2, 0, 2.2]) for (const z of [-1.7, 1.7]) b.box(x, 0, z, 0.18, 4.2, 0.18, wood); b.box(0, 1.9, 0, 6.4, 0.16, 5.2, wood); b.box(-0.4, 3.1, 0, 4.4, 2.3, 3.5, [0.40, 0.27, 0.17]); b.roof(-0.4, 4.25, 0, 4.4, 3.5, 1.5, 0.7, [0.30, 0.25, 0.17], { gable: true }); if (lod < 2) { openings(b, -0.4, 1.3, 0, 4.4, 3.5, 1, { step: 1.9 }); for (let i = 0; i < 6; i++) b.box(3.1, 2.4, -2.5 + i, 0.08, 0.9, 0.08, wood); b.box(3.1, 2.85, 0, 0.08, 0.08, 5.1, wood); } return b.done(); }

// --- odds and ends ----------------------------------------------------------------------------
function yacht(lod) {
  const b = new B(37), hull = [0.90, 0.91, 0.92], L = 5.6, n = lod ? 5 : 9, pr = { r: null, l: null };
  for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(-L, L, t), w = 1.55 * Math.sin(Math.min(1, (1 - t) * 1.25 + 0.02) * 1.5), y = 0.95 + t * t * 0.55; for (const s of [-1, 1]) { const row = [b.v(V(s * w * 0.55, -0.4, z), V(s, -0.3, 0).normalize(), [0.05, 0.16, 0.34]), b.v(V(s * w * 0.86, 0.12, z), V(s, -0.1, 0).normalize(), [0.05, 0.16, 0.34]), b.v(V(s * w * 0.86, 0.12, z), V(s, -0.1, 0).normalize(), hull), b.v(V(s * w, y, z), V(s, 0.1, 0).normalize(), hull), b.v(V(s * w, y, z), UP, [0.55, 0.40, 0.25]), b.v(V(0, y + 0.06, z), UP, [0.62, 0.46, 0.30])], k = s > 0 ? 'r' : 'l'; if (pr[k]) for (const q of [0, 2, 4]) b.quad(pr[k][q], pr[k][q + 1], row[q + 1], row[q]); pr[k] = row; } }
  b.box(0, 1.45, -1.2, 1.7, 0.75, 3.4, hull, { glow: 0.12 }); b.box(0, 1.5, -1.2, 1.74, 0.26, 2.9, [0.05, 0.07, 0.10], { glow: 0.5 });
  b.tube([V(0, 1, 0.4), V(0, 13.5, 0.4)], [0.09, 0.05], 5, [0.75, 0.76, 0.78]); b.tube([V(0, 2.1, 0.4), V(0, 2.1, -4.8)], [0.06, 0.05], 4, [0.75, 0.76, 0.78]);
  const sail = [0.95, 0.94, 0.90], sheet = (a, c, d, bulge) => { const N = lod ? 2 : 5; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = (u, w) => { const q = a.clone().lerp(c, w).lerp(d.clone().lerp(c, w), u); q.x += Math.sin(u * Math.PI) * (1 - w) * bulge; return q; }, u0 = i / N, u1 = (i + 1) / N, w0 = j / N, w1 = (j + 1) / N; b.poly([p(u0, w0), p(u1, w0), p(u1, w1), p(u0, w1)], sail, { thru: 0.5 }); } };
  sheet(V(0, 2.25, 0.25), V(0, 13.1, 0.3), V(0, 2.25, -4.7), 0.9); sheet(V(0, 1.7, 5.3), V(0, 12.2, 0.55), V(0.2, 1.9, 0.8), 0.8);
  return b.done();
}
function marker() { const b = new B(39), w = 0.44, w0 = [0.88, 0.87, 0.84], c = [0.80, 0.10, 0.05]; b.box(0, 0.36, 0, w, 0.9, 0.20, w0); const N = 8; let pr = null; for (let i = 0; i <= N; i++) { const a = Math.PI * i / N, p = [V(Math.cos(a) * w / 2, 0.81 + Math.sin(a) * w / 2, 0.10), V(Math.cos(a) * w / 2, 0.81 + Math.sin(a) * w / 2, -0.10)], n = V(Math.cos(a), Math.sin(a), 0), row = p.map((q) => b.v(q, n, c)); if (pr) b.quad(pr[0], pr[1], row[1], row[0]); pr = row; } for (const s of [-1, 1]) { const o = b.v(V(0, 0.81, s * 0.10), V(0, 0, s), c), r = []; for (let i = 0; i <= N; i++) { const a = Math.PI * i / N; r.push(b.v(V(Math.cos(a) * w / 2, 0.81 + Math.sin(a) * w / 2, s * 0.10), V(0, 0, s), c)); } for (let i = 0; i < N; i++) b.tri(o, r[i], r[i + 1]); } b.box(0, 0.52, 0.105, 0.26, 0.05, 0.01, [0.1, 0.1, 0.12]); b.box(0, 0.42, 0.105, 0.18, 0.05, 0.01, [0.1, 0.1, 0.12]); return b.done(); }
function pole() { const b = new B(41), w = [0.20, 0.145, 0.10]; b.tube([V(0, -0.5, 0), V(0, 8.2, 0)], [0.14, 0.10], 6, w); b.box(0, 7.6, 0, 2.2, 0.12, 0.12, w); b.box(0, 7.0, 0, 1.6, 0.12, 0.12, w); for (const x of [-1, -0.5, 0.5, 1]) b.box(x, 7.74, 0, 0.07, 0.17, 0.07, [0.62, 0.70, 0.70]); return b.done(); }
function lamp(neon) { const b = new B(43), c = neon ? [0.10, 0.10, 0.12] : [0.07, 0.10, 0.10], arm = neon ? 2.4 : 1.6, H = neon ? 8 : 6; b.tube([V(0, -0.3, 0), V(0, H * 0.7, 0), V(0, H, 0), V(-arm * 0.45, H + 0.42, 0), V(-arm, H + 0.40, 0)], [0.12, 0.08, 0.065, 0.055, 0.05], 6, c); b.box(-arm - 0.2, H + 0.34, 0, 0.9, 0.12, 0.30, c); b.box(-arm - 0.2, H + 0.265, 0, 0.76, 0.05, 0.24, neon ? [1.0, 0.70, 0.40] : [1.0, 0.68, 0.36], { glow: 6 }); b.box(0, 0.2, 0, 0.34, 0.9, 0.34, c); return b.done(); }
function snowpole() { const b = new B(45); for (let i = 0; i < 6; i++) b.box(0, 0.15 + i * 0.38, 0, 0.09, 0.38, 0.09, i & 1 ? [0.06, 0.06, 0.07] : [0.95, 0.30, 0.04], { glow: i === 4 ? 0.25 : 0 }); return b.done(); }
function turbine(lod) {
  const b = new B(47), w = [0.86, 0.88, 0.90]; b.tube([V(0, -2, 0), V(0, 30, 0), V(0, 62, 0)], [1.9, 1.4, 1.0], lod ? 7 : 14, w); b.box(0, 63, -1.0, 2.2, 2.2, 6, w);
  // Blades carry a flag so the shader turns them about the hub.
  const from = b.count; for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, d = V(Math.cos(a), Math.sin(a), 0), s = V(-d.y, d.x, 0), h = V(0, 63, 2.7); const q = (u, w0, z) => h.clone().addScaledVector(d, u * 31).addScaledVector(s, w0).add(V(0, 0, z)); b.poly([q(0.02, -0.7, 0), q(0.15, -1.3, 0.1), q(1, -0.1, 0), q(1, 0.15, 0), q(0.15, 0.7, 0.4), q(0.02, 0.6, 0.3)], w); }
  for (let i = from; i < b.count; i++) b.c[i * 4 + 3] = 9; b.blob(V(0, 63, 2.7), V(1.1, 1.1, 1.3), 1, () => 1, () => w); return b.done();
}
function spire(lod) { const b = new B(49), R = b.R, c = [0.30, 0.34, 0.40]; for (let i = 0; i < 6; i++) { const a = R() * TAU, r = i ? 1.2 * R() + 0.6 : 0, h = i ? 2 + R() * 4 : 8, w = i ? 0.5 + R() * 0.5 : 1.15, o = V(Math.cos(a) * r, -0.6, Math.sin(a) * r), top = o.clone().add(V((R() - 0.5) * 1.5, h, (R() - 0.5) * 1.5)), n = 5; const ring = (t, k) => Array.from({ length: n }, (_, j) => o.clone().lerp(top, t).add(V(Math.cos(j / n * TAU + i) * w * k, 0, Math.sin(j / n * TAU + i) * w * k))), r0 = ring(0, 1.2), r1 = ring(0.7, 0.75); for (let j = 0; j < n; j++) { const e = (j + 1) % n, v = 0.75 + R() * 0.5; b.poly([r0[j], r0[e], r1[e], r1[j]], c.map((q) => q * v)); b.poly([r1[j], r1[e], top], c.map((q) => q * v * 1.2)); } } void lod; return b.done(); }
function log(lod) { const b = new B(51), n = lod ? 6 : 12; b.tube([V(-3.6, 0.42, 0), V(0, 0.46, 0.1), V(3.6, 0.40, 0)], [0.50, 0.46, 0.40], n, (t) => [0.13 + 0.03 * Math.sin(t * 40), 0.10, 0.065]); for (const s of [-1, 1]) { const o = b.v(V(s * 3.6, 0.41, 0), V(s, 0, 0), [0.42, 0.28, 0.16]), r = []; for (let k = 0; k <= n; k++) { const a = k / n * TAU; r.push(b.v(V(s * 3.6, 0.41 + Math.sin(a) * 0.45, Math.cos(a) * 0.45), V(s, 0, 0), [0.32, 0.20, 0.11])); } for (let k = 0; k < n; k++) b.tri(o, r[k], r[k + 1]); } if (!lod) b.crown(V(0.5, 0.85, 0), V(2.4, 0.16, 0.42), 16, 0.6, CELL.leaf, [[0.05, 0.10, 0.02], [0.10, 0.17, 0.03]], { flex: 0.03 }); return b.done(); }
function bale(lod) { const b = new B(53), n = lod ? 8 : 18, c = [0.62, 0.46, 0.18]; let pr = null; for (let i = 0; i <= n; i++) { const a = i / n * TAU, d = V(0, Math.cos(a), Math.sin(a)), row = [-0.62, 0.62].map((x) => b.v(V(x, 0.74 + d.y * 0.78, d.z * 0.78), d, c.map((v) => v * (0.85 + 0.25 * (i & 1))))); if (pr) b.quad(pr[0], pr[1], row[1], row[0]); pr = row; } for (const s of [-1, 1]) { const o = b.v(V(s * 0.62, 0.74, 0), V(s, 0, 0), c.map((v) => v * 0.7)); let p = null; for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = b.v(V(s * 0.62, 0.74 + Math.cos(a) * 0.78, Math.sin(a) * 0.78), V(s, 0, 0), c); if (p !== null) b.tri(o, p, q); p = q; } } return b.done(); }

// Hot-air balloon: gores in two colours, a skirt and a basket.
function balloon(lod) {
  const b = new B(57), n = lod ? 10 : 18, m = lod ? 7 : 12, A = [0.80, 0.07, 0.05], C = [0.94, 0.80, 0.50], D = [0.02, 0.32, 0.40]; let pr = null;
  for (let j = 0; j <= m; j++) { const t = j / m, a = t * 2.62, r = Math.sin(a) * 7.4 * (t > 0.6 ? 1 - (t - 0.6) * 0.35 : 1) + 0.02, y = 17 + Math.cos(a) * 8.2, row = []; for (let i = 0; i <= n; i++) { const q = i / n * TAU, d = V(Math.cos(q), 0, Math.sin(q)), band = t > 0.40 && t < 0.52 ? D : i & 1 ? A : C; row.push(b.v(V(d.x * r, y, d.z * r), V(d.x * Math.sin(a), Math.cos(a), d.z * Math.sin(a)).normalize(), band, 0.5, 0.5, 7, 0, 0.35)); } if (pr) for (let i = 0; i < n; i++) b.quad(pr[i], pr[i + 1], row[i + 1], row[i]); pr = row; }
  b.box(0, 1.0, 0, 1.7, 1.3, 1.7, [0.30, 0.19, 0.10]); b.box(0, 1.7, 0, 1.85, 0.16, 1.85, [0.42, 0.28, 0.16]); if (!lod) for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) b.tube([V(x, 1.7, z), V(x * 1.9, 9.0, z * 1.9)], [0.035, 0.03], 3, [0.2, 0.2, 0.2]); b.box(0, 3.4, 0, 0.4, 0.5, 0.4, [1, 0.6, 0.2], { glow: 0.6 }); return b.done();
}

// A spectator. Values of 7 in the bend channel mean "hops", like the turbine's 9.
function fan(shirt, legs) {
  const b = new B(61), skin = [0.55, 0.34, 0.23], hair = [0.07, 0.045, 0.03]; b.tube([V(-0.09, 0, 0), V(-0.09, 0.82, 0)], [0.075, 0.085], 5, legs); b.tube([V(0.09, 0, 0), V(0.09, 0.82, 0)], [0.075, 0.085], 5, legs);
  b.blob(V(0, 1.10, 0), V(0.21, 0.34, 0.14), 1, () => 1, () => shirt); b.blob(V(0, 1.60, 0), V(0.105, 0.13, 0.115), 1, () => 1, (n) => (n.y > 0.25 || n.z < -0.2 ? hair : skin));
  for (const s of [-1, 1]) b.tube([V(s * 0.20, 1.32, 0), V(s * 0.36, 1.55, 0.05), V(s * 0.30, 1.92, 0.05)], [0.055, 0.045, 0.04], 4, (t) => (t < 0.4 ? shirt : skin)); const g = b.done(), c = g.attributes.aC.array; for (let i = 3; i < c.length; i += 4) c[i] = 7; return g;
}

// name → [detail levels], how far each level reaches (metres, before the tier scales it), draw limit
const green = { olive: [[0.125, 0.145, 0.075], [0.255, 0.275, 0.155]], oak: [[0.055, 0.105, 0.022], [0.155, 0.220, 0.048]], pine: [[0.055, 0.100, 0.028], [0.140, 0.200, 0.052]], bush: [[0.070, 0.115, 0.028], [0.185, 0.225, 0.062]] };
export const MODELS = {
  palm: { make: palm, lod: [46, 130], far: 900 },
  pine: { make: (l) => broadleaf(l, { h: 8.2, r: 3.5, col: green.pine, cell: CELL.needle, flat: 0.42, blobs: 5, size: 1.9, lean: 0.10, seed: 3, trunk: [0.20, 0.125, 0.085], thru: 0.4 }), lod: [50, 150], far: 1100 },
  windpine: { make: (l) => broadleaf(l, { h: 5.6, r: 2.6, col: [[0.030, 0.060, 0.022], [0.075, 0.115, 0.036]], cell: CELL.needle, flat: 0.40, blobs: 5, size: 1.6, lean: 0.55, seed: 13, trunk: [0.16, 0.12, 0.09], thru: 0.4 }), lod: [50, 140], far: 900 },
  cypress: { make: cypress, lod: [45, 130], far: 1000 },
  olive: { make: (l) => broadleaf(l, { h: 4.2, r: 1.9, col: green.olive, flat: 0.8, blobs: 4, size: 1.35, seed: 6, trunk: barkGrey }), lod: [38, 110], far: 650 },
  oak: { make: (l) => broadleaf(l, { h: 7.6, r: 3.3, col: green.oak, flat: 0.8, blobs: 6, size: 1.75, seed: 8 }), lod: [50, 150], far: 900 },
  bush: { make: (l) => bush(l, { col: green.bush }), lod: [22, 70], far: 260 },
  scrub: { make: (l) => bush(l, { col: [[0.17, 0.15, 0.065], [0.33, 0.29, 0.135]], cell: CELL.needle, r: 0.6, h: 0.6, n: 13, size: 0.9, seed: 14, thru: 0.4 }), lod: [22, 70], far: 260 },
  oleander: { make: (l) => bush(l, { col: [[0.75, 0.75, 0.75], [1, 1, 1]], cell: CELL.flower, r: 1.0, h: 1.35, n: 26, size: 1.0, seed: 10 }), lod: [26, 80], far: 320 },
  agave: { make: (l) => blades(l, { col: [0.085, 0.140, 0.085], tip: [0.20, 0.27, 0.16] }), lod: [18, 55], far: 170 },
  fern: { make: fern, lod: [16, 45], far: 130 },
  reed: { make: (l) => crossCards(l, { cell: CELL.reed, n: 3, w: 0.75, h: 2.0, col: [[0.34, 0.31, 0.15], [0.58, 0.50, 0.26]] }), lod: [30, 90], far: 260 },
  lily: { make: lily, lod: [], far: 150 },
  mangrove: { make: mangrove, lod: [45, 130], far: 700 },
  spruce: { make: (l) => conifer(l, { col: [[0.018, 0.046, 0.022], [0.050, 0.095, 0.038]] }), lod: [45, 130], far: 900 },
  snowspruce: { make: (l) => conifer(l, { snow: 0.9, H: 10.5, R0: 2.35, col: [[0.016, 0.040, 0.024], [0.040, 0.075, 0.040]], seed: 17 }), lod: [45, 130], far: 1100 },
  redwood: { make: redwood, lod: [60, 170], far: 700 },
  saguaro: { make: saguaro, lod: [40, 120], far: 600 },
  deadtree: { make: deadtree, lod: [40], far: 500 },
  rock: { make: (l) => rock(l), lod: [30, 90], far: 420 },
  redrock: { make: (l) => rock(l, { seed: 11, col: [0.60, 0.235, 0.105] }), lod: [30, 90], far: 420 },
  darkrock: { make: (l) => rock(l, { seed: 4, col: [0.20, 0.205, 0.215] }), lod: [30, 90], far: 420 },
  boulder: { make: (l) => rock(l, { seed: 7, r: V(3.4, 3.0, 3.1), flat: false, col: [0.58, 0.24, 0.115] }), lod: [60, 160], far: 700 },
  snowrock: { make: (l) => rock(l, { cap: [0.84, 0.88, 0.95], seed: 5, col: [0.26, 0.25, 0.27] }), lod: [30, 90], far: 420 },
  spire: { make: spire, lod: [], far: 900 },
  log: { make: log, lod: [40], far: 260 },
  vine: { make: vine, lod: [24, 66], far: 330 },
  sunflower: { make: sunflower, lod: [16, 48], far: 170 },
  bale: { make: bale, lod: [45], far: 420 },
  villa: { make: villa, lod: [90, 260], far: 1200 },
  farm: { make: (l) => house(l, { w: 13, d: 8, wall: [0.62, 0.47, 0.32], tile: [0.50, 0.21, 0.10], gable: false, h: 1.9, shutter: [0.12, 0.20, 0.12], wing: true }), lod: [110, 280], far: 1200 },
  cottage: { make: (l) => house(l, { w: 9.5, d: 5.8, floors: 1, wall: [0.80, 0.80, 0.77], tile: [0.17, 0.18, 0.20], h: 2.2, shutter: [0.10, 0.25, 0.28] }), lod: [90, 260], far: 1100 },
  chalet: { make: (l) => house(l, { w: 9, d: 8, wall: [0.34, 0.19, 0.10], tile: [0.20, 0.13, 0.09], h: 2.8, shutter: [0.40, 0.07, 0.05], snow: 1, balcony: [0.24, 0.13, 0.07], stone: [0.55, 0.54, 0.52] }), lod: [90, 260], far: 1200 },
  stilt: { make: stilt, lod: [80, 220], far: 700 },
  yacht: { make: yacht, lod: [140, 400], far: 1300 },
  marker: { make: marker, lod: [], far: 200 },
  pole: { make: pole, lod: [], far: 700 },
  lamp: { make: () => lamp(false), lod: [], far: 700 },
  lampneon: { make: () => lamp(true), lod: [], far: 700 },
  snowpole: { make: snowpole, lod: [], far: 380 },
  fan0: { make: () => fan([0.80, 0.07, 0.05], [0.05, 0.09, 0.22]), lod: [], far: 260 }, fan1: { make: () => fan([0.86, 0.85, 0.80], [0.30, 0.24, 0.16]), lod: [], far: 260 }, fan2: { make: () => fan([0.02, 0.38, 0.44], [0.62, 0.60, 0.55]), lod: [], far: 260 }, fan3: { make: () => fan([0.92, 0.55, 0.05], [0.06, 0.06, 0.08]), lod: [], far: 260 },
  balloon: { make: balloon, lod: [220], far: 1300 },
  turbine: { make: turbine, lod: [200], far: 1300 },
};
