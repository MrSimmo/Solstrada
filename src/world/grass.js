// Grass that exists only around the camera. Blades sit on a grid fixed to the world; as the car
// moves, the grid wraps, and each blade reads its height and density from the band texture.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, uniform, vec2, vec3, vec4, float, int, ivec2, mix, dot, saturate, smoothstep, normalize, max, min, abs, sin, cos, pow, fract, floor, mod, select, step, length,
  positionGeometry, positionPrevious, positionWorld, instanceIndex, cameraPosition, cameraViewMatrix, texture, textureLoad, time,
} from 'three/tsl';
import { env, headlight } from './sky.js';
import { cloudShade } from './ground.js';
import { noiseTex } from '../fx/textures.js';
import { BAND, BAND_STEP, DZ } from './gen.js';

export const grassLook = { root: uniform(new THREE.Vector3()), tip: uniform(new THREE.Vector3()), tall: uniform(0.5), flowers: uniform(0.2) };

export class Grass {
  constructor(tier) {
    this.tier = tier; this.group = new THREE.Group(); this.on = tier.grass > 0;
    if (!this.on) return;
    this.rows = uniform(1); this.z0 = uniform(90); this.cam = uniform(new THREE.Vector3());
    this.band = textureLoad(new THREE.DataTexture(new Float32Array(BAND * 2 * 2), BAND, 2, THREE.RGFormat, THREE.FloatType));
    this.mid = textureLoad(new THREE.DataTexture(new Float32Array(2), 2, 1, THREE.RedFormat, THREE.FloatType));
    // Two rings: fine tufts near the car, broad ones beyond.
    const k = Math.sqrt(tier.grass);
    this.ring({ across: Math.round(150 * k), along: Math.round(150 * k), wide: 66, long: 50, back: 6, blades: 5, w: 0.030, h: 1, near: 0, far: 44 });
    this.ring({ across: Math.round(190 * k), along: Math.round(170 * k), wide: 150, long: 118, back: -34, blades: 4, w: 0.085, h: 1.12, near: 40, far: 150 });
  }

  ring({ across, along, wide, long, back, blades, w, h, near, far }) {
    const pos = [], idx = [], g = new THREE.InstancedBufferGeometry(); // x: side, y: height 0..1, z: blade number
    for (let b = 0; b < blades; b++) { const o = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [-0.75, 0.5], [0.75, 0.5], [0, 1]]) pos.push(x, y, b); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = across * along;
    const m = new THREE.MeshStandardNodeMaterial(); m.side = THREE.DoubleSide;
    const { rows, z0, cam, band, mid } = this, L = grassLook, sx = wide / across, sz = long / along;
    const h2 = (v) => fract(sin(dot(v, vec2(127.1, 311.7))).mul(43758.5453));
    const vCol = varying(vec3(0), 'vGrass'), vN = varying(vec3(0, 1, 0), 'vGrassN'), vShade = varying(float(1), 'vGrassS');
    m.positionNode = Fn((b) => {
      const i = float(instanceIndex), ix = mod(i, across), iz = floor(i.div(across));
      // World-fixed cells: which copy of the grid this instance is in depends on the camera.
      const zTop = cam.z.add(back), kz = floor(zTop.div(sz)), jz = kz.sub(iz), row0 = z0.sub(jz.mul(sz)).div(DZ);
      const r = max(row0, 0), r0 = floor(r), rf = r.sub(r0), R = (q) => int(min(max(q, 0), rows.sub(1)));
      const cen = mix(mid.load(ivec2(R(r0), 0)).x, mid.load(ivec2(R(r0.add(1)), 0)).x, rf);
      const off = cam.x.sub(cen), kx = floor(off.div(sx)).sub(across / 2), jx = kx.add(ix), key = vec2(jx, jz);
      const j1 = h2(key), j2 = h2(key.add(17.3)), j3 = h2(key.add(41.9));
      const lx = jx.add(j1).mul(sx), wz = jz.add(j2).mul(sz), row = max(z0.sub(wz).div(DZ), 0), q0 = floor(row), qf = row.sub(q0), u = lx.div(BAND_STEP).add(BAND / 2 - 0.5), u0 = floor(u), uf = u.sub(u0);
      const C = (a) => int(min(max(a, 0), BAND - 1)), s = (a, c) => band.load(ivec2(C(a), R(c))).xy;
      const g4 = mix(mix(s(u0, q0), s(u0.add(1), q0), uf), mix(s(u0, q0.add(1)), s(u0.add(1), q0.add(1)), uf), qf);
      const cen2 = mix(mid.load(ivec2(R(q0), 0)).x, mid.load(ivec2(R(q0.add(1)), 0)).x, qf);
      const at = vec3(cen2.add(lx), g4.x, wz).toVar();
      const patchN = texture(noiseTex, at.xz.mul(0.013)).level(0), dist = length(at.xz.sub(cam.xz)), inside = step(abs(u.sub(BAND / 2)), BAND / 2 - 1);
      const dens = g4.y.mul(inside).mul(smoothstep(far, far * 0.72, dist)).mul(near ? smoothstep(near - 8, near + 4, dist) : float(1));
      const alive = step(j3.mul(0.9).add(0.05), dens.mul(patchN.r.mul(1.1).add(0.35)));
      const id = positionGeometry.z, a = h2(key.add(id.mul(7.7))).mul(6.283), tall = L.tall.mul(patchN.g.mul(1.1).add(0.35)).mul(h2(key.add(id.mul(3.1))).mul(0.6).add(0.6)).mul(h).mul(alive);
      const y = positionGeometry.y, dir = vec2(cos(a), sin(a)), spread = h2(key.add(id.mul(5.3))).mul(sx).mul(0.9);
      const lean = y.mul(y).mul(tall).mul(0.42), sway = sin(time.mul(1.7).add(at.x.mul(0.21)).add(at.z.mul(0.17))).mul(0.5).add(sin(time.mul(3.7).add(at.x.mul(0.6))).mul(0.2)).add(0.35).mul(env.wind).mul(0.26).mul(y.mul(y)).mul(tall);
      // Blades turn to face the camera a little, so they never vanish edge-on.
      const p = at.add(vec3(dir.x.mul(spread).add(dir.x.mul(lean)).add(dir.y.negate().mul(positionGeometry.x).mul(w).mul(alive)).add(sway), y.mul(tall).sub(alive.oneMinus().mul(4)), dir.y.mul(spread).add(dir.y.mul(lean)).add(dir.x.mul(positionGeometry.x).mul(w).mul(alive)))).toVar();
      const flower = step(L.flowers.mul(0.16).oneMinus(), h2(key.add(id.mul(11.0)))).mul(step(0.9, y)).mul(step(float(near), 1));
      const hue = h2(key.add(73.0)), bloom = select(hue.lessThan(0.4), vec3(0.90, 0.16, 0.08), select(hue.lessThan(0.7), vec3(0.92, 0.80, 0.18), vec3(0.72, 0.42, 0.86)));
      vCol.assign(mix(mix(L.root, L.tip, y.mul(0.85).add(patchN.r.sub(0.5).mul(0.5)).add(j1.mul(0.2))), bloom, flower.mul(0.85)));
      vN.assign(normalize(vec3(dir.x.mul(0.35), 1, dir.y.mul(0.35)))); vShade.assign(y.mul(0.55).add(0.45));
      if (b.needsPreviousData()) positionPrevious.assign(p);
      return p;
    })();
    const p = positionWorld, V = normalize(p.sub(cameraPosition));
    m.colorNode = vec4(vCol.mul(vShade).mul(cloudShade(p)), 1); m.roughnessNode = float(0.9); m.metalnessNode = float(0);
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(vN), 0)).xyz);
    m.emissiveNode = vCol.mul(vShade).mul(env.sunColor.mul(pow(saturate(dot(V, env.sunDir)), 3.0).mul(0.30)).add(headlight(p, vec3(0, 0.4, 0).sub(V))));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
  }

  build(world, look) {
    if (!this.on) return;
    const L = grassLook; L.root.value.set(...look.grass.root); L.tip.value.set(...look.grass.tip); L.tall.value = look.grass.tall; L.flowers.value = look.grass.flowers;
    const old = [this.band.value, this.mid.value];
    const t = new THREE.DataTexture(world.band, BAND, world.rows, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true;
    const c = new THREE.DataTexture(world.centre, world.rows, 1, THREE.RedFormat, THREE.FloatType); c.needsUpdate = true;
    this.band.value = t; this.mid.value = c; this.rows.value = world.rows; this.z0.value = world.z0;
    for (const o of old) o.dispose();
  }

  update(p) { if (this.on) this.cam.value.copy(p); }
}
