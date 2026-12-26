// The game: modes, checkpoints, forks, scoring, and what the player's car leaves behind it.
import * as THREE from 'three/webgpu';
import { fx } from '../core/gfx.js';
import { env } from '../world/sky.js';
import { Car } from '../cars/model.js';
import { ChaseCamera } from './camera.js';
import { Drive, Pilot, Route } from './drive.js';
import { seat, Traffic } from './traffic.js';
import { budget, grade, LEVELS, PAINTS, POINTS } from './rules.js';
import { Particles, Skids, Weather } from '../fx/particles.js';
import { nextStage, START, STAGES } from '../track/stages.js';
import { FORK, HALF, SWAP } from '../track/path.js';
import { clamp, damp, lerp, rng, smooth } from '../core/math.js';

const STEP = 1 / 120, UPV = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ');
export const RIVALS = 11;

// Shots for the title screen: angle from the nose, distance, height, look height, field of view.
const SHOTS = [[196, 7.2, 1.7, 0.7, 40], [148, 6.4, 1.1, 0.65, 38], [26, 7.4, 1.25, 0.7, 36], [215, 10.5, 3.2, 0.4, 38], [100, 7.0, 0.9, 0.6, 40]];

export class Game {
  constructor({ gfx, world, lib, input, audio, store }) {
    Object.assign(this, { gfx, world, lib, input, audio, store });
    const s = world.scene, t = gfx.tier;
    this.traffic = new Traffic(lib, s); this.parts = new Particles(s, t); this.skids = new Skids(s, t); this.weather = new Weather(s, t); this.cam = new ChaseCamera(world.camera);
    this.state = 'menu'; this.mode = 'title'; this.paused = false; this.t = 0; this.ui = null; this.speedScale = 1; this.flashT = 6; this.P = {}; this.adapt = 1; this.token = 0; this.shot = 0; this.shotT = 0; this.level = 'standard';
    this.setCar(store.data.car, store.data.paint);
  }

  setCar(name, paint) {
    if (!this.car || this.car.name !== name) { if (this.car) this.world.scene.remove(this.car.group); this.car = new Car(this.lib, name, { player: true }); this.world.scene.add(this.car.group); const old = this.me; this.me = new Drive(name); if (old) this.me.reset(old.s, old.d, old.v); }
    this.car.setPaint(PAINTS[paint % PAINTS.length].c);
  }

  get look() { return this.world.look; }
  say(type, data = {}) { this.ui?.on(type, data); this.audio?.on(type, data); }

  // --- starting and stopping -------------------------------------------------------------------
  // Loads a stage and puts it on screen. Returns false if something newer was asked for meanwhile.
  async load(id, opts = {}) {
    const token = ++this.token, w = this.world, cur = w.current; this.next = null;
    if (!(cur && cur.id === id && !!cur.opts.race === !!opts.race && !!cur.opts.endless === !!opts.endless)) { const d = await w.prepare(id, { rush: true, ...opts }); if (token !== this.token) { w.drop(d); return false; } w.show(d); }
    this.enter(w.current); return token === this.token;
  }
  enter(w) {
    this.stage = w.stage; this.route = w.route(); this.marks = w.marks; this.weather.set(this.look, w.stage.land); this.traffic.lit = this.look.lamps > 0.25 || this.look.power < 2; this.passed = false; this.warned = false; this.audio?.place(w.stage.land, this.look);
    this.parts.clear(); this.skids.clear(); fx.blur.value = 0; this.blurT = 3;
  }

  clearFade() { this.fading = 0; this.unfade = 0; fx.fade.value = 0; }
  title() {
    this.mode = 'title'; this.state = 'menu'; this.paused = false; this.over = null; this.traffic.clear(); this.pilot = new Pilot(0.94); this.me.reset(300, 1.5, 58); this.traffic.begin(this.world.current, this.route, 0.55); this.traffic.fill = true; this.cam.reset(); this.shotT = 0; this.input.active = false; this.stop = null;
  }
  garage() { this.clearFade(); this.mode = 'garage'; this.state = 'menu'; this.paused = false; this.traffic.clear(); this.me.reset(640, 0.6, 0); this.angle = 0.6; this.input.active = false; this.cam.reset(); this.stop = null; }

  // mode: 'tour' | 'race' | 'open'
  async start(mode, { stage = START, level = this.store.data.level } = {}) {
    this.level = level; const opts = mode === 'open' ? { endless: true } : mode === 'race' ? { race: true } : {}; this.lastStart = [mode, { stage, level }];
    if (!(await this.load(stage, opts))) return false; this.clearFade();
    const m = this.marks, first = this.stage.first, race = mode === 'race'; this.mode = mode; this.paused = false; this.over = null; this.stop = null; this.traffic.clear(); this.cam.reset();
    this.score = { points: 0, combo: 1, comboT: 0, near: 0, pass: 0, drift: 0, air: 0, crashes: 0, top: 0, dist: 0, laps: [] }; this.time = 0; this.stages = 0; this.trail = [stage]; this.route.branch = null; this.rank = race ? RIVALS + 1 : 0;
    const line = m.start ?? 240; this.me.turbo = 0.5; this.me.reset(mode === 'open' ? (first ? 226 : 24) : race ? line - 6 - RIVALS * 7.5 : line - 9, race ? (RIVALS & 1 ? 2.6 : -2.6) : 0, mode === 'open' ? 48 : 0);
    this.traffic.begin(this.world.current, this.route, (race ? 0.4 : 1) * (this.stage.traffic || 1) * LEVELS[level].traffic, race ? m.goal - 260 : this.world.current.roads.finish ? this.world.current.roads.finish - 200 : Infinity); this.traffic.fill = !race;
    if (race) this.traffic.grid(RIVALS, LEVELS[level].rivals, line);
    this.clock = mode === 'tour' ? budget(stage, level)[0] : Infinity; this.clockAdd = 0; this.input.active = true; this.input.release();
    if (mode === 'open') { this.state = 'drive'; this.say('go', { quiet: true }); this.say('stage', { stage: this.stage }); } else { this.state = 'count'; this.count = 3.9; this.beep = 4; }
    this.say('start', { mode, stage: this.stage }); return true;
  }
  restart() { return this.start(...this.lastStart); }
  async quit() { this.clearFade(); this.token++; this.state = 'menu'; this.over = null; this.input.active = false; await this.load(START); this.title(); }

  // --- each frame -----------------------------------------------------------------------------------
  frame(dt) {
    dt = Math.min(dt, 0.1);
    if (this.paused) dt = 0;
    // Whole steps that exactly fill the frame. A fixed step with a remainder would move the car
    // twice in one frame and not at all in another on 90, 144 or 240 Hz screens.
    const me = this.me, n = dt > 0 ? Math.max(1, Math.round(dt * this.speedScale / STEP)) : 0, h = n ? dt * this.speedScale / n : 0; this.t += dt;
    const playing = this.state === 'drive' || this.state === 'count', input = playing && !this.auto ? this.input.read() : null;
    const go = this.state !== 'count' && this.mode !== 'garage';
    for (let q = 0; q < n; q++) {
      let c = input;
      if (!c) c = this.mode === 'garage' ? { x: 0, gas: 0, brake: 1, turbo: false } : this.pilot ? this.pilot.think(me, this.route, this.traffic.near, this.fork || 1) : { x: 0, gas: 0, brake: 0, turbo: false };
      if (this.state === 'count') { this.revs = damp(this.revs || 0, c.gas ? 0.75 + 0.1 * Math.sin(this.t * 19) : 0.18, 6, h); me.rpm = this.revs; c = { x: 0, gas: 0, brake: 1, turbo: false }; }
      if (this.over) c = this.ending(c);
      me.step(h, c, this.route, { wet: env.wet.value, ground: (x, z) => this.world.height(x, z), assist: this.assist() });
      if (go || this.mode === 'race') this.contacts(h);
    }
    if (dt > 0) this.traffic.update(dt * this.speedScale, me, { go, player: !!me });
    this.events();
    if (dt > 0) this.progress(dt);
    this.draw(dt, input);
  }
  assist() { const a = this.store.data.assist; return this.input.device === 'touch' ? Math.max(LEVELS[this.level].assist, 0.46) + a * 0.12 : LEVELS[this.level].assist + a * 0.16; }

  contacts(dt) {
    const me = this.me; me.draft = 0; this.hitT = Math.max(0, (this.hitT || 0) - dt); if (me.crash) return;
    for (const o of this.traffic.near) {
      const t = o.t, s = t.at - (t.side ? this.traffic.trunk.len : 0), ds = s - me.s, dd = t.d - me.d, reach = t.len + 2.12, dv = me.v - t.v;
      if (Math.abs(ds) < reach && Math.abs(dd) < 1.94 && !me.safe && !this.hitT && me.y < (this.P.y ?? 0) + 60) { me.bump(t, dv, ds, dd); this.hitT = 0.32; t.close = 9; t.hit = true; continue; }
      if (ds > 5 && ds < 30 && Math.abs(dd) < 1.5 && me.v > 45) me.draft = Math.max(me.draft, 1 - (ds - 5) / 30);
      if (Math.abs(ds) < reach + 1.5) t.close = Math.min(t.close, Math.abs(dd));
      if (ds > 6) { t.ahead = true; t.close = 9; t.hit = false; }
      if (t.ahead && ds < -3.5) { t.ahead = false; if (this.state === 'drive' && !this.auto && !this.over && dv > 5) { this.score.pass++; if (!t.hit && t.close < 2.75 && dv > 13) { this.score.near++; this.award('Near miss', POINTS.near, 0.09); } else this.points(POINTS.pass); this.say('pass', { dv, side: Math.sign(dd) }); } }
    }
    if (me.draft > 0.2) { me.turbo = Math.min(1, me.turbo + dt * 0.11); this.points(POINTS.draft * dt); }
  }
  points(p) { if (this.score) this.score.points += p * this.score.combo; }
  award(name, p, turbo = 0) { const s = this.score; if (s.comboT > 0) s.combo = Math.min(5, s.combo + 0.5); s.comboT = 3.4; const got = Math.round(p * s.combo / 10) * 10; s.points += got; this.me.turbo = Math.min(1, this.me.turbo + turbo); this.say('award', { name, got, combo: s.combo }); }

  events() {
    const me = this.me, live = this.state === 'drive' && !this.auto && !this.over;
    for (const e of me.events) {
      if (e.type === 'land') { this.cam.bump(e.power * 0.75 + 0.15); this.dustLand(e.power); if (live && e.air > 0.55) { this.score.air++; this.award('Big air', Math.round(POINTS.air * e.air), 0.08); } }
      if (e.type === 'driftEnd' && live && e.score > 150) { this.score.drift += e.score; this.award(e.score > 1600 ? 'Huge drift' : 'Drift', e.score * POINTS.drift); }
      if (e.type === 'wall') { this.cam.bump(0.25 + e.power * 0.6); fx.shock.value = Math.max(fx.shock.value, e.power * 0.7); this.sparks(e.side, 10 + e.power * 26); this.breakCombo(); }
      if (e.type === 'ram') { this.cam.bump(0.45 + e.power * 0.5); fx.shock.value = 0.4 + e.power * 0.6; this.sparks(0, 26); this.breakCombo(); }
      if (e.type === 'rub') this.sparks(e.side, 8);
      if (e.type === 'crash') { this.cam.bump(1); fx.shock.value = 1; if (this.score) this.score.crashes++; this.breakCombo(); this.sparks(0, 40); this.dustLand(1); }
      if (e.type === 'bump') { this.cam.bump(e.power * 0.6); this.dustLand(e.power); this.sparks(0, 14); }
      if (e.type === 'shift' && e.up && me.rpm > 0.8 && Math.random() < 0.5) this.flame = 0.13;
      if (e.type === 'fork') this.onFork(e.side);
      if (e.type === 'back') this.cam.reset();
      this.say(e.type, e);
    }
    me.events.length = 0;
  }
  breakCombo() { if (this.score) { this.score.combo = 1; this.score.comboT = 0; } }

  progress(dt) {
    const me = this.me, w = this.world, sc = this.score;
    if (this.state === 'count') { this.count -= dt; const n = Math.ceil(this.count); if (n !== this.beep && n <= 3) { this.beep = n; this.say(n > 0 ? 'count' : 'go', { n }); if (n <= 0) { this.state = 'drive'; me.v = this.revs > 0.6 && this.revs < 0.95 ? 6 : 0.5; } } if (this.count <= 0.0) this.state = 'drive'; return; }
    if (this.mode === 'title') { if (me.s > w.current.roads.split - 420 && !this.fading) { this.fading = 1; } if (this.fading) { this.fading += dt; fx.fade.value = Math.min(1, this.fading - 1) ** 1; if (this.fading > 2.05) { this.fading = 0; this.title(); this.unfade = 1; } } }
    if (this.unfade) { this.unfade = Math.max(0, this.unfade - dt * 1.4); fx.fade.value = this.unfade; }
    if (this.state !== 'drive') return;
    this.time += dt; if (sc) { sc.dist = me.dist; sc.top = Math.max(sc.top, me.v); if (!this.over) this.points(me.v * dt * POINTS.metre); sc.comboT = Math.max(0, sc.comboT - dt); if (!sc.comboT) sc.combo = 1; }
    if (me.route) return;
    const m = this.marks, onTrunk = !this.route.branch;
    if (this.mode === 'race') { let r = 1; const here = this.traffic.here; for (const t of this.traffic.rivals) if (t.at > here) r++; if (r !== this.rank && !this.over) { const up = r < this.rank; this.rank = r; this.say('rank', { rank: r, up }); } if (onTrunk && me.s >= m.goal && !this.over) this.finish(true); }
    if (this.mode === 'tour' && !this.over) {
      const was = this.clock; this.clock -= dt;
      if (onTrunk && !this.passed && me.s >= m.check) { this.passed = true; const add = budget(this.stage.id, this.level)[1]; this.clock = Math.max(this.clock, 0) + add; this.say('checkpoint', { add, time: this.time }); }
      if (this.clock < 10 && Math.ceil(this.clock) !== Math.ceil(was) && this.clock > 0) this.say('hurry', { n: Math.ceil(this.clock) });
      if (w.current.roads.finish && me.s >= w.current.roads.finish) this.finish(true); else if (this.clock <= 0) { this.clock = 0; this.finish(false); }
    }
    if (onTrunk && w.current.roads.left && !this.stage.race && !this.warned && me.s > w.current.roads.split - 1000) { this.warned = true; for (const s of [-1, 1]) w.atmo.preload(nextStage(this.stage.id, s)).catch(() => {}); }
    if (onTrunk && w.current.roads.left && !this.stage.race && me.s > w.current.roads.split - 470) this.say('forkAhead', { left: nextStage(this.stage.id, -1), right: nextStage(this.stage.id, 1), side: me.d < 0 ? -1 : 1, left_m: w.current.roads.split - me.s });
    if (this.route.branch && me.s >= SWAP.at) { if (this.next?.ready && !this.over) this.swap(); else if (me.s > SWAP.at + 84) this.hop(-48); }
  }

  onFork(side) {
    if (this.stage.race || this.mode === 'title') return;
    const id = nextStage(this.stage.id, side), token = this.token, box = { id, ready: null }; this.next = box; this.world.setExit(id); this.say('forkTaken', { id });
    // If building it fails, try again: the tunnel simply goes on until it works.
    const build = (tries) => this.world.prepare(id, this.mode === 'open' ? { endless: true } : {}).then((d) => { if (this.token !== token || this.next !== box) this.world.drop(d); else box.ready = d; }).catch((e) => { if (this.token !== token || this.next !== box) return; if (tries === 3) this.say('fault', { message: 'The next stage is slow to load.' }); setTimeout(() => build(tries + 1), Math.min(4000, 400 * tries)); }); build(1);
  }
  // The tunnel is as long as it needs to be: until the next stage is ready the car moves back by
  // whole lamp spacings, which looks like more tunnel.
  hop(m) { const p = this.route.path(), a = p.at(this.me.s, {}), b = p.at(this.me.s + m, {}); this.me.s += m; for (const t of this.traffic.cars) if (t.side) t.at += m; this.cam.y += b.y - a.y; this.cam.prev = null; fx.blur.value = 0; this.blurT = 2; this.me.y += b.y - a.y; }

  swap() {
    const w = this.world, d = this.next.ready, me = this.me, old = this.route.path().at(me.s, {}); this.next = null; this.score?.laps.push({ id: this.stage.id, time: this.time });
    const route = d.route(); this.traffic.carry(d, route); w.show(d); this.enter(d); this.route = route; this.traffic.route = route; this.traffic.density = (this.stage.traffic || 1) * LEVELS[this.level].traffic; this.traffic.until = d.roads.finish ? d.roads.finish - 200 : Infinity;
    me.s -= SWAP.back; const now = route.path().at(me.s, {}); me.y += now.y - old.y; me.lastFloor = undefined; this.cam.yaw += now.h - old.h; this.cam.y += now.y - old.y; this.cam.prev = null;
    this.stages++; this.trail.push(d.id); if (this.mode === 'tour') { const add = budget(d.id, this.level)[0]; this.clock += add; this.say('extend', { add }); } this.say('stage', { stage: d.stage });
  }

  // --- endings ----------------------------------------------------------------------------------------
  finish(won) {
    const s = this.score, laps = [...s.laps, { id: this.stage.id, time: this.time }]; this.over = { won, t: 0, at: this.me.s, shown: false }; this.pilot = new Pilot(0.8); this.input.active = false; this.input.release();
    if (won) { const bonus = this.mode === 'tour' ? Math.floor(this.clock) * POINTS.second + POINTS.goal : 0; s.points += bonus; this.over.bonus = bonus; }
    const stages = this.stages + (won ? 1 : 0); this.result = { mode: this.mode, won, stage: this.stage, trail: [...this.trail], time: this.time, laps, points: Math.round(s.points), grade: grade(s.points, Math.max(1, this.stages + 1)), close: !won && (this.passed ? this.world.current.roads.finish ?? this.world.current.roads.trunk.len : this.marks.check) - this.me.s < 500, rank: this.rank, level: this.level, car: this.car.name, near: s.near, pass: s.pass, drift: s.drift, crashes: s.crashes, top: s.top * 3.6, dist: s.dist, stages, bonus: this.over.bonus || 0, left: Number.isFinite(this.clock) ? this.clock : 0 };
    this.say(won ? 'finish' : 'timeup', this.result);
  }
  // Bring the car to rest where the finish can be admired.
  ending(c) {
    const me = this.me, o = this.over, far = o.won ? 175 : 60; if (!o.won) return { x: c.x, gas: 0, brake: o.t > 0.8 ? 0.55 : 0, turbo: false };
    const left = o.at + far - me.s, vmax = Math.sqrt(Math.max(0, 2 * 13 * left)); return { x: c.x, gas: me.v < vmax - 4 && me.v < 40 ? 0.6 : 0, brake: me.v > vmax || left < 3 ? 0.55 : 0, turbo: false };
  }

  // --- picture ------------------------------------------------------------------------------------------
  draw(dt, input) {
    const me = this.me, w = this.world, car = this.car, path = this.route.path(), P = path.at(me.s, this.P), inside = w.inside(this.route, me.s), sd = dt * this.speedScale;
    env.inside.value = inside; car.move.w = 0;
    const lift = me.y - (P.y - clamp(me.d, -P.hw - 3, P.hw + 3) * P.b), spin = me.spin > 0 ? smooth(0, 1, 1 - me.spin) * Math.PI * 2 : 0;
    seat(car, path, me.s, me.d, { yaw: me.psi + me.beta + spin, lift: me.idle ? 0 : lift, dt: sd, v: me.v, steer: clamp(me.steer * 0.42 - me.beta * 0.95, -0.55, 0.55), roll: clamp(me.lat * 0.0022, -0.06, 0.06), pitch: clamp(me.ax * 0.0017, -0.030, 0.022) + (me.grounded ? 0 : -0.02) });
    if (!me.grounded && !me.crash) { // nose drops gently in the air
      const slope = clamp(me.vy / Math.max(20, me.v), -0.22, 0.20); EU.set(damp(this.airPitch ?? P.g, slope * 0.8, 6, sd), -(P.h + me.psi + me.beta), -Math.atan(P.b)); this.airPitch = EU.x; car.group.quaternion.setFromEuler(EU);
    } else this.airPitch = Math.atan(P.g);
    if (me.crash) { const c = me.crash; EU.set(c.pitch, -(P.h + c.yaw), c.roll); car.group.quaternion.setFromEuler(EU); car.group.position.y += 0.55 * (1 - Math.cos(c.roll)) * 0.9; }
    car.pose.z = me.heave; car.under.visible = !me.crash && lift < 1.2 && inside < 0.99; car.group.visible = !(me.safe > 0 && Math.sin(this.t * 26) > 0.3) && !(this.cam.view === 2 && this.state === 'drive' && !this.over);
    const dark = this.look.lamps > 0.25 || inside > 0.4; this.lampsUp = damp(this.lampsUp ?? 0, dark ? 1 : 0, 5, dt); car.pose.w = this.lampsUp; const lit = smooth(0.7, 1, this.lampsUp);
    car.lights.set(lit, me.braking && this.mode !== 'garage' ? 1 : 0, lit, 0); env.beam.value = lit * (inside > 0.4 ? 0.7 : 1); car.group.updateMatrixWorld();
    V.set(0, 0.75, -1.9).applyMatrix4(car.group.matrixWorld); env.beamPos.value.copy(V); V.set(0, -0.035, -1).transformDirection(car.group.matrixWorld); env.beamDir.value.copy(V);
    this.effects(sd, inside, lift);

    // Eyes adjust: tunnels are lifted, and the way out is blinding for a moment.
    const aim = inside > 0.5 ? 2.1 : 1; this.adapt = damp(this.adapt, aim, aim > this.adapt ? 2.6 : 2.0, dt || 0.016); fx.adapt.value = this.adapt;
    if (this.look.rain && this.stage.land === 'moor') { this.flashT -= dt; if (this.flashT < 0) { this.flashT = 5 + Math.random() * 9; this.fl = 1; this.say('thunder', {}); } this.fl = (this.fl || 0) * Math.exp(-5.5 * dt); env.flash.value = this.fl * (0.6 + 0.4 * Math.sin(this.t * 60)) * (1 - inside); } else env.flash.value = 0;
    fx.shock.value = Math.max(0, fx.shock.value - dt * 2.2); const still = this.cam.still, sp = smooth(48, 88, me.v) * (this.state === 'menu' ? 0.3 : 1); this.tb = damp(this.tb || 0, me.boosting ? 1 : 0, 7, dt); fx.speed.value = still ? 0 : sp; fx.turbo.value = still ? this.tb * 0.2 : this.tb; fx.drops.value = damp(fx.drops.value, this.look.rain * 0.55 * (1 - inside), 1.5, dt);
    if (this.blurT > 0 && --this.blurT === 0) fx.blur.value = still ? 0 : 1;

    const at = car.group.position, h = P.h + me.psi, C = this.cam;
    if (this.mode === 'garage') { this.angle += (this.dragging ? 0 : dt * 0.22); C.orbit(dt, at.x, at.y, at.z, { angle: P.h + this.angle, dist: 6.9, up: 1.45, look: 0.42, fov: 38, side: this.garageSide || 0, raise: 2.3 }); }
    else if (this.mode === 'title') { this.shotT -= dt; if (this.shotT <= 0) { this.shot = (this.shot + 1) % SHOTS.length; this.shotT = 8.5; this.shotAge = 0; } this.shotAge = (this.shotAge || 0) + dt; const q = SHOTS[this.shot], a = (q[0] + this.shotAge * 1.6) * Math.PI / 180; this.th = this.th === undefined || this.shotAge < 0.02 ? h : this.th + (P.h - this.th) * Math.min(1, dt * 2.4); C.orbit(dt, at.x, at.y, at.z, { angle: this.th + a, dist: q[1], up: q[2], look: q[3], fov: q[4], side: this.titleSide || 0, raise: 1.0 }); }
    else if (this.state === 'count') { const k = smooth(3.7, 0.5, this.count), a = lerp(0.62, Math.PI, k); if (k < 0.995) C.orbit(dt, at.x, at.y, at.z, { angle: P.h + a, dist: lerp(6.6, 5.55, k), up: lerp(0.95, 1.92, k), look: lerp(0.6, 1.02 + 0.32, k), fov: lerp(36, 57, k) }); else C.update(dt, { x: at.x, y: at.y, z: at.z, h, g: P.g }, me, 0); C.yaw = h; C.y = at.y; }
    else if (this.over && this.over.won && this.over.t > 1.1) { const o = this.over; if (o.a === undefined) o.a = Math.PI; o.a = lerp(o.a, Math.PI * 2 - 0.55, 1 - Math.exp(-dt * 0.75)); C.orbit(dt, at.x, at.y, at.z, { angle: P.h + o.a + Math.sin(o.t * 0.2) * 0.06, dist: 7.4, up: 1.5, look: 0.75, fov: 42, side: o.side || 0 }); }
    else C.update(dt, { x: at.x, y: at.y, z: at.z, h, g: P.g }, me, this.tb);
    if (this.over) { const o = this.over; o.t += dt; if (o.won && o.t < 9) this.confetti(dt, at, P.h); if (!o.shown && o.t > (o.won ? 4.4 : 3.0)) { o.shown = true; this.say('results', this.result); } if (o.won && !o.snap && o.t > 3.2) fx.blur.value = 0; if (o.won && !o.snap && o.t > 3.7) { o.snap = true; this.wantShot = true; } }
    this.weather.update(sd, C.vel); this.parts.update(sd); this.skids.update(); w.update(at);
    this.audio?.drive(dt, { me, input, inside, wet: env.wet.value, rain: this.look.rain, view: this.cam.view, state: this.state, mode: this.mode, over: !!this.over, paused: this.paused, vel: C.vel, traffic: this.traffic.near });
    this.ui?.frame(dt, this);
  }

  // --- effects --------------------------------------------------------------------------------------------
  wheel(k, out) { const i = this.car.info, f = k < 2, s = k & 1 ? 1 : -1; return out.set(s * (f ? i.trackF : i.trackR), 0.03, f ? -i.axF : -i.axR).applyMatrix4(this.car.group.matrixWorld); }
  effects(dt, inside, lift) {
    if (dt <= 0) return; const me = this.me, W = this._w || (this._w = [0, 1, 2, 3].map(() => new THREE.Vector3())); for (let k = 0; k < 4; k++) this.wheel(k, W[k]);
    const P = this.P, fx_ = Math.sin(P.h), fz = -Math.cos(P.h), rx = Math.cos(P.h), rz = Math.sin(P.h), down = me.grounded && !me.crash, wet = env.wet.value, rnd = Math.random, k = this.parts.k;
    const many = (rate, fn) => { let n = rate * dt * k; while (n > 0) { if (n >= 1 || rnd() < n) fn(); n -= 1; } };
    // Rubber and smoke.
    const slip = down && !me.off ? me.slip : 0; for (const [j, q] of [[0, 2], [1, 3]]) this.skids.mark(j, W[q].x, W[q].y - 0.012, W[q].z, rx, rz, slip > 0.2 ? clamp(slip * 1.5, 0, 0.62) * (1 - wet * 0.8) : 0);
    if (slip > 0.18 && me.v > 1) { const wetness = wet > 0.6; many(70 * clamp(slip * 1.6), () => { const w = W[2 + (rnd() * 2 | 0)]; this.parts.add(w.x, w.y + 0.12, w.z, { size: 0.55 + rnd() * 0.3, vx: fx_ * me.v * 0.16 + (rnd() - 0.5) * 2, vy: 0.7 + rnd() * 0.9, vz: fz * me.v * 0.16 + (rnd() - 0.5) * 2, grow: 2.5, life: 0.7 + rnd() * 0.6, col: wetness ? [0.75, 0.8, 0.85] : [0.92, 0.92, 0.94], a: 0.24 }); }); }
    // Spray on wet roads, dust and grass off them, powder in the snow.
    if (down && wet > 0.35 && me.v > 14 && inside < 0.5) many(me.v * 1.5 * wet, () => { const w = W[2 + (rnd() * 2 | 0)]; this.parts.add(w.x, w.y + 0.1, w.z, { size: 0.42, vx: fx_ * me.v * 0.50 + (rnd() - 0.5) * 3, vy: 1.2 + rnd() * 1.6, vz: fz * me.v * 0.50 + (rnd() - 0.5) * 3, grow: 2.6, life: 0.34 + rnd() * 0.3, col: [0.8, 0.86, 0.92], a: 0.13 }); });
    const g = this.look.ground, soil = this.look.snow ? [0.92, 0.94, 1] : this.stage.land === 'canyon' ? [0.85, 0.46, 0.26] : this.stage.land === 'salt' ? [0.85, 0.88, 0.92] : [g.verge[0] * 2.1, g.verge[1] * 2.0, g.verge[2] * 1.8];
    if (down && me.off && me.v > 5) { many(me.v * 1.9, () => { const w = W[(rnd() * 4) | 0]; this.parts.add(w.x, w.y + 0.15, w.z, { size: 0.7, vx: fx_ * me.v * 0.32 + (rnd() - 0.5) * 3, vy: 1.4 + rnd() * 2.2, vz: fz * me.v * 0.32 + (rnd() - 0.5) * 3, grow: 3.2, life: 0.6 + rnd() * 0.7, col: soil, a: 0.38 }); }); }
    else if (down && this.look.dust && me.v > 30) many(me.v * 0.5, () => { const w = W[2 + (rnd() * 2 | 0)]; this.parts.add(w.x, w.y + 0.1, w.z, { size: 0.5, vx: fx_ * me.v * 0.3, vy: 0.5 + rnd(), vz: fz * me.v * 0.3, grow: 3.4, life: 0.7, col: soil, a: 0.10 }); });
    else if (down && this.look.snow && me.v > 20) many(me.v * 0.9, () => { const w = W[2 + (rnd() * 2 | 0)]; this.parts.add(w.x, w.y + 0.1, w.z, { size: 0.5, vx: fx_ * me.v * 0.35 + (rnd() - 0.5) * 2, vy: 0.9 + rnd(), vz: fz * me.v * 0.35, grow: 2.6, life: 0.6, col: soil, a: 0.16 }); });
    if (me.scrape > 0.4 && me.v > 8) this.sparks(Math.sign(me.d), 60 * dt);
    // Flames from the pipes on turbo and the odd upshift.
    this.flame = Math.max(0, (this.flame || 0) - dt); if (me.boosting || this.flame > 0) many(me.boosting ? 130 : 200, () => { const x = [-0.45, -0.34, 0.34, 0.45][(rnd() * 4) | 0]; V.set(x, 0.27, 2.2).applyMatrix4(this.car.group.matrixWorld); this.parts.add(V.x, V.y, V.z, { kind: 1, size: 0.16 + rnd() * 0.10, vx: fx_ * me.v * 0.93 + (rnd() - 0.5) * 0.8, vy: 0.5, vz: fz * me.v * 0.93 + (rnd() - 0.5) * 0.8, grow: -0.7, life: 0.07 + rnd() * 0.07, col: me.boosting ? [0.25, 0.75, 1.6] : [1.6, 0.7, 0.15], a: 3.5 }); });
    void lift;
  }
  sparks(side, n) { const me = this.me, P = this.P, fx_ = Math.sin(P.h), fz = -Math.cos(P.h), rnd = Math.random; let c = n * this.parts.k; while (c > 0) { if (c < 1 && rnd() > c) break; c--; V.set(side ? side * 0.98 : (rnd() - 0.5) * 1.6, 0.25 + rnd() * 0.5, (rnd() - 0.5) * 3.6).applyMatrix4(this.car.group.matrixWorld); this.parts.add(V.x, V.y, V.z, { kind: 1, size: 0.045, vx: fx_ * me.v * (0.5 + rnd() * 0.5) + (rnd() - 0.5) * 8, vy: 1 + rnd() * 6, vz: fz * me.v * (0.5 + rnd() * 0.5) + (rnd() - 0.5) * 8, grow: 0, life: 0.25 + rnd() * 0.45, col: [1.6, 0.95, 0.35], a: 6 }); } }
  dustLand(p) { const W = this._w, me = this.me; if (!W) return; const g = this.look.ground.verge; for (let i = 0; i < 14 * p * this.parts.k + 3; i++) { const w = W[(Math.random() * 4) | 0], a = Math.random() * 6.28; this.parts.add(w.x, w.y + 0.1, w.z, { size: 0.6, vx: Math.cos(a) * 3 + Math.sin(this.P.h) * me.v * 0.5, vy: 0.8 + Math.random(), vz: Math.sin(a) * 3 - Math.cos(this.P.h) * me.v * 0.5, grow: 3, life: 0.5 + Math.random() * 0.4, col: [g[0] * 1.3 + 0.35, g[1] * 1.3 + 0.35, g[2] * 1.3 + 0.35], a: 0.26 }); } }
  confetti(dt, at, h) { let n = 90 * dt * this.parts.k; const C = [[1, 0.25, 0.2], [1, 0.75, 0.1], [0, 0.7, 0.75], [1, 1, 1], [0.35, 0.25, 0.9]]; while (n > 0) { if (n < 1 && Math.random() > n) break; n--; const side = Math.random() < 0.5 ? -1 : 1, c = C[(Math.random() * 5) | 0]; this.parts.add(at.x + Math.cos(h) * side * 8 + Math.sin(h) * (Math.random() * 14 - 4), at.y + 1, at.z + Math.sin(h) * side * 8 - Math.cos(h) * (Math.random() * 14 - 4), { kind: 2, size: 0.13 + Math.random() * 0.08, vx: -Math.cos(h) * side * (2 + Math.random() * 7), vy: 9 + Math.random() * 7, vz: -Math.sin(h) * side * (2 + Math.random() * 7), grow: 0, life: 3.4, col: c.map((v) => v * 1.4), a: 1 }); } }
}
void UPV; void M4; void QT; void rng; void HALF; void FORK; void STAGES; void Route;
