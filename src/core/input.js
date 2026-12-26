// Keyboard, touch, tilt and gamepad merged into one state: x (−1 left … 1 right), gas, brake, turbo.
import { clamp } from './math.js';

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'turbo', ShiftLeft: 'turbo', ShiftRight: 'turbo', Enter: 'confirm' };
const NAV = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

export class Input {
  constructor() {
    this.codes = new Set(); this.keys = new Set(); this.state = { x: 0, gas: 0, brake: 0, turbo: false }; this.touch = { x: 0, brake: false, turbo: false, on: false }; this.tilt = { on: false, x: 0 };
    this.active = false; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.padPrev = []; this.padNav = 0;
    this.onPause = this.onMenu = this.onDevice = this.onAny = this.onCommand = () => {};
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false)); addEventListener('blur', () => this.release());
    addEventListener('pointerdown', (e) => { this.onAny(); if (e.pointerType === 'touch') this.setDevice('touch'); }, { capture: true });
    // iOS counts lifting a finger, not putting it down, as permission to play sound.
    for (const t of ['pointerup', 'touchend', 'click']) addEventListener(t, () => this.onAny(), { capture: true, passive: true });
    this.tiltHandler = (e) => this.onTilt(e);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  release() { this.codes.clear(); this.keys.clear(); this.touch.x = 0; this.touch.brake = this.touch.turbo = false; }

  key(e, down) {
    // Releases always count, whatever modifier is down, or a key would stick.
    if (!down) { this.codes.delete(e.code); this.sync(); return; }
    // macOS never reports keys let go while Cmd is down, so nothing may stay held across it.
    if (e.metaKey) { this.release(); return; } if (e.ctrlKey || e.altKey) return; this.onAny();
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) this.onPause(); return; }
    if (!e.repeat && this.active && (e.code === 'KeyC' || e.code === 'KeyN')) { this.onCommand(e.code === 'KeyC' ? 'view' : 'song'); return; }
    const k = KEYS[e.code]; if (!k) return;
    if (this.active) { e.preventDefault(); this.setDevice('keys'); this.codes.add(e.code); this.sync(); return; }
    // A key still held from driving must not press the button that appears under it.
    if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); return; }
    if (NAV[e.code] && this.onMenu(NAV[e.code]) !== false) e.preventDefault();
  }
  // Two keys can share an action, so actions are derived from the physical keys held.
  sync() { this.keys.clear(); for (const c of this.codes) this.keys.add(KEYS[c]); }

  // Left half: a pad that starts wherever the thumb lands. Right half: two buttons. Gas is automatic.
  bindTouch({ zone, pad, knob, brake, turbo }) {
    let id = null, ox = 0; const R = 62;
    const move = (e) => { if (e.pointerId !== id) return; let dx = e.clientX - ox; if (Math.abs(dx) > R) { ox += dx - Math.sign(dx) * R; dx = Math.sign(dx) * R; } knob.style.transform = `translateX(${dx}px)`; const v = dx / R; this.touch.x = Math.abs(v) < 0.08 ? 0 : clamp(Math.sign(v) * ((Math.abs(v) - 0.08) / 0.92) ** 1.35, -1, 1); };
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.touch.x = 0; this.touch.on = false; knob.style.transform = ''; pad.classList.remove('down'); };
    zone.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; ox = e.clientX; this.touch.on = true; pad.classList.add('down'); try { zone.setPointerCapture(id); } catch { /* the pointer may already be gone */ } });
    zone.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
    for (const [el, k] of [[brake, 'brake'], [turbo, 'turbo']]) { const held = new Set(); el.addEventListener('pointerdown', (e) => { e.preventDefault(); held.add(e.pointerId); this.touch[k] = true; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch { /* as above */ } }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, (e) => { held.delete(e.pointerId); if (!held.size) { this.touch[k] = false; el.classList.remove('down'); } }); el.addEventListener('contextmenu', (e) => e.preventDefault()); }
  }

  async setTilt(on) {
    if (on === this.tilt.on) return on;
    if (on) { const D = window.DeviceOrientationEvent; if (!D) return false; if (typeof D.requestPermission === 'function') { try { if ((await D.requestPermission()) !== 'granted') return false; } catch { return false; } } addEventListener('deviceorientation', this.tiltHandler); } else removeEventListener('deviceorientation', this.tiltHandler);
    this.tilt.on = on; this.tilt.x = 0; return on;
  }
  onTilt(e) { if (e.gamma === null) return; const a = screen.orientation ? screen.orientation.angle : window.orientation || 0, roll = a === 90 ? e.beta : a === 270 || a === -90 ? -e.beta : e.gamma; this.tilt.x = clamp(roll / 26, -1, 1); }

  pollPad() {
    let pad = null; for (const p of navigator.getGamepads ? navigator.getGamepads() : []) if (p && p.connected && p.mapping === 'standard') { pad = p; break; } if (!pad) { this.padPrev = []; return null; }
    const b = (i) => !!pad.buttons[i]?.pressed, press = (i) => b(i) && !this.padPrev[i], ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (pad.buttons.some((x) => x.pressed) || Math.abs(ax) > 0.4) this.setDevice('pad');
    if (press(9)) this.onPause();
    if (!this.active) {
      if (press(12)) this.onMenu('up'); if (press(13)) this.onMenu('down'); if (press(14)) this.onMenu('left'); if (press(15)) this.onMenu('right'); if (press(0)) this.onMenu('confirm'); if (press(1)) this.onMenu('back');
      const dir = Math.abs(ax) > 0.6 ? (ax > 0 ? 'right' : 'left') : Math.abs(ay) > 0.6 ? (ay > 0 ? 'down' : 'up') : null; if (dir && !this.padNav) this.onMenu(dir); this.padNav = dir ? 1 : 0;
    } else { if (press(3)) this.onCommand('view'); if (press(4)) this.onCommand('song'); }
    this.padPrev = pad.buttons.map((x) => x.pressed); const dz = Math.abs(ax) < 0.12 ? 0 : Math.sign(ax) * (Math.abs(ax) - 0.12) / 0.88;
    return { x: clamp(dz + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), -1, 1), gas: Math.max(pad.buttons[7]?.value || 0, b(0) ? 1 : 0), brake: Math.max(pad.buttons[6]?.value || 0, b(1) ? 1 : 0), turbo: b(2) || b(5) };
  }

  read() {
    const k = this.keys, s = this.state, t = this.touch, p = this.pad;
    let x = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), gas = k.has('gas') ? 1 : 0, brake = k.has('brake') ? 1 : 0, turbo = k.has('turbo');
    if (this.device === 'touch') { x += t.x; if (this.tilt.on && !t.on) x += this.tilt.x; brake = Math.max(brake, t.brake ? 1 : 0); turbo = turbo || t.turbo; gas = t.brake ? (Math.abs(x) > 0.3 ? 1 : 0) : 1; }
    if (p) { x += p.x; gas = Math.max(gas, p.gas); brake = Math.max(brake, p.brake); turbo = turbo || p.turbo; }
    s.x = clamp(x, -1, 1); s.gas = gas; s.brake = brake; s.turbo = turbo; return s;
  }
}
