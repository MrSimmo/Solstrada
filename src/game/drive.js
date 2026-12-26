// How a car drives, in road space: s along the road, d across it, psi the heading of travel
// relative to the road. No three here, so tools can simulate whole stages (tools/sim.mjs).
import { approach, clamp, damp, lerp, smooth } from '../core/math.js';
import { FORK, HALF, TUNNEL_IN } from '../track/path.js';

export const G = 17;                       // stronger than life: jumps stay short and crisp
export const KMH = 3.6;
const CAR_W = 0.98, CAR_L = 2.15;

export const SPECS = {
  vela: { name: 'Vela Spider', top: 80.5, accel: 13.2, grip: 19.2, slide: 1.0, turbo: 1.0, note: 'Balanced, and the roof is always down.' },
  kestrel: { name: 'Kestrel S2', top: 77.5, accel: 14.2, grip: 22, slide: 0.85, turbo: 0.92, note: 'Light. Turns before you ask.' },
  magna: { name: 'Magna 454', top: 84.5, accel: 13.6, grip: 17.4, slide: 1.2, turbo: 1.12, note: 'Fastest in a line, sideways everywhere else.' },
};

// Where on the map the car is: the trunk of a stage, or one of the branches after a fork.
export class Route {
  constructor(roads, barriers, colliders, first) { this.roads = roads; this.barriers = barriers; this.colliders = colliders; this.first = first; this.branch = null; }
  path(name = this.branch) { return name ? this.roads[name] : this.roads.trunk; }
}

export class Drive {
  constructor(spec) { this.spec = SPECS[spec]; this.P = {}; this.Q = {}; this.events = []; this.reset(0, 0); }

  reset(s, d, v = 0) {
    Object.assign(this, { s, d, v, psi: 0, beta: 0, yaw: 0, steer: 0, y: 0, vy: 0, air: 0, grounded: true, rpm: 0.2, gear: 1, shift: 0, turbo: this.turbo ?? 0.5, boosting: false, drift: 0, driftT: 0, driftHold: 0, off: false, scrape: 0, crash: null, spin: 0, safe: 0, ax: 0, lat: 0, dist: 0, slip: 0, heave: 0, heaveV: 0, braking: false, kerb: false, idle: true });
    this.driftScore = 0; this.stuck = 0; this.struck = 0; this.from = null;
  }

  emit(type, data) { this.events.push({ type, ...data }); }

  // input: x −1..1, gas 0..1, brake 0..1, turbo bool. env: route, wet 0..1, ground(x, z) → height
  step(dt, input, route, env = {}) {
    if (this.crash) { this.tumble(dt, route); return; }
    const spec = this.spec, path = route.path(), P = path.at(this.s, this.P), assist = env.assist ?? 0.38, wet = env.wet || 0;
    if (this.s < 1e-3) this.s = 0;
    this.safe = Math.max(0, this.safe - dt);
    const hw = P.hw, e = Math.abs(this.d) - hw;
    this.off = e > 0.9; this.kerb = !this.off && e > -0.25;

    // --- pedals ---
    const gas = this.spin > 0 ? 0 : input.gas, brake = input.brake; this.braking = brake > 0.1 && this.v > 1;
    this.boosting = !!input.turbo && this.turbo > 0 && this.grounded && this.v > 8 && !this.off;
    if (this.boosting) this.turbo = Math.max(0, this.turbo - dt * 0.27); else this.turbo = Math.min(1, this.turbo + dt * 0.010);
    const top = spec.top * (this.boosting ? 1 + 0.15 * spec.turbo : 1) * (1 + (this.draft || 0) * 0.045), x = this.v / top;
    let a = 0;
    if (this.grounded) {
      a += gas * spec.accel * Math.max(0, 1 - x ** 2.3) * (this.v < 9 ? 0.72 + this.v * 0.031 : 1) + (this.boosting ? 9.5 * spec.turbo * Math.max(0, 1.05 - x) : 0);
      if (this.v > top) a -= (this.v - top) * 1.1;
      a -= brake * (this.v > 0.4 ? (this.drift ? 9 : 31 - 7 * wet) : 0);
      a -= (1 - gas) * (this.v > 0.2 ? 2.2 + this.v * 0.045 : 0);
      a -= P.g * 6.5;                       // hills matter, gently
      if (this.off) a -= this.v > 27 ? 7 + (this.v - 27) * 0.62 : this.v * 0.05;
      if (this.drift) a -= 2.6 + Math.abs(this.beta) * 5.5 * (this.v / 70);
    } else a -= 0.4;
    this.ax = damp(this.ax, a, 9, dt);
    this.v = Math.max(0, this.v + a * dt);
    if (this.v < 0.3 && !gas) this.v = 0;

    // --- steering ---
    const want = this.spin > 0 ? 0 : input.x;
    this.steer = approach(this.steer, want, dt * (Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 9.5 : 5.6));
    const grip = spec.grip * (this.off ? 0.52 : 1) * (1 - 0.11 * wet) * (this.boosting ? 0.92 : 1);
    const fast = Math.max(this.v, 4), maxYaw = Math.min(1.15 * smooth(0, 9, this.v), grip / fast);

    // --- drifting: brake while turning to start, hold the turn to keep it ---
    if (!this.drift && brake > 0.3 && Math.abs(this.steer) > 0.32 && this.v > 27 && this.grounded && !this.off) { this.drift = Math.sign(this.steer); this.driftT = 0; this.driftHold = 0; this.emit('drift'); }
    if (this.drift) {
      this.driftT += dt; const same = this.steer * this.drift;
      this.driftHold = same < 0.12 ? this.driftHold + dt : 0;
      if (this.grounded) this.turbo = Math.min(1, this.turbo + dt * (0.10 + Math.abs(this.beta) * 0.20) * spec.slide);
      this.driftScore += dt * this.v * Math.abs(this.beta) * 9;
      if (this.driftHold > 0.22 || same < -0.6 || this.v < 20 || this.off) { if (this.driftT > 0.7) this.emit('driftEnd', { score: Math.round(this.driftScore / 10) * 10, time: this.driftT }); this.drift = 0; this.driftScore = 0; }
    }
    const lead = this.drift ? this.drift * (0.24 + 0.24 * clamp(this.steer * this.drift, 0, 1)) * spec.slide * smooth(18, 40, this.v) : this.steer * 0.055 * smooth(5, 30, this.v);
    this.beta = damp(this.beta, lead, this.drift ? 4.2 : 5.5, dt);
    const yaw = this.grounded ? this.steer * maxYaw * (this.drift ? 1.42 : 1) + (this.drift ? this.drift * maxYaw * 0.18 : 0) : 0;
    this.yaw = yaw; this.lat = yaw * this.v;

    // --- motion over the road ---
    const cosp = Math.cos(this.psi), ds = this.v * cosp / clamp(1 - P.k * this.d, 0.6, 1.6) * dt;
    this.psi += yaw * dt - P.k * ds * (1 - assist);
    // Left alone, the car settles along the lane.
    if (Math.abs(input.x) < 0.08 && this.grounded) this.psi *= Math.exp(-2.6 * dt);
    this.psi = clamp(this.psi, -0.85, 0.85);
    this.s += ds; this.dist += this.v * dt;
    this.d += this.v * Math.sin(this.psi) * dt - (this.grounded ? P.k * this.v * this.v * (this.drift ? 0.020 : 0.030) * dt : 0);
    if (this.v < 0.5) this.psi *= Math.exp(-3 * dt);

    // --- which road, after a fork ---
    if (!route.branch && route.roads.left && this.s >= path.len) {
      const side = this.d < 0 ? -1 : 1; route.branch = side < 0 ? 'left' : 'right';
      this.s -= path.len; this.d -= side * HALF; this.emit('fork', { side });
    }
    const now = route.path(), R = now.at(this.s, this.Q);

    // --- edges of the world ---
    const lim = R.hw, side = this.d < 0 ? -1 : 1, name = route.branch || 'trunk', bar = route.barriers && route.barriers[name], k = clamp(Math.round(this.s / 2), 0, now.n - 1);
    const tunnel = route.branch ? this.s > FORK.mouth - 1 : !route.first && this.s < TUNNEL_IN + 1;
    let wall = lim + 17; let hard = false;
    if (tunnel) { wall = 8.55 - CAR_W; hard = true; } else if (bar && (side < 0 ? bar.l : bar.r)[k]) { wall = lim + 1.05 - CAR_W; hard = true; }
    this.scrape = Math.max(0, this.scrape - dt * 5);
    if (Math.abs(this.d) > wall) {
      const into = this.v * Math.sin(this.psi) * side; this.d = side * wall;
      if (hard) {
        if (into > 0.5) { const f = clamp(into / 14); this.v *= 1 - 0.30 * f - 0.004; if (into > 4) this.emit('wall', { side, power: f }); this.psi = -side * Math.min(0.10, Math.abs(this.psi) * 0.30); }
        this.v -= this.v * 0.10 * dt; this.scrape = 1; if (this.drift * side > 0) this.drift = 0;
      } else { this.psi = -side * 0.08; this.v = Math.max(9, this.v - 30 * dt); }
    }
    if (route.colliders && !this.safe) this.hitThings(route.colliders[name], R);

    // --- height ---
    let floor = R.y - clamp(this.d, -R.hw - 3, R.hw + 3) * R.b, slope = R.g * this.v * cosp;
    if (env.ground && Math.abs(this.d) > R.hw + 1.2 && !tunnel) {
      const wx = R.x + Math.cos(R.h) * this.d, wz = R.z + Math.sin(R.h) * this.d, h = env.ground(wx, wz), t = smooth(R.hw + 1.2, R.hw + 4, Math.abs(this.d));
      const f2 = lerp(floor, h, t); slope = lerp(slope, clamp((f2 - (this.lastFloor ?? f2)) / dt, -20, 20), 0.5); floor = f2;
    }
    this.lastFloor = floor;
    if (this.y === 0 && this.vy === 0 && this.idle) { this.y = floor; this.idle = false; }
    this.vy -= G * dt; this.y += this.vy * dt;
    if (this.y <= floor + 1e-4) {
      const hit = slope - this.vy;
      if (!this.grounded) { if (this.air > 0.16) { this.emit('land', { power: clamp(hit / 9), air: this.air }); this.heaveV -= clamp(hit * 0.16, 0, 1.5); } this.air = 0; }
      this.grounded = true; this.y = floor; this.vy = slope;
    } else { this.air += dt; if (this.air > 0.05) this.grounded = false; }
    this.heaveV += (-this.heave * 170 - this.heaveV * 15) * dt; this.heave = clamp(this.heave + this.heaveV * dt, -0.10, 0.08);
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt / 0.95);
    this.slip = this.drift ? Math.abs(this.beta) : this.braking && this.v > 12 ? 0.3 : gas > 0.5 && this.v < 11 && this.v > 0.5 ? 0.5 : Math.abs(this.steer) > 0.85 && this.v > 45 ? 0.12 : 0;

    // Wedged between a rock and a hillside with the gas on: there is no reverse, so after a moment
    // the car is put back on the road, as after a crash. Judged by ground covered, because a car
    // pushing against something can still show speed.
    this.struck = Math.max(0, this.struck - dt);
    if (gas > 0.3 && (this.off || this.struck > 0)) { this.from = this.from || [this.s, this.d]; this.stuck += dt; if (Math.hypot(this.s - this.from[0], this.d - this.from[1]) > 2.5) { this.from = null; this.stuck = 0; } else if (this.stuck > 1.5) { this.putBack(R); return; } } else { this.from = null; this.stuck = 0; }

    // --- gearbox, for the sound and the needle ---
    const RATIO = [0, 0.17, 0.30, 0.45, 0.62, 0.81, 1.06], u = this.v / spec.top;
    this.shift = Math.max(0, this.shift - dt);
    if (!this.shift) { if (this.gear < 6 && u > RATIO[this.gear] * 0.985) { this.gear++; this.shift = 0.16; this.emit('shift', { up: true }); } else if (this.gear > 1 && u < RATIO[this.gear - 1] * 0.80) { this.gear--; this.shift = 0.10; this.emit('shift', { up: false }); } }
    const target = clamp(u / RATIO[this.gear], 0.16, 1.12); this.rpm = damp(this.rpm, this.shift && this.v > 5 ? target * 0.86 : this.grounded ? target : Math.min(1.1, target + 0.2 * gas), 16, dt);
  }

  hitThings(c, R) {
    if (!c || Math.abs(this.d) < R.hw - 0.5) return;
    let lo = 0, hi = c.length / 4; while (lo < hi) { const m = (lo + hi) >> 1; if (c[m * 4] < this.s - 6) lo = m + 1; else hi = m; }
    for (let i = lo; i * 4 < c.length && c[i * 4] < this.s + 6; i++) {
      const r = c[i * 4 + 2], ds = c[i * 4] - this.s, dd = c[i * 4 + 1] - this.d;
      if (Math.abs(ds) > CAR_L + r * 0.8 || Math.abs(dd) > CAR_W * 0.86 + r * 0.8) continue;
      if (r < 0.36 && c[i * 4 + 3] < 1.5) { if (this.lastPost !== i) { this.lastPost = i; this.v *= 0.94; this.emit('post'); } continue; }
      if (this.v > 21) { this.startTumble(Math.sign(dd) || 1); return; }
      this.v = 0; this.struck = 1; this.s -= 0.4; this.d -= Math.sign(dd) * 0.5; this.psi = -Math.sign(dd) * 0.2; this.emit('wall', { side: Math.sign(dd), power: 0.3 }); return;
    }
  }

  // Hit something solid at speed: the car goes over, then is put back on the road.
  startTumble(side) {
    this.crash = { t: 0, v: this.v * 0.62, side: -side * (3 + this.v * 0.05), up: 5.5 + this.v * 0.055, roll: 0, pitch: 0, yaw: 0, wr: -side * (5 + this.v * 0.05), wp: 3.4 + this.v * 0.03, wy: side * 1.6, h: 0.0, bounce: 0 };
    this.emit('crash', { speed: this.v }); this.drift = 0; this.boosting = false; this.turbo *= 0.6;
  }
  tumble(dt, route) {
    const c = this.crash, path = route.path(); c.t += dt;
    c.up -= G * dt; c.h += c.up * dt; this.s = Math.min(this.s + c.v * dt, path.len + (route.branch ? 100 : 0)); this.d += c.side * dt; this.dist += c.v * dt;
    const P = path.at(this.s, this.P); this.d = clamp(this.d, -P.hw - 9, P.hw + 9);
    if (c.h < 0) { c.h = 0; if (Math.abs(c.up) > 2.2) { c.bounce++; this.emit('bump', { power: clamp(-c.up / 12) }); } c.up = Math.max(0, -c.up * 0.42); c.v *= 0.70; c.side *= 0.55; for (const k of ['wr', 'wp', 'wy']) c[k] *= 0.62; }
    c.roll += c.wr * dt; c.pitch += c.wp * dt; c.yaw += c.wy * dt;
    this.v = c.v; this.y = P.y - clamp(this.d, -P.hw, P.hw) * P.b + c.h; this.rpm = damp(this.rpm, 0.15, 2, dt);
    if (c.t > 2.5) this.putBack(P);
  }
  putBack(P) { const t = this.turbo, far = this.dist; this.reset(this.s, clamp(this.d * 0.3, -P.hw * 0.5, P.hw * 0.5), 17); this.turbo = t; this.dist = far; this.safe = 2.4; this.emit('back'); }

  bump(other, dv, ds, dd) {
    // Side by side: slide apart. Nose to tail: trade speed.
    if (Math.abs(ds) < other.len - 0.7 && Math.abs(dd) > 1.15) { const s = Math.sign(dd) || 1; this.d -= s * (1.95 - Math.abs(dd)) * 0.6; this.psi -= s * 0.05; other.push = s * 3.0; this.v *= 0.992; this.emit('rub', { side: s }); return; }
    if (ds > 0) { const hard = clamp(dv / 45); other.kick = Math.min(18, dv * 0.55); other.push = (Math.sign(dd) || 1) * (1 + hard * 3); this.v = Math.max(8, other.v - 3 + dv * 0.12); this.s -= 0.3; this.d -= Math.sign(dd || 1) * 0.15; if (hard > 0.62) { this.spin = 1; this.v *= 0.8; } this.drift = 0; this.emit('ram', { power: hard }); } else { this.v = Math.min(this.v + 3, this.spec.top); other.v *= 0.85; this.emit('rub', { side: 0 }); }
  }
}

// A driver good enough to finish every stage: used for the title screen, the race pack's pace,
// time limits and tests.
export class Pilot {
  constructor(skill = 1) { this.skill = skill; this.out = { x: 0, gas: 1, brake: 0, turbo: false }; this.P = {}; this.side = 0; this.lane = 0; }
  // `others`: cars ahead as {s, d, v} on the same road.
  think(car, route, others = [], fork = 1) {
    const o = this.out, path = route.path(), grip = car.spec.grip * 0.86 * this.skill, a = 0.62;
    // Slow for the tightest bend within braking distance.
    let limit = 200, bend = 0; const far = 24 + car.v * car.v / 46;
    for (let q = 6; q < far; q += 9) { const k = path.at(car.s + q, this.P).k; if (q < 70) bend += k; const vk = Math.sqrt(grip / Math.max(1e-5, Math.abs(k) * a)); limit = Math.min(limit, Math.sqrt(vk * vk + 2 * 24 * Math.max(0, q - 12))); }
    const here = path.at(car.s, this.P), hw = here.hw; let target = clamp(bend * 90, -1, 1) * hw * 0.38;
    if (!route.branch && route.roads.left && car.s > path.len - 330) target = fork * hw * 0.5;
    // Go round whoever is in the way, on the emptier side.
    let block = null; for (const t of others) { const ds = t.s - car.s; if (ds > -4 && ds < 16 + (car.v - t.v) * 2.4 && Math.abs(t.d - target) < 2.9 && (!block || t.s < block.s)) block = t; }
    if (block) { const room = (d) => { let m = hw - 1.1 - Math.abs(d); for (const t of others) if (Math.abs(t.s - block.s) < 16) m = Math.min(m, Math.abs(t.d - d) - 2.0); return m; }; let best = target, bs = -1e9; for (let d = -hw + 1.3; d <= hw - 1.3; d += 0.7) { const sc = Math.min(room(d), 1.6) * 5 - Math.abs(d - car.d) * 0.35; if (sc > bs) { bs = sc; best = d; } } target = best; if (room(best) < 0.2 && block.s - car.s < 30) limit = Math.min(limit, block.v + 4); }
    this.lane += (target - this.lane) * 0.10;
    const ff = here.k * car.v * 0.62 / Math.max(0.02, Math.min(1.15, car.spec.grip / Math.max(car.v, 4)));
    o.x = clamp((this.lane - car.d) * 0.16 - car.psi * 4.2 + ff + here.k * car.v * 0.03 * 3, -1, 1);
    const over = car.v - limit; o.gas = over > 0.5 ? 0 : 1; o.brake = over > 3 ? clamp(over / 8) : 0;
    o.turbo = car.turbo > 0.35 && limit > 95 && !block && Math.abs(bend) < 0.012 ? true : car.boosting && car.turbo > 0.04 && limit > 90;
    // Unstick from the verge.
    if (car.off) { o.gas = 1; o.x = clamp(-car.d * 0.12 - car.psi * 2.5, -1, 1); }
    return o;
  }
}
