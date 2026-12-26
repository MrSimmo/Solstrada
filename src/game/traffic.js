// Everyone else on the road: ordinary traffic, and the rival pack in a race.
import * as THREE from 'three/webgpu';
import { Car } from '../cars/model.js';
import { clamp, damp, lerp, smooth } from '../core/math.js';
import { FORK, HALF, LANE, SWAP } from '../track/path.js';
import { SPECS } from './drive.js';
import { PAINTS } from './rules.js';

const COLOURS = [[0.70, 0.71, 0.70], [0.30, 0.32, 0.34], [0.02, 0.022, 0.026], [0.40, 0.035, 0.028], [0.035, 0.13, 0.30], [0.05, 0.22, 0.19], [0.62, 0.52, 0.34], [0.72, 0.30, 0.035], [0.16, 0.26, 0.38], [0.64, 0.60, 0.50]];
const TYPES = [['hatch', 0.30, 2.0], ['saloon', 0.27, 2.3], ['van', 0.15, 2.25], ['pickup', 0.12, 2.5], ['truck', 0.09, 4.7], ['coach', 0.07, 5.0]];
const E = new THREE.Euler(0, 0, 0, 'YXZ'), P = {};

// Puts a car on the road. `lift` is height above the surface.
export function seat(car, path, s, d, { yaw = 0, lift = 0, dt = 0, v = 0, steer = 0, roll = 0, pitch = 0 } = {}) {
  path.at(s, P); const g = car.group, dd = clamp(d, -P.hw - 3, P.hw + 3);
  g.position.set(P.x + Math.cos(P.h) * d, P.y - dd * P.b + lift, P.z + Math.sin(P.h) * d);
  E.set(Math.atan(P.g), -(P.h + yaw), -Math.atan(P.b)); g.quaternion.setFromEuler(E);
  car.move.x -= v / car.info.rR * dt; if (car.move.x < -6283) car.move.x += 6283; car.move.y = -steer; car.move.z = smooth(12, 22, v);
  car.pose.x = damp(car.pose.x, roll, 8, dt); car.pose.y = damp(car.pose.y, pitch, 8, dt);
  return P;
}

export class Traffic {
  constructor(lib, scene) { this.lib = lib; this.scene = scene; this.pool = new Map(); this.cars = []; this.rivals = []; this.density = 1; this.near = []; }

  take(type) { const p = this.pool.get(type) || []; this.pool.set(type, p); const c = p.pop() || new Car(this.lib, type); c.group.visible = true; this.scene.add(c.group); return c; }
  give(t) { this.scene.remove(t.car.group); this.pool.get(t.type).push(t.car); }
  clear() { for (const t of this.cars) this.give(t); for (const t of this.rivals) this.give(t); this.cars.length = this.rivals.length = 0; }

  // Position along the whole route: branch metres follow on from the trunk's end.
  begin(world, route, density, until = Infinity) { this.world = world; this.route = route; this.trunk = world.roads.trunk; this.density = density; this.until = until; }

  spawn(at, avoid) {
    let r = Math.random(), k = 0; while (r > TYPES[k][1] && k < TYPES.length - 1) r -= TYPES[k++][1];
    const [type, , len] = TYPES[k], onTrunk = at < this.trunk.len, side = onTrunk ? 0 : this.route.branch ? (this.route.branch === 'left' ? -1 : 1) : Math.random() < 0.5 ? -1 : 1, hw = onTrunk ? this.trunk.at(at, P).hw : HALF, n = Math.round(hw * 2 / LANE - 0.3), lane = (Math.random() * n) | 0, d = (lane - (n - 1) / 2) * LANE;
    for (const t of this.all()) if (Math.abs(t.at - at) < 26 && Math.abs(t.d - d) < 3) return null;
    void avoid; const car = this.take(type), slow = type === 'truck' || type === 'coach'; car.setPaint(COLOURS[(Math.random() * COLOURS.length) | 0]);
    const t = { car, type, len, at, side, d, lane: d, v: 0, want: (slow ? 23 : 27) + Math.random() * 7, kick: 0, push: 0, yaw: 0, spin: 0, wait: 4 + Math.random() * 14, blink: 0, seen: false, close: 9 }; t.v = t.want; this.cars.push(t); return t;
  }

  grid(count, skill, start) {
    const names = Object.keys(SPECS);
    for (let i = 0; i < count; i++) { const type = names[(i * 2 + (i >> 2)) % 3], car = this.take(type); car.setPaint(PAINTS[(i * 3 + 1) % PAINTS.length].c); const f = i / (count - 1); this.rivals.push({ car, type, len: 2.2, at: start - 6 - i * 7.5, side: 0, d: i & 1 ? 2.6 : -2.6, lane: 0, v: 0, want: 0, spec: SPECS[type], skill: skill * lerp(1.0, 0.915, f) * (0.99 + Math.random() * 0.02), kick: 0, push: 0, yaw: 0, spin: 0, wait: 0, blink: 0, seen: true, close: 9, rival: true, index: i, wob: Math.random() * 9, beta: 0 }); }
  }

  *all() { yield* this.cars; yield* this.rivals; }
  pathOf(t) { return t.side === 0 ? this.trunk : t.side < 0 ? this.world.roads.left : this.world.roads.right; }
  local(t) { return t.side === 0 ? t.at : t.at - this.trunk.len; }

  // `me`: the player's Drive. `go` false holds the pack on the grid.
  update(dt, me, { go = true, player = true } = {}) {
    const trunk = this.trunk, here = (this.route.branch ? trunk.len : 0) + me.s, mySide = this.route.branch === 'left' ? -1 : this.route.branch ? 1 : 0; this.here = here;
    // Keep the stretch ahead stocked.
    const target = Math.round(8.5 * this.density); if (go && this.cars.length < target && Math.random() < dt * 6) { const at = here + (this.fill ? 90 + Math.random() * 520 : 380 + Math.random() * 230); if (at < this.until && (!trunk || !this.world.roads.left || at < trunk.len + FORK.mouth + 200)) this.spawn(at); if (this.cars.length >= target * 0.8) this.fill = false; }
    const list = this.near; list.length = 0;
    for (const t of this.all()) {
      if (t.side === 0 && this.world.roads.left && t.at >= trunk.len) { t.side = t.d < 0 ? -1 : 1; t.d -= t.side * HALF; t.lane = clamp(t.lane - t.side * HALF, -HALF + 2.2, HALF - 2.2); }
      const path = this.pathOf(t), s = this.local(t), q = path.at(s, P), hw = q.hw, k = q.k;
      let want = t.want;
      if (t.rival) {
        // The pack slows for bends like anyone else, and stays within reach of the player.
        const gap = t.at - here; let lim = 200; for (const a of [14, 45, 85]) lim = Math.min(lim, Math.sqrt(t.spec.grip * 1.08 / Math.max(1e-5, Math.abs(path.at(s + a, P).k) * 0.62)) + a * 0.22);
        want = go ? Math.min(lim, t.spec.top * t.skill * (1 - (gap > 0 ? clamp(gap / 340) * 0.25 : clamp(gap / 420, -1, 0) * 0.07))) : 0;
        t.wob += dt; t.lane = clamp(k * 640, -1, 1) * hw * 0.42 + Math.sin(t.wob * 0.21 + t.index * 2) * hw * 0.42; t.lane = clamp(t.lane, -hw + 1.6, hw - 1.6);
      } else if (t.wait < 0 && s < path.len - 380) { const n = Math.round(hw * 2 / LANE - 0.3), to = (((Math.random() * n) | 0) - (n - 1) / 2) * LANE; if (Math.abs(to - t.d) < LANE * 1.5) { t.blink = 2.4; t.lane = to; } t.wait = 9 + Math.random() * 18; } else t.wait -= dt;
      // Do not run into the back of anyone; rivals go round.
      for (const o of this.all()) { if (o === t || o.side !== t.side) continue; const gap = o.at - t.at - o.len - t.len; if (gap > -2 && gap < 9 + (t.v - o.v) * 1.6 && Math.abs(o.d - t.d) < 2.3) { if (t.rival) { t.lane = clamp(o.d + (o.d > 0 ? -1 : 1) * 3.1, -hw + 1.5, hw - 1.5); if (gap < 3) want = Math.min(want, o.v + 1); } else want = Math.min(want, o.v - 0.5); } }
      if (player && mySide === t.side) { const gap = here - t.at - 4.5; if (gap > -1 && gap < 12 && Math.abs(me.d - t.d) < 2.2) { want = Math.min(want, me.v - 0.5); if (t.rival) t.lane = clamp(me.d + (me.d > 0 ? -1 : 1) * 3.2, -hw + 1.5, hw - 1.5); } }
      t.kick *= Math.exp(-1.3 * dt); const rate = t.rival ? (want > t.v ? t.spec.accel * Math.max(0.05, 1 - (t.v / (t.spec.top * 1.12)) ** 2) : 26) : want > t.v ? 3.2 : 9;
      t.v = Math.max(0, t.v + clamp(want + t.kick - t.v, -rate * dt * (t.kick > 1 ? 9 : 1), rate * dt * (t.kick > 1 ? 9 : 1)));
      const dv = clamp((t.lane - t.d) * (t.rival ? 1.5 : 0.8), -1, 1) * (t.rival ? 6.4 : 1.9) * clamp(t.v / 12) + t.push; t.push *= Math.exp(-2.4 * dt); t.d = clamp(t.d + dv * dt, -hw + 0.9, hw - 0.9); t.at += t.v * dt;
      if (t.kick > 7) t.spin = 1; if (t.spin > 0) t.spin = Math.max(0, t.spin - dt / 1.2); t.blink = Math.max(0, t.blink - dt);
      const turn = Math.atan2(dv, Math.max(6, t.v)), lean = t.rival ? clamp(k * t.v * 1.1, -0.30, 0.30) * smooth(0.0035, 0.006, Math.abs(k)) : 0; t.beta = damp(t.beta || 0, lean, 4, dt); t.yaw = damp(t.yaw, turn, 6, dt);
      const dist = Math.abs(t.at - here), c = t.car; c.detail(dist < (c.lib.tier.order > 1 ? 55 : 30));
      seat(c, path, this.local(t), t.d, { yaw: t.yaw + t.beta + (t.spin > 0 ? Math.sin(t.spin * 9) * t.spin * 0.5 : 0), dt, v: t.v, steer: k * 14, roll: clamp(k * t.v * t.v * 0.0016, -0.05, 0.05), pitch: clamp((t.v - want) * 0.002, -0.02, 0.02) });
      c.lights.set(this.lit ? 1 : 0, want < t.v - 1.2 ? 1 : 0, this.lit ? 0.6 : 0, t.blink > 0 && (t.blink * 2.6) % 1 < 0.5 ? 1 : 0); c.pose.w = this.lit ? 1 : 0;
      c.body.castShadow = dist < 160;
      if (mySide === t.side && Math.abs(t.at - here) < 420) list.push({ s: t.at - (t.side ? trunk.len : 0), d: t.d, v: t.v, t });
    }
    for (let i = this.cars.length - 1; i >= 0; i--) { const t = this.cars[i]; if (t.at < here - 70 || (mySide && t.side && t.side !== mySide) || (t.side && this.local(t) > SWAP.back + 160)) { this.give(t); this.cars.splice(i, 1); } }
  }

  // Everything shifts back by the same distance when the next stage takes over.
  carry(world, route) {
    const from = this.trunk.len + SWAP.back, keep = []; for (const t of this.cars) { if (t.side && t.at > from) { t.at -= from; t.side = 0; keep.push(t); } else this.give(t); }
    this.cars = keep; this.world = world; this.route = route; this.trunk = world.roads.trunk;
  }
}
