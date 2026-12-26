// Saved progress. Works in memory only if storage is blocked, full or corrupt.
import { STAGES } from '../track/stages.js';
import { SONGS } from '../audio/songs.js';
const KEY = 'solstrada/save', CARD = 'solstrada/card/', VERSION = 1;

const DEFAULTS = () => ({
  v: VERSION, car: 'vela', paint: 0, level: 'standard', song: 0, music: 0.7, sound: 0.85, tier: 'auto', units: 'kmh', assist: 0.3, shake: null, tilt: false, view: 0,
  races: {},           // stage → { rank, time }
  tours: {},           // goal stage → { time, points, grade, date }
  metres: 0, points: 0, learned: false,
});
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const num = (x, d, lo = -Infinity, hi = Infinity) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
const one = (x, list, d) => (list.includes(x) ? x : d);

// Copies only known fields of the right type, so a damaged save cannot break the game.
function clean(raw) {
  const d = DEFAULTS(); if (!isObj(raw)) return d;
  d.car = one(raw.car, ['vela', 'kestrel', 'magna'], d.car); d.level = one(raw.level, ['relaxed', 'standard', 'expert'], d.level); d.tier = one(raw.tier, ['auto', 'low', 'medium', 'high', 'ultra'], d.tier); d.units = one(raw.units, ['kmh', 'mph'], d.units);
  d.paint = num(raw.paint, 0, 0, 7) | 0; d.song = num(raw.song, 0, 0, SONGS.length - 1) | 0; d.view = num(raw.view, 0, 0, 2) | 0; for (const k of ['music', 'sound', 'assist']) d[k] = num(raw[k], d[k], 0, 1);
  if (typeof raw.shake === 'boolean') d.shake = raw.shake; d.tilt = raw.tilt === true; d.learned = raw.learned === true; d.metres = num(raw.metres, 0, 0, 1e12); d.points = num(raw.points, 0, 0, 1e12);
  if (isObj(raw.races)) for (const id in STAGES) { const r = raw.races[id]; if (isObj(r)) d.races[id] = { rank: num(r.rank, 12, 1, 12) | 0, time: num(r.time, 0, 0, 1e5) }; }
  if (isObj(raw.tours)) for (const id in STAGES) { const r = raw.tours[id]; if (STAGES[id].goal && isObj(r)) d.tours[id] = { time: num(r.time, 0, 0, 1e5), points: num(r.points, 0, 0, 1e9), grade: one(r.grade, ['S', 'A', 'B', 'C', 'D'], 'D'), date: num(r.date, 0, 0, 1e14) }; }
  return d;
}

export class Store {
  constructor() {
    this.ok = true; let raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; } this.data = clean(raw); this.memory = {};
    // Another tab saved: take its copy, or this tab would later write an old one over it.
    addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { this.data = clean(JSON.parse(e.newValue)); } catch { /* keep ours */ } } });
  }
  // Finds out early whether saving works at all, so the player can be told.
  probe() { this.write(); return this.ok; }
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.ok = true; } catch { this.ok = false; } }
  // Postcard pictures are the only large part; if they do not fit, the records still do.
  card(id) { if (this.memory[id]) return this.memory[id]; try { const v = localStorage.getItem(CARD + id); return v && /^data:image\/(jpeg|webp|png);base64,/.test(v) ? v : null; } catch { return null; } }
  saveCard(id, url) { this.memory[id] = url; try { localStorage.setItem(CARD + id, url); return true; } catch { return false; } }
  reset() { const keep = {}; for (const k of ['music', 'sound', 'tier', 'units', 'assist', 'shake', 'tilt', 'view']) keep[k] = this.data[k]; this.data = { ...DEFAULTS(), ...keep }; this.memory = {}; for (const id in STAGES) try { localStorage.removeItem(CARD + id); } catch { /* blocked storage holds nothing to remove */ } this.write(); }
}
