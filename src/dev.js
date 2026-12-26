// Temporary harness while the world is being built.
import * as THREE from 'three/webgpu';
import { Gfx } from './core/gfx.js';
import { detectTier } from './core/quality.js';
import { Atmosphere, env } from './world/sky.js';
import { Ground, groundMaterial, setPalette } from './world/ground.js';
import { Water } from './world/water.js';
import { Road, setRoadLook } from './world/road.js';
import { Flora } from './world/flora.js';
import { Grass } from './world/grass.js';
import { STAGES } from './track/stages.js';
import { buildRoads } from './track/path.js';
import { generate } from './world/gen.js';
const Q = new URLSearchParams(location.search), id = Q.get('stage') || 'cala';
const gfx = new Gfx(document.getElementById('view')); await gfx.init({ forceWebGL: Q.has('webgl') });
gfx.setTier(Q.get('tier') || detectTier(gfx.isWebGPU));
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.25, 9000);
const atmo = new Atmosphere(scene, gfx.tier); await atmo.preload(id); const look = atmo.set(id);
const stage = STAGES[id], roads = buildRoads(stage), world = generate(id, { cols: gfx.tier.cols });
setPalette(look, ['coast', 'bay', 'moor', 'marsh', 'salt', 'city'].includes(stage.land)); setRoadLook(look, stage);
env.tunnelLight.value.set(1, 0.55, 0.2).multiplyScalar(1.6);
const ground = new Ground(groundMaterial()); ground.build(world); scene.add(ground.group);
const road = new Road(gfx.tier); road.build(stage, roads, world); scene.add(road.group);
const water = new Water(gfx.tier); if (stage.land !== 'canyon' && stage.land !== 'hills' && stage.land !== 'forest' && stage.land !== 'alpine') scene.add(water.mesh);
const flora = new Flora(gfx.tier); flora.build(world); scene.add(flora.group);
const grass = new Grass(gfx.tier); grass.build(world, look); if (Q.has('nograss')) grass.group.visible = false; scene.add(grass.group);
gfx.applyLook(look); gfx.buildPipeline(scene, camera); gfx.resize(innerWidth, innerHeight);
const place = (s, d = 0, y = 2.4, yaw = 0, pitch = -0.04, path = roads.trunk) => { const p = path.at(s, {}); camera.position.set(p.x + Math.cos(p.h) * d, p.y + y, p.z + Math.sin(p.h) * d); camera.rotation.set(pitch, -p.h + yaw, 0, 'YXZ'); camera.updateMatrixWorld(); };
window.dev = { gfx, scene, camera, atmo, roads, world, place, env, THREE };
place(+(Q.get('s') || 300));
if (Q.get('car')) { const { carView } = await import('./car-dev.js'); const s = +(Q.get('s') || 300), p = roads.trunk.at(s, {}); const car = await carView(window.dev, Q.get('car'), (Q.get('paint') || '0.62,0.018,0.012').split(',').map(Number)); car.group.position.set(p.x, p.y, p.z); car.group.rotation.y = -p.h; const v = (Q.get('view') || '180,6,1.6').split(',').map(Number), a = v[0] * Math.PI / 180; const tgt = new THREE.Vector3(p.x, p.y + 0.6, p.z); camera.fov = +(Q.get('fov') || 32); camera.updateProjectionMatrix(); camera.position.set(p.x + Math.sin(a - p.h) * v[1], p.y + v[2], p.z - Math.cos(a - p.h) * v[1]); camera.lookAt(tgt); camera.updateMatrixWorld(); car.lights.set(+(Q.get('tail') || 0), +(Q.get('brake') || 0), +(Q.get('head') || 0), 0); car.pose.w = +(Q.get('pop') || 0); }
let n = 0; gfx.renderer.setAnimationLoop(() => {
  ground.update(camera.position.z, gfx.tier.view); road.update(camera.position.z, gfx.tier.view); water.update(camera.position); flora.update(camera); grass.update(camera.position);
  atmo.follow(camera.position); gfx.updateSun(env.sunDir.value); gfx.render(); if (++n === 3) window.__booted = true;
});
