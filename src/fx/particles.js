// Smoke, dust, spray, sparks and confetti: soft sprites moved on the CPU, drawn in one batch.
// Also rain, snow and motes, which live entirely on the GPU in a box around the camera.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, uniform, vec2, vec3, vec4, float, mix, dot, saturate, smoothstep, normalize, max, min, abs, sin, cos, pow, fract, floor, mod, select, step, length, cross, instanceIndex,
  positionGeometry, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, positionView, uv, texture, time, mrt, exp,
} from 'three/tsl';
import { env } from '../world/sky.js';
import { keepBehind } from '../cars/model.js';
import { puffTexture } from './textures.js';

const MAX = 900, D = 12; // x y z size · vx vy vz grow · life max kind spin
export class Particles {
  constructor(scene, tier) {
    this.k = tier.particles; this.data = new Float32Array(MAX * D); this.col = new Float32Array(MAX * 4); this.n = 0;
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    for (const [k, v] of [['iA', this.a], ['iB', this.b], ['iC', this.c]]) { v.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, v); } g.instanceCount = 0;
    const m = new THREE.NodeMaterial(); m.lights = false; m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.premultipliedAlpha = true;
    const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'); // centre, size · stretch dir, spin · colour, alpha (over 1 = glows)
    m.vertexNode = Fn(() => {
      const c = cameraViewMatrix.mul(vec4(iA.xyz, 1)).xyz, st = cameraViewMatrix.mul(vec4(iB.xyz, 0)).xyz, p = positionGeometry.xy.mul(iA.w), sn = sin(iB.w), cs = cos(iB.w);
      const round = vec2(p.x.mul(cs).sub(p.y.mul(sn)), p.x.mul(sn).add(p.y.mul(cs))), l = length(st.xy), dir = st.xy.div(l.max(1e-4)), streak = dir.mul(p.y.add(positionGeometry.y.mul(l))).add(vec2(dir.y.negate(), dir.x).mul(p.x));
      return cameraProjectionMatrix.mul(vec4(c.add(vec3(select(l.greaterThan(0.02), streak, round), 0)), 1));
    })();
    // Sprites thin out as they reach the lens.
    const nearLens = varying(smoothstep(1.6, 6.0, length(iA.xyz.sub(cameraPosition))));
    const t = texture(puffTexture(), uv()), col = varying(iC), glow = step(1.0001, col.w), al = min(col.w, 1).mul(nearLens);
    const light = env.sky.mul(0.34).add(env.sunColor.mul(0.17)).mul(env.inside.mul(-0.75).add(1)).add(env.tunnelLight.mul(env.inside).mul(0.4)).add(vec3(1, 0.7, 0.4).mul(env.lamps).mul(0.05));
    const dot_ = smoothstep(0.5, 0.12, length(uv().sub(0.5)));
    m.colorNode = select(glow.greaterThan(0.5), vec4(col.rgb.mul(col.w).mul(dot_), 0), vec4(col.rgb.mul(light).mul(t.r).mul(t.a).mul(al), t.a.mul(al)));
    if (tier.taa || tier.ao || tier.ssr) m.mrtNode = mrt(keepBehind(tier));
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }

  add(x, y, z, { size = 0.5, vx = 0, vy = 0, vz = 0, grow = 1, life = 1, kind = 0, col = [0.8, 0.8, 0.8], a = 0.5 }) {
    const i = this.n < MAX ? this.n++ : (Math.random() * MAX) | 0, o = i * D, d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = grow; d[o + 8] = life; d[o + 9] = life; d[o + 10] = kind; d[o + 11] = Math.random() * 6.28;
    this.col[i * 4] = col[0]; this.col[i * 4 + 1] = col[1]; this.col[i * 4 + 2] = col[2]; this.col[i * 4 + 3] = a;
  }

  // kind 0 smoke, 1 spark, 2 confetti, 3 clod
  update(dt) {
    const d = this.data, c = this.col, A = this.a.array, Bb = this.b.array, C = this.c.array;
    for (let i = 0; i < this.n; ) {
      const o = i * D; d[o + 8] -= dt;
      if (d[o + 8] <= 0) { const l = --this.n; if (l !== i) { d.copyWithin(o, l * D, l * D + D); c.copyWithin(i * 4, l * 4, l * 4 + 4); } continue; }
      const k = d[o + 10], drag = k === 0 ? 1.9 : k === 2 ? 1.6 : 0.3, f = Math.exp(-drag * dt);
      d[o + 4] *= f; d[o + 5] = d[o + 5] * f - (k === 0 ? -0.35 : k === 2 ? 2.2 : 15) * dt; d[o + 6] *= f; d[o] += d[o + 4] * dt; d[o + 1] += d[o + 5] * dt; d[o + 2] += d[o + 6] * dt; d[o + 3] += d[o + 7] * dt; d[o + 11] += dt * (k === 2 ? 9 : 0.6);
      const t = d[o + 8] / d[o + 9], j = i * 4; A[j] = d[o]; A[j + 1] = d[o + 1]; A[j + 2] = d[o + 2]; A[j + 3] = d[o + 3];
      const st = k === 1 ? 0.035 : 0; Bb[j] = d[o + 4] * st; Bb[j + 1] = d[o + 5] * st; Bb[j + 2] = d[o + 6] * st; Bb[j + 3] = d[o + 11];
      C[j] = c[j]; C[j + 1] = c[j + 1]; C[j + 2] = c[j + 2]; C[j + 3] = k === 1 ? 1.001 + c[j + 3] * t * t : c[j + 3] * (k === 2 ? Math.min(1, t * 4) : t * Math.min(1, (1 - t) * 9 + 0.25)); i++;
    }
    const g = this.mesh.geometry; g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const v of [this.a, this.b, this.c]) { v.clearUpdateRanges(); v.addUpdateRange(0, this.n * 4); v.needsUpdate = true; }
  }
  // After a stage swap the world has moved; so does everything in the air.
  move(fn) { for (let i = 0; i < this.n; i++) { const o = i * D, p = fn(this.data[o], this.data[o + 1], this.data[o + 2]); this.data[o] = p[0]; this.data[o + 1] = p[1]; this.data[o + 2] = p[2]; } }
  clear() { this.n = 0; }
}

// kinds: rain streaks, snow, drifting motes (pollen, dust, embers)
export class Weather {
  constructor(scene, tier) {
    this.on = uniform(0); this.kind = uniform(0); this.vel = uniform(new THREE.Vector3()); this.drift = uniform(new THREE.Vector3()); this.offset = new THREE.Vector3(); this.off = uniform(this.offset); this.tint = uniform(new THREE.Vector3(1, 1, 1));
    this.count = Math.round(5200 * tier.particles); const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.instanceCount = this.count; this.geo = g;
    const m = new THREE.NodeMaterial(); m.lights = false; m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending;
    const i = float(instanceIndex), r = (k) => fract(sin(i.mul(k).add(k)).mul(43758.5453)), box = vec3(44, 24, 44), rain = this.kind.lessThan(0.5), snow = this.kind.lessThan(1.5).and(rain.not());
    const fadeV = varying(float(0), 'vWx');
    m.vertexNode = Fn(() => {
      const seed = vec3(r(12.989), r(78.233), r(37.719)), wob = vec3(sin(time.mul(r(5.1).add(0.6)).add(i)), 0, cos(time.mul(r(9.7).add(0.5)).add(i))).mul(select(rain, float(0), float(0.5)));
      const p = mod(seed.mul(box).add(this.off).add(wob).sub(cameraPosition), box).sub(box.mul(0.5)).toVar();
      const d = length(p); fadeV.assign(smoothstep(22.0, 11.0, d).mul(smoothstep(0.7, 2.6, d)));
      const at = p.add(cameraPosition), c = cameraViewMatrix.mul(vec4(at, 1)).xyz;
      // Streak along the path the drop takes past the camera during a short exposure.
      const move = cameraViewMatrix.mul(vec4(this.drift.sub(this.vel), 0)).xyz.mul(select(rain, float(0.020), float(0.0042)));
      const c2 = c.add(move), l = c2.xy.div(c2.z.negate().max(0.1)).sub(c.xy.div(c.z.negate().max(0.1))), dir = l.div(length(l).max(1e-4)), w = select(rain, float(0.0060), select(snow, float(0.030), float(0.020))), e = positionGeometry.xy;
      const mid = mix(c, c2, e.y.add(0.5)), side = vec2(dir.y.negate(), dir.x).mul(e.x.mul(w).mul(2.0)).add(dir.mul(e.y.mul(w).mul(select(rain, float(0), float(2.0)))));
      return cameraProjectionMatrix.mul(vec4(mid.add(vec3(side, 0)), 1));
    })();
    const e = uv().sub(0.5), dotS = smoothstep(0.5, 0.1, length(e)), line = smoothstep(0.5, 0.1, abs(e.x)).mul(smoothstep(0.5, 0.3, abs(e.y)));
    const light = env.sky.mul(0.20).add(env.sunColor.mul(0.10)).add(vec3(1, 0.8, 0.6).mul(env.lamps.mul(0.10))).add(vec3(1, 0.94, 0.85).mul(env.beam).mul(0.16)).add(env.flash.mul(0.7));
    const twinkle = sin(time.mul(r(3.3).mul(3).add(1)).add(i)).mul(0.5).add(0.5);
    m.colorNode = vec4(this.tint.mul(light).mul(select(rain, line.mul(0.34), select(snow, dotS.mul(0.95), dotS.mul(twinkle).mul(1.1)))).mul(varying(fadeV)).mul(this.on).mul(env.inside.oneMinus()), 0);
    if (tier.taa || tier.ao || tier.ssr) m.mrtNode = mrt(keepBehind(tier));
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(look, land) {
    const k = look.rain ? 0 : look.snow ? 1 : 2; this.kind.value = k; const amount = look.rain || look.snow || 0.34; this.on.value = 1; this.mesh.visible = true;
    this.geo.instanceCount = Math.round(this.count * (k === 2 ? 0.10 : amount));
    this.drift.value.set(...(k === 0 ? [-4 * look.wind, -21, 2] : k === 1 ? [1.6, -2.3, 1.2] : land === 'canyon' ? [5, 0.1, 1.5] : [0.5, -0.12, 0.3]));
    this.tint.value.set(...(k === 0 ? [0.8, 0.9, 1] : k === 1 ? [1, 1, 1] : land === 'canyon' ? [1, 0.55, 0.3] : land === 'forest' ? [1, 1, 0.55] : land === 'salt' ? [0.5, 1, 0.9] : [1, 0.95, 0.75]));
    if (k === 2 && (land === 'coast' || land === 'city')) this.mesh.visible = false;
  }
  update(dt, vel) { this.vel.value.copy(vel); const d = this.drift.value, o = this.offset; o.x += d.x * dt; o.y += d.y * dt; o.z += d.z * dt; if (Math.abs(o.y) > 4800) o.y %= 48; if (Math.abs(o.x) > 4400) o.x %= 44; if (Math.abs(o.z) > 4400) o.z %= 44; }
}

// Rubber laid on the road, one long ring buffer of quads.
export class Skids {
  constructor(scene, tier) {
    this.max = 520; this.i = 0; this.pos = new Float32Array(this.max * 4 * 3); this.al = new Float32Array(this.max * 4); this.last = [null, null]; const idx = new Uint16Array(this.max * 6); for (let i = 0; i < this.max; i++) idx.set([0, 1, 2, 1, 3, 2].map((v) => v + i * 4), i * 6);
    const g = new THREE.BufferGeometry(); this.pa = new THREE.BufferAttribute(this.pos, 3); this.aa = new THREE.BufferAttribute(this.al, 1); this.pa.setUsage(THREE.DynamicDrawUsage); this.aa.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pa); g.setAttribute('aA', this.aa); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.NodeMaterial(); m.lights = false; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.colorNode = vec4(0.012, 0.012, 0.014, varying(attribute('aA', 'float'))); if (tier.taa || tier.ao || tier.ssr) m.mrtNode = mrt(keepBehind(tier));
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -3; scene.add(this.mesh);
  }
  // Two wheels at a time; `a` 0 lifts the pen.
  mark(k, x, y, z, rx, rz, a, w = 0.15) {
    const l = this.last[k]; if (a <= 0.01) { this.last[k] = null; return; }
    const n = [x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w, a];
    if (l) { const dx = x - (l[0] + l[3]) / 2, dz = z - (l[2] + l[5]) / 2, q = dx * dx + dz * dz; if (q < 0.5) return; if (q < 60) { const o = this.i * 12; this.pos.set(l.slice(0, 6), o); this.pos.set(n.slice(0, 6), o + 6); this.al.set([l[6], l[6], a, a], this.i * 4); this.i = (this.i + 1) % this.max; this.dirty = true; } }
    this.last[k] = n;
  }
  update() { if (this.dirty) { this.pa.needsUpdate = this.aa.needsUpdate = true; this.dirty = false; } }
  clear() { this.al.fill(0); this.last = [null, null]; this.dirty = true; }
}
