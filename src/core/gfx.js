// Renderer and post-processing: scene → occlusion and traced reflections → temporal upscale →
// motion blur, light shafts, bloom → grade. The tier decides which of these run.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Break, pass, mrt, rtt, output, velocity, normalView, uniform, uv, vec2, vec3, vec4, float, mix, dot, pow, saturate, smoothstep, max, min, abs, length, normalize, reflect,
  sRGBTransferOETF, fract, sin, time, convertToTexture, interleavedGradientNoise, screenCoordinate, luminance, packNormalToOctahedral, unpackOctahedralToNormal, sample, step, getViewPosition, getScreenPosition, select, exp,
} from 'three/tsl';
import { bloom } from '../../vendor/three/addons/tsl/display/BloomNode.js';
import { ao } from '../../vendor/three/addons/tsl/display/GTAONode.js';
import { taau } from '../../vendor/three/addons/tsl/display/TAAUNode.js';
import { TIERS } from './quality.js';
import { env, reflected } from '../world/sky.js';
import { noiseTex } from '../fx/textures.js';
import { texture } from 'three/tsl';

export const fx = {
  exposure: uniform(1), adapt: uniform(1), saturation: uniform(1), contrast: uniform(1), bloom: uniform(0.3),
  tint: uniform(new THREE.Vector3(1, 1, 1)), shade: uniform(new THREE.Vector3(1, 1, 1)),
  speed: uniform(0),        // 0..1 edge streaking
  turbo: uniform(0),        // 0..1 turbo look
  drops: uniform(0),        // 0..1 rain on the lens
  fade: uniform(0),         // 0..1 to card white
  shock: uniform(0),        // 0..1 colour split after an impact
  sunScreen: uniform(new THREE.Vector3(0.5, 0.5, 0)), // uv + visibility
  shaft: uniform(new THREE.Vector3(1, 1, 1)),
  aspect: uniform(1), blur: uniform(1),
};

// Filmic shoulder that holds colour in bright skies better than a per-channel ACES fit.
const filmic = Fn(([x0]) => {
  const x = x0.mul(0.80);
  return saturate(x.mul(x.mul(2.40).add(0.05)).div(x.mul(x.mul(2.22).add(0.66)).add(0.13)));
});

// What a material writes for the deferred steps: view normal and mirror strength.
export const surfaceInfo = (normal, gloss) => vec4(packNormalToOctahedral(normal), gloss, 1);

export class Gfx {
  constructor(canvas) { this.canvas = canvas; this.dynamicScale = 1; }

  async init({ forceWebGL = false } = {}) {
    try {
      this.renderer = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: false, forceWebGL, powerPreference: 'high-performance' });
      await this.renderer.init();
    } catch (e) { throw new Error('No WebGPU adapter or WebGL 2 context', { cause: e }); }
    this.isWebGPU = this.renderer.backend.isWebGPUBackend === true;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  setTier(name) { this.tierName = name; this.tier = TIERS[name]; env.ssr.value = this.tier.ssr ? 1 : 0; }

  resize(w, h) {
    this.width = Math.max(1, w); this.height = Math.max(1, h);
    const t = this.tier;
    let r = Math.min(devicePixelRatio || 1, t.maxRatio);
    const px = this.width * this.height * r * r;
    if (px > t.maxPixels) r *= Math.sqrt(t.maxPixels / px);
    // Tiers without temporal upscaling shed load through output resolution instead.
    if (!t.taa) r *= this.dynamicScale;
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(this.width, this.height, false);
    fx.aspect.value = this.width / this.height;
    if (this.scenePass && t.taa) { const s = t.scale * this.dynamicScale; this.scenePass.setResolutionScale(s); this.lit?.setResolutionScale(s); }
  }

  setDynamicScale(s) { if (Math.abs(s - this.dynamicScale) < 0.01) return; this.dynamicScale = s; this.resize(this.width, this.height); }

  applyLook(p) {
    fx.exposure.value = p.exposure; fx.saturation.value = p.saturation; fx.contrast.value = p.contrast; fx.bloom.value = p.bloom;
    fx.tint.value.set(...p.tint); fx.shade.value.set(...p.shade);
    fx.shaft.value.set(...p.sun).multiplyScalar(p.shafts);
    if (this.bloomPass) this.bloomPass.strength.value = p.bloom;
  }

  buildPipeline(scene, camera) {
    const t = this.tier;
    this.camera = camera;
    if (this.pipeline) { this.pipeline.dispose(); for (const n of this.nodes) n.dispose(); }
    this.nodes = []; this.lit = null; this.bloomPass = null;
    const scenePass = pass(scene, camera, { samples: t.taa ? 0 : t.msaa });
    this.scenePass = scenePass; this.nodes.push(scenePass);
    const deferred = t.ao || t.ssr;
    const targets = { output };
    if (t.taa) targets.velocity = velocity;
    // Two channels of normal, then how mirror-like the surface is (wet road, water). Alpha stays 1:
    // it is the blend factor that lets transparent things leave this target alone.
    if (deferred) targets.normal = surfaceInfo(normalView, 0);
    if (t.taa || deferred) {
      // Transparent materials output alpha 0 here, which keeps the motion and normals behind them.
      const m = mrt(targets), keep = new THREE.BlendMode(THREE.NormalBlending);
      scenePass.setMRT(m.setBlendMode('velocity', keep).setBlendMode('normal', keep));
    }
    if (deferred) scenePass.getTexture('normal').type = THREE.HalfFloatType;
    const scale = t.scale * this.dynamicScale;
    if (t.taa) scenePass.setResolutionScale(scale);

    const color = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth');
    let hdr = color;

    if (deferred) {
      const nTex = scenePass.getTextureNode('normal');
      const P = uniform(camera.projectionMatrix), Pi = uniform(camera.projectionMatrixInverse), camW = uniform(camera.matrixWorld);
      let occ = null;
      if (t.ao) {
        const aoPass = ao(depth, sample((u) => unpackOctahedralToNormal(nTex.sample(u).xy)), camera);
        this.nodes.push(aoPass);
        aoPass.resolutionScale = 0.5; aoPass.radius.value = 1.4; aoPass.scale.value = 1.25; aoPass.samples.value = t.order > 2 ? 14 : 8; aoPass.useTemporalFiltering = t.taa;
        // The outermost pixels have no neighbours to compare with; borrow from just inside.
        occ = aoPass.getTextureNode().sample(min(max(uv(), vec2(0.022)), vec2(0.978))).r;
      }
      const steps = t.order > 2 ? 34 : 22;
      const node = Fn(() => {
        const u = uv().toVar(), c = color.sample(u).rgb.toVar();
        const z = depth.sample(u).r.toVar(), pos = getViewPosition(u, z, Pi).toVar();
        const dist = pos.z.negate();
        if (occ) {
          // Haze already hides occlusion far away.
          const k = smoothstep(140.0, 30.0, dist);
          c.mulAssign(mix(vec3(1), mix(vec3(0.18, 0.20, 0.27), vec3(1), occ), k));
        }
        if (t.ssr) {
          const g = nTex.sample(u).toVar();
          If(g.z.greaterThan(0.015).and(z.lessThan(0.99999)), () => {
            const N = unpackOctahedralToNormal(g.xy).toVar(), V = normalize(pos), R = reflect(V, N).toVar();
            const facing = saturate(dot(V.negate(), N));
            const fres = pow(facing.oneMinus(), 5.0).mul(0.95).add(0.05);
            const Rw = normalize(camW.mul(vec4(R, 0)).xyz);
            const back = reflected(Rw, float(1.5)).mul(env.inside.oneMinus()).toVar();
            const j = interleavedGradientNoise(screenCoordinate.xy.add(fract(time.mul(7.13)).mul(59.0)));
            const hit = vec3(0).toVar(), found = float(0).toVar(), prev = float(0).toVar();
            Loop(steps, ({ i }) => {
              const f = float(i).add(j).add(0.35).div(steps), tt = f.mul(f).mul(f.mul(0.6).add(0.4)).mul(130.0);
              const q = pos.add(R.mul(tt)), su = getScreenPosition(q, P);
              If(su.x.lessThan(0).or(su.x.greaterThan(1)).or(su.y.lessThan(0)).or(su.y.greaterThan(1)).or(q.z.greaterThan(-0.3)), () => { Break(); });
              const sz = getViewPosition(su, depth.sample(su).r, Pi).z, gap = sz.sub(q.z);
              // At a glancing angle a ray grazes the very surface it left; mirrors do not reflect mirrors.
              If(gap.greaterThan(0.02).and(gap.lessThan(tt.sub(prev).mul(1.7).add(0.5))).and(nTex.sample(su).z.lessThan(0.3)), () => {
                // Halve the last step a few times to land on the surface.
                const a = prev.toVar(), b = tt.toVar(), hu = su.toVar();
                Loop({ start: 0, end: 5, name: 'k' }, () => {
                  const m = a.add(b).mul(0.5), qq = pos.add(R.mul(m)), uu = getScreenPosition(qq, P);
                  const under = getViewPosition(uu, depth.sample(uu).r, Pi).z.greaterThan(qq.z);
                  b.assign(select(under, m, b)); a.assign(select(under, a, m)); hu.assign(uu);
                });
                hit.assign(min(color.sample(hu).rgb, vec3(24)));
                const edge = smoothstep(0.0, 0.09, hu.x).mul(smoothstep(1.0, 0.91, hu.x)).mul(smoothstep(0.0, 0.10, hu.y)).mul(smoothstep(1.0, 0.97, hu.y));
                found.assign(edge.mul(smoothstep(130.0, 90.0, tt)));
                Break();
              });
              prev.assign(tt);
            });
            const seen = mix(back, hit, found);
            const haze = exp(dist.mul(env.haze).negate());
            c.addAssign(seen.mul(fres).mul(g.z).mul(haze));
          });
        }
        return vec4(max(c, vec3(0)), 1);
      })();
      this.lit = rtt(node, null, null, { type: THREE.HalfFloatType, resolutionScale: scale });
      this.nodes.push(this.lit);
      hdr = this.lit;
    }

    if (t.taa) {
      const n = taau(hdr, depth, scenePass.getTextureNode('velocity'), camera);
      n.currentFrameWeight = 0.05;
      this.nodes.push(n);
      hdr = n.getTextureNode();
    }

    const base = convertToTexture(hdr);
    // Light shafts are soft, so a third of the resolution is plenty: march towards the sun and
    // count open sky on the way.
    let shafts = null;
    if (t.shafts) {
      shafts = rtt(Fn(() => {
        const u = uv(), toSun = fx.sunScreen.xy.sub(u), acc = float(0).toVar(), N = t.order > 2 ? 26 : t.order > 1 ? 18 : 12, j = interleavedGradientNoise(screenCoordinate.xy.add(5.0));
        const near = length(toSun.mul(vec2(fx.aspect, 1))), fall = pow(saturate(near.mul(0.75).oneMinus()), 2.2).mul(fx.sunScreen.z).mul(env.inside.oneMinus());
        If(fall.greaterThan(0.002), () => { Loop(N, ({ i }) => { const f = float(i).add(j).div(N); acc.addAssign(step(0.99999, depth.sample(u.add(toSun.mul(f.mul(0.92)))).r).mul(f.oneMinus().mul(0.6).add(0.4))); }); });
        return vec4(fx.shaft.mul(acc.div(N)).mul(fall).mul(0.30), 1);
      })(), null, null, { type: THREE.HalfFloatType, resolutionScale: 1 / 3 });
      this.nodes.push(shafts);
    }
    const composed = Fn(() => {
      const u = uv().toVar(), c = u.sub(0.5), r2 = dot(c, c);
      // Rain on the lens bends the picture.
      const cell = texture(noiseTex, u.mul(vec2(fx.aspect, 1)).mul(1.7).add(vec2(0, time.mul(-0.012)))).level(0);
      const bead = smoothstep(0.17, 0.05, cell.b).mul(fx.drops).mul(smoothstep(0.13, 0.34, r2)).toVar(); // only towards the edges, clear of the road
      u.addAssign(vec2(cell.r.sub(0.5), cell.g.sub(0.5)).mul(bead).mul(0.05));
      const col = base.sample(u).rgb.toVar();
      if (t.motionBlur) {
        const vel = scenePass.getTextureNode('velocity').sample(u).xy.mul(vec2(0.5, -0.5)).mul(0.5).mul(fx.blur);
        const len = length(vel), v = vel.mul(min(1.0, float(0.045).div(max(len, 1e-5))));
        const j = interleavedGradientNoise(screenCoordinate.xy).sub(0.5), n = t.order > 2 ? 9 : 6;
        const acc = col.toVar();
        Loop(n, ({ i }) => { acc.addAssign(base.sample(u.add(v.mul(float(i).add(j).div(n).sub(0.5)))).rgb); });
        col.assign(acc.div(n + 1));
      }
      const streak = fx.speed.mul(0.020).add(fx.turbo.mul(0.050)).mul(smoothstep(0.06, 0.45, r2)).toVar();
      const split = fx.turbo.mul(0.0035).add(fx.shock.mul(0.012)).mul(r2.mul(4.0));
      const jj = interleavedGradientNoise(screenCoordinate.xy.add(17.0)), taps = t.order > 1 ? 6 : 3;
      const sAcc = vec3(0).toVar();
      Loop(taps, ({ i }) => {
        const q = u.sub(c.mul(float(i).add(jj).div(taps).mul(streak)));
        sAcc.addAssign(vec3(base.sample(q.sub(c.mul(split))).r, base.sample(q).g, base.sample(q.add(c.mul(split))).b));
      });
      col.assign(mix(col, sAcc.div(taps), smoothstep(0.0004, 0.004, streak.add(split))));
      if (shafts) col.addAssign(shafts.sample(u).rgb);
      return vec4(max(col, vec3(0)).mul(fx.adapt).mul(bead.mul(0.25).add(1)), 1);
    })();

    let final = composed;
    if (t.bloom) {
      const tex = convertToTexture(composed);
      this.bloomPass = bloom(tex, fx.bloom.value, 0.6, 1.0);
      this.nodes.push(this.bloomPass);
      final = tex.add(this.bloomPass);
    }

    const graded = Fn(() => {
      const u = uv(), c = u.sub(0.5).mul(vec2(min(fx.aspect, 1.9), 1)), r = dot(c, c);
      const col = final.rgb.mul(fx.exposure).toVar();
      col.mulAssign(mix(float(1), smoothstep(1.15, 0.14, r), 0.26));
      col.assign(filmic(col));
      const l = luminance(col);
      col.mulAssign(mix(fx.shade, fx.tint, smoothstep(0.0, 0.7, l)));
      col.assign(mix(vec3(luminance(col)), col, fx.saturation));
      col.assign(saturate(col.sub(0.40).mul(fx.contrast).add(0.40)));
      col.assign(mix(col, vec3(1), fx.fade));
      const grain = fract(sin(dot(screenCoordinate.xy.add(fract(time).mul(61.0)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5);
      return vec4(sRGBTransferOETF(saturate(col)).add(grain.mul(0.010)), 1);
    })();

    this.pipeline = new THREE.RenderPipeline(this.renderer, graded);
    this.pipeline.outputColorTransform = false;
  }

  updateSun(dir) {
    const v = this._v || (this._v = new THREE.Vector3()), f = this._f || (this._f = new THREE.Vector3());
    v.copy(this.camera.position).addScaledVector(dir, 1000).project(this.camera);
    this.camera.getWorldDirection(f);
    const facing = f.dot(dir), edge = 1 - Math.min(1, Math.max(0, (Math.max(Math.abs(v.x), Math.abs(v.y)) - 1) / 0.7));
    fx.sunScreen.value.set(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5, facing > 0.05 ? edge * Math.min(1, facing * 1.6) : 0);
  }

  render() { this.pipeline.render(); }
}
