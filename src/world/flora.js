// Draws every prop in instanced batches with up to three levels of detail. Each frame the visible
// stretch of each species is sorted into its levels; nothing is allocated while driving.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, vec2, vec3, vec4, float, mix, dot, saturate, smoothstep, normalize, max, min, abs, sin, cos, pow, select, fract, floor, step, reflect, uv, mod, length,
  positionGeometry, positionPrevious, positionWorld, normalGeometry, cameraPosition, cameraViewMatrix, texture, time, uniform,
} from 'three/tsl';
import { release } from '../core/release.js';
import { env, headlight, reflected } from './sky.js';
import { cloudShade } from './ground.js';
import { leafAtlas, MODELS } from './models.js';
import { noiseTex } from '../fx/textures.js';
import { clamp } from '../core/math.js';

const rotY = (v, s, c) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
const h11 = (x) => fract(sin(x.mul(91.345)).mul(47453.5453));

function propMaterial(atlas, leafy) {
  const m = new THREE.MeshStandardNodeMaterial(); m.side = THREE.DoubleSide;
  const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), aC = attribute('aC', 'vec4'), aK = attribute('aK', 'vec4');
  const s = sin(iB.x), c = cos(iB.x), spins = aC.w.greaterThan(8.0), hops = aC.w.greaterThan(6.0).and(spins.not());
  m.positionNode = Fn((b) => {
    const p = positionGeometry.toVar();
    // Turbine blades turn about their hub.
    const a = time.mul(0.95).add(iB.y.mul(20.0)), q = p.sub(vec3(0, 63, 0)), turned = vec3(q.x.mul(cos(a)).sub(q.y.mul(sin(a))), q.x.mul(sin(a)).add(q.y.mul(cos(a))).add(63.0), q.z);
    p.assign(select(spins, turned, p));
    p.xz.addAssign(iB.zw.mul(p.y).mul(select(spins, float(0), float(1))));
    p.assign(rotY(p.mul(iA.w), s, c));
    p.y.addAssign(select(hops, abs(sin(time.mul(iB.y.mul(2.5).add(4.2)).add(iB.y.mul(40.0)))).mul(0.24), float(0)));
    const flex = select(aC.w.greaterThan(5.0), float(0), aC.w), phase = iA.x.mul(0.07).add(iA.z.mul(0.05)).add(iB.y.mul(6.28));
    const gust = sin(time.mul(1.25).add(phase)).mul(0.6).add(sin(time.mul(2.9).add(phase.mul(2.3)).add(p.y)).mul(0.28)).add(0.35);
    p.x.addAssign(gust.mul(flex).mul(env.wind).mul(0.30).mul(iA.w)); p.z.addAssign(gust.mul(flex).mul(env.wind).mul(0.13)); p.y.subAssign(gust.mul(flex).mul(env.wind).mul(0.05));
    p.addAssign(iA.xyz);
    if (b.needsPreviousData()) positionPrevious.assign(p);
    return p;
  })();
  const n = normalize(varying(rotY(normalGeometry, s, c))), col = varying(aC.rgb), k = varying(aK), tint = varying(iB.y), base = varying(iA.xyz), t = texture(atlas, uv());
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);
  const p = positionWorld, V = normalize(p.sub(cameraPosition));
  const wear = texture(noiseTex, p.xz.mul(0.33).add(p.y.mul(0.21))).g.mul(0.5).add(0.75);
  const shade = mix(float(0.50), float(1.08), k.z);
  const albedo = Fn(() => col.mul(leafy ? t.rgb : wear).mul(tint.mul(0.34).add(0.83)).mul(shade).mul(cloudShade(base)).mul(env.wet.mul(-0.22).add(1)))().toVar();
  m.colorNode = leafy ? vec4(albedo, t.a) : vec4(albedo, 1);
  if (leafy) m.alphaTest = 0.42;
  m.roughnessNode = leafy ? float(0.82) : mix(float(0.86), float(0.5), env.wet); m.metalnessNode = float(0);
  const back = pow(saturate(dot(V, env.sunDir)), 3.0).mul(0.45).add(0.09);
  const pane = h11(floor(p.x.mul(0.45)).add(floor(p.y.mul(0.40)).mul(7.0)).add(floor(p.z.mul(0.45)).mul(3.0)).add(tint.mul(9.0)));
  const lit = select(k.y.greaterThan(2.0), float(1), step(0.42, pane));
  // Leaves scatter light round to their shaded side.
  const wrap = saturate(dot(n, env.sunDir).mul(0.5).add(0.5)), soft = leafy ? env.sunColor.mul(wrap.mul(wrap).mul(0.13)).add(env.sky.mul(0.20)) : vec3(0);
  m.emissiveNode = albedo.mul(env.sunColor.mul(k.x).mul(back).add(soft))
    .add(vec3(1.0, 0.66, 0.32).mul(k.y).mul(lit).mul(env.lamps).mul(2.4))
    .add(albedo.mul(headlight(p, n)));
  return m;
}

// City towers: one box, scaled, with everything on the facade computed from metres and a seed.
function towerMaterial(tier) {
  const m = new THREE.MeshStandardNodeMaterial();
  const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), s = sin(iB.x), c = cos(iB.x); // iA.w width, iB: yaw, seed, height, depth
  const size = vec3(iA.w, iB.z, iB.w);
  m.positionNode = Fn((b) => { const p = rotY(positionGeometry.add(vec3(0, 0.5, 0)).mul(size), s, c).add(iA.xyz).toVar(); if (b.needsPreviousData()) positionPrevious.assign(p); return p; })();
  const n = normalize(varying(rotY(normalGeometry, s, c))), ng = varying(normalGeometry), g = varying(positionGeometry.mul(size)), seed = varying(iB.y), hgt = varying(iB.z), wid = varying(iA.w), dep = varying(iB.w);
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);
  const p = positionWorld, side = abs(ng.x).greaterThan(0.5), roof = ng.y.greaterThan(0.5);
  const u = select(side, g.z, g.x), half = select(side, dep, wid).mul(0.5), v = g.y.add(hgt.mul(0.5));
  const V = normalize(p.sub(cameraPosition)), R = reflect(V, n), fres = pow(saturate(dot(V.negate(), n)).oneMinus(), 5.0).mul(0.9).add(0.08);
  const neon = Fn(([h]) => select(h.lessThan(0.25), vec3(1.0, 0.06, 0.38), select(h.lessThan(0.5), vec3(0.04, 0.72, 1.0), select(h.lessThan(0.72), vec3(1.0, 0.50, 0.05), select(h.lessThan(0.88), vec3(0.30, 1.0, 0.42), vec3(0.62, 0.22, 1.0))))));
  const glow = Fn(() => {
    const fl = floor(v.div(3.1)), bay = mix(float(1.3), float(2.5), h11(seed.mul(3.1))), cx = floor(u.div(bay)), fu = fract(u.div(bay)), fv = fract(v.div(3.1));
    const h = h11(cx.add(fl.mul(31.7)).add(seed.mul(57.0)).add(select(side, float(13), float(0)))), whole = h11(fl.mul(2.3).add(seed.mul(11.0)));
    const on = step(mix(float(0.52), float(0.80), h11(seed.mul(7.7))), h).max(step(0.93, whole)).mul(step(2.0, v));
    const pane = smoothstep(0.06, 0.10, fu).mul(smoothstep(0.94, 0.90, fu)).mul(smoothstep(0.16, 0.20, fv)).mul(smoothstep(0.86, 0.82, fv));
    const tone = mix(vec3(1.0, 0.62, 0.28), vec3(0.62, 0.82, 1.0), step(0.55, h11(seed.mul(5.3)).mul(0.7).add(h.mul(0.3))));
    const light = tone.mul(on.mul(pane).mul(h.mul(0.9).add(0.25)).mul(0.85)).toVar();
    // Edge tubes on some towers, a crown on others.
    const eh = h11(seed.mul(17.3)), edge = smoothstep(0.34, 0.16, half.sub(abs(u))).mul(step(0.66, eh)), crown = smoothstep(0.5, 0.2, abs(hgt.sub(v).sub(1.2))).mul(step(0.45, h11(seed.mul(23.9))));
    light.addAssign(neon(h11(seed.mul(41.0))).mul(edge.mul(1.6).add(crown.mul(2.4))));
    // Signs: a lit panel with rows of made-up lettering.
    const sh = h11(seed.mul(71.0)), y0 = mix(float(5), float(12), sh), high = mix(float(5), float(13), h11(seed.mul(31.0))).min(hgt.sub(y0).sub(2.0)), w0 = half.mul(mix(float(0.28), float(0.7), sh));
    const sv = v.sub(y0).div(high.max(0.1)), su = u.div(w0), on2 = step(abs(su), 1).mul(step(0.0, sv)).mul(step(sv, 1.0)).mul(step(2.0, high)).mul(step(0.28, sh)).toVar();
    const gx = u.div(0.46), gy = v.div(0.46), row = floor(gy.div(7.0)), px = step(0.46, h11(floor(gx).add(row.mul(17.0)).mul(1.37).add(floor(mod(gy, 7.0)).mul(5.1)).add(seed.mul(99.0)))).mul(step(mod(gy, 7.0), 4.99)).mul(step(1.0, mod(gx, 6.0)));
    const frame = max(smoothstep(0.93, 0.965, abs(su)), smoothstep(0.90, 0.95, abs(sv.sub(0.5)).mul(2.0))), pulse = sin(time.mul(1.6).add(seed.mul(40.0))).mul(0.12).add(0.88);
    const a = neon(h11(seed.mul(13.0))), b = neon(h11(seed.mul(29.0)));
    light.assign(mix(light, a.mul(0.10).add(b.mul(px).mul(1.9)).add(a.mul(frame).mul(3.4)).mul(pulse), on2));
    return light.mul(select(roof, float(0), float(1)));
  })();
  m.colorNode = vec4(mix(vec3(0.045, 0.047, 0.058), vec3(0.085, 0.078, 0.080), h11(seed.mul(9.0))), 1);
  m.roughnessNode = float(0.35); m.metalnessNode = float(0);
  m.emissiveNode = glow.add(reflected(R, float(3)).mul(fres).mul(0.5));
  return m;
}

export class Flora {
  // `kit`: another instance to share models and materials with.
  constructor(tier, kit = null) {
    this.tier = tier; this.group = new THREE.Group(); this.sets = [];
    if (kit) { for (const k of ['atlas', 'leafy', 'solid', 'tower', 'geo']) this[k] = kit[k]; return; }
    this.atlas = leafAtlas();
    this.leafy = propMaterial(this.atlas, true); this.solid = propMaterial(this.atlas, false); this.tower = towerMaterial(tier);
    this.geo = new Map();
  }

  // Models are built once each, on first use.
  levels(sp) {
    if (this.geo.has(sp)) return this.geo.get(sp);
    let out;
    if (sp === 'block') out = { lods: [new THREE.BoxGeometry(1, 1, 1)], reach: [], far: 1e4, material: this.tower };
    else {
      const M = MODELS[sp], lods = [];
      for (let i = 0; i <= M.lod.length; i++) lods.push(M.make(i));
      const k = lods[0].attributes.aK.array; let leaf = false; for (let i = 3; i < k.length; i += 4) if (k[i] !== 7) { leaf = true; break; }
      out = { lods, reach: M.lod, far: M.far, material: leaf ? this.leafy : this.solid };
    }
    this.geo.set(sp, out);
    return out;
  }

  *build(world) {
    this.clear();
    for (const sp in world.scatter) {
      const data = world.scatter[sp], n = data.length / 8, L = this.levels(sp);
      // Room for the busiest stretch of road.
      let cap = 0; for (let a = 0, b = 0; a < n; a++) { while (b < n && data[a * 8 + 2] - data[b * 8 + 2] < Math.min(L.far, this.tier.view) + 80) b++; cap = Math.max(cap, b - a); }
      const set = { data, n, L, meshes: [], cap };
      L.lods.forEach((g, i) => {
        const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]);
        const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage);
        q.setAttribute('iA', a); q.setAttribute('iB', b); q.instanceCount = 0;
        const mesh = new THREE.Mesh(q, L.material); mesh.frustumCulled = false; mesh.castShadow = i < 2 || L.lods.length < 3; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
        this.group.add(mesh); set.meshes.push({ mesh, a, b, count: 0 });
      });
      this.sets.push(set); yield;
    }
  }

  update(camera) {
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, e = camera.matrixWorld.elements, fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1, dx = fx / fl, dz = fz / fl;
    // Half-angle of the view cone on the ground, with room for wide trees and their shadows.
    const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 0.10, tanH = Math.tan(Math.min(1.45, half)), lodK = this.tier.lod * (60 / Math.max(30, camera.fov));
    for (const s of this.sets) {
      const { data, n, L, meshes } = s, far = Math.min(L.far * Math.max(0.6, this.tier.lod), this.tier.view), z1 = cz - far;
      let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (data[m * 8 + 2] > cz + 45) lo = m + 1; else hi = m; }
      for (const m of meshes) m.count = 0;
      const r0 = (L.reach[0] ?? 1e9) * lodK, r1 = (L.reach[1] ?? 1e9) * lodK, last = meshes.length - 1, tower = L.reach.length === 0 && L.far > 5000;
      for (let i = lo; i < n; i++) {
        const o = i * 8, z = data[o + 2]; if (z < z1) break;
        const x = data[o] - cx, zz = z - cz, along = x * dx + zz * dz, across = Math.abs(-x * dz + zz * dx), pad = tower ? 60 : 26;
        if (along < -pad || across > Math.max(0, along) * tanH + pad) continue;
        const dist = Math.hypot(x, zz, data[o + 1] - cy); if (dist > far) continue;
        const k = tower ? 1 : data[o + 3], q = dist / Math.max(0.6, Math.min(2, k));
        let l = q < r0 ? 0 : q < r1 ? 1 : 2; if (l > last) l = last;
        const M = meshes[l], c = M.count; if (c >= s.cap) continue;
        // Things grow out of the ground over the last stretch instead of popping in.
        const grow = tower ? 1 : clamp((far - dist) / (far * 0.12));
        const A = M.a.array, Bb = M.b.array, j = c * 4;
        A[j] = data[o]; A[j + 1] = data[o + 1]; A[j + 2] = z; A[j + 3] = k * grow; Bb[j] = data[o + 4]; Bb[j + 1] = data[o + 5]; Bb[j + 2] = data[o + 6]; Bb[j + 3] = data[o + 7];
        M.count++;
      }
      for (const M of meshes) { M.mesh.geometry.instanceCount = M.count; M.mesh.visible = M.count > 0; if (M.count) { for (const a of [M.a, M.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, M.count * 4); a.needsUpdate = true; } } }
    }
  }

  clear() { for (const s of this.sets) for (const m of s.meshes) { for (const k of Object.keys(m.mesh.geometry.attributes)) if (k !== 'iA' && k !== 'iB') m.mesh.geometry.deleteAttribute(k); m.mesh.geometry.index = null; release(m.mesh); } this.sets.length = 0; }
}
