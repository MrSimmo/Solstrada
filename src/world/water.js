// Sea and still water: a surface that only carries reflection, glitter and the horizon. What lies
// beneath is drawn by the ground shader, which knows the depth.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, varying, uniform, vec2, vec3, vec4, float, mix, dot, saturate, smoothstep, normalize, max, abs, sin, cos, pow, exp, reflect,
  positionWorld, positionGeometry, positionPrevious, cameraPosition, cameraViewMatrix, texture, time, length, mrt, output, velocity, packNormalToOctahedral,
} from 'three/tsl';
import { waveTex } from '../fx/textures.js';
import { env, headlight, reflected } from './sky.js';
import { pal } from './ground.js';

const swellAt = (p) => sin(p.x.mul(0.045).add(p.z.mul(0.028)).add(time.mul(0.95))).mul(0.55).add(sin(p.x.mul(-0.031).add(p.z.mul(0.071)).add(time.mul(1.35))).mul(0.35)).add(sin(p.x.mul(0.13).add(p.z.mul(-0.09)).add(time.mul(2.1))).mul(0.14));

export class Water {
  constructor(tier) {
    // Rings around the camera, finer near it.
    const rings = 46, spokes = 72, pos = [], idx = [];
    for (let r = 0; r <= rings; r++) for (let s = 0; s < spokes; s++) { const q = r === 0 ? 0 : 4 * (Math.pow(1.158, r) - 1) / 0.158, a = (s + (r & 1) * 0.5) / spokes * Math.PI * 2; pos.push(Math.cos(a) * q, 0, Math.sin(a) * q); }
    for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) { const a = r * spokes + s, b = r * spokes + (s + 1) % spokes, c = a + spokes, d = b + spokes; if (r & 1) idx.push(a, d, c, a, b, d); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.origin = uniform(new THREE.Vector3());
    const m = new THREE.NodeMaterial(); m.lights = false; m.transparent = true; m.depthWrite = true; m.side = THREE.DoubleSide;
    const origin = this.origin;
    m.positionNode = Fn((b) => {
      const p = positionGeometry.add(origin).toVar();
      const far = smoothstep(900.0, 200.0, length(positionGeometry.xz));
      p.y.assign(swellAt(p).mul(pal.waves.mul(0.5)).mul(far));
      if (b.needsPreviousData()) positionPrevious.assign(p);
      return p;
    })();
    const p = positionWorld;
    const N = Fn(() => {
      const t = time, d = length(p.sub(cameraPosition)), w = pal.waves;
      const a = texture(waveTex, p.xz.mul(0.021).add(vec2(t.mul(0.011), t.mul(0.007)))).xy.sub(0.5), b = texture(waveTex, p.xz.mul(0.058).add(vec2(t.mul(-0.016), t.mul(0.021)))).xy.sub(0.5), c = texture(waveTex, p.xz.mul(0.19).add(vec2(t.mul(0.035), t.mul(-0.028)))).xy.sub(0.5);
      const k = w.mul(0.62).add(0.006);
      const s = a.mul(0.9).add(b.mul(0.8)).add(c.mul(0.6)).mul(k).toVar();
      // Rain rings on still water.
      s.addAssign(texture(waveTex, p.xz.mul(0.9).add(vec2(t.mul(0.31), t.mul(0.27)))).xy.sub(0.5).mul(env.rain).mul(0.10));
      return normalize(vec3(s.x, float(1).add(smoothstep(200.0, 1600.0, d).mul(1.6)), s.y));
    })().toVar();
    const V = normalize(p.sub(cameraPosition)), fres = Fn(() => pow(saturate(dot(V.negate(), N)).oneMinus(), 5.0).mul(0.95).add(0.05))().toVar();
    const R = reflect(V, N);
    const spec = Fn(() => {
      const h = saturate(dot(normalize(vec3(R.x, max(R.y, 0.01), R.z)), env.sunDir)), d = length(p.sub(cameraPosition));
      const tight = mix(float(900), float(140), smoothstep(30.0, 900.0, d));
      return env.sunColor.mul(pow(h, tight).mul(mix(float(7), float(1.7), smoothstep(30.0, 900.0, d)))).mul(env.cloudOn.mul(0.2).add(0.8));
    })();
    // Whitecaps when the sea is up.
    const crest = Fn(() => smoothstep(0.60, 0.92, texture(waveTex, p.xz.mul(0.014).add(vec2(time.mul(0.014), 0))).a.mul(0.7).add(texture(waveTex, p.xz.mul(0.09).add(vec2(0, time.mul(0.03)))).a.mul(0.45))).mul(smoothstep(0.5, 1.6, pal.waves)).mul(0.85))().toVar();
    const haveSSR = tier.ssr;
    const refl = haveSSR ? vec3(0) : reflected(normalize(vec3(R.x, max(R.y, 0.02), R.z)), float(1.5));
    const alpha = saturate(fres.add(crest)).toVar();
    const lit = env.sky.mul(0.5).add(env.sunColor.mul(0.2));
    // Beyond the drawn seabed the water has to be solid.
    const solid = smoothstep(620.0, 820.0, length(p.xz.sub(cameraPosition.xz)));
    const deep = pal.water.mul(env.sky.mul(0.75).add(env.sunColor.mul(0.24).mul(saturate(env.sunDir.y.mul(1.4).add(0.12)))));
    const a2 = max(alpha, solid).toVar();
    m.colorNode = vec4(refl.mul(fres).add(spec).add(lit.mul(crest)).add(deep.mul(a2.sub(alpha))).div(a2.max(0.02)), a2);
    if (tier.taa || tier.ssr) {
      const t = { output };
      if (tier.taa) t.velocity = vec4(velocity, 0, 1);
      if (tier.ssr || tier.ao) t.normal = vec4(packNormalToOctahedral(normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz)), 1, 1);
      m.mrtNode = mrt(t);
    }
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -5; this.mesh.matrixAutoUpdate = false;
  }

  update(cam) { this.origin.value.set(cam.x, 0, cam.z); }
}
