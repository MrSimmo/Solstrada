// Compiles every shader behind the loading screen. Without this the first rival, tower or tree
// species of a session would freeze the picture for a quarter of a second while driving.
import * as THREE from 'three/webgpu';
import { MODELS } from '../world/models.js';
import { Car } from '../cars/model.js';
import { release } from './release.js';

export async function warmUp({ gfx, world, lib, game }, progress) {
  const { scene, camera } = world, group = new THREE.Group(), frame = () => new Promise((r) => requestAnimationFrame(r));
  game.title(); game.frame(1 / 60);
  // One of each: cars, plants, props and towers, laid out in front of the camera.
  const P = camera.position, dir = camera.getWorldDirection(new THREE.Vector3()), cars = ['vela', 'kestrel', 'magna', 'hatch', 'saloon', 'van', 'pickup', 'truck', 'coach'].map((n) => new Car(lib, n, { player: n === 'vela' }));
  cars.forEach((c, i) => { c.group.position.copy(P).addScaledVector(dir, 20 + i * 3); group.add(c.group); });
  const kit = {}; for (const sp of [...Object.keys(MODELS), 'block']) { const d = new Float32Array(8); d.set([P.x + dir.x * 40, P.y + dir.y * 40 - 2, P.z + dir.z * 40, 1, 0, 0.5, sp === 'block' ? 4 : 0, sp === 'block' ? 4 : 0]); kit[sp] = d; }
  const Flora = world.flora.constructor, fl = new Flora(world.tier, world.flora); let n = 0; for (const _ of fl.build({ scatter: kit })) if (++n % 5 === 0) { progress(n / 60 * 0.4); await frame(); }
  for (const s of fl.sets) for (const m of s.meshes) { m.a.array.set(s.data.subarray(0, 4)); m.b.array.set(s.data.subarray(4, 8)); m.a.needsUpdate = m.b.needsUpdate = true; m.mesh.geometry.instanceCount = 1; m.mesh.visible = true; }
  group.add(fl.group); scene.add(group); game.parts.add(P.x, P.y, P.z, { life: 1 }); game.parts.update(0.001); const water = world.water.mesh.visible, wx = game.weather.mesh.visible; world.water.mesh.visible = game.weather.mesh.visible = true;
  progress(0.45); await frame(); gfx.render(); progress(0.8); await frame();
  // Night sky is a second sky shader.
  const bg = scene.backgroundNode; scene.backgroundNode = world.atmo.night; gfx.render(); await frame(); scene.backgroundNode = bg; gfx.render(); progress(1); await frame();
  scene.remove(group); fl.clear(); for (const c of cars) for (const m of [...c.group.children]) release(m, false); world.water.mesh.visible = water; game.weather.mesh.visible = wx; game.parts.clear();
}
