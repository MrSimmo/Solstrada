// Sky, haze and the light every material reads. Clouds are pre-lit panoramas (tools/bake-skies.mjs)
// tinted here, so the same picture serves the sky, reflections and the far end of the haze.
import * as THREE from 'three/webgpu';
import {
  Fn, If, uniform, vec2, vec3, vec4, float, mix, dot, pow, exp, saturate, smoothstep, normalize, max, min, abs, sin, cos, sqrt, asin, atan, sign, select,
  positionWorldDirection, positionWorld, cameraPosition, fog, texture, Loop, fract, floor, length, step, time, mod, interleavedGradientNoise, screenCoordinate,
} from 'three/tsl';
import { CSMShadowNode } from '../../vendor/three/addons/csm/CSMShadowNode.js';
import { noiseTex } from '../fx/textures.js';
import { LOOKS } from './looks.js';

const V3 = () => uniform(new THREE.Vector3()), F = (v = 0) => uniform(v);
export const env = {
  sunDir: V3(), sunColor: V3(), zenith: V3(), mid: V3(), horizon: V3(), sunHorizon: V3(), sky: V3(), bounce: V3(),
  glow: F(1), haze: F(0.0004), mist: F(), mistTop: F(20), cloudSun: F(1), cloudSky: F(0.5), cloudOn: F(1), stars: F(), aurora: F(),
  wind: F(0.5), wet: F(), rain: F(), lamps: F(), flash: F(),
  inside: F(),                 // 0..1 how far the car is into a tunnel
  tunnelLight: V3(),           // colour of the tunnel lamps
  beamPos: V3(), beamDir: V3(), beam: F(), // the player's headlights
  brake: F(),
  ssr: F(),                    // 1 when reflections are traced in screen space
};

env.beamDir.value.set(0, 0, -1); // never zero: it is normalised in shaders
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
export const cloudTex = texture(blank);

// Clear sky in a direction, without clouds or the sun's disc.
export const skyColor = Fn(([dir]) => {
  const up = saturate(dir.y).toVar();
  const flat = normalize(vec2(dir.x, dir.z).add(vec2(1e-4, 0))), flatSun = normalize(env.sunDir.xz.add(vec2(1e-4, 0)));
  const toward = pow(saturate(dot(flat, flatSun).mul(0.5).add(0.5)), 4.0);
  const hor = mix(env.horizon, env.sunHorizon, toward);
  const a = mix(hor, env.mid, smoothstep(0.0, 0.30, up));
  const c = mix(a, env.zenith, smoothstep(0.10, 0.85, up)).toVar();
  const m = saturate(dot(dir, env.sunDir));
  c.addAssign(env.sunColor.mul(pow(m, 6.0).mul(0.018).add(pow(m, 40.0).mul(0.09)).add(pow(m, 320.0).mul(0.35))).mul(env.glow));
  return c.add(vec3(0.5, 0.6, 0.85).mul(env.flash).mul(0.35));
});

const cloudUV = (dir) => {
  const t = atan(dir.x, dir.z.negate()).div(Math.PI).toVar();
  const el = asin(saturate(dir.y));
  return vec2(t.mul(1.5).sub(t.mul(t).mul(t).mul(0.5)).mul(0.5).add(0.5), sqrt(el.div(Math.PI / 2)).oneMinus()); // the picture's first row is overhead
};
// Lays clouds over a sky colour. `lod` blurs them for rough reflections.
export const withClouds = Fn(([col, dir, lod]) => {
  const c = cloudTex.sample(cloudUV(dir)).level(lod).toVar();
  const lit = c.r.mul(c.r), amb = c.g.mul(c.g);
  const m = saturate(dot(dir, env.sunDir));
  // Thin edges near the sun light up.
  const silver = pow(m, 9.0).mul(1.6).add(1.0);
  const cloud = env.sunColor.mul(lit).mul(env.cloudSun).mul(0.30).mul(silver).add(env.sky.mul(amb).mul(env.cloudSky)).add(vec3(0.55, 0.65, 1).mul(env.flash).mul(lit.add(amb)).mul(0.9)).toVar();
  // Air between the viewer and far cloud.
  const air = exp(dir.y.max(0).mul(-13.0)).mul(0.62);
  cloud.assign(mix(cloud, col.mul(c.b), air));
  return mix(col, col.mul(c.b.oneMinus()).add(cloud), env.cloudOn.mul(smoothstep(-0.005, 0.012, dir.y)));
});

const starField = Fn(([dir]) => {
  const q = dir.mul(150.0), c = floor(q), f = fract(q).sub(0.5);
  const h = fract(sin(dot(c, vec3(127.1, 311.7, 74.7))).mul(43758.5453)), h2 = fract(h.mul(917.31));
  const d = length(f.sub(vec3(h2.sub(0.5), fract(h2.mul(31.7)).sub(0.5), fract(h2.mul(71.3)).sub(0.5)).mul(0.5)));
  const tw = sin(time.mul(h2.mul(3).add(1)).add(h2.mul(40))).mul(0.25).add(0.75);
  // A denser band stands in for the Milky Way.
  const band = exp(abs(dot(dir, normalize(vec3(0.55, 0.42, 0.35)))).mul(-6.0));
  const n = texture(noiseTex, dir.xz.div(dir.y.add(0.35)).mul(0.35)).level(0).r;
  const dust = vec3(0.20, 0.26, 0.42).mul(band.mul(smoothstep(0.35, 0.8, n)).mul(0.20));
  const on = step(mix(float(0.982), float(0.955), band), h);
  return vec3(0.8, 0.88, 1).mul(on.mul(smoothstep(0.16, 0.0, d)).mul(h2.mul(h2).mul(2.2).add(0.22)).mul(tw)).add(dust);
});

// Curtains traced through a slab overhead: each step samples a folded line of noise.
export const auroraLight = Fn(([dir, steps]) => {
  const sum = vec3(0).toVar(), base = dir.xz.div(dir.y.max(0.05)).toVar(), jit = interleavedGradientNoise(screenCoordinate.xy.add(fract(time.mul(3.7)).mul(47.0)));
  Loop(steps, ({ i }) => {
    const k = float(i).add(jit).div(float(steps));
    const p = base.mul(k.mul(1.25).add(0.85)).mul(0.075).add(vec2(time.mul(0.0012), 0.17));
    const w = texture(noiseTex, p.mul(0.5).add(vec2(0, time.mul(0.0009)))).level(0).r.sub(0.5);
    const n = texture(noiseTex, p.add(vec2(w.mul(0.45), w.mul(-0.32)))).level(0).r;
    const line = pow(saturate(float(1.0).sub(abs(n.sub(0.5)).mul(9.5))), 2.4);
    const ray = texture(noiseTex, p.mul(vec2(8.0, 1.6)).add(vec2(time.mul(0.0025), 0))).level(0).g;
    const col = mix(vec3(0.04, 1.0, 0.45), mix(vec3(0.08, 0.40, 1.0), vec3(0.85, 0.14, 0.80), smoothstep(0.45, 1.0, k)), smoothstep(0.06, 0.6, k));
    sum.addAssign(col.mul(line).mul(ray.mul(1.1).add(0.2)).mul(exp(k.mul(-2.1))));
  });
  return sum.mul(float(2.9).div(float(steps))).mul(smoothstep(0.03, 0.25, dir.y));
});

// What a shiny surface sees. Below the horizon it sees the ground.
export const reflected = Fn(([dir, lod]) => {
  const d = normalize(vec3(dir.x, abs(dir.y).max(0.004), dir.z)).toVar();
  const c = withClouds(skyColor(d), d, lod).toVar();
  c.addAssign(auroraLight(d, 7).mul(env.aurora));
  return mix(c, env.bounce.mul(0.22), smoothstep(0.02, -0.12, dir.y));
});

// One shader for day and night: switching between two would mean compiling on the way into a stage.
const fullSky = Fn(() => {
  const dir = normalize(positionWorldDirection).toVar();
  const c = skyColor(dir).toVar();
  const above = smoothstep(-0.02, 0.06, dir.y);
  If(env.stars.add(env.aurora).greaterThan(0.01), () => {
    c.addAssign(starField(dir).mul(env.stars).mul(above));
    c.addAssign(auroraLight(dir, 26).mul(env.aurora));
  });
  const m = dot(dir, env.sunDir);
  const veil = cloudTex.sample(cloudUV(dir)).level(0).b.mul(env.cloudOn);
  c.addAssign(env.sunColor.mul(smoothstep(0.99935, 0.99965, m)).mul(mix(float(14), float(1.6), step(0.1, env.stars))).mul(env.glow.mul(1.4).sub(0.4).max(0)).mul(veil.oneMinus()).mul(above));
  return vec4(max(withClouds(c, dir, 0), vec3(0)), 1);
})();

// Haze thickens with distance; mist also lies low and thins with height.
export const hazeAmount = Fn(([p]) => {
  const v = p.sub(cameraPosition), d = length(v);
  const x = d.mul(env.haze);
  const a = v.y.div(env.mistTop), k = select(abs(a).lessThan(0.01), float(1), float(1).sub(exp(a.negate())).div(a));
  const low = d.mul(env.mist).mul(exp(cameraPosition.y.div(env.mistTop).negate())).mul(k);
  return float(1).sub(exp(x.mul(smoothstep(0.0, 0.35, x).mul(0.5).add(0.6)).add(low.max(0)).negate())).mul(env.inside.mul(0.85).oneMinus());
});
export const hazeColor = Fn(([dir]) => skyColor(normalize(vec3(dir.x, max(dir.y.mul(0.3).add(0.035), 0.02), dir.z))));

// The player's headlights, as light arriving at a point.
export const headlight = Fn(([p, n]) => {
  const v = p.sub(env.beamPos), d = length(v).toVar(), l = v.div(d);
  const side = normalize(vec3(env.beamDir.z.negate(), 0, env.beamDir.x));
  const across = dot(l, side), along = dot(l, env.beamDir), up = l.y.sub(env.beamDir.y);
  // Two lobes, flat on top like dipped beams.
  const off = abs(across).sub(0.10);
  const lobe = exp(off.mul(off).mul(-26.0)).add(exp(across.mul(across).mul(-5.0)).mul(0.35));
  const cut = smoothstep(0.10, -0.03, up);
  const fall = float(1).div(d.mul(d).mul(0.0011).add(1)).mul(smoothstep(0.5, 6.0, d));
  const face = saturate(dot(n, l.negate())).mul(0.8).add(0.2);
  return vec3(1.0, 0.94, 0.82).mul(lobe.mul(cut).mul(fall).mul(face).mul(step(0.2, along)).mul(env.beam).mul(2.6));
});

export class Atmosphere {
  constructor(scene, tier) {
    this.scene = scene;
    scene.backgroundNode = fullSky;
    scene.fogNode = fog(hazeColor(normalize(positionWorld.sub(cameraPosition))), hazeAmount(positionWorld));
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); this.hemi.position.set(0, 1, 0);
    scene.add(this.sun, this.sun.target, this.hemi);
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(tier.shadow.size, tier.shadow.size);
    s.shadow.camera.near = 1; s.shadow.camera.far = 620; s.shadow.bias = -0.0005; s.shadow.normalBias = 0.06; s.shadow.radius = 2;
    this.csm = new CSMShadowNode(s, { cascades: tier.shadow.cascades, maxFar: tier.shadow.far, mode: 'practical', lightMargin: 160 });
    this.csm.fade = true; s.shadow.shadowNode = this.csm;
    this.skies = new Map(); this.tier = tier;
  }

  // Panoramas are decoded ahead of the swap and kept for one stage either side.
  async preload(id) {
    const name = LOOKS[id].clouds;
    if (!name || this.skies.has(name)) return;
    const res = await fetch(new URL(`../../assets/sky/${name}.jpg`, import.meta.url));
    if (!res.ok) throw new Error(`Could not load the sky for ${id}: ${res.status}`);
    const blob = await res.blob(), w = this.tier.sky;
    const bmp = await createImageBitmap(blob, ...(w < 4096 ? [{ resizeWidth: w, resizeHeight: w * 768 / 4096, resizeQuality: 'high' }] : []));
    const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    this.skies.set(name, t);
  }

  set(id) {
    const p = LOOKS[id]; this.look = p;
    env.sunDir.value.set(...p.dir); env.sunColor.value.set(...p.sun).multiplyScalar(p.power);
    for (const k of ['zenith', 'mid', 'horizon', 'sunHorizon']) env[k].value.set(...p[k]);
    env.sky.value.set(...p.sky).multiplyScalar(p.fill); env.bounce.value.set(...p.bounce).multiplyScalar(p.fill);
    for (const k of ['glow', 'haze', 'mist', 'mistTop', 'cloudSun', 'cloudSky', 'stars', 'aurora', 'wind', 'wet', 'rain', 'lamps']) env[k].value = p[k];
    const t = p.clouds && this.skies.get(p.clouds);
    env.cloudOn.value = t ? 1 : 0; cloudTex.value = t || blank;
    for (const [n, x] of this.skies) if (n !== p.clouds && this.keep !== n) { x.dispose(); x.image.close?.(); this.skies.delete(n); }
    this.sun.color.setRGB(...p.sun); this.sun.intensity = p.power;
    this.hemi.color.setRGB(...p.sky); this.hemi.groundColor.setRGB(...p.bounce); this.hemi.intensity = p.fill * Math.PI * 0.56;
    return p;
  }

  follow(p) {
    const s = env.sunDir.value, l = this.sun;
    l.target.position.copy(p); l.position.set(p.x + s.x * 260, p.y + s.y * 260, p.z + s.z * 260);
    l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }
}
