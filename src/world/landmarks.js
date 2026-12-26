// One-off set pieces that cross or overlook the road.
import * as THREE from 'three/webgpu';
import { Fn, uniform, vec3, vec4, float, positionGeometry, positionWorld, smoothstep, sin, cos, time, uv, mrt, abs, pow } from 'three/tsl';
import { atRoad, box, strip, sweep, toGeometry } from './road.js';
import { release } from '../core/release.js';
import { env } from './sky.js';
import { keepBehind } from '../cars/model.js';
import { noise2, smooth } from '../core/math.js';

const Mx = () => new THREE.Matrix4(), V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (p, s, d, y = 0, yaw = 0) => atRoad(p, s, d, y, yaw, Mx());

export class Landmarks {
  constructor(road, tier) { this.road = road; this.tier = tier; this.list = []; this.group = new THREE.Group(); }
  put(b) { const m = new THREE.Mesh(toGeometry(b), this.road.fixtures); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.group.add(m); this.list.push(m); }

  build(stage, roads, height) {
    const p = roads.trunk; if (stage.arch) this.arch(p, stage.arch); if (stage.viaduct) this.viaduct(p, stage.viaduct, height); if (stage.bridge) this.bridge(p, stage.bridge, stage.land === 'bay'); if (stage.lighthouse) this.lighthouse(p, stage.lighthouse, height);
  }

  // A natural arch: one rock limb thrown over the road, banded like the canyon walls.
  arch(p, s) {
    const b = strip(), m = at(p, s, 0), n = 34, k = 18, pos = [], idx = [], spine = []; const pt = (i, j) => { const t = i / n, a = Math.PI * (1.08 - t * 1.16), R = 16.5, c = V(Math.cos(a) * R, Math.sin(a) * 19 - 1.5, Math.sin(a * 2 + 0.6) * 2.4), th = 5.2 + 3.4 * Math.abs(Math.cos(a)) ** 1.5, q = j / k * Math.PI * 2, nx = Math.cos(a), ny = Math.sin(a) * 0.9, w = th * (1 + noise2(t * 7 + 3, Math.cos(q) * 1.6 + 2, 4) * 0.34 + noise2(t * 17, q * 2.2, 9) * 0.13), o = Math.cos(q) * w, z = Math.sin(q) * w * 1.15; return V(c.x + nx * Math.max(o, -4.6), c.y + ny * Math.max(o, -4.6), c.z + z); };
    for (let i = 0; i <= n; i++) { const ring = []; for (let j = 0; j <= k; j++) ring.push(pt(i, j % k)); pos.push(...ring); const c = V(0, 0, 0); for (let j = 0; j < k; j++) c.add(ring[j]); spine.push(c.divideScalar(k).applyMatrix4(m)); } for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j; idx.push([a, a + 1, a + k + 2], [a, a + k + 2, a + k + 1]); }
    for (const t of idx) { const q = t.map((i) => pos[i].clone().applyMatrix4(m)), nn = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), mid = V((q[0].x + q[1].x + q[2].x) / 3, (q[0].y + q[1].y + q[2].y) / 3, (q[0].z + q[1].z + q[2].z) / 3), c0 = spine[Math.floor(t[0] / (k + 1))]; if (nn.dot(mid.clone().sub(c0)) < 0) nn.negate(); const o = b.pos.length / 3; for (const v of q) { const band = 0.5 + 0.5 * Math.sin(v.y * 1.25 + noise2(v.x / 9, v.z / 9, 3) * 2.2), l = 0.72 + 0.4 * band; b.pos.push(v.x, v.y, v.z); b.nrm.push(nn.x, nn.y, nn.z); b.col.push(0.60 * l, 0.205 * l, 0.085 * l, 0); b.surf.push(0.95, 0, 0, 0); b.at.push(90, s); } b.idx.push(o, o + 1, o + 2); }
    this.put(b);
  }

  // Two tiers of stone arches across the valley. The road runs under the middle span.
  viaduct(p, s, height) {
    const b = strip(), P = p.at(s, {}), m = Mx().makeRotationY(-P.h + 0.32).setPosition(P.x, P.y, P.z), span = 25, W = 6.4, spring = 11.5, r = (span - 4.2) / 2, top = spring + r + 2.2, stone = (x, y) => { const v = 0.52 + 0.10 * Math.sin(x * 1.9 + y * 2.7) * Math.sin(x * 0.7 - y * 1.3); return [v * 1.10, v * 0.92, v * 0.68, 0]; }, S = [0.93, 0, 0, 0], q = V(0, 0, 0), nv = V(0, 0, 0);
    const vert = (x, y, z, nx, ny, nz) => { q.set(x, y, z).applyMatrix4(m); nv.set(nx, ny, nz).transformDirection(m); b.pos.push(q.x, q.y, q.z); b.nrm.push(nv.x, nv.y, nv.z); b.col.push(...stone(x, y)); b.surf.push(...S); b.at.push(90, s); return b.pos.length / 3 - 1; };
    for (let i = -8; i <= 8; i++) { const cx = i * span; { q.set(cx + span / 2, 0, 0).applyMatrix4(m); const g = Math.min(height(q.x, q.z), P.y) - P.y - 4; box(b, Mx().makeTranslation(cx + span / 2, (spring + g) / 2, 0).premultiply(m), 4.2, spring - g, W, { col: [0.56, 0.47, 0.34, 0], surf: S, at: [90, s] }); box(b, Mx().makeTranslation(cx + span / 2, spring, 0).premultiply(m), 5.0, 0.7, W + 0.7, { col: [0.64, 0.55, 0.41, 0], surf: S, at: [90, s] }); }
      const N = 14; for (const f of [-1, 1]) { let pr = null; for (let k = 0; k <= N; k++) { const a = Math.PI * (1 - k / N), x = cx + Math.cos(a) * r, y = spring + Math.sin(a) * r, u = vert(x, y, f * W / 2, 0, 0, f), t = vert(cx + (k / N - 0.5) * span, top, f * W / 2, 0, 0, f); if (pr) b.idx.push(pr[0], u, t, pr[0], t, pr[1]); pr = [u, t]; } for (const e of [-1, 1]) { const u = vert(cx + e * r, spring, f * W / 2, 0, 0, f), t = vert(cx + e * span / 2, top, f * W / 2, 0, 0, f), l = vert(cx + e * span / 2, spring, f * W / 2, 0, 0, f); b.idx.push(u, l, t); } } { let pr = null; for (let k = 0; k <= N; k++) { const a = Math.PI * (1 - k / N), x = cx + Math.cos(a) * r, y = spring + Math.sin(a) * r, u = vert(x, y, -W / 2, -Math.cos(a), -Math.sin(a), 0), t = vert(x, y, W / 2, -Math.cos(a), -Math.sin(a), 0); if (pr) b.idx.push(pr[0], pr[1], t, pr[0], t, u); pr = [u, t]; } } }
    box(b, Mx().makeTranslation(0, top + 0.5, 0).premultiply(m), span * 17, 1.0, W + 1.1, { col: [0.62, 0.53, 0.39, 0], surf: S, at: [90, s] }); for (const f of [-1, 1]) box(b, Mx().makeTranslation(0, top + 1.6, f * (W / 2 + 0.2)).premultiply(m), span * 17, 1.4, 0.5, { col: [0.55, 0.47, 0.35, 0], surf: S, at: [90, s] });
    this.put(b);
  }

  // Cable-stayed bridge: deck, two A-shaped pylons and fans of cable.
  bridge(p, [s0, s1], sea) {
    const b = strip(), L = s1 - s0, white = { col: sea ? [0.86, 0.80, 0.76, 0] : [0.70, 0.20, 0.12, 0], surf: [0.5, 0.2, 0, 0] }, deck = { col: [0.34, 0.34, 0.36, 0], surf: [0.7, 0, 0, 0] };
    for (let s = s0 - 6; s < s1 + 6; s += 40) sweep(b, p, s, Math.min(s1 + 6, s + 40), [[-9.4, -0.42, -1, 0], [-9.4, -1.5, -1, -0.3], [-5, -2.6, -0.3, -1], [5, -2.6, 0.3, -1], [9.4, -1.5, 1, -0.3], [9.4, -0.42, 1, 0]], { off: null, step: 8, ...deck });
    const H = sea ? 58 : 46, pylons = [s0 + L * 0.24, s0 + L * 0.76];
    for (const ps of pylons) { for (const d of [-1, 1]) { const lean = 0.085 * d, low = sea ? -22 : -70, leg = H - low, m = at(p, ps, d * 10.2, 0).multiply(Mx().makeRotationZ(lean)); box(b, m.clone().multiply(Mx().makeTranslation(0, low + leg / 2, 0)), 1.5, leg, 2.6, { ...white, at: [90, ps] }); } for (const y of [-4, H * 0.5, H * 0.82]) box(b, at(p, ps, 0, y), 20.4 - y * 0.165, 1.6, 2.0, { ...white, at: [90, ps] }); box(b, at(p, ps, 0, H), 13, 2.4, 2.8, { ...white, at: [90, ps] });
      box(b, at(p, ps, 0, H + 2), 0.8, 1.2, 0.8, { col: [1, 0.12, 0.06, 0.9], surf: [0.5, 0, 0, 0], at: [90, ps] }); }
    // Cables: thin crossed ribbons, so they hold up from any side.
    const cable = (A, B) => { const d = B.clone().sub(A), n1 = V(d.z, 0, -d.x).normalize(), n2 = d.clone().cross(n1).normalize(); for (const n of [n1, n2]) { const o = b.pos.length / 3; for (const q of [A, B]) for (const e of [-0.065, 0.065]) { b.pos.push(q.x + n.x * e, q.y + n.y * e, q.z + n.z * e); b.nrm.push(n2.x, Math.abs(n2.y), n2.z); b.col.push(0.80, 0.80, 0.80, 0); b.surf.push(0.4, 0.3, 0, 0); b.at.push(90, s0); } b.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } };
    for (const ps of pylons) for (const d of [-1, 1]) for (let k = 1; k <= 11; k++) for (const e of [-1, 1]) { const s = ps + e * k * L * 0.0218; if (s < s0 - 4 || s > s1 + 4) continue; cable(V(0, 0, 0).applyMatrix4(at(p, ps, d * (10.2 - 0.085 * (H - 1 - k * 1.7)), H - 1 - k * 1.7)), V(0, 0, 0).applyMatrix4(at(p, s, d * 9.0, 0.1))); }
    this.put(b);
  }

  lighthouse(p, s, height) {
    const b = strip(), P = p.at(s, {}), d = 46, x = P.x + Math.cos(P.h) * d, z = P.z + Math.sin(P.h) * d, y = Math.max(3, height(x, z)) - 1, N = 20, ring = (r, yy, c, g = 0) => { const o = b.pos.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; b.pos.push(x + Math.cos(a) * r, y + yy, z + Math.sin(a) * r); b.nrm.push(Math.cos(a), 0.08, Math.sin(a)); b.col.push(...c, g); b.surf.push(0.6, 0, 0, 0); b.at.push(90, s); } return o; }, join = (a, c) => { for (let i = 0; i < N; i++) b.idx.push(a + i, a + i + 1, c + i + 1, a + i, c + i + 1, c + i); };
    const W = [0.84, 0.85, 0.84], R = [0.62, 0.05, 0.035], tall = 27; for (let k = 0; k < 6; k++) { const c = k & 1 ? R : W, y0 = -3 + k * (tall + 3) / 6, y1 = -3 + (k + 1) * (tall + 3) / 6, r = (yy) => 3.6 - 1.5 * smooth(-3, tall, yy); join(ring(r(y0), y0, c), ring(r(y1), y1, c)); } join(ring(2.1, tall, W), ring(3.0, tall + 0.4, W)); join(ring(3.0, tall + 0.4, [0.1, 0.1, 0.12]), ring(3.0, tall + 1.5, [0.1, 0.1, 0.12])); join(ring(1.6, tall + 0.4, [1, 0.86, 0.55], 1.6), ring(1.6, tall + 3.2, [1, 0.86, 0.55], 1.6)); join(ring(2.1, tall + 3.2, R), ring(0.1, tall + 5.4, R));
    box(b, Mx().makeRotationY(0.4).setPosition(x - 8, y + 1.2, z + 4), 9, 5, 6, { col: [...W, 0], surf: [0.8, 0, 0, 0], at: [90, s] }); this.put(b);
    // The beam: two thin wedges of light turning about the lamp.
    const g = new THREE.BufferGeometry(), pos = [], uvs = []; for (const q of [0, Math.PI]) for (const v of [0, 1]) { const u = [[0, 0], [240, -9], [240, 9]]; for (const [l, w] of u) { pos.push(Math.cos(q) * l + (v ? 0 : -Math.sin(q) * w), v ? w : 0, Math.sin(q) * l + (v ? 0 : Math.cos(q) * w)); uvs.push(l / 240, w / 9 * 0.5 + 0.5); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const m = new THREE.NodeMaterial(); m.lights = false; m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.blending = THREE.AdditiveBlending; m.fog = false; const a = time.mul(0.75), q = positionGeometry; m.positionNode = vec3(q.x.mul(cos(a)).sub(q.z.mul(sin(a))), q.y, q.x.mul(sin(a)).add(q.z.mul(cos(a)))); const e = uv(); m.colorNode = vec4(vec3(1.0, 0.92, 0.72).mul(pow(e.x.oneMinus(), 1.6)).mul(smoothstep(0.5, 0.0, abs(e.y.sub(0.5)))).mul(0.55), 0); if (this.tier.taa || this.tier.ao) m.mrtNode = mrt(keepBehind(this.tier));
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y + tall + 1.9, z); mesh.frustumCulled = false; this.group.add(mesh); this.list.push(mesh);
  }
  clear() { for (const m of this.list) release(m); this.list.length = 0; }
}
void Fn; void uniform; void float; void positionWorld; void env;
