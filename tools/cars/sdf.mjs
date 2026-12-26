// A small solid-modelling kit: shapes are functions giving signed distance (negative inside).
// Coordinates while modelling: x across (right +), y up, l along (forward +).
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
export const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sub = (a, b, k = 0) => smax(a, -b, k);

// Monotone cubic through [x, y] points, so profiles never overshoot.
export function curve(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0]);
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1] + (x - pts[0][0]) * m[0] * 0.5;
    if (x >= pts[n - 1][0]) return pts[n - 1][1] + (x - pts[n - 1][0]) * m[n - 1] * 0.5;
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

export const rbox = (cx, cy, cl, hx, hy, hl, r = 0.02) => (x, y, l) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(l - cl) - hl + r, q = Math.max(a, 0), w = Math.max(b, 0), e = Math.max(c, 0); return Math.sqrt(q * q + w * w + e * e) + Math.min(Math.max(a, b, c), 0) - r; };
export const ball = (cx, cy, cl, rx, ry, rl) => (x, y, l) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (l - cl) / rl, k = Math.hypot(a, b, c), g = Math.hypot(a / rx, b / ry, c / rl); return k < 1e-6 ? -Math.min(rx, ry, rl) : k * (k - 1) / g; };
export const cylX = (cy, cl, r, x0, x1, e = 0.01) => (x, y, l) => { const a = Math.hypot(y - cy, l - cl) - r + e, b = Math.max(x0 - x, x - x1) + e; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - e; };
export const cylL = (cx, cy, r, l0, l1, e = 0.01) => (x, y, l) => { const a = Math.hypot(x - cx, y - cy) - r + e, b = Math.max(l0 - l, l - l1) + e; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - e; };
export const capsule = (a, b, ra, rb = ra) => (x, y, l) => { const px = x - a[0], py = y - a[1], pl = l - a[2], dx = b[0] - a[0], dy = b[1] - a[1], dl = b[2] - a[2], t = clamp((px * dx + py * dy + pl * dl) / (dx * dx + dy * dy + dl * dl)); return Math.hypot(px - dx * t, py - dy * t, pl - dl * t) - lerp(ra, rb, t); };
export const rotated = (f, cx, cy, cl, { pitch = 0, yaw = 0, roll = 0 }) => { const cp = Math.cos(pitch), sp = Math.sin(pitch), cw = Math.cos(yaw), sw = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll); return (x, y, l) => { let a = x - cx, b = y - cy, c = l - cl; [a, c] = [a * cw - c * sw, a * sw + c * cw]; [b, c] = [b * cp - c * sp, b * sp + c * cp]; [a, b] = [a * cr - b * sr, a * sr + b * cr]; return f(a + cx, b + cy, c + cl); }; };
export const mirror = (f) => (x, y, l) => f(Math.abs(x), y, l);
export const any = (...fs) => (x, y, l) => { let m = 1e9; for (const f of fs) { const v = f(x, y, l); if (v < m) m = v; } return m; };

// --- meshing: dual contouring keeps creases that marching cubes would round off -----------------
export function mesh(f, [x0, x1, y0, y1, l0, l1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nl = Math.ceil((l1 - l0) / h) + 1, F = new Float32Array(nx * ny * nl), B = 6, at = (i, j, k) => (k * ny + j) * nx + i;
  // Skip blocks that are plainly far from the surface.
  for (let k = 0; k < nl; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(x0 + (i + B / 2) * h, y0 + (j + B / 2) * h, l0 + (k + B / 2) * h), far = Math.abs(c) > B * h * 1.7;
    for (let kk = k; kk < Math.min(nl, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) F[at(ii, jj, kk)] = far ? c : f(x0 + ii * h, y0 + jj * h, l0 + kk * h);
  }
  const e = 0.0015, grad = (x, y, l) => { const a = f(x + e, y, l) - f(x - e, y, l), b = f(x, y + e, l) - f(x, y - e, l), c = f(x, y, l + e) - f(x, y, l - e), m = 1 / (Math.hypot(a, b, c) || 1); return [a * m, b * m, c * m]; };
  const cell = new Int32Array(nx * ny * nl).fill(-1), P = [];
  const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
  for (let k = 0; k < nl - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0; for (let q = 0; q < 8; q++) if (F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))] < 0) s++;
    if (s === 0 || s === 8) continue;
    let n = 0, mx = 0, my = 0, ml = 0; const A = [0, 0, 0, 0, 0, 0], b = [0, 0, 0];
    for (const [a0, a1, a2, b0, b1, b2] of E) {
      const u = F[at(i + a0, j + a1, k + a2)], v = F[at(i + b0, j + b1, k + b2)]; if ((u < 0) === (v < 0)) continue;
      let lo = 0, hi = 1, fu = u, fv = v, t = 0.5; const pt = (q) => [x0 + (i + lerp(a0, b0, q)) * h, y0 + (j + lerp(a1, b1, q)) * h, l0 + (k + lerp(a2, b2, q)) * h];
      for (let q = 0; q < 6; q++) { t = clamp(lo + (hi - lo) * fu / (fu - fv), lo + (hi - lo) * 0.05, hi - (hi - lo) * 0.05); const w = f(...pt(t)); if ((w < 0) === (fu < 0)) { lo = t; fu = w; } else { hi = t; fv = w; } if (Math.abs(w) < 1e-5) break; }
      const p = pt(t), g = grad(...p), d = g[0] * p[0] + g[1] * p[1] + g[2] * p[2];
      A[0] += g[0] * g[0]; A[1] += g[0] * g[1]; A[2] += g[0] * g[2]; A[3] += g[1] * g[1]; A[4] += g[1] * g[2]; A[5] += g[2] * g[2]; b[0] += g[0] * d; b[1] += g[1] * d; b[2] += g[2] * d; mx += p[0]; my += p[1]; ml += p[2]; n++;
    }
    mx /= n; my /= n; ml /= n; const L = 0.06; A[0] += L; A[3] += L; A[5] += L; b[0] += L * mx; b[1] += L * my; b[2] += L * ml;
    const det = A[0] * (A[3] * A[5] - A[4] * A[4]) - A[1] * (A[1] * A[5] - A[4] * A[2]) + A[2] * (A[1] * A[4] - A[3] * A[2]);
    let X = (b[0] * (A[3] * A[5] - A[4] * A[4]) - A[1] * (b[1] * A[5] - A[4] * b[2]) + A[2] * (b[1] * A[4] - A[3] * b[2])) / det, Y = (A[0] * (b[1] * A[5] - A[4] * b[2]) - b[0] * (A[1] * A[5] - A[4] * A[2]) + A[2] * (A[1] * b[2] - b[1] * A[2])) / det, Z = (A[0] * (A[3] * b[2] - b[1] * A[4]) - A[1] * (A[1] * b[2] - b[1] * A[2]) + b[0] * (A[1] * A[4] - A[3] * A[2])) / det;
    X = clamp(X, x0 + (i - 0.1) * h, x0 + (i + 1.1) * h); Y = clamp(Y, y0 + (j - 0.1) * h, y0 + (j + 1.1) * h); Z = clamp(Z, l0 + (k - 0.1) * h, l0 + (k + 1.1) * h);
    cell[at(i, j, k)] = P.length / 3; P.push(X, Y, Z);
  }
  const I = [], quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nl - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !s);
    if (s !== F[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !s);
  }
  return { P: Float64Array.from(P), I: Int32Array.from(I), grad };
}

// --- simplification: quadric edge collapse ------------------------------------------------------
export function simplify({ P, I, grad }, target) {
  const nv = P.length / 3, Q = new Float64Array(nv * 10), tris = Array.from({ length: I.length / 3 }, (_, i) => [I[i * 3], I[i * 3 + 1], I[i * 3 + 2]]), alive = new Uint8Array(tris.length).fill(1), of = Array.from({ length: nv }, () => []), ver = new Int32Array(nv), pos = Float64Array.from(P);
  const nrm = (t) => { const [a, b, c] = t, ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  tris.forEach((t, i) => { const n = nrm(t), m = Math.hypot(...n) || 1e-12, a = n[0] / m, b = n[1] / m, c = n[2] / m, d = -(a * pos[t[0] * 3] + b * pos[t[0] * 3 + 1] + c * pos[t[0] * 3 + 2]), w = m; for (const v of t) { of[v].push(i); const q = v * 10; Q[q] += a * a * w; Q[q + 1] += a * b * w; Q[q + 2] += a * c * w; Q[q + 3] += a * d * w; Q[q + 4] += b * b * w; Q[q + 5] += b * c * w; Q[q + 6] += b * d * w; Q[q + 7] += c * c * w; Q[q + 8] += c * d * w; Q[q + 9] += d * d * w; } });
  const heap = [], less = (a, b) => a[0] < b[0], push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], heap[i])) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return r; };
  const cost = (a, b) => { const q = new Float64Array(10); for (let k = 0; k < 10; k++) q[k] = Q[a * 10 + k] + Q[b * 10 + k]; const err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const pa = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], pb = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], pm = pa.map((v, k) => (v + pb[k]) / 2); const c = [pa, pb, pm], det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
    const len = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    if (Math.abs(det) > 1e-14) { const b0 = -q[3], b1 = -q[6], b2 = -q[8], o = [(b0 * (q[4] * q[7] - q[5] * q[5]) - q[1] * (b1 * q[7] - q[5] * b2) + q[2] * (b1 * q[5] - q[4] * b2)) / det, (q[0] * (b1 * q[7] - q[5] * b2) - b0 * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * b2 - b1 * q[2])) / det, (q[0] * (q[4] * b2 - b1 * q[5]) - q[1] * (q[1] * b2 - b1 * q[2]) + b0 * (q[1] * q[5] - q[4] * q[2])) / det]; if (Math.hypot(o[0] - pm[0], o[1] - pm[1], o[2] - pm[2]) < len * 1.5) c.push(o); }
    let best = null, be = 1e18; for (const p of c) { const v = err(...p); if (v < be) { be = v; best = p; } } return [Math.max(be, 0) + len * len * 1e-7, best]; };
  const edge = (a, b) => { const [c, p] = cost(a, b); push([c, a, b, ver[a], ver[b], p]); };
  for (const t of tris) for (let k = 0; k < 3; k++) if (t[k] < t[(k + 1) % 3]) edge(t[k], t[(k + 1) % 3]);
  let live = tris.length; const dead = new Uint8Array(nv);
  while (live > target && heap.length) {
    const [, a, b, va, vb, p] = pop(); if (dead[a] || dead[b] || ver[a] !== va || ver[b] !== vb) continue;
    // Refuse a collapse that would flip or squash a triangle.
    let ok = true; const old = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], chk = [];
    for (const v of [a, b]) for (const i of of[v]) if (alive[i] && !(tris[i].includes(a) && tris[i].includes(b))) chk.push([i, nrm(tris[i])]);
    for (const v of [a, b]) { pos[v * 3] = p[0]; pos[v * 3 + 1] = p[1]; pos[v * 3 + 2] = p[2]; }
    for (const [i, n] of chk) { const m = nrm(tris[i]), q = Math.hypot(...n) * Math.hypot(...m); if (q < 1e-16 || (n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) / q < 0.45) { ok = false; break; } }
    if (!ok) { [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]] = old; continue; }
    dead[b] = 1; ver[a]++; for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
    for (const i of of[b]) { if (!alive[i]) continue; const t = tris[i]; if (t.includes(a)) { alive[i] = 0; live--; } else { t[t.indexOf(b)] = a; of[a].push(i); } }
    of[a] = of[a].filter((i) => alive[i]); const nb = new Set(); for (const i of of[a]) for (const v of tris[i]) if (v !== a) nb.add(v); for (const v of nb) edge(a, v);
  }
  const map = new Int32Array(nv).fill(-1), oP = [], oN = [], oI = [];
  tris.forEach((t, i) => { if (!alive[i]) return; for (const v of t) { if (map[v] < 0) { map[v] = oP.length / 3; const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; oP.push(x, y, z); oN.push(...grad(x, y, z)); } oI.push(map[v]); } });
  return { P: oP, N: oN, I: oI };
}
