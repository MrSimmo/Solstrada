// The road surface, barriers, tunnels and the signs that belong to the route itself.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, uniform, vec2, vec3, vec4, float, mix, dot, saturate, smoothstep, normalize, max, min, abs, sin, cos, pow, select, fract, floor, step, mod, exp, fwidth, reflect,
  positionWorld, normalWorldGeometry, cameraPosition, cameraViewMatrix, texture, time, length, mrt, output, velocity, packNormalToOctahedral,
} from 'three/tsl';
import { release } from '../core/release.js';
import { gritTex, noiseTex } from '../fx/textures.js';
import { env, headlight, reflected } from './sky.js';
import { cloudShade, pal, splitSurface } from './ground.js';
import { DS, FORK, HALF, SWAP, TUNNEL_IN } from '../track/path.js';
import { BARRIER_E } from './gen.js';

export const roadLook = { base: uniform(new THREE.Vector3()), lines: uniform(new THREE.Vector3()), dust: uniform(0), lampStep: uniform(38), lampSide: uniform(0) };

const hash1 = (x) => fract(sin(x.mul(127.1)).mul(43758.5453));

// Lamps are not real lights: their pools are painted on by whoever stands in them.
// s, d: road position. Returns light arriving from the lamp posts.
export const lampPool = Fn(([s, d]) => {
  const q = mod(s, roadLook.lampStep).sub(roadLook.lampStep.mul(0.5)), r = d.sub(HALF - 0.6), l = d.add(HALF - 0.6);
  const f = (x) => exp(q.mul(q).mul(-0.011).sub(x.mul(x).mul(0.020)));
  return vec3(1.0, 0.66, 0.34).mul(f(r).add(f(l).mul(roadLook.lampSide.equal(0).select(1, 0)))).mul(env.lamps).mul(0.95);
});
// Sodium lights down both sides of a tunnel roof.
export const tunnelLamps = Fn(([s, d]) => {
  const q = mod(s, 12.0).sub(6.0), a = d.sub(3.4), b = d.add(3.4);
  return env.tunnelLight.mul(exp(q.mul(q).mul(-0.05).sub(a.mul(a).mul(0.05))).add(exp(q.mul(q).mul(-0.05).sub(b.mul(b).mul(0.05)))).mul(0.9).add(0.16));
});

export function roadMaterial(tier) {
  const m = new THREE.MeshStandardNodeMaterial();
  const r = varying(attribute('aRoad', 'vec4')), p = positionWorld; // d, s, half width, inside a tunnel
  const kerb = varying(attribute('aKerb', 'float'));
  const parts = splitSurface(() => {
    const d = r.x, s = r.y, hw = r.z, inside = r.w, n = normalize(normalWorldGeometry).toVar();
    const q = hw.sub(abs(d)).toVar(); // distance in from the nearer edge
    const n1 = texture(noiseTex, vec2(s.mul(0.011), d.mul(0.021))).toVar(), n2 = texture(noiseTex, vec2(s.mul(0.055), d.mul(0.10))).toVar(), n3 = texture(noiseTex, vec2(s, d).mul(0.42)).toVar();
    // Tarmac: lighter where dry aggregate shows, darker and smoother along the wheel tracks.
    const lane = mod(q.sub(0.7), 4.2).sub(2.1), rut = abs(lane).sub(0.85), track = exp(rut.mul(rut).mul(-7.0)).mul(smoothstep(0.3, 1.2, q)).toVar();
    const col = roadLook.base.mul(n1.r.mul(0.55).add(n2.g.mul(0.35)).add(n3.a.mul(0.55)).add(0.32)).mul(track.mul(-0.20).add(1)).toVar();
    // Repairs: patches of newer tarmac with a sealed edge.
    const cell = floor(s.div(31)), h = hash1(cell), px = abs(s.sub(cell.add(0.5).mul(31))).sub(h.mul(7).add(2)), pd = abs(d.sub(hash1(cell.add(3.1)).sub(0.5).mul(hw).mul(1.4))).sub(1.25), patchEdge = max(px, pd);
    const patched = step(0.62, h).mul(smoothstep(0.04, -0.02, patchEdge));
    col.mulAssign(mix(float(1), float(0.66), patched)); col.mulAssign(step(0.62, h).mul(smoothstep(0.10, 0.02, abs(patchEdge))).mul(-0.55).add(1));
    // Cracks follow the contour of slow noise.
    const crack = smoothstep(0.018, 0.0, abs(n2.r.sub(0.52)).add(abs(n1.g.sub(0.5)).mul(0.12))).mul(smoothstep(0.52, 0.66, n1.b)).mul(0.55);
    col.mulAssign(crack.oneMinus());
    // Paint.
    const aa = fwidth(d).add(0.012).toVar(), line = (at, w) => smoothstep(aa.add(w), float(w), abs(q.sub(at)));
    const dash = smoothstep(0.0, 0.25, abs(mod(s, 12.0).sub(6.0)).sub(3.7).negate());
    const paint = line(0.55, 0.085).add(line(4.9, 0.075).mul(dash)).add(line(9.1, 0.075).mul(dash).mul(step(9.6, hw))).add(line(13.3, 0.11).mul(step(13.5, hw)));
    const worn = smoothstep(0.24, 0.5, n3.r.mul(0.5).add(n2.g.mul(0.6)));
    col.assign(mix(col, roadLook.lines, saturate(paint).mul(worn.mul(0.75).add(0.2))));
    // Kerb stones on the inside of bends.
    const outer = smoothstep(-0.02, -0.06, q), stone = outer.mul(step(-0.95, q)).mul(step(0.3, abs(kerb))).mul(step(0.0, kerb.mul(d)));
    const red = step(0.5, fract(s.div(3.2)));
    const shoulder = pal.verge.mul(n3.a.mul(0.8).add(0.55));
    col.assign(mix(col, mix(shoulder, mix(vec3(0.72, 0.71, 0.68), vec3(0.62, 0.055, 0.04), red).mul(n3.g.mul(0.3).add(0.8)), stone), outer));
    // Grit, sand or snow creeps in from the sides.
    const drift = smoothstep(0.55, 1.0, n2.r.mul(0.62).add(n1.g.mul(0.30)).add(n3.g.mul(0.16)).add(smoothstep(2.2, -0.3, q).mul(0.42)).sub(track.mul(0.10)).add(roadLook.dust.sub(1).mul(0.30))).mul(roadLook.dust.min(1)).mul(stone.oneMinus()).toVar();
    col.assign(mix(col, mix(pal.sand, vec3(0.80, 0.84, 0.90), pal.snow).mul(n3.g.mul(0.3).add(0.8)), drift.mul(mix(float(0.75), float(0.92), pal.snow))));
    col.mulAssign(cloudShade(p));

    // Water: a film everywhere, and puddles where the surface dips.
    const puddle = smoothstep(0.50, 0.66, n1.r.mul(0.62).add(n2.r.mul(0.40)).add(track.mul(0.05))).mul(smoothstep(-0.2, 0.5, q));
    const wet = env.wet.mul(inside.oneMinus()).mul(drift.oneMinus()), film = wet.mul(mix(float(0.42), float(1.0), puddle)).toVar();
    col.mulAssign(film.mul(-0.50).add(1));
    const g1 = texture(gritTex, vec2(s, d).mul(1.25)).xy.sub(0.5), g2 = texture(gritTex, vec2(s, d).mul(0.41)).xy.sub(0.5);
    const near = smoothstep(90.0, 6.0, length(p.sub(cameraPosition)));
    const bump = g1.mul(0.50).mul(near).add(g2.mul(0.22).mul(near.mul(0.8).add(0.2))).mul(mix(float(1), float(0.10), smoothstep(0.35, 0.9, film))).toVar();
    // Rings where rain lands.
    const rc = floor(p.xz.mul(2.6)), rf = fract(p.xz.mul(2.6)).sub(vec2(hash1(rc.x.mul(3.1).add(rc.y)), hash1(rc.y.mul(5.7).add(rc.x))).mul(0.4).add(0.3)), rt = fract(time.mul(1.7).add(hash1(rc.x.add(rc.y.mul(57.0))))), rl = length(rf);
    bump.addAssign(rf.div(rl.max(0.05)).mul(sin(rl.sub(rt.mul(0.5)).mul(60.0))).mul(smoothstep(0.09, 0.0, abs(rl.sub(rt.mul(0.45))))).mul(rt.oneMinus()).mul(env.rain).mul(film).mul(near).mul(0.15));
    const N = normalize(n.add(vec3(bump.x, 0, bump.y)));
    const lampsOut = lampPool(s, d).add(tunnelLamps(s, d).mul(inside).mul(1.3));
    const glowOut = col.mul(lampsOut.add(headlight(p, N))).toVar();
    const gloss = saturate(film.mul(1.05).add(track.mul(0.05)).add(0.035)).mul(outer.oneMinus()).toVar();
    // Lamp light also streaks towards the viewer on a wet road.
    const V = normalize(p.sub(cameraPosition)), R = reflect(V, N);
    if (!tier.ssr) { const f = pow(saturate(dot(V.negate(), N)).oneMinus(), 5.0).mul(0.95).add(0.05); glowOut.addAssign(reflected(R, float(2)).mul(f).mul(gloss).mul(inside.oneMinus())); }
    return { col: col.mul(inside.mul(-0.92).add(1)), N, glowOut, rough: mix(float(0.86).sub(track.mul(0.12)), float(0.16), film), gloss };
  });
  m.colorNode = parts.color; m.normalNode = parts.normal; m.emissiveNode = parts.emissive; m.roughnessNode = parts.rough; m.metalnessNode = float(0);
  if (tier.ssr || tier.ao) m.mrtNode = mrt({ normal: vec4(packNormalToOctahedral(normalize(cameraViewMatrix.mul(vec4(parts.world, 0)).xyz)), parts.gloss, 1) });
  return m;
}

// Plain painted or metal things: colour, roughness and glow come from vertices.
//   aCol: rgb colour, a = glow · aSurf: roughness, metalness, inside a tunnel, road-side lamp share
export function fixtureMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const c = varying(attribute('aCol', 'vec4')), f = varying(attribute('aSurf', 'vec4')), r = varying(attribute('aAt', 'vec2'));
  const n = normalize(normalWorldGeometry), p = positionWorld;
  const grime = texture(noiseTex, p.xz.add(p.y).mul(0.31)).g.mul(0.35).add(0.80);
  const V = normalize(p.sub(cameraPosition)), R = reflect(V, n);
  const fres = pow(saturate(dot(V.negate(), n)).oneMinus(), 5.0).mul(0.9).add(0.06);
  m.colorNode = vec4(c.rgb.mul(grime).mul(f.z.mul(-0.92).add(1)), 1);
  m.roughnessNode = f.x; m.metalnessNode = f.y.mul(0.6);
  m.emissiveNode = c.rgb.mul(headlight(p, n).add(tunnelLamps(r.y, r.x).mul(f.z)).add(lampPool(r.y, r.x).mul(0.4)))
    .add(c.rgb.mul(c.a).mul(6))
    .add(reflected(R, float(3)).mul(fres).mul(f.y).mul(0.8).mul(f.z.oneMinus()));
  m.side = THREE.DoubleSide;
  return m;
}

const strip = () => ({ pos: [], nrm: [], col: [], surf: [], at: [], idx: [] });
const toGeometry = (b) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(b.col, 4)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(b.surf, 4)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(b.at, 2));
  g.setIndex(b.idx); g.computeBoundingSphere();
  return g;
};
export { strip, toGeometry };

// Pulls a cross-section along the road. `pts`: [d offset, height, normal d, normal y] in order.
export function sweep(b, path, s0, s1, pts, { col = [0.5, 0.5, 0.5, 0], surf = [0.6, 0, 0, 0], step = 4, base = 0, side = 1, off = 0, colAt } = {}) {
  const P = {}, n = Math.max(1, Math.round((s1 - s0) / step)), start = b.pos.length / 3, w = pts.length;
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n; path.at(s, P);
    const ch = Math.cos(P.h), sh = Math.sin(P.h), edge = side * (off === null ? 0 : P.hw + off);
    pts.forEach(([d0, y, nd, ny], k) => {
      const d = edge + side * d0, inner = Math.max(-P.hw - 3, Math.min(P.hw + 3, d));
      b.pos.push(P.x + ch * d, P.y - inner * P.b + y + base, P.z + sh * d);
      b.nrm.push(ch * nd * side, ny, sh * nd * side);
      b.col.push(...(colAt ? colAt(s, k) : col)); b.surf.push(...surf); b.at.push(d, s);
    });
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k += pts.flat2 ? 2 : 1) {
    const a = start + i * w + k;
    if (side > 0) b.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); else b.idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
  }
}

export function box(b, m, sx, sy, sz, { col = [0.5, 0.5, 0.5, 0], surf = [0.6, 0, 0, 0], at = [0, 0] } = {}) {
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
  for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
    const s = b.pos.length / 3, u = (ax + 1) % 3, w = (ax + 2) % 3, dim = [sx, sy, sz];
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const q = [0, 0, 0]; q[ax] = sg * dim[ax] / 2; q[u] = a * dim[u] / 2; q[w] = c * dim[w] / 2;
      v.set(...q).applyMatrix4(m); b.pos.push(v.x, v.y, v.z);
      n.set(0, 0, 0); n.setComponent(ax, sg); n.applyMatrix3(nm).normalize(); b.nrm.push(n.x, n.y, n.z);
      b.col.push(...col); b.surf.push(...surf); b.at.push(...at);
    }
    if (sg > 0) b.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); else b.idx.push(s, s + 2, s + 1, s, s + 3, s + 2);
  }
}

const M = new THREE.Matrix4(), T = new THREE.Vector3(), Qt = new THREE.Quaternion(), One = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
// Matrix for something standing at road position (s, d), facing along the road.
export function atRoad(path, s, d, y = 0, yaw = 0, out = M) {
  const P = path.at(s, {});
  E.set(0, -P.h + yaw, 0); Qt.setFromEuler(E);
  T.set(P.x + Math.cos(P.h) * d, P.y - Math.max(-P.hw - 3, Math.min(P.hw + 3, d)) * P.b + y, P.z + Math.sin(P.h) * d);
  return out.compose(T, Qt, One);
}

export class Road {
  // `kit`: another road to share materials with.
  constructor(tier, kit = null) {
    this.tier = tier; this.group = new THREE.Group();
    this.material = kit ? kit.material : roadMaterial(tier); this.fixtures = kit ? kit.fixtures : fixtureMaterial();
    this.meshes = [];
  }

  add(geometry, material, cast = false, receive = true) {
    const m = new THREE.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false;
    geometry.computeBoundingBox(); m.userData.z = [geometry.boundingBox.min.z, geometry.boundingBox.max.z];
    this.group.add(m); this.meshes.push(m);
    return m;
  }

  // Yields between parts so the caller can spread the work over frames.
  *build(stage, roads, world) {
    this.clear();
    const paths = [[roads.trunk, 'trunk', 0]];
    if (roads.left) { const o = Math.round(roads.split / 12) * 12; paths.push([roads.left, 'left', o], [roads.right, 'right', o]); } // whole lamp periods, see SWAP
    for (const [path, name, offset] of paths) {
      this.surface(path, name, offset, stage); yield;
      const bar = world.barriers[name];
      for (const side of [-1, 1]) yield* this.barrier(path, side < 0 ? bar.l : bar.r, side);
    }
    if (!stage.first) this.tunnel(roads.trunk, 0, TUNNEL_IN, 1);
    if (roads.left) { for (const p of [roads.left, roads.right]) this.tunnel(p, FORK.mouth, SWAP.back + TUNNEL_IN, -1); }
  }

  surface(path, name, offset, stage) {
    const chunk = 50; // rows
    const P = {};
    const inside = (s) => (name === 'trunk' ? (!stage.first && s < TUNNEL_IN ? 1 : 0) : s > FORK.mouth ? 1 : 0);
    for (let c = 0; c < path.n - 1; c += chunk) {
      const n = Math.min(chunk, path.n - 1 - c), pos = [], nrm = [], road = [], kerb = [], idx = [];
      for (let j = 0; j <= n; j++) {
        const s = (c + j) * DS; path.at(s, P);
        const ch = Math.cos(P.h), sh = Math.sin(P.h), hw = P.hw;
        // Edge profile: tarmac, kerb or shoulder, then a skirt that dives under the ground.
        const kr = Math.abs(P.k) > 0.0034 ? Math.sign(P.k) : 0;
        for (const [d, y] of [[-hw - 2.2, -0.55], [-hw - 1.0, -0.03], [-hw, 0], [-hw / 2, 0.02], [0, 0.03], [hw / 2, 0.02], [hw, 0], [hw + 1.0, -0.03], [hw + 2.2, -0.55]]) {
          const lift = kr && d * kr > hw && Math.abs(d) < hw + 1.5 ? 0.05 : 0;
          pos.push(P.x + ch * d, P.y - Math.max(-hw - 3, Math.min(hw + 3, d)) * P.b + y + lift, P.z + sh * d);
          const slope = Math.abs(d) > hw + 1.5 ? 0.5 * Math.sign(d) : P.b;
          const m = 1 / Math.hypot(slope, 1, P.g); nrm.push((ch * slope - sh * P.g) * m, m, (sh * slope + ch * P.g) * m);
          road.push(d, s + offset, hw, inside(s)); kerb.push(kr);
        }
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < 8; i++) { const a = j * 9 + i; idx.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setAttribute('aRoad', new THREE.Float32BufferAttribute(road, 4)); g.setAttribute('aKerb', new THREE.Float32BufferAttribute(kerb, 1));
      g.setIndex(idx); g.computeBoundingSphere();
      this.add(g, this.material);
    }
  }

  *barrier(path, flags, side) {
    let i = 0, n = 0;
    while (i < path.n) {
      if (!flags[i]) { i++; continue; }
      let j = i; while (j < path.n && flags[j]) j++;
      const kind = flags[i];
      for (let a = i; a < j - 1; a += 60) { this.barrierPiece(path, a * DS, Math.min(j - 1, a + 60) * DS, side, kind); if (++n % 4 === 0) yield; }
      i = j;
    }
  }

  barrierPiece(path, s0, s1, side, kind) {
    const b = strip(), e = BARRIER_E;
    if (kind === 1) { // steel
      const steel = { col: [0.60, 0.62, 0.65, 0], surf: [0.38, 1, 0, 0], side, off: e };
      sweep(b, path, s0, s1, [[0.02, 0.80, -0.7, 0.7], [-0.07, 0.74, -1, 0.2], [-0.07, 0.66, -0.8, -0.6], [0.0, 0.60, -1, 0], [-0.07, 0.54, -0.8, 0.6], [-0.07, 0.46, -1, -0.2], [0.02, 0.40, -0.7, -0.7]], steel);
      for (let s = s0 + 2; s < s1; s += 4) box(b, atRoad(path, s, side * (path.at(s, {}).hw + e + 0.10), 0.35), 0.10, 0.9, 0.14, { col: [0.42, 0.43, 0.45, 0], surf: [0.5, 0.8, 0, 0], at: [side * 8, s] });
    } else if (kind === 2) { // whitewashed parapet with gaps, as on old coast roads
      for (let s = s0; s < s1 - 1; s += 8) {
        sweep(b, path, s + 0.35, Math.min(s1, s + 7.65), [[-0.20, -0.3, -1, 0], [-0.20, 0.62, -1, 0], [-0.20, 0.62, 0, 1], [0.20, 0.62, 0, 1], [0.20, 0.62, 1, 0], [0.20, -0.6, 1, 0]], { col: [0.86, 0.85, 0.80, 0], surf: [0.85, 0, 0, 0], side, off: e + 0.2, step: 3.65 });
        box(b, atRoad(path, s, side * (path.at(s, {}).hw + e + 0.2), 0.33), 0.52, 1.0, 0.62, { col: [0.88, 0.87, 0.82, 0], surf: [0.85, 0, 0, 0], at: [side * 8, s] });
        box(b, atRoad(path, s, side * (path.at(s, {}).hw + e + 0.2), 0.87), 0.60, 0.10, 0.70, { col: [0.80, 0.24, 0.12, 0], surf: [0.7, 0, 0, 0], at: [side * 8, s] });
      }
    } else if (kind === 3) { // dry stone
      sweep(b, path, s0, s1, [[-0.24, -0.4, -1, 0.1], [-0.20, 0.72, -1, 0.1], [-0.20, 0.72, -0.4, 1], [0.0, 0.84, 0, 1], [0.20, 0.72, 0.4, 1], [0.20, 0.72, 1, 0.1], [0.26, -0.7, 1, 0.1]], { side, off: e + 0.25, step: 1, colAt: (s, k) => { const v = 0.36 + 0.16 * Math.sin(s * 5.1 + k * 2.2) * Math.sin(s * 1.7); return [v * 1.12, v, v * 0.80, 0]; }, surf: [0.95, 0, 0, 0] });
    } else if (kind === 4) { // city concrete with a light rail
      sweep(b, path, s0, s1, [[-0.32, -0.1, -1, 0], [-0.30, 0.22, -0.8, 0.6], [-0.12, 0.42, -1, 0.3], [-0.08, 0.95, -1, 0], [-0.08, 0.95, 0, 1], [0.10, 0.95, 0, 1], [0.10, 0.95, 1, 0], [0.10, -1.2, 1, 0]], { col: [0.30, 0.30, 0.33, 0], surf: [0.7, 0.1, 0, 0], side, off: e + 0.1 });
      const tint = side < 0 ? [1.0, 0.10, 0.42, 0.55] : [0.05, 0.75, 1.0, 0.55];
      sweep(b, path, s0, s1, [[-0.10, 0.80, -1, 0], [-0.10, 0.87, -1, 0]], { col: tint, surf: [0.5, 0, 0, 0], side, off: e + 0.09 });
    } else if (kind === 5) { // timber posts and rails
      for (const y of [0.42, 0.78]) sweep(b, path, s0, s1, [[-0.05, y, -1, 0], [-0.05, y + 0.13, -1, 0], [0.03, y + 0.13, 0, 1], [0.03, y, 1, 0]], { col: [0.30, 0.23, 0.17, 0], surf: [0.85, 0, 0, 0], side, off: e });
      for (let s = s0; s < s1; s += 3) box(b, atRoad(path, s, side * (path.at(s, {}).hw + e + 0.07), 0.35), 0.16, 1.35, 0.16, { col: [0.24, 0.185, 0.14, 0], surf: [0.9, 0, 0, 0], at: [side * 8, s] });
    }
    this.add(toGeometry(b), this.fixtures, true);
  }

  // `face`: 1 when the road comes out at s1, −1 when it goes in at s0.
  tunnel(path, s0, s1, face) {
    const b = strip(), R = 8.6, arch = [];
    // Walls up to 3.2 m, then a flattened arch.
    for (const [x, y] of [[-R, -0.2], [-R, 1.0], [-R, 1.0], [-R, 3.2]]) arch.push([x, y, 1, 0]);
    for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; arch.push([Math.cos(a) * R, 3.2 + Math.sin(a) * 4.6, -Math.cos(a), -Math.sin(a)]); }
    for (const [x, y] of [[R, 3.2], [R, 1.0], [R, 1.0], [R, -0.2]]) arch.push([x, y, -1, 0]);
    const wall = [0.42, 0.40, 0.36, 0], tile = [0.72, 0.70, 0.62, 0];
    for (let s = s0; s < s1 - 1; s += 60) {
      const bb = strip();
      sweep(bb, path, s, Math.min(s1, s + 60), arch, { off: null, step: 4, surf: [0.55, 0.12, 1, 0], colAt: (q, k) => (k < 2 || k > arch.length - 3 ? [0.30, 0.28, 0.25, 0] : k < 4 || k > arch.length - 5 ? tile : wall) });
      for (let q = s + 6; q < Math.min(s1, s + 60); q += 12) for (const d of [-3.4, 3.4]) box(bb, atRoad(path, q, d, 7.02), 0.42, 0.10, 2.6, { col: [1.0, 0.62, 0.26, 1.3], surf: [0.5, 0, 0, 0], at: [d, q] });
      this.add(toGeometry(bb), this.fixtures, true);
    }
    // Portal: stone face with an arched mouth, wing walls and a coping.
    const at = face > 0 ? s1 : s0, m = atRoad(path, at, 0, 0, face > 0 ? Math.PI : 0, new THREE.Matrix4()), v = new THREE.Vector3(), nv = new THREE.Vector3(0, 0, 1).transformDirection(m);
    const top = 12.5, W = 21, rim = []; // from left foot over the arch to right foot
    rim.push([-R, -1], [-R, 3.2]); for (let i = 1; i < 14; i++) { const a = Math.PI - (i / 14) * Math.PI; rim.push([Math.cos(a) * R, 3.2 + Math.sin(a) * 4.6]); } rim.push([R, 3.2], [R, -1]);
    const outer = rim.map(([x, y], i) => (i === 0 ? [-W, -1] : i === 1 ? [-W, 6] : i === rim.length - 2 ? [W, 6] : i === rim.length - 1 ? [W, -1] : [x * 1.7, top - Math.abs(x) * 0.16]));
    const start = b.pos.length / 3;
    for (const set of [rim, outer]) for (const [x, y] of set) { v.set(x, y, 0.35).applyMatrix4(m); b.pos.push(v.x, v.y, v.z); b.nrm.push(nv.x, nv.y, nv.z); const t = 0.52 + 0.08 * Math.sin(x * 3.1 + y * 4.7); b.col.push(t, t * 0.94, t * 0.84, 0); b.surf.push(0.92, 0, 0, 0); b.at.push(x, at); }
    for (let i = 0; i < rim.length - 1; i++) { const a = start + i, c = a + rim.length; b.idx.push(a, a + 1, c, a + 1, c + 1, c); }
    // Voussoirs round the mouth.
    for (let i = 0; i <= 16; i++) { const a = Math.PI - (i / 16) * Math.PI, big = i === 8 ? 1.5 : 1; const q = new THREE.Matrix4().makeRotationZ(a - Math.PI / 2).setPosition(Math.cos(a) * (R + 0.55), 3.2 + Math.sin(a) * (4.6 + 0.55), 0.45); box(b, q.premultiply(m), 1.55, 1.25 * big, 0.7, { col: i & 1 ? [0.66, 0.60, 0.50, 0] : [0.58, 0.53, 0.45, 0], surf: [0.9, 0, 0, 0], at: [0, at] }); }
    for (const x of [-R - 0.55, R + 0.55]) for (let y = 0; y < 3.2; y += 1.05) box(b, new THREE.Matrix4().makeTranslation(x, y + 0.5, 0.45).premultiply(m), 1.2, 1.0, 0.7, { col: [0.62, 0.57, 0.48, 0], surf: [0.9, 0, 0, 0], at: [x, at] });
    this.add(toGeometry(b), this.fixtures, true);
  }

  update(z, view) { for (const m of this.meshes) m.visible = m.userData.z[0] < z + 40 && m.userData.z[1] > z - view; }
  clear() { for (const m of this.meshes) release(m); this.meshes.length = 0; }
}

export function setRoadLook(look, stage) {
  roadLook.base.value.set(...look.road); roadLook.lines.value.set(...look.lines);
  roadLook.dust.value = look.snow ? 1.35 : look.dust ? 1.1 : stage.land === 'coast' || stage.land === 'bay' ? 0.75 : stage.land === 'city' ? 0 : 0.55;
  roadLook.lampStep.value = stage.land === 'city' ? 38 : 46; roadLook.lampSide.value = stage.land === 'city' ? 0 : 1;
}
