// Sound: an engine built from firing pulses, tyres, wind, weather, one-shot effects and the radio.
// Every effect is computed here; only the songs are files.
import { SONGS } from './songs.js';
import { clamp, damp, lerp, rng, smooth, TAU } from '../core/math.js';

// Cylinders, how uneven the firing is (a V8's burble), exhaust resonances, and tone.
const ENGINES = { vela: { cyl: 12, rough: 0.10, res: [[150, 4, 1.1], [420, 5, 0.9], [1150, 4, 0.7], [2500, 3, 0.35]], bite: 1.5, pitch: 1 }, kestrel: { cyl: 6, rough: 0.14, res: [[180, 4, 1.2], [520, 5, 1], [980, 5, 0.8], [2100, 4, 0.4]], bite: 1.9, pitch: 1.05 }, magna: { cyl: 8, rough: 0.38, res: [[85, 4, 1.5], [240, 5, 1.2], [620, 4, 0.7], [1500, 3, 0.3]], bite: 1.7, pitch: 0.86 } };
const BASES = [1300, 2700, 4500, 6900];

export class AudioEngine {
  constructor(data) { this.vol = { music: data.music, sound: data.sound }; this.song = -1; this.ok = false; this.last = {}; this.land = null; this.T = 0; }

  // Browsers only allow sound after a tap or key press.
  unlock() {
    if (this.dead) return; if (!this.ctx) { try { this.build(); } catch (e) { console.warn('No sound:', e.message); this.dead = true; return; } }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  suspend() { this.ctx?.suspend().catch(() => {}); }
  resume() { if (this.ctx) this.ctx.resume().catch(() => {}); }

  build() {
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }), G = (v = 0, to) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q = 0.7, to) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
    this.G = G; this.F = F; const lim = C.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.18; lim.connect(C.destination);
    this.master = G(1, lim); this.fx = G(1, this.master); this.music = G(1, this.master); this.musicTone = F('lowpass', 20000, 0.4, this.music); this.volumes(this.vol.music, this.vol.sound);
    // Tunnel: a short bright room on everything but the radio.
    const conv = C.createConvolver(), n = C.sampleRate * 1.5 | 0, ir = C.createBuffer(2, n, C.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * lerp(0.7, 0.16, i / n); d[i] = lp * Math.exp(-i / C.sampleRate / 0.33); } } conv.buffer = ir; this.room = G(0, conv); conv.connect(G(0.85, this.master)); this.dry = G(1, this.fx); this.dry.connect(this.room);
    const buf = (sec, fn) => { const b = C.createBuffer(1, Math.round(sec * C.sampleRate), C.sampleRate); fn(b.getChannelData(0), C.sampleRate); return b; }, loop = (b, to) => { const s = C.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, Math.random() * b.duration); return s; }; this.buf = buf; this.loop = loop;
    this.white = buf(2.7, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const f = 2000; for (let i = 0; i < f; i++) { const w = i / f; d[d.length - f + i] = d[d.length - f + i] * (1 - w) + d[i] * w; } });
    this.engines = {}; this.engGain = G(0, this.dry); this.engTone = F('lowpass', 2000, 0.8, this.engGain); this.engShelf = F('peaking', 180, 0.8, this.engTone); this.engShelf.gain.value = 3;
    // Turbo whistle, wind, tyres, rough ground, scraping, rain, the place itself.
    this.whine = C.createOscillator(); this.whine.type = 'triangle'; this.whine.frequency.value = 3000; this.whineG = G(0, this.dry); this.whine.connect(this.whineG); this.whine.start(); this.hiss = F('bandpass', 5200, 1.2, (this.hissG = G(0, this.dry))); loop(this.white, this.hiss);
    this.wind = F('bandpass', 500, 0.5, (this.windG = G(0, this.dry))); loop(this.white, this.wind); this.roll = F('lowpass', 210, 0.6, (this.rollG = G(0, this.dry))); loop(this.white, this.roll);
    this.squeal = loop(buf(1.4, (d, sr) => { let p = [0, 0, 0], r = 0, lp = 0; for (let i = 0; i < d.length; i++) { r += (Math.random() - 0.5) * 0.06; r *= 0.999; const f = 880 * (1 + 0.05 * Math.sin(TAU * 7 / 1.4 * i / sr) + r * 0.05); let v = 0; [1, 1.52, 2.27].forEach((k, q) => { p[q] += f * k / sr; v += Math.sin(TAU * p[q] + 1.6 * Math.sin(TAU * p[q] * 0.5)) / (q + 1.2); }); lp += (Math.random() * 2 - 1 - lp) * 0.4; d[i] = v * (0.55 + 0.3 * lp) * 0.6; } fade(d, 1500); }), (this.squealF = F('bandpass', 1250, 0.7, (this.squealG = G(0, this.dry)))));
    this.gravel = loop(buf(1.7, (d) => { let lp = 0; for (let i = 0; i < d.length; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.16; d[i] = lp * 1.4 + (Math.random() < 0.0035 ? (Math.random() * 2 - 1) * 0.9 : 0); } fade(d, 900); }), (this.gravelG = G(0, this.dry)));
    this.scrape = F('bandpass', 2300, 1.6, (this.scrapeG = G(0, this.dry))); loop(this.white, this.scrape); this.rain = F('highpass', 2400, 0.4, (this.rainG = G(0, this.dry))); loop(this.white, this.rain); this.sea = F('lowpass', 620, 0.4, (this.seaG = G(0, this.fx))); loop(this.white, this.sea);
    this.ok = true; if (this.wanted !== undefined) this.radio(this.wanted); if (this.pendingLand) this.place(...this.pendingLand);
  }

  // Four loops of one engine at different speeds, each a whole number of engine cycles.
  engine(name) {
    if (this.engines[name]) return this.engines[name]; const E = ENGINES[name], C = this.ctx, sr = C.sampleRate, R = rng(name.length * 97), amp = Array.from({ length: E.cyl }, () => 1 - E.rough * R()), jit = Array.from({ length: E.cyl }, () => (R() - 0.5) * E.rough * 0.5);
    const voices = BASES.map((rpm) => { const cyc = 120 / rpm, cycles = Math.max(6, Math.round(0.62 / cyc)), n = Math.round(cycles * cyc * sr), x = new Float32Array(n), step = n / (cycles * E.cyl), dec = lerp(0.0052, 0.0017, smooth(1300, 6900, rpm)) * sr;
      for (let k = 0; k < cycles * E.cyl; k++) { const c = k % E.cyl, at = (k + jit[c]) * step, a = amp[c] * (0.94 + R() * 0.12), len = Math.min(n, dec * 6 | 0); for (let i = 0; i < len; i++) { const j = (Math.floor(at) + i + n) % n, t = i / dec; x[j] += a * Math.exp(-t) * (Math.sin(t * 2.2) * 1.1 + (R() * 2 - 1) * 0.20); } }
      // Exhaust: resonators run twice round the loop so its ends meet.
      const y = new Float32Array(n); for (const [f0, q, g] of E.res) { const f = f0 * E.pitch * (1 + (rpm - 3000) / 26000), w = TAU * f / sr, r = Math.exp(-w / q / 2), a1 = 2 * r * Math.cos(w), a2 = -r * r; let y1 = 0, y2 = 0; for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { const v = x[i] * (1 - r) + a1 * y1 + a2 * y2; y2 = y1; y1 = v; if (p) y[i] += v * g * 3; } } let m = 0; for (let i = 0; i < n; i++) { y[i] = Math.tanh((y[i] + x[i] * 0.35) * E.bite); m += y[i] * y[i]; } m = 0.30 / Math.sqrt(m / n);
      const b = C.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = y[i] * m; const g = this.G(0, this.engShelf), s = this.loop(b, g); return { s, g, rpm }; });
    return (this.engines[name] = voices);
  }

  volumes(m, s) { this.vol = { music: m, sound: s }; if (!this.ctx) return; const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(m ** 1.5 * 1.25, t, 0.05); this.fx.gain.setTargetAtTime(s * s * 1.05, t, 0.05); }
  to(p, v, k = 0.05) { p.setTargetAtTime(v, this.ctx.currentTime, k); }

  place(land, look) { this.pendingLand = [land, look]; if (!this.ok) return; this.land = land; this.to(this.seaG.gain, { coast: 0.16, bay: 0.13, moor: 0.30, marsh: 0.03, city: 0.07 }[land] || 0, 0.8); this.bird = land === 'forest' || land === 'hills' || land === 'marsh' ? 2 : 0; }

  // Called every frame with what the car is doing.
  drive(dt, s) {
    if (!this.ok || this.ctx.state !== 'running') return; const me = s.me, name = Object.keys(ENGINES).find((k) => me.spec.name.toLowerCase().startsWith(k)) || 'vela', on = !s.paused && s.mode !== 'garage' ? 1 : 0, quiet = s.mode === 'title' ? 0.16 : 1, V = me.v, gas = s.input ? s.input.gas : 0.7; this.T += dt;
    if (this.cur !== name) { if (this.cur) for (const v of this.engines[this.cur]) this.to(v.g.gain, 0, 0.03); this.cur = name; this.engine(name); }
    const rpm = lerp(950, 7600, clamp(me.rpm, 0, 1.12)), load = damp(this.load || 0, me.shift ? 0.15 : gas, 14, dt || 0.016); this.load = load;
    this.engines[name].forEach((v, i, a) => { const lo = a[i - 1]?.rpm ?? 1, hi = a[i + 1]?.rpm ?? 1e5; let g = rpm < v.rpm ? smooth(lo, v.rpm, rpm) : 1 - smooth(v.rpm, hi, rpm); if (i === 0 && rpm < v.rpm) g = 1; if (i === a.length - 1 && rpm > v.rpm) g = 1; this.to(v.g.gain, Math.sqrt(g), 0.03); this.to(v.s.playbackRate, rpm / v.rpm * (me.crash ? 0.8 : 1), 0.025); });
    this.to(this.engTone.frequency, lerp(700, 1900, clamp(me.rpm)) + load * lerp(900, 5200, clamp(me.rpm)), 0.04); this.to(this.engGain.gain, on * quiet * (0.12 + 0.19 * load + 0.05 * clamp(me.rpm)) * (s.view === 2 ? 1.15 : 1) * (s.over ? 0.6 : 1), 0.05);
    const tb = me.boosting ? 1 : 0; this.whistle = damp(this.whistle || 0, tb, tb ? 3.5 : 9, dt); this.to(this.whine.frequency, 1900 + this.whistle * 3600 + me.rpm * 700, 0.04); this.to(this.whineG.gain, on * this.whistle * 0.020, 0.04); this.to(this.hissG.gain, on * this.whistle * 0.075, 0.04); if (this.wasTb && !tb && on) this.blow(); this.wasTb = tb;
    const sp = clamp(V / 85); this.to(this.windG.gain, on * quiet * sp * sp * 0.24, 0.1); this.to(this.wind.frequency, 350 + sp * 900, 0.1); this.to(this.rollG.gain, on * quiet * (me.grounded ? sp * 0.42 : 0), 0.04);
    const down = me.grounded && !me.crash, sq = down && !me.off ? clamp(me.slip * 1.7) * smooth(3, 14, V) * (1 - s.wet * 0.55) : 0; this.sq = damp(this.sq || 0, sq, sq > (this.sq || 0) ? 14 : 8, dt); this.to(this.squealG.gain, on * quiet * this.sq * 0.17, 0.03); this.to(this.squeal.playbackRate, 0.80 + sp * 0.30 + (this.sq || 0) * 0.12, 0.05);
    this.to(this.gravelG.gain, on * (down && (me.off || me.kerb) ? clamp(V / 30) * (me.kerb ? 0.35 : 0.75) : 0), 0.04); this.to(this.gravel.playbackRate, me.kerb ? 0.7 + sp * 1.2 : 0.7 + sp * 0.7, 0.05); this.to(this.scrapeG.gain, on * (me.scrape > 0.3 ? clamp(V / 30) * 0.32 : 0), 0.02); this.to(this.rainG.gain, on * s.rain * 0.075 * (1 - s.inside), 0.2);
    this.to(this.room.gain, s.inside * 0.55, 0.12); this.to(this.sea.frequency, 420 + 260 * Math.sin(this.T * 0.55), 0.3);
    const muffled = s.mode === 'title' || s.mode === 'garage'; this.to(this.musicTone.frequency, s.paused ? 700 : muffled ? 1500 : 20000, s.paused ? 0.1 : 0.5); if (this.songGain) this.to(this.songGain.gain, s.paused ? 0.35 : muffled ? 0.5 : 0.92, 0.3);
    if (this.bird && on && (this.bird -= dt) < 0.01) { this.bird = 1.2 + Math.random() * 3.5; this.chirp(); }
  }

  // --- one-shots ---------------------------------------------------------------------------------------
  tone(f, len, { type = 'sine', g = 0.2, at = 0, to = f, a = 0.004, out = this.fx, pan = 0 } = {}) { const C = this.ctx, t = C.currentTime + at, o = C.createOscillator(), e = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(e); if (pan && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = pan; e.connect(p).connect(out); } else e.connect(out); o.start(t); o.stop(t + len + 0.05); }
  noise(len, { f = 1000, to = f, q = 0.8, type = 'bandpass', g = 0.3, at = 0, a = 0.003, pan = 0, out = this.dry } = {}) { const C = this.ctx, t = C.currentTime + at, s = C.createBufferSource(), b = C.createBiquadFilter(), e = C.createGain(); s.buffer = this.white; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to !== f) b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + len); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(e); if (pan && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = pan; e.connect(p).connect(out); } else e.connect(out); s.start(t, Math.random() * 2); s.stop(t + len + 0.05); }
  bell(m, at, g = 0.12, len = 0.9) { const f = 440 * 2 ** ((m - 69) / 12); this.tone(f, len, { g, at }); this.tone(f * 2.76, len * 0.4, { g: g * 0.35, at }); this.tone(f * 2, len * 0.7, { g: g * 0.3, at, type: 'triangle' }); }
  blow() { this.noise(0.34, { f: 3800, to: 1200, q: 0.9, g: 0.30 }); this.tone(1500, 0.22, { to: 500, g: 0.035, out: this.dry }); }
  chirp() { const f = 2400 + Math.random() * 2200, pan = Math.random() * 1.6 - 0.8, n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) this.tone(f * (1 + Math.random() * 0.1), 0.07, { to: f * (0.8 + Math.random() * 0.6), g: 0.012, at: i * 0.10, pan }); }
  click() { if (!this.ok) return; this.tone(760, 0.05, { type: 'triangle', to: 1050, g: 0.10 }); this.noise(0.025, { f: 3000, g: 0.10, out: this.fx }); }

  on(type, x) {
    if (!this.ok || this.ctx.state !== 'running') return; const once = (k, gap) => { if (this.T - (this.last[k] ?? -9) < gap) return false; this.last[k] = this.T; return true; };
    if (type === 'count') { this.tone(523, 0.22, { type: 'square', g: 0.07 }); this.tone(523, 0.3, { g: 0.12 }); }
    if (type === 'go') { if (!x.quiet) for (const m of [72, 76, 79, 84]) this.tone(440 * 2 ** ((m - 69) / 12), 0.6, { type: 'square', g: 0.035 }); }
    if (type === 'checkpoint' || type === 'extend') [79, 83, 86, 91].forEach((m, i) => this.bell(m, i * 0.085, 0.13));
    if (type === 'award') this.bell(84 + Math.min(12, Math.round((x.combo - 1) * 4)), 0, 0.055, 0.4);
    if (type === 'hurry') { this.tone(880, 0.09, { type: 'square', g: 0.05 }); this.tone(880, 0.09, { type: 'square', g: 0.05, at: 0.13 }); }
    if (type === 'rank' && x.up && once('rank', 0.5)) { this.bell(76, 0, 0.06, 0.3); this.bell(81, 0.07, 0.06, 0.4); }
    if (type === 'pass') this.noise(0.5, { f: 500 + Math.min(40, x.dv) * 22, to: 260, q: 0.8, g: 0.10 + clamp(x.dv / 60) * 0.26, a: 0.10, pan: x.side * 0.7 });
    if (type === 'shift' && once('shift', 0.1)) { this.noise(0.05, { f: 1700, g: 0.09 }); if (x.up) this.tone(120, 0.09, { to: 62, g: 0.16, out: this.dry }); }
    if (type === 'land') { this.tone(95, 0.26, { to: 36, g: 0.30 + x.power * 0.35, out: this.dry }); this.noise(0.18, { f: 420, to: 160, type: 'lowpass', g: 0.18 + x.power * 0.3 }); }
    if (type === 'wall' && once('wall', 0.12)) { this.tone(130, 0.22, { to: 45, g: 0.2 + x.power * 0.3, out: this.dry, pan: x.side * 0.4 }); this.noise(0.22 + x.power * 0.2, { f: 1500, to: 520, q: 0.7, g: 0.22 + x.power * 0.4, pan: x.side * 0.5 }); this.clang(x.power); }
    if (type === 'ram' && once('ram', 0.12)) { this.tone(110, 0.3, { to: 38, g: 0.42, out: this.dry }); this.noise(0.3, { f: 950, to: 280, q: 0.6, g: 0.55 }); this.clang(0.7); }
    if (type === 'rub' && once('rub', 0.2)) this.noise(0.16, { f: 1900, to: 900, g: 0.18, pan: x.side * 0.6 }); if (type === 'post' && once('post', 0.05)) { this.noise(0.09, { f: 1100, g: 0.3 }); this.tone(300, 0.08, { to: 140, g: 0.18, out: this.dry }); }
    if (type === 'crash') { this.tone(90, 0.6, { to: 28, g: 0.6, out: this.dry }); this.noise(0.75, { f: 1500, to: 220, q: 0.5, g: 0.75 }); for (let i = 0; i < 9; i++) this.noise(0.05 + Math.random() * 0.08, { f: 3500 + Math.random() * 4000, q: 4, g: 0.16, at: 0.05 + Math.random() * 0.6, pan: Math.random() * 1.4 - 0.7 }); this.clang(1); } if (type === 'bump') { this.tone(80, 0.3, { to: 32, g: 0.25 + x.power * 0.35, out: this.dry }); this.noise(0.28, { f: 800, to: 240, g: 0.2 + x.power * 0.3 }); this.clang(x.power * 0.8); }
    if (type === 'thunder') { const d = 0.35 + Math.random() * 1.1; this.noise(0.5, { f: 1800, to: 200, type: 'lowpass', g: 0.42, at: d }); this.noise(3.4, { f: 260, to: 55, type: 'lowpass', g: 0.75, at: d + 0.06, a: 0.09 }); this.noise(2.4, { f: 150, to: 45, type: 'lowpass', g: 0.6, at: d + 0.9, a: 0.4 }); }
    if (type === 'finish') { [[72, 0], [76, 0.13], [79, 0.26], [84, 0.42], [83, 0.66], [84, 0.80], [88, 0.98]].forEach(([m, t]) => { this.bell(m, t, 0.14, 1.1); this.tone(440 * 2 ** ((m - 81) / 12), 0.5, { type: 'sawtooth', g: 0.028, at: t }); }); this.noise(3.6, { f: 1500, q: 0.4, g: 0.12, a: 0.7, out: this.fx }); } if (type === 'timeup') [67, 63, 60, 55].forEach((m, i) => this.bell(m, i * 0.24, 0.13, 1));
  }
  clang(p) { for (const f of [612, 1370, 2210, 3180]) this.tone(f * (0.94 + Math.random() * 0.12), 0.12 + p * 0.22, { type: 'triangle', g: 0.026 + p * 0.045, out: this.dry }); }

  // --- radio ----------------------------------------------------------------------------------------------
  // −1 keeps whatever is on (the title card), at first the driver's last choice.
  async radio(i) {
    this.wanted = i; if (!this.ok) return; if (i < 0) { if (this.song >= 0) return; i = this.first ?? 0; } if (i === this.song) return; this.song = i; const token = (this.token = (this.token || 0) + 1), S = SONGS[i % SONGS.length], C = this.ctx;
    const old = this.songGain, src = this.songSrc; if (old) { this.to(old.gain, 0, 0.12); setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } src.disconnect(); old.disconnect(); }, 700); this.songGain = this.songSrc = null; }
    try {
      this.loops = this.loops || (await (await fetch(new URL('../../assets/audio/loops.json', import.meta.url))).json()); const res = await fetch(new URL(`../../assets/audio/${S.id}.mp3`, import.meta.url)); if (!res.ok) throw new Error('status ' + res.status);
      const data = await C.decodeAudioData(await res.arrayBuffer()); if (token !== this.token) return; const s = C.createBufferSource(), g = this.G(0, this.musicTone); s.buffer = data; s.loop = true; [s.loopStart, s.loopEnd] = this.loops[S.id]; s.connect(g); s.start(C.currentTime + 0.05); this.to(g.gain, 0.8, 0.15); this.songGain = g; this.songSrc = s;
    } catch (e) { console.warn('The radio lost', S.name, e.message); if (token === this.token) this.song = -1; }
  }
}
function fade(d, n) { for (let i = 0; i < n; i++) { const w = i / n; d[d.length - n + i] = d[d.length - n + i] * (1 - w) + d[i] * w; } }
