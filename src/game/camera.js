// Chase camera with a little weight: it swings out in a drift, leans into bends, widens with speed.
import * as THREE from 'three/webgpu';
import { clamp, damp, lerp, smooth, wrapAngle } from '../core/math.js';

export const VIEWS = [
  { name: 'Chase', back: 5.55, up: 1.92, look: 1.02, fov: 57 },
  { name: 'Far', back: 7.9, up: 2.75, look: 1.15, fov: 53 },
  { name: 'Bonnet', back: -0.35, up: 1.20, look: 1.05, fov: 64 },
];

export class ChaseCamera {
  constructor(camera) { this.c = camera; this.view = 0; this.shake = 0; this.still = false; this.t = 0; this.reset(); }
  reset() { this.yaw = null; this.fov = VIEWS[this.view].fov; this.lag = 0; this.y = null; this.roll = 0; this.kick = 0; this.vel = new THREE.Vector3(); this.prev = null; }
  bump(p) { if (!this.still) this.shake = Math.min(1, this.shake + p); }

  // car: { x, y, z, heading of travel, grade }, d: Drive
  update(dt, car, d, turbo) {
    const v = VIEWS[this.view], c = this.c, sp = clamp(d.v / 80), inCar = v.back < 0; this.t += dt;
    if (this.yaw === null) { this.yaw = car.h; this.y = car.y; }
    // The camera follows where the car is going, a touch late, and lets the tail hang out.
    this.yaw += wrapAngle(car.h - this.yaw) * (1 - Math.exp(-(inCar ? 22 : 7.5) * dt));
    const drift = d.crash ? 0 : d.beta * (inCar ? 0.5 : 0.34), yaw = this.yaw + drift;
    this.lag = damp(this.lag, clamp(d.ax * 0.028, -0.7, 0.55) + turbo * 0.55, 3.2, dt);
    // Height eases on the way up, so crests lift the car in the frame before the view follows.
    this.y = damp(this.y, car.y, d.grounded ? 15 : 7, dt); this.y = clamp(this.y, car.y - 1.3, car.y + 0.9);
    const back = v.back + (inCar ? 0 : this.lag + sp * 0.35), sh = Math.sin(yaw), ch = Math.cos(yaw), g = clamp(car.g, -0.16, 0.16);
    c.position.set(car.x - sh * back, this.y + v.up - (inCar ? 0 : g * back * 0.75), car.z + ch * back);
    const ahead = inCar ? 30 : 10; this.look = (this.look || new THREE.Vector3()).set(car.x + sh * ahead, this.y + v.look + g * ahead * (inCar ? 1 : 0.62), car.z - ch * ahead);
    c.lookAt(this.look);
    const roll = clamp(-d.lat * 0.0021, -0.05, 0.05) * (this.still ? 0.4 : 1); this.roll = damp(this.roll, roll, 4, dt); c.rotateZ(this.roll);
    if (!this.still) {
      this.shake = Math.max(0, this.shake - dt * 1.9); const hum = (d.off && d.v > 8 ? 0.030 : 0) + sp * sp * 0.0022 + turbo * 0.006 + (d.kerb ? 0.008 : 0), q = this.shake * this.shake * 0.16 + hum, t = this.t * 31;
      c.position.x += Math.sin(t * 1.13) * q; c.position.y += Math.sin(t * 1.71 + 1) * q; c.rotateZ(Math.sin(t * 0.9) * q * 0.16);
    }
    // Tall screens get a wider angle, so the road keeps its width.
    const tall = clamp((1.25 - c.aspect) / 0.8), base = v.fov + sp * sp * 9 + turbo * 9 + tall * 17; this.fov = damp(this.fov, base, 4.5, dt);
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
    if (this.prev && dt > 0) this.vel.copy(c.position).sub(this.prev).divideScalar(dt); this.prev = (this.prev || new THREE.Vector3()).copy(c.position);
    if (this.vel.lengthSq() > 160 * 160) this.vel.set(0, 0, 0);
  }

  // Slow orbit for menus and the finish.
  orbit(dt, x, y, z, { angle, dist = 7, up = 1.6, look = 0.6, fov = 40, side = 0, raise = 0 }) {
    // `raise` lifts the car in the frame on tall screens, clear of whatever covers the lower half.
    const c = this.c; this.t += dt; look -= raise * clamp((1.2 - c.aspect) / 0.6); c.position.set(x + Math.sin(angle) * dist, y + up, z - Math.cos(angle) * dist); this.look = (this.look || new THREE.Vector3()).set(x + Math.cos(angle) * side, y + look, z + Math.sin(angle) * side); c.lookAt(this.look);
    const f = fov + clamp((1.2 - c.aspect) / 0.75) * 26; if (Math.abs(c.fov - f) > 0.01) { c.fov = f; c.updateProjectionMatrix(); } c.updateMatrixWorld(); this.fov = f; this.prev = null; this.vel.set(0, 0, 0);
  }
}
void lerp; void smooth;
