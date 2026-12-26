// Terrain chunks and their shader. One material serves every land; the look sets its palette.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, uniform, vec2, vec3, vec4, float, mix, dot, saturate, smoothstep, normalize, max, min, abs, exp, sin, pow, select,
  positionWorld, normalWorldGeometry, cameraPosition, cameraViewMatrix, texture, time, length, fract, property,
} from 'three/tsl';
import { release } from '../core/release.js';
import { gritTex, noiseTex, waveTex } from '../fx/textures.js';
import { env, headlight } from './sky.js';

const C = () => uniform(new THREE.Vector3());
export const pal = { verge: C(), a: C(), b: C(), rock: C(), rock2: C(), sand: C(), snow: uniform(0), strata: uniform(0.3), water: C(), shallow: C(), foam: uniform(1), sea: uniform(0), waves: uniform(0.5) };

// Slow cloud shadows drifting over the land.
export const cloudShade = Fn(([p]) => {
  const n = texture(noiseTex, p.xz.mul(0.00085).add(vec2(time.mul(0.0011), time.mul(0.0007)))).level(1).r;
  return mix(float(1), smoothstep(0.62, 0.42, n).mul(0.45).add(0.55), env.cloudOn.mul(saturate(env.sunColor.y.mul(0.5))));
});

// Nudges a world normal by a tangent-space bump sampled on whichever plane faces the surface.
const bumped = Fn(([n, p, k1, k2]) => {
  const w = abs(n), up = w.y.greaterThan(0.62), side = w.x.greaterThan(w.z);
  const q = select(up, p.xz, select(side, p.zy, p.xy)).toVar();
  const a = texture(gritTex, q.mul(1.7)).xy.sub(0.5), b = texture(waveTex, q.mul(0.13)).xy.sub(0.5);
  const d = a.mul(k1).add(b.mul(k2));
  const t = select(up, vec3(d.x, 0, d.y), select(side, vec3(0, d.y, d.x), vec3(d.x, d.y, 0)));
  return normalize(n.add(t));
});

export function groundMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const mixA = varying(attribute('aMix', 'vec4')), p = positionWorld;
  const res = () => {
    const n = normalize(normalWorldGeometry).toVar(), verge = mixA.x, rockA = mixA.y, sandA = mixA.z, grassA = mixA.w;
    const n1 = texture(noiseTex, p.xz.mul(0.0045)).r, n2 = texture(noiseTex, p.xz.mul(0.031)).toVar(), n3 = texture(noiseTex, p.xz.mul(0.21)).toVar();
    const w = abs(n), wall = select(w.x.greaterThan(w.z), p.zy, p.xy);
    const cover = mix(pal.a, pal.b, smoothstep(0.36, 0.64, n1.mul(0.55).add(n2.r.mul(0.45)))).mul(n3.g.mul(0.7).add(n2.g.mul(0.5)).add(0.42)).toVar();
    // Rock: beds of different colour that follow height, broken by cracks.
    const bed = texture(noiseTex, vec2(wall.x.mul(0.004).add(n1.mul(0.3)), p.y.mul(0.042).add(n2.r.mul(0.10)))).toVar();
    const crack = texture(noiseTex, wall.mul(vec2(0.055, 0.034))).toVar(), fine = texture(noiseTex, wall.mul(0.29)).toVar();
    const layer = mix(crack.r, bed.r.mul(0.75).add(bed.a.mul(0.25)), pal.strata.mul(0.75).add(0.1));
    const stone = mix(pal.rock2, pal.rock, smoothstep(0.30, 0.68, layer.add(fine.g.sub(0.5).mul(0.35)))).mul(fine.r.mul(0.5).add(0.75)).mul(smoothstep(0.02, 0.24, crack.b).mul(0.35).add(0.65)).toVar();
    const slope = n.y.oneMinus();
    const rock = saturate(smoothstep(0.22, 0.42, slope.add(n2.g.sub(0.5).mul(0.22)).add(rockA.mul(0.30))).add(smoothstep(0.55, 0.9, rockA.add(n3.g.sub(0.5).mul(0.4))).mul(0.8))).toVar();
    const col = mix(cover, stone, rock).toVar();
    // Sand, darker where the sea has just been.
    const wetSand = smoothstep(1.3, 0.15, p.y).mul(pal.sea);
    const sand = pal.sand.mul(n3.g.mul(0.35).add(0.82)).mul(wetSand.mul(-0.42).add(1));
    col.assign(mix(col, sand, saturate(sandA.mul(1.5).sub(rock.mul(0.8)).add(n2.g.sub(0.5).mul(0.3)))));
    // Gravel shoulder.
    col.assign(mix(col, pal.verge.mul(n3.a.mul(0.9).add(0.5)), smoothstep(0.80, 0.94, verge.add(n3.g.sub(0.5).mul(0.16)))));
    const snow = pal.snow.mul(smoothstep(0.52, 0.72, n.y.add(n2.g.sub(0.5).mul(0.30)).sub(rockA.mul(0.10)))).toVar();
    col.assign(mix(col, vec3(0.86, 0.89, 0.95).mul(n3.g.mul(0.12).add(0.90)), snow));
    col.mulAssign(cloudShade(p));
    // Under the sea the bed fades into the colour of the water; a wash line moves over the shallows.
    const depth = p.y.negate(), under = smoothstep(0.0, 0.05, depth).mul(pal.sea);
    const clear = exp(depth.max(0).mul(-0.42)), swell = sin(time.mul(0.7).add(n1.mul(30))).mul(0.18).mul(pal.waves.add(0.3));
    const wash = texture(waveTex, p.xz.mul(0.055).add(vec2(time.mul(0.013), time.mul(-0.009)))).a, lace = texture(noiseTex, p.xz.mul(0.16).add(vec2(time.mul(0.02), 0))).b;
    const lines = smoothstep(0.16, 0.0, abs(fract(depth.mul(0.55).sub(time.mul(0.11)).add(wash.mul(1.1))).sub(0.5)).sub(0.05)).mul(smoothstep(3.2, 0.3, depth)).mul(smoothstep(-0.25, 0.1, depth)).mul(smoothstep(0.30, 0.52, lace.add(wash.mul(0.3))));
    const foam = saturate(lines.mul(0.8).add(smoothstep(0.30, 0.0, abs(depth.add(swell).add(wash.sub(0.5).mul(0.6)))).mul(0.95))).mul(pal.foam).mul(pal.sea).toVar();
    const light = env.sky.mul(0.75).add(env.sunColor.mul(0.24).mul(saturate(env.sunDir.y.mul(1.4).add(0.12))));
    const body = mix(pal.water, pal.shallow, exp(depth.max(0).mul(-0.30))).mul(light).toVar();
    const seen = mix(body, body.mul(0.35).add(col.mul(light).mul(vec3(0.55, 0.85, 0.85)).mul(0.55)), clear);
    const glowOut = seen.mul(under).mul(foam.oneMinus());
    col.assign(mix(col.mul(under.oneMinus()), vec3(0.92, 0.95, 0.96), foam));
    const N = bumped(n, p, mix(float(0.55), float(1.0), rock).mul(snow.mul(-0.75).add(1)), mix(float(0.35), float(1.15), rock).mul(snow.mul(-0.6).add(1)));
    glowOut.addAssign(col.mul(headlight(p, N)));
    return { col, N, glowOut, rough: mix(float(0.95), float(0.42), saturate(env.wet.mul(0.22).add(wetSand.mul(sandA)))) };
  };
  // The parts share one evaluation through a struct-like split below.
  const parts = splitSurface(res);
  m.colorNode = parts.color; m.normalNode = parts.normal; m.emissiveNode = parts.emissive; m.roughnessNode = parts.rough; m.metalnessNode = float(0);
  return m;
}

// Materials want colour, normal and emission as separate nodes. Evaluating a big function once and
// parking its results in variables keeps the generated shader from repeating it.
let serial = 0;
export function splitSurface(fn) {
  const id = serial++, nrm = property('vec3', 'sfN' + id), emi = property('vec3', 'sfE' + id), rgh = property('float', 'sfR' + id), gls = property('float', 'sfG' + id);
  const run = Fn(() => { const r = fn(); nrm.assign(r.N); emi.assign(r.glowOut ?? vec3(0)); rgh.assign(r.rough); gls.assign(r.gloss ?? float(0)); return vec4(r.col, r.alpha ?? 1); })();
  return { color: run, normal: normalize(cameraViewMatrix.mul(vec4(nrm, 0)).xyz), emissive: emi, rough: rgh, gloss: gls, world: nrm };
}

export function setPalette(look, sea) {
  const g = look.ground;
  for (const k of ['verge', 'a', 'b', 'rock', 'rock2', 'sand']) pal[k].value.set(...g[k]);
  pal.snow.value = g.snow; pal.strata.value = g.strata; pal.water.value.set(...look.water); pal.shallow.value.set(...look.shallow);
  pal.foam.value = look.foam; pal.sea.value = sea ? 1 : 0; pal.waves.value = look.waves;
}

export class Ground {
  constructor(material) { this.material = material; this.group = new THREE.Group(); this.chunks = []; }

  build(world) {
    this.clear();
    for (const c of world.chunks) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(c.nrm, 4, true));
      g.setAttribute('aMix', new THREE.BufferAttribute(c.mix, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(...c.min), new THREE.Vector3(...c.max));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, this.material);
      mesh.receiveShadow = true; mesh.castShadow = true; mesh.matrixAutoUpdate = false;
      mesh.userData.z = [c.min[2], c.max[2]];
      this.group.add(mesh); this.chunks.push(mesh);
    }
  }

  // Only the stretch around the camera is drawn.
  update(z, view) { for (const m of this.chunks) m.visible = m.userData.z[0] < z + 60 && m.userData.z[1] > z - view; }

  clear() { for (const m of this.chunks) release(m); this.chunks.length = 0; }
}
