// Owns everything that is drawn outside the cars. The current stage is on screen; the next one is
// generated in a worker and assembled a few milliseconds at a time, then swapped in at once while
// the car is inside a tunnel.
import * as THREE from 'three/webgpu';
import { uniform, vec4 } from 'three/tsl';
import { Atmosphere, env } from './sky.js';
import { Ground, groundMaterial, setPalette } from './ground.js';
import { Road, setRoadLook } from './road.js';
import { Water } from './water.js';
import { Flora } from './flora.js';
import { Grass } from './grass.js';
import { Signs } from './signs.js';
import { Landmarks } from './landmarks.js';
import { variant } from '../track/stages.js';
import { buildRoads, FORK, SWAP, TUNNEL_IN } from '../track/path.js';
import { BAND, BAND_STEP, DZ } from './gen.js';
import { LOOKS } from './looks.js';
import { Route } from '../game/drive.js';
import { release } from '../core/release.js';
import { clamp, smooth } from '../core/math.js';

const WET = new Set(['coast', 'bay', 'moor', 'marsh', 'salt', 'city']);

export class StageWorld {
  constructor(gfx) {
    this.gfx = gfx; const t = this.tier = gfx.tier;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 9000);
    this.atmo = new Atmosphere(this.scene, t);
    this.groundMat = groundMaterial(); this.kit = new Road(t); this.water = new Water(t); this.grass = new Grass(t); this.flora = new Flora(t);
    this.scene.add(this.water.mesh, this.grass.group);
    // What shows at the far end of a tunnel until the next stage takes over.
    const m = new THREE.NodeMaterial(); m.lights = false; m.fog = false; this.exit = uniform(new THREE.Vector3(1, 1, 1)); m.colorNode = vec4(this.exit, 1); this.exitMat = m; this.exitGeo = new THREE.PlaneGeometry(22, 14);
    this.current = null; this.jobs = new Map(); this.jobId = 0;
    this.worker = new Worker(new URL('./gen-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => { const j = this.jobs.get(e.data.job); this.jobs.delete(e.data.job); if (!j) return; e.data.error ? j.no(new Error(e.data.error)) : j.yes(e.data.world); };
    this.worker.onerror = (e) => { for (const j of this.jobs.values()) j.no(new Error(e.message || 'The world generator stopped')); this.jobs.clear(); };
    env.tunnelLight.value.set(1, 0.56, 0.22).multiplyScalar(1.5);
  }

  generate(id, opts = {}) { return new Promise((yes, no) => { const job = ++this.jobId; this.jobs.set(job, { yes, no }); this.worker.postMessage({ id, job, opts: { cols: this.tier.cols, ...opts } }); }); }

  // Prepares a stage without showing it. `rush` builds it in one go, for loading screens.
  async prepare(id, { rush = false, ...opts } = {}) {
    // A stage without its clouds is still a stage, so a missing picture only earns a warning.
    const [data] = await Promise.all([this.generate(id, opts), this.atmo.preload(id).catch((e) => console.warn(e.message))]), stage = variant(id, opts), roads = buildRoads(stage), tick = rush ? async () => {} : () => new Promise((r) => requestAnimationFrame(r));
    const ground = new Ground(this.groundMat), road = new Road(this.tier, this.kit), flora = new Flora(this.tier, this.flora), signs = new Signs(road), group = new THREE.Group();
    await tick(); ground.build(data); await tick();
    for (const _ of road.build(stage, roads, data)) await tick();
    signs.build(stage, roads); await tick();
    const marks = new Landmarks(road, this.tier); marks.build(stage, roads, (x, z) => this.height(x, z, data)); group.add(marks.group); await tick();
    for (const _ of flora.build(data)) await tick();
    if (roads.left) for (const p of [roads.left, roads.right]) { const at = p.at(SWAP.back + TUNNEL_IN - 1, {}), q = new THREE.Mesh(this.exitGeo, this.exitMat); q.position.set(at.x, at.y + 4, at.z); q.rotation.y = -at.h; q.name = 'exit'; group.add(q); }
    group.add(ground.group, road.group, flora.group, signs.group);
    return { id, stage, opts, roads, data, ground, road, flora, signs, landmarks: marks, group, marks: signs.marks, route: () => new Route(roads, data.barriers, data.colliders, !!stage.first) };
  }

  show(w) {
    // The old stage is freed a few frames later: compiled shaders live only as long as something
    // uses them, and the two stages share most of theirs.
    if (this.current) { this.scene.remove(this.current.group); if (this.stale) this.drop(this.stale); this.stale = this.current; this.staleFor = 0; }
    this.current = w; this.scene.add(w.group);
    const look = this.atmo.set(w.id); this.look = look;
    setPalette(look, WET.has(w.stage.land)); setRoadLook(look, w.stage); this.grass.build(w.data, look); w.signs.show(); this.gfx.applyLook(look);
    this.water.mesh.visible = WET.has(w.stage.land);
    this.band = w.data; return look;
  }
  drop(w) { for (const m of w.group.children.filter((c) => c.name === 'exit')) release(m, false); w.ground.clear(); w.road.clear(); w.flora.clear(); w.signs.clear(); w.landmarks.clear(); }
  setExit(id) { const p = LOOKS[id]; this.exit.value.set(...p.horizon).multiplyScalar(p.stars ? 1.2 : 2.6).addScalar(p.stars ? 0.02 : 0.5); }

  // Ground height near the road, from the same numbers the grass uses.
  height(x, z, w = this.band) {
    const r = clamp((w.z0 - z) / DZ, 0, w.rows - 1.001), j = r | 0, t = r - j, c = w.centre[j] + (w.centre[j + 1] - w.centre[j]) * t, u = clamp((x - c) / BAND_STEP + BAND / 2 - 0.5, 0, BAND - 1.001), i = u | 0, f = u - i, h = (a, b) => w.band[(b * BAND + a) * 2];
    return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - t) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * t;
  }

  inside(route, s) { return route.branch ? smooth(FORK.mouth - 4, FORK.mouth + 14, s) : route.first ? 0 : 1 - smooth(TUNNEL_IN - 14, TUNNEL_IN + 6, s); }

  update(focus) {
    if (this.stale && ++this.staleFor > 6) { this.drop(this.stale); this.stale = null; }
    const c = this.camera, w = this.current, v = this.tier.view;
    w.ground.update(c.position.z, v); w.road.update(c.position.z, v); w.flora.update(c); this.water.update(c.position); this.grass.update(c.position);
    this.atmo.follow(focus); this.gfx.updateSun(env.sunDir.value);
  }
  resize(aspect) { const c = this.camera; c.aspect = aspect; c.updateProjectionMatrix(); if (this.atmo.csm.camera) this.atmo.csm.updateFrustums(); }
}
