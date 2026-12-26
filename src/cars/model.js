// Loads the baked vehicles and draws each with one mesh: wheels, steering, suspension and pop-up
// lamps all move in the vertex shader, driven by per-object values.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, uniform, vec2, vec3, vec4, float, int, mix, dot, saturate, smoothstep, normalize, max, min, abs, sin, cos, pow, select, step, fract, floor, reflect, exp, length, uv, mod,
  positionGeometry, positionPrevious, positionWorld, normalGeometry, cameraPosition, cameraViewMatrix, modelNormalMatrix, texture, textureLoad, ivec2, time, modelWorldMatrix, transformNormalToView, mrt, velocity, output,
} from 'three/tsl';
import { env, headlight, reflected } from '../world/sky.js';
import { noiseTex } from '../fx/textures.js';
import { BOUNDS, detailMap } from './details.js';

// Per material: colour, then roughness, metalness, mirror strength. Order matches tools/cars/cars.mjs.
const TABLE = [
  [[1, 1, 1], 0.27, 0, 1.15], [[0.018, 0.018, 0.020], 0.62, 0, 0.25], [[0.008, 0.008, 0.010], 0.18, 0, 0.8], [[0.40, 0.42, 0.45], 0.30, 0.8, 0.62], [[0.01, 0.014, 0.02], 0.06, 0, 1.3], [[0.42, 0.235, 0.115], 0.62, 0, 0.12], [[0.022, 0.021, 0.021], 0.75, 0, 0.08],
  [[0.52, 0.012, 0.008], 0.20, 0, 0.5], [[0.72, 0.74, 0.76], 0.12, 0, 1], [[0.72, 0.24, 0.02], 0.22, 0, 0.7], [[0.62, 0.37, 0.25], 0.60, 0, 0.05], [[0.050, 0.026, 0.014], 0.55, 0, 0.10], [[0.86, 0.86, 0.82], 0.80, 0, 0.04], [[0.90, 0.60, 0.06], 0.75, 0, 0.05],
  [[0.72, 0.70, 0.62], 0.50, 0, 0.2], [[0.020, 0.020, 0.021], 0.88, 0, 0.06], [[0.70, 0.70, 0.72], 0.20, 0, 0.7], [[0.045, 0.038, 0.034], 0.55, 0.6, 0.2], [[0.80, 0.80, 0.78], 0.40, 0, 0.6], [[0.52, 0.25, 0.085], 0.5, 0, 0.12],
];
const table = (() => { const d = new Float32Array(32 * 2 * 4); TABLE.forEach(([c, r, m, k], i) => { d.set([...c, 1], i * 4); d.set([r, m, k, 0], (32 + i) * 4); }); const t = new THREE.DataTexture(d, 32, 2, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; })();

const per = (init, pick) => uniform(init).onObjectUpdate(({ object }, self) => { const v = pick(object.userData.car); if (self.value && self.value.copy) self.value.copy(v); else self.value = v; });
const rotX = (p, a) => { const s = sin(a), c = cos(a); return vec3(p.x, p.y.mul(c).sub(p.z.mul(s)), p.y.mul(s).add(p.z.mul(c))); };
const rotYy = (p, a) => { const s = sin(a), c = cos(a); return vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))); };

// What bodywork reflects: sky, a roadside silhouette rushing past, the road below, tunnel lamps.
const surround = Fn(([dir, p, lod]) => {
  const c = reflected(dir, lod).toVar();
  const az = dir.x.div(dir.z.abs().add(0.35)), side = step(0.0, dir.x).mul(7.7);
  const line = texture(noiseTex, vec2(p.z.mul(0.0045).add(az.mul(0.11)).add(side), 0.37)).level(1).r;
  const tree = smoothstep(0.03, -0.03, dir.y.sub(line.mul(0.52).sub(0.10))).mul(smoothstep(0.15, 0.55, abs(dir.x))).mul(env.inside.oneMinus());
  c.assign(mix(c, env.bounce.mul(vec3(0.16, 0.19, 0.12)), tree.mul(0.85)));
  c.assign(mix(c, env.sky.mul(0.055).add(env.sunColor.mul(0.012)), smoothstep(0.01, -0.05, dir.y)));
  // In a tunnel the roof lamps slide over the body.
  const t = float(5.6).div(dir.y.max(0.02)), hx = dir.x.mul(t).abs().sub(3.4).abs(), hz = mod(p.z.add(dir.z.mul(t)), 12.0).sub(6.0).abs();
  const lamp = smoothstep(0.75, 0.25, hx).mul(smoothstep(1.9, 1.1, hz)).mul(step(0.05, dir.y));
  c.assign(mix(c, env.tunnelLight.mul(lamp.mul(3.2).add(0.05)), env.inside));
  return c;
});

const SILL = { vela: 0.235, kestrel: 0.225, magna: 0.225, hatch: 0.24, saloon: 0.24, van: 0.27, pickup: 0.40, truck: 0.55, coach: 0.40 };
function carMaterial(name, map, tier) {
  const m = new THREE.MeshStandardNodeMaterial();
  const aux = attribute('aAux', 'vec2'), wh = attribute('aWheel', 'vec4'); // wheel centre xyz, kind: 0 body, 1 front wheel, 2 rear wheel, 3 pop-up, 4–5 blur disc front/rear
  const pose = per(new THREE.Vector4(), (c) => c.pose), move = per(new THREE.Vector4(), (c) => c.move); // roll, pitch, heave, pop-up · spin, steer, blur, 0
  const paint = per(new THREE.Vector3(), (c) => c.paint), lights = per(new THREE.Vector4(), (c) => c.lights); // tail, brake, head, indicator
  const kind = wh.w, isWheel = kind.greaterThan(0.5).and(kind.notEqual(3.0)), disc = kind.greaterThan(3.5), front = kind.equal(1.0).or(kind.equal(4.0)), pop = kind.equal(3.0);
  const lean = (p) => { const q = p.sub(vec3(0, 0.35, 0)); const a = rotX(q, pose.y), s = sin(pose.x), c = cos(pose.x); return vec3(a.x.mul(c).sub(a.y.mul(s)), a.x.mul(s).add(a.y.mul(c)), a.z).add(vec3(0, float(0.35).add(pose.z), 0)); };
  const leanN = (n) => { const a = rotX(n, pose.y), s = sin(pose.x), c = cos(pose.x); return vec3(a.x.mul(c).sub(a.y.mul(s)), a.x.mul(s).add(a.y.mul(c)), a.z); };
  m.positionNode = Fn((b) => {
    const p = positionGeometry.toVar();
    // Fast wheels: the spokes retreat and a blurred disc takes their place.
    const spoke = aux.x.greaterThan(2.5).and(aux.x.lessThan(3.5)).and(isWheel).and(disc.not()), sx = wh.x.sign();
    p.x.assign(select(spoke, p.x.sub(sx.mul(move.z).mul(0.045)), select(disc, p.x.sub(sx.mul(move.z.oneMinus()).mul(0.20)), p.x)));
    const w = rotX(p, move.x), ws = select(front, rotYy(w, move.y), w).add(wh.xyz);
    const lift = pose.w, pp = rotX(p.sub(vec3(0, 0, -0.1)), lift.oneMinus().mul(0.55)).add(vec3(0, lift.mul(0.115).sub(0.075), -0.1)).add(wh.xyz);
    p.assign(select(isWheel, ws, lean(select(pop, pp, p))));
    if (b.needsPreviousData()) positionPrevious.assign(p);
    return p;
  })();
  const nL = Fn(() => { const w = rotX(normalGeometry, move.x), s = select(front, rotYy(w, move.y), w); return select(isWheel, s, leanN(select(pop, rotX(normalGeometry, pose.w.oneMinus().mul(0.55)), normalGeometry))); })();
  const nW = normalize(varying(modelWorldMatrix.mul(vec4(nL, 0)).xyz));
  const id = aux.x.add(0.5), c0 = varying(table_(id, 0)), c1 = varying(table_(id, 1)), ao = varying(aux.y), code = varying(aux.x), g = varying(positionGeometry), gn = varying(normalGeometry), part = varying(kind);
  // Projected detail.
  const [l0, l1, top, half] = BOUNDS[name], l = g.z.negate(), nx = abs(gn.x), nl = gn.z.negate();
  const u = l.sub(l0).div(l1 - l0), ax = abs(g.x).div(half);
  const sill = smoothstep(0.006, -0.006, g.y.sub(SILL[name])).mul(step(code, 0.5)).mul(step(part, 0.5));
  const sideUV = vec2(u, float(top).sub(g.y).div(top).mul(0.5)), topUV = vec2(u, ax.mul(0.25).add(0.5)), tailUV = vec2(ax.mul(0.5), float(top).sub(g.y).div(top).mul(0.25).add(0.75)), noseUV = vec2(ax.mul(0.5).add(0.5), float(top).sub(g.y).div(top).mul(0.25).add(0.75));
  const isSide = nx.greaterThan(0.60), isTail = nl.lessThan(-0.70), isNose = nl.greaterThan(0.80);
  const dUV = select(isSide, sideUV, select(isTail, tailUV, select(isNose, noseUV, topUV)));
  const shellOnly = step(code, 1.5).add(step(17.5, code).mul(step(code, 18.5))).mul(step(part, 0.5));
  const d = texture(map, dUV).toVar(), cover = d.a.mul(shellOnly).toVar();
  const isPaint = step(code, 0.5).mul(cover.oneMinus()).mul(sill.oneMinus()), isPaint2 = step(17.5, code).mul(step(code, 18.5));
  const p = positionWorld, V = normalize(p.sub(cameraPosition)), ndv = saturate(dot(V.negate(), nW));
  // Metallic base coat darkens towards the edges, which reads as depth in the paint.
  const base = mix(mix(c0.rgb.mul(mix(vec3(1), paint, step(code, 0.5))), d.rgb, cover), vec3(0.018), sill).mul(mix(float(1), pow(ndv, 0.55).mul(0.42).add(0.66), isPaint)).toVar();
  const shade = mix(float(0.22), float(1), ao).toVar();
  const lum = max(d.r, max(d.g, d.b)), glassy = cover.mul(smoothstep(0.12, 0.02, lum));
  const dim = env.inside.mul(-0.82).add(1);
  m.colorNode = vec4(base.mul(shade).mul(dim), 1);
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
  m.roughnessNode = mix(c1.x, float(0.08), glassy); m.metalnessNode = c1.y.mul(0.35);
  const R = reflect(V, nW), f5 = pow(ndv.oneMinus(), 5.0);
  const mirror = mix(mix(c1.z, float(1.5), glassy), float(0.2), sill).mul(mix(shade, float(1), 0.25));
  const coat = f5.mul(0.60).add(0.042).add(c1.y.mul(0.45));
  const sharp = surround(R, p, float(0)).mul(coat).mul(mirror);
  // A broad, coloured reflection under the clear coat.
  const broad = surround(normalize(R.add(nW.mul(0.6))), p, float(5)).mul(base).mul(isPaint.mul(0.55).add(isPaint2.mul(0.3)).add(c1.y.mul(0.6))).mul(shade);
  const is = (k) => step(k - 0.5, code).mul(step(code, k + 0.5));
  const red = is(7).add(cover.mul(step(0.45, d.r)).mul(step(d.g, 0.12)).mul(step(d.b, 0.12))), white = is(8).add(cover.mul(step(0.96, min(d.r, min(d.g, d.b))))), amber = is(9).add(cover.mul(step(0.6, d.r)).mul(step(d.b, 0.05)).mul(step(0.12, d.g)));
  const pattern = texture(noiseTex, g.xy.mul(9.0)).b.mul(0.5).add(0.7);
  const lampOut = vec3(1.0, 0.035, 0.018).mul(red).mul(lights.x.mul(0.85).add(lights.y.mul(5.5)).add(0.05)).add(vec3(1.0, 0.93, 0.80).mul(white).mul(lights.z.mul(7.0))).add(vec3(1.0, 0.42, 0.04).mul(amber).mul(lights.w.mul(5.0).add(lights.x.mul(0.3)))).mul(pattern);
  const tunnel = env.tunnelLight.mul(saturate(nW.y.mul(0.6).add(0.45))).mul(env.inside).mul(0.62);
  const night = vec3(1.0, 0.66, 0.36).mul(env.lamps).mul(saturate(nW.y.mul(0.5).add(0.5))).mul(0.16);
  const others = per(0, (q) => (q.player ? 0 : 1));
  m.emissiveNode = sharp.add(broad).add(lampOut).add(base.mul(shade).mul(tunnel.add(night).add(headlight(p, nW).mul(others))));
  return m;
}
const table_ = (id, row) => textureLoad(table, ivec2(int(id), row));

export class CarLibrary {
  constructor(tier) { this.tier = tier; this.models = new Map(); }

  async load() {
    const res = await fetch(new URL('../../assets/data/cars.bin', import.meta.url)); if (!res.ok) throw new Error('Could not load the cars: ' + res.status);
    const buf = await res.arrayBuffer(), dv = new DataView(buf), len = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))), base = 8 + len;
    this.raw = new Map();
    for (const m of head.meshes) {
      const o = base + m.at, n = m.n, s = buf.slice(o, o + m.size), q = head.quant / 32767, ip = new Int16Array(s, 0, n * 4), pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = ip[i * 4 + k] * q;
      this.raw.set(m.name, { n, pos, nrm: new Int8Array(s, n * 8, n * 4), aux: new Uint8Array(s, n * 12, n * 4), idx: new Uint16Array(s, n * 16, m.m), info: m.info });
    }
  }

  // Joins body, four wheels, pop-ups and blur discs into one geometry.
  geometry(name, low) {
    const I = this.raw.get(name).info, parts = [[this.raw.get(low ? name + '/lo' : name), 0, 0, 0, 0, 1]];
    const axles = I.axles ? [[I.axles[0], 'wheelF', 1, I.trackF, I.rF], ...I.axles.slice(1).map((l) => [l, 'wheelR', 2, I.trackR, I.rR])] : [[I.axF, 'wheelF', 1, I.trackF, I.rF], [I.axR, 'wheelR', 2, I.trackR, I.rR]];
    for (const [l, w, k, x, r] of axles) for (const s of [-1, 1]) { parts.push([this.raw.get(`${name}/${w}`), s * x, r, -l, k, s]); if (!low) parts.push([this.disc(r * 0.685, (k === 1 ? 0.10 : 0.13)), s * x, r, -l, k + 3, s]); }
    const pop = this.raw.get(name + '/popup'); if (pop && !low) for (const s of [-1, 1]) parts.push([pop, s * I.popupAt[0], I.popupAt[1], -I.popupAt[2], 3, 1]);
    let n = 0, m = 0; for (const p of parts) { n += p[0].n; m += p[0].idx.length; }
    const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), aux = new Float32Array(n * 2), wh = new Float32Array(n * 4), idx = new (n > 65535 ? Uint32Array : Uint16Array)(m); let v = 0, i = 0;
    for (const [g, x, y, z, k, s] of parts) {
      for (let q = 0; q < g.n; q++) { const o = v + q; pos[o * 3] = g.pos[q * 3] * s; pos[o * 3 + 1] = g.pos[q * 3 + 1]; pos[o * 3 + 2] = g.pos[q * 3 + 2] * s; nrm[o * 4] = g.nrm[q * 4] * s; nrm[o * 4 + 1] = g.nrm[q * 4 + 1]; nrm[o * 4 + 2] = g.nrm[q * 4 + 2] * s; aux[o * 2] = g.aux[q * 4]; aux[o * 2 + 1] = g.aux[q * 4 + 1] / 255; wh.set([x, y, z, k], o * 4); }
      for (let q = 0; q < g.idx.length; q++) idx[i++] = g.idx[q] + v; v += g.n;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute('aAux', new THREE.BufferAttribute(aux, 2)); g.setAttribute('aWheel', new THREE.BufferAttribute(wh, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), name === 'truck' || name === 'coach' ? 6 : 3);
    return g;
  }
  // Rim smeared by speed: rings of light and dark.
  disc(r, x) {
    const N = 28, rings = [[0.12, 3], [0.30, 1], [0.62, 3], [0.86, 17], [1, 3]], pos = [], nrm = [], aux = [], idx = [];
    for (let k = 0; k < rings.length - 1; k++) { const b = pos.length / 3; for (let i = 0; i <= N; i++) for (const q of [rings[k][0], rings[k + 1][0]]) { const a = i / N * Math.PI * 2; pos.push(x - 0.02 * (1 - q), Math.cos(a) * r * q, Math.sin(a) * r * q); nrm.push(120, Math.cos(a) * 30, Math.sin(a) * 30, 0); aux.push(rings[k][1], 200, 0, 0); } for (let i = 0; i < N; i++) { const o = b + i * 2; idx.push(o, o + 1, o + 3, o, o + 3, o + 2); } }
    return { n: pos.length / 3, pos: Float32Array.from(pos), nrm: Int8Array.from(nrm), aux: Uint8Array.from(aux), idx: Uint16Array.from(idx) };
  }

  model(name) {
    let m = this.models.get(name);
    if (!m) { const hero = ['vela', 'kestrel', 'magna'].includes(name); m = { hi: this.geometry(name, false), lo: this.geometry(name, true), material: carMaterial(name, detailMap(name, hero && this.tier.order > 0), this.tier), info: this.raw.get(name).info }; m.material.side = hero ? THREE.DoubleSide : THREE.FrontSide; this.models.set(name, m); }
    return m;
  }
}

const shadowGeo = new THREE.PlaneGeometry(1, 1); shadowGeo.rotateX(-Math.PI / 2);
let shadowMat = null, glassMat = null, plateMats = new Map();
function underShadow(tier) {
  if (shadowMat) return shadowMat;
  shadowMat = new THREE.NodeMaterial(); shadowMat.lights = false; shadowMat.transparent = true; shadowMat.depthWrite = false; shadowMat.fog = false;
  const q = abs(uv().sub(0.5)).mul(2.0), e = smoothstep(1.0, 0.45, q.x).mul(smoothstep(1.0, 0.62, q.y));
  shadowMat.colorNode = vec4(0, 0, 0, e.mul(0.80)); shadowMat.polygonOffset = true; shadowMat.polygonOffsetFactor = -2;
  if (tier.taa || tier.ao || tier.ssr) shadowMat.mrtNode = mrt(keepBehind(tier));
  return shadowMat;
}
// Transparent things leave motion and normals of what is behind them alone.
export const keepBehind = (tier) => { const t = {}; if (tier.taa) t.velocity = vec4(0); if (tier.ao || tier.ssr) t.normal = vec4(0); return t; };

export class Car {
  constructor(lib, name, { player = false, paint = [0.7, 0.03, 0.02] } = {}) {
    const M = lib.model(name); this.lib = lib; this.name = name; this.info = M.info; this.M = M;
    this.pose = new THREE.Vector4(); this.move = new THREE.Vector4(); this.paint = new THREE.Vector3(...paint); this.lights = new THREE.Vector4(); this.player = player;
    this.group = new THREE.Group();
    this.body = new THREE.Mesh(M.hi, M.material); this.body.userData.car = this; this.body.castShadow = true; this.body.receiveShadow = true; this.group.add(this.body);
    const s = new THREE.Mesh(shadowGeo, underShadow(lib.tier)); const long = name === 'truck' || name === 'coach'; s.scale.set(long ? 3.4 : 2.6, 1, long ? 11.2 : 5.3); s.position.y = 0.03; s.renderOrder = -2; this.group.add(s); this.under = s;
    if (player) { this.group.add(plate(M.info, name)); if (M.info.glass) this.group.add(windscreen(M.info.glass, lib.tier)); }
  }
  setPaint(c) { this.paint.set(...c); }
  detail(near) { const g = near ? this.M.hi : this.M.lo; if (this.body.geometry !== g) this.body.geometry = g; }
}

function windscreen({ base, top }, tier) {
  if (!glassMat) {
    glassMat = new THREE.NodeMaterial(); glassMat.lights = false; glassMat.transparent = true; glassMat.depthWrite = false; glassMat.side = THREE.DoubleSide;
    const n = normalize(modelWorldMatrix.mul(vec4(normalGeometry, 0)).xyz), V = normalize(positionWorld.sub(cameraPosition)), nn = n.mul(dot(n, V).negate().sign()), f = pow(saturate(dot(V.negate(), nn)).oneMinus(), 4.0).mul(0.75).add(0.05);
    glassMat.colorNode = vec4(surround(reflect(V, nn), positionWorld, float(1)).mul(f).div(f.add(0.06)), f.add(0.06));
    if (tier.taa || tier.ao || tier.ssr) glassMat.mrtNode = mrt(keepBehind(tier));
  }
  const N = 12, pos = [], nrm = [], idx = [], P = (u, v) => { const s = Math.abs(u), e = base[0].map((q, i) => q + (base[1][i] - q) * (1 - s * s)), t = top[0].map((q, i) => q + (top[1][i] - q) * (1 - s * s)); e[0] = base[0][0] * u; t[0] = top[0][0] * u; return new THREE.Vector3(...e.map((q, i) => q + (t[i] - q) * v)); };
  for (let i = 0; i <= N; i++) for (const v of [0, 1]) { const u = i / N * 2 - 1, p = P(u, v), n = P(u + 0.01, v).sub(P(u - 0.01, v)).cross(P(u, 1).sub(P(u, 0))).normalize(); pos.push(p.x, p.y, -p.z); nrm.push(n.x, n.y, -n.z); }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, glassMat); m.renderOrder = 3; m.userData.follow = true; return m;
}

function plate(info, name) {
  if (!plateMats.has(name)) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, 512, 112); g.fillStyle = '#1b3fae'; g.fillRect(0, 0, 46, 112); g.fillStyle = '#ffc21f'; g.beginPath(); g.arc(23, 34, 12, 0, 7); g.fill(); g.strokeStyle = '#15151c'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 106);
    g.fillStyle = '#15151c'; g.font = '700 italic 96px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText({ vela: 'SOL 086', kestrel: 'KST 1992', magna: 'MGN 454' }[name] || 'SOL 086', 276, 62);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = vec4(texture(t, uv()).rgb.mul(0.72), 1); m.emissiveNode = texture(t, uv()).rgb.mul(env.lamps.mul(0.22).add(env.inside.mul(0.16))); m.roughnessNode = float(0.45); plateMats.set(name, m);
  }
  const at = { vela: [0.405, 2.066], kestrel: [0.400, 1.996], magna: [0.455, 2.146] }[name], m = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.107), plateMats.get(name)); m.position.set(0, at[0], at[1]); m.userData.follow = true; return m;
}
