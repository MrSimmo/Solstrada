// Everything drawn with HTML: the title card, the backs of cards, the figures in the car.
import { ORDER, STAGES, nextStage } from '../track/stages.js';
import { grade, LEVELS, PAINTS } from '../game/rules.js';
import { SPECS } from '../game/drive.js';
import { VIEWS } from '../game/camera.js';
import { TIERS, TIER_NAMES } from '../core/quality.js';
import { SONGS } from '../audio/songs.js';
import { RIVALS } from '../game/game.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const k in props) k in n && k !== 'role' ? (n[k] = props[k]) : n.setAttribute(k, props[k]); n.append(...kids); return n; };
export const clock = (t) => { const c = Math.max(0, Math.round(t * 100)), m = (c / 6000) | 0; return `${m}:${String(((c / 100) | 0) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const KEYS_HELP = { keys: [['Steer', '← → or A D'], ['Gas', '↑ or W'], ['Brake', '↓ or S'], ['Drift', 'Tap the brake while turning'], ['Turbo', 'Space or Shift'], ['Camera', 'C'], ['Next song', 'N']], touch: [['Steer', 'Slide your left thumb'], ['Gas', 'Automatic'], ['Drift', 'Tap Brake while turning'], ['Turbo', 'Hold Turbo']], pad: [['Steer', 'Left stick'], ['Gas', 'Right trigger'], ['Brake', 'Left trigger'], ['Drift', 'Tap the brake while turning'], ['Turbo', 'X or right bumper'], ['Camera', 'Y'], ['Next song', 'Left bumper']] };

export class UI {
  constructor({ store, input, audio }) {
    Object.assign(this, { store, input, audio }); this.screen = 'boot'; this.cache = {}; this.timers = {}; this.updateReady = false; this.race = 'cala'; this.openStage = 'cala';
    this.hud = $('#hud'); this.touch = $('#touch');
    for (const b of $$('[data-go]')) b.addEventListener('click', () => this.go(b.dataset.go));
    $('#b-tour').onclick = () => this.play('tour'); $('#b-race').onclick = () => this.play('race', { stage: this.race }); $('#b-open').onclick = () => this.play('open', { stage: this.openStage });
    $('#b-pause').onclick = () => this.pause(); $('#p-resume').onclick = () => this.resume(); $('#p-restart').onclick = () => this.again(); $('#p-settings').onclick = () => this.go('settings'); $('#p-quit').onclick = () => this.quit(); $('#b-flip').onclick = () => this.go('results');
    input.bindTouch({ zone: $('#t-steer'), pad: $('#t-pad'), knob: $('#t-pad i'), brake: $('#t-brake'), turbo: $('#t-turbo') });
    input.onPause = () => { if (this.screen === 'hud') this.pause(); else if (this.screen === 'pause') this.resume(); else this.back(); };
    input.onMenu = (d) => this.nav(d); input.onDevice = () => this.device(); input.onAny = () => audio?.unlock(); input.onCommand = (c) => this.command(c);
    addEventListener('click', (e) => { if (e.target.closest('button')) audio?.click(); });
  }
  bind(game) { this.game = game; game.ui = this; this.buildPicks(); this.dragging(); this.device(); addEventListener('popstate', () => this.popped()); }

  progress(p, text) { const b = $('#boot .airmail'); b.firstElementChild.style.setProperty('--v', `${Math.round(p * 100)}%`); b.setAttribute('aria-valuenow', Math.round(p * 100)); if (text) $('#boot-text').textContent = text; }
  // Hidden, not removed: it is also where a later failure (losing the GPU) is explained.
  ready() { const b = $('#boot'); b.classList.add('gone'); setTimeout(() => { if (b.classList.contains('gone')) b.hidden = true; }, 600); this.show('title'); }

  // --- screens ----------------------------------------------------------------------------------
  show(name) {
    this.screen = name; for (const s of $$('#screens > section')) s.hidden = s.id !== 's-' + name;
    const driving = name === 'hud' || name === 'pause' || name === 'front' || name === 'results' || (name === 'settings' && this.from === 'pause'); this.hud.hidden = name !== 'hud'; document.body.classList.toggle('title', !driving); this.device(); this.showUpdate();
    const first = $(`#s-${name} .stamp`) || $(`#s-${name} button`), focus = () => { if (first && this.screen === name && this.input.device !== 'touch') first.focus({ preventScroll: true }); };
    // Someone still tapping turbo as the drive ends must not press what appears under it.
    clearTimeout(this.timers.focus); if (name === 'front' || name === 'results') { document.activeElement?.blur(); this.timers.focus = setTimeout(focus, 1100); } else focus();
    if (name !== 'title' && !this.deep) { this.deep = true; try { history.pushState({ solstrada: 1 }, ''); } catch { /* sandboxed page: Back just leaves */ } }
    const p = $('#s-' + name); if (p) p.scrollTop = 0;
  }
  go(name) {
    const g = this.game, was = this.screen; if (this.busy || name === was) return;
    if (name === 'settings') { this.from = was; this.buildSettings(); } if (name === 'tour' || name === 'race' || name === 'open') { this.refresh(); this.audio?.radio(this.store.data.song); }
    if (name === 'garage') { g.garage(); this.garage(); } else if (was === 'garage') { this.store.write(); g.title(); }
    if (name === 'cards') this.cards(); if (name === 'title' && was !== 'garage') this.audio?.radio(-1);
    this.show(name);
  }
  back() { const s = this.screen; if (s === 'settings') this.go(this.from === 'pause' ? 'pause' : 'title'); else if (s === 'front') this.go('results'); else if (s === 'results') this.quit(); else if (s !== 'title' && s !== 'boot' && s !== 'hud') this.go('title'); }
  // The browser's Back button does what Esc does, until there is nothing left to go back from.
  popped() { this.deep = false; if (this.screen !== 'title' && this.screen !== 'boot') { this.input.onPause(); if (this.screen !== 'title' && !this.deep) { this.deep = true; history.pushState({ solstrada: 1 }, ''); } } }
  showUpdate() { $('#update').hidden = !(this.updateReady && this.screen === 'title'); }

  // White veil over loads, so a new stage never pops into view half built.
  async cover(fn) { if (this.busy) return; this.busy = true; $('#veil').classList.add('on'); await new Promise((r) => setTimeout(r, 300)); try { return await fn(); } catch (e) { console.error(e); this.fault('That stage could not be loaded. Try again.'); } finally { this.busy = false; $('#veil').classList.remove('on'); } }
  play(mode, opts = {}) { return this.cover(async () => { this.store.data.learned = true; this.store.write(); this.clearHud(); if (await this.game.start(mode, opts)) { this.show('hud'); this.audio?.radio(this.store.data.song); this.hint(mode); } }); }
  again() { return this.cover(async () => { this.clearHud(); if (await this.game.restart()) { this.show('hud'); this.audio?.radio(this.store.data.song); } }); }
  quit() { this.bank(); return this.cover(async () => { this.audio?.radio(-1); if (this.reloadLater) { location.reload(); return; } await this.game.quit(); this.show('title'); }); }
  pause() { if (this.screen !== 'hud' || this.busy || this.game.over) return; this.game.paused = true; this.input.active = false; this.input.release(); const k = $('#p-keys'); k.replaceChildren(...KEYS_HELP[this.input.device].flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])); this.show('pause'); }
  resume() { if (this.screen !== 'pause') return; this.game.paused = false; this.input.release(); this.input.active = true; this.show('hud'); }
  fault(message) { const n = $('#notice'); n.textContent = message; n.hidden = false; clearTimeout(this.timers.notice); this.timers.notice = setTimeout(() => { n.hidden = true; }, 6000); }
  bank() { const g = this.game, d = this.store.data; if (g.score && !g.banked) { d.metres += g.score.dist || 0; g.banked = true; this.store.write(); } }

  device() { const t = this.input.device === 'touch' && this.screen === 'hud' && !this.game?.over; this.touch.hidden = !t; this.hud.classList.toggle('touching', t); document.body.classList.toggle('touching', t); }

  // Arrow keys and the gamepad move focus to the nearest control in that direction.
  nav(dir) {
    if (dir === 'back') { this.back(); return true; } const root = $('#s-' + this.screen); if (!root) return false; const now = document.activeElement;
    if (dir === 'confirm') { if (now && (root.contains(now) || now.id === 'b-update')) now.click(); return true; }
    if (now && now.matches('input[type=range]') && (dir === 'left' || dir === 'right')) { if (this.input.device === 'pad') { now[dir === 'left' ? 'stepDown' : 'stepUp'](4); now.dispatchEvent(new Event('input', { bubbles: true })); return true; } return false; }
    if (now && now.matches('select') && this.input.device !== 'pad') return false; if (now && now.matches('select') && (dir === 'left' || dir === 'right')) { now.selectedIndex = Math.max(0, Math.min(now.length - 1, now.selectedIndex + (dir === 'left' ? -1 : 1))); now.dispatchEvent(new Event('change', { bubbles: true })); return true; }
    const all = [...$$('button, input, select', root), ...$$('#update button')].filter((b) => b.offsetParent && !b.disabled); if (!all.length) return false; if (!now || !root.contains(now) || now === document.body) { all[0].focus(); return true; }
    const a = now.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2, h = dir === 'left' || dir === 'right', sg = dir === 'right' || dir === 'down' ? 1 : -1; let best = null, bs = 1e9;
    for (const b of all) { if (b === now) continue; const r = b.getBoundingClientRect(), dx = r.x + r.width / 2 - ax, dy = r.y + r.height / 2 - ay, f = (h ? dx : dy) * sg, o = Math.abs(h ? dy : dx); if (f < 6) continue; const s = f + o * 2.4; if (s < bs) { bs = s; best = b; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); } return true;
  }
  command(c) { const d = this.store.data; if (c === 'view') { d.view = (d.view + 1) % VIEWS.length; this.game.cam.view = d.view; this.store.write(); this.note(`${VIEWS[d.view].name} camera`); } else { d.song = (d.song + 1) % SONGS.length; this.store.write(); this.audio?.radio(d.song); this.note(SONGS[d.song].name); } }

  // --- choices -----------------------------------------------------------------------------------
  picks(box, items, get, set, make) {
    const kids = items.map((it, i) => { const b = make ? make(it) : el('button', { textContent: it.label }); b.setAttribute('role', 'radio'); b.onclick = () => { set(it, i); mark(); }; return b; }); const mark = () => kids.forEach((b, i) => b.setAttribute('aria-checked', String(get(items[i], i)))); box.replaceChildren(...kids); mark(); box.mark = mark;
  }
  buildPicks() {
    const d2 = () => this.store.data, levels = Object.entries(LEVELS).map(([id, v]) => ({ id, label: v.label })), save = () => this.store.write();
    for (const s of ['#tour-level', '#race-level']) this.picks($(s), levels, (l) => d2().level === l.id, (l) => { d2().level = l.id; save(); this.refresh(); });
    for (const box of $$('.songs')) this.picks(box, SONGS, (s, i) => d2().song === i, (s, i) => { d2().song = i; save(); this.audio?.radio(i); for (const o of $$('.songs')) o.mark?.(); }, (s) => el('button', {}, el('span', { textContent: s.name }), el('small', { textContent: s.about })));
    const stamp = (id) => el('button', {}, el('img', { src: `./assets/stages/${id}.jpg`, alt: '', loading: 'lazy', width: 240, height: 160 }), STAGES[id].name);
    this.picks($('#race-stages'), ORDER, (id) => this.race === id, (id) => { this.race = id; this.refresh(); }, stamp); this.picks($('#open-stages'), ORDER, (id) => this.openStage === id, (id) => { this.openStage = id; }, stamp);
    this.picks($('#car-pick'), Object.keys(SPECS), (c) => d2().car === c, (c) => { d2().car = c; save(); this.game.setCar(c, d2().paint); this.garage(); }, (c) => el('button', { textContent: SPECS[c].name }));
    this.picks($('#paints'), PAINTS, (p, i) => d2().paint === i, (p, i) => { d2().paint = i; save(); this.game.setCar(d2().car, i); }, (p) => { const b = el('button', { 'aria-label': p.name, title: p.name }); b.style.background = `rgb(${p.c.map((v) => Math.round(255 * Math.min(1, 1.9 * v) ** (1 / 2.2))).join()})`; return b; });
    this.map(); this.refresh();
  }
  dragging() { // turns the car in the garage
    let last = null; const v = $('#view'); v.addEventListener('pointerdown', (e) => { if (this.screen === 'garage') { last = e.clientX; this.game.dragging = true; } }); addEventListener('pointermove', (e) => { if (last !== null) { this.game.angle += (e.clientX - last) * 0.009; last = e.clientX; } }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { last = null; this.game.dragging = false; });
  }
  refresh() {
    const s = STAGES[this.race], r = this.store.data.races[this.race]; for (const q of ['#tour-level', '#race-level']) $(q).mark?.();
    $('#race-info').replaceChildren(el('h2', { textContent: s.name }), el('p', { textContent: `${s.about} ${RIVALS} rivals, one finish line, and you start at the back.` }), el('dl', {}, el('dt', { textContent: 'Your best' }), el('dd', { textContent: r ? `${nth(r.rank)}, ${clock(r.time)}` : 'Not raced yet' }))); this.map();
  }
  map(trail = []) {
    const W = 480, H = 234, x = (r) => 48 + r * 128, y = (r, c) => H / 2 - 8 + (c - r / 2) * 58, done = this.store.data.tours, on = (a, b) => trail.some((t, i) => t === a && trail[i + 1] === b); let p = '', n = '';
    for (const id of ORDER) { const s = STAGES[id]; if (!s.goal) for (const k of [-1, 1]) { const t = STAGES[nextStage(id, k)]; p += `<path class="${on(id, t.id) ? 'on' : ''}" d="M${x(s.row)} ${y(s.row, s.col)}C${x(s.row) + 58} ${y(s.row, s.col)} ${x(t.row) - 58} ${y(t.row, t.col)} ${x(t.row)} ${y(t.row, t.col)}"/>`; } n += `<circle class="${s.goal ? 'goal' : ''} ${trail.includes(id) || (s.goal && done[id]) ? 'on' : ''}" cx="${x(s.row)}" cy="${y(s.row, s.col)}" r="8"/><text x="${x(s.row)}" y="${y(s.row, s.col) + 25}">${s.name.replace(/ (Canyon|Pass|Harbour|Flats|Bay)$/, trail.length ? ' $1' : '')}</text>`; }
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Route map">${p}${n}</svg>`; $('#tour-map').innerHTML = svg; return svg;
  }
  garage() { const s = SPECS[this.store.data.car]; $('#car-name').textContent = s.name; $('#car-note').textContent = s.note; const bar = (n, v) => { const i = el('i'); i.style.width = `${Math.round(v * 100)}%`; return [el('dt', { textContent: n }), el('dd', { 'aria-label': `${Math.round(v * 10)} of 10` }, i)]; }; $('#car-stats').replaceChildren(...bar('Top speed', (s.top - 70) / 16), ...bar('Pull', (s.accel - 11.5) / 3.2), ...bar('Grip', (s.grip - 13) / 10), ...bar('Drift', (s.slide - 0.5) / 0.8)); this.side(); }
  side() { const wide = innerWidth > 600; this.game.garageSide = wide ? -1.35 * Math.min(1, innerWidth / innerHeight / 1.7) : 0; this.game.titleSide = 0; }
  cards() {
    const d = this.store.data; $('#card-rack').replaceChildren(...ORDER.filter((id) => STAGES[id].goal).map((id) => { const t = d.tours[id], img = this.store.card(id), s = STAGES[id]; if (!t) return el('div', { className: 'slot' }, el('p', { textContent: `Finish a tour at ${s.name} to get this card.` })); return el('div', { className: 'slot have' }, el('img', { src: img || `./assets/stages/${id}.jpg`, alt: `The view at ${s.name}` }), el('div', { className: 'letter', textContent: s.name }), el('p', { textContent: `${clock(t.time)}, grade ${t.grade}` })); }));
  }

  buildSettings() {
    const d = this.store.data, g = this.game, save = () => this.store.write(), row = (name, about, c) => el('label', { className: 'set' }, el('span', {}, name, ...(about ? [el('small', { textContent: about })] : [])), c), range = (k, fn) => { const i = el('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(this.store.data[k] * 100) }); i.oninput = () => { this.store.data[k] = i.value / 100; fn?.(); save(); }; return i; }, pick = (opts, get, set) => { const s = el('select', {}, ...opts.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = get(); s.onchange = () => { set(s.value); save(); }; return s; }, tick = (get, set) => { const c = el('input', { type: 'checkbox', checked: get() }); c.onchange = async () => { const r = await set(c.checked); if (r === false) c.checked = false; save(); }; return c; };
    const vol = () => this.audio?.volumes(this.store.data.music, this.store.data.sound);
    const back = el('button', { className: 'line', textContent: 'Done' }); back.onclick = () => this.back();
    let armed = false; const wipe = el('button', { className: 'line', textContent: 'Erase progress' }); wipe.onclick = () => { if (!armed) { armed = true; wipe.textContent = 'Tap again to erase records and postcards'; setTimeout(() => { armed = false; wipe.textContent = 'Erase progress'; }, 3500); return; } armed = false; this.store.reset(); g.setCar(this.store.data.car, this.store.data.paint); this.buildPicks(); wipe.textContent = 'Erased'; wipe.disabled = true; };
    $('#set-a').replaceChildren(el('h2', { textContent: 'Settings' }), ...(this.store.ok ? [] : [el('p', { textContent: 'This browser is not letting the game save. Records will be lost when it closes.' })]), row('Music', '', range('music', vol)), row('Engine and effects', '', range('sound', vol)), row('Steering help', 'How much the car follows the road by itself', range('assist')), ...(matchMedia('(pointer: coarse)').matches ? [row('Tilt to steer', 'You can still use your thumb', tick(() => d.tilt, async (v) => { const ok = await this.input.setTilt(v); this.store.data.tilt = ok && v; return ok || !v; }))] : []));
    $('#set-b').replaceChildren(row('Graphics', `Now ${g.gfx.tier.label}, ${g.gfx.isWebGPU ? 'WebGPU' : 'WebGL 2'}. ${this.from === 'pause' ? 'A change waits until you are back at the title.' : 'Changes restart the game.'}`, pick([['auto', 'Best for this device'], ...TIER_NAMES.map((t) => [t, TIERS[t].label])], () => d.tier, (v) => { this.store.data.tier = v; save(); if (this.from !== 'pause') this.reload(); else this.reloadLater = true; })), row('Camera', '', pick(VIEWS.map((v, i) => [String(i), v.name]), () => String(this.store.data.view), (v) => { this.store.data.view = +v; g.cam.view = +v; })), row('Speed in', '', pick([['kmh', 'km/h'], ['mph', 'mph']], () => d.units, (v) => { this.store.data.units = v; })), row('Camera shake and blur', '', tick(() => !this.still, (v) => { this.store.data.shake = v; this.motion(); })), el('div', { className: 'row' }, back, wipe));
  }
  reload() { clearTimeout(this.timers.reload); this.timers.reload = setTimeout(() => location.reload(), 500); }
  motion() { const s = this.store.data.shake; this.still = s === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : !s; document.body.classList.toggle('still', this.still); if (this.game) this.game.cam.still = this.still; }

  // --- in the car ----------------------------------------------------------------------------------
  set(sel, v, key = sel) { if (this.cache[key] !== v) { this.cache[key] = v; $(sel).textContent = v; } }
  flash(id, html, hold) { const n = $(id); n.classList.remove('on'); void n.offsetWidth; if (hold) n.style.setProperty('--hold', hold + 's'); n.replaceChildren(...html); n.classList.add('on'); }
  say(big, small, hold = 1.8) { this.flash('#h-big', small ? [big, el('small', { textContent: small })] : [big], hold); }
  note(t) { this.set('#h-song', t); const n = $('#h-song'); n.classList.add('on'); clearTimeout(this.timers.song); this.timers.song = setTimeout(() => n.classList.remove('on'), 3600); }
  hint(mode) {
    clearTimeout(this.timers.hint); const n = $('#h-hint'), k = this.input.device, seen = this.store.data.metres > 9000, list = seen ? [] : [[4.6, k === 'touch' ? 'Slide your left thumb to steer. The car drives itself.' : k === 'pad' ? 'Right trigger to go' : 'Hold ↑ to go, ← → to steer', 4.5], [16, k === 'touch' ? 'Tap Brake while turning to drift' : k === 'pad' ? 'Tap the left trigger while turning to drift' : 'Tap ↓ while turning to drift', 4.5], [29, k === 'touch' ? 'Drifting fills Turbo. Hold it on a straight.' : k === 'pad' ? 'Drifting fills turbo. Hold X on a straight.' : 'Drifting fills turbo. Hold Space on a straight.', 5]];
    this.hints = list; this.hintAt = 0; n.classList.remove('on'); setTimeout(() => this.note(SONGS[this.store.data.song].name), 900); void mode;
  }
  clearHud() { for (const s of ['#h-big', '#h-award', '#h-hint', '#h-add']) $(s).classList.remove('on'); $('#h-fork').hidden = true; this.cache = {}; this.hints = []; this.game.banked = false; }

  frame(dt, g) {
    this.input.pad = this.input.pollPad(); if (this.screen !== 'hud') return; const me = g.me, d = this.store.data, sc = g.score, tour = g.mode === 'tour';
    this.set('#h-speed b', String(Math.round(me.v * (d.units === 'mph' ? 2.23694 : 3.6)))); this.set('#h-unit', d.units === 'mph' ? 'mph' : 'km/h'); this.set('#h-stage', g.stage.name);
    if (sc) { this.set('#h-score b', Math.floor(sc.points / 10 * 1) * 10 === 0 ? '0' : (Math.floor(sc.points / 10) * 10).toLocaleString('en-GB')); this.set('#h-combo', sc.combo > 1 ? `×${sc.combo}` : ''); }
    const c = $('#h-clock'); if (this.cache.tour !== g.mode) { this.cache.tour = g.mode; c.style.visibility = g.mode === 'open' ? 'hidden' : ''; $('#h-rank').hidden = g.mode !== 'race'; $('#h-score').hidden = g.mode === 'open'; $('#h-bar').hidden = false; $('#h-rank span').textContent = `of ${RIVALS + 1}`; }
    if (tour) { this.set('#h-clock b', String(Math.ceil(g.clock))); const low = g.clock < 10; if (this.cache.low !== low) { this.cache.low = low; c.classList.toggle('low', low); } } else if (g.mode === 'race') { { const q = Math.floor(g.time); this.set('#h-clock b', `${(q / 60) | 0}:${String(q % 60).padStart(2, '0')}`); } this.set('#h-rank b', String(g.rank)); }
    const tot = g.world.current.roads.finish ?? g.world.current.roads.trunk.len, p = Math.round(Math.min(1, (g.route.branch ? tot : me.s) / (g.mode === 'race' ? g.marks.goal : tot)) * 200) / 2; if (this.cache.p !== p) { this.cache.p = p; $('#h-bar i').style.setProperty('--v', p + '%'); }
    const t = Math.round(me.turbo * 100); if (this.cache.t !== t) { this.cache.t = t; $('#h-turbo i').style.transform = `scaleX(${t / 100})`; } const tc = me.boosting ? 'on' : me.turbo > 0.985 ? 'full' : ''; if (this.cache.tc !== tc) { this.cache.tc = tc; $('#h-turbo').className = tc; }
    if (this.hints?.length && !g.over) { const h = this.hints[0], n = $('#h-hint'); if (g.time > h[0] + h[2]) { this.hints.shift(); n.classList.remove('on'); } else if (g.time > h[0] && !n.classList.contains('on')) { n.textContent = h[1]; n.classList.add('on'); } }
  }

  on(type, x) {
    if (type === 'count') this.say(String(x.n), '', 0.95);
    if (type === 'go' && !x.quiet) this.say('Go!', '', 1.1);
    if (type === 'stage') this.say(x.stage.name, x.stage.about, 3.2);
    if (type === 'checkpoint') { this.say('Checkpoint', clock(x.time), 1.9); this.flash('#h-add', [`+${x.add}`]); }
    if (type === 'extend') this.flash('#h-add', [`+${x.add}`]);
    if (type === 'award') this.flash('#h-award', [`${x.name} `, el('em', { textContent: `+${x.got.toLocaleString('en-GB')}` })]);
    if (type === 'forkAhead') { const f = $('#h-fork'), k = x.left + x.side; if (this.cache.fork !== k) { this.cache.fork = k; f.hidden = false; f.children[0].textContent = `← ${STAGES[x.left].name}`; f.children[1].textContent = `${STAGES[x.right].name} →`; f.children[0].classList.toggle('on', x.side < 0); f.children[1].classList.toggle('on', x.side > 0); } }
    if (type === 'forkTaken') { $('#h-fork').hidden = true; this.cache.fork = null; }
    if (type === 'rank' && x.up && x.rank <= 3) this.say(nth(x.rank), '', 1.2);
    if (type === 'timeup') { this.say('Time up', '', 2.8); this.device(); } if (type === 'finish') { this.say(x.mode === 'race' ? nth(x.rank) : x.stage.name, x.mode === 'race' ? clock(x.time) : 'You made it', 3.6); this.device(); }
    if (type === 'fault') this.fault(x.message); if (type === 'results') this.results(x);
  }

  // The picture is taken by main.js right after the frame is drawn.
  photo(url) { const r = this.game.result; this.shot = url; if (r?.mode === 'tour' && r.won) { const old = this.store.data.tours[r.stage.id]; if (!old || r.points >= old.points || !this.store.card(r.stage.id)) this.store.saveCard(r.stage.id, url); } }

  results(r) {
    this.bank(); const d = this.store.data; let best = false, d0;
    if (r.mode === 'race') { d0 = d.races[r.stage.id]; best = !d0 || r.rank < d0.rank || (r.rank === d0.rank && r.time < d0.time); if (best) d.races[r.stage.id] = { rank: r.rank, time: r.time }; }
    if (r.mode === 'tour' && r.won) { d0 = d.tours[r.stage.id]; best = !d0 || r.points > d0.points; if (best) d.tours[r.stage.id] = { time: r.time, points: r.points, grade: r.grade, date: Date.now() }; }
    d.points = Math.max(d.points, r.points); this.store.write();
    const good = r.mode === 'race' ? nth(r.rank) : r.grade, title = r.mode === 'race' ? (r.rank === 1 ? 'You won' : r.rank <= 3 ? 'On the podium' : `${nth(r.rank)} of ${RIVALS + 1}`) : r.won ? r.stage.name : `Out of time in ${r.stage.name}`;
    const rows = r.mode === 'tour' ? r.laps.map((l, i) => [STAGES[l.id].name, i < r.laps.length - 1 || r.won ? clock(l.time - (i ? r.laps[i - 1].time : 0)) : 'Not finished']) : [['Rivals passed', String(RIVALS + 1 - r.rank)]];
    const tally = [['Near misses', r.near], ['Cars passed', r.pass], ['Drift points', Math.round(r.drift).toLocaleString('en-GB')], ['Top speed', d.units === 'mph' ? `${Math.round(r.top / 1.609)} mph` : `${Math.round(r.top)} km/h`], ...(r.bonus ? [['Time bonus', r.bonus.toLocaleString('en-GB')]] : [])], table = (q) => el('table', {}, el('tbody', {}, ...q.map(([a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b })))));
    const again = el('button', { className: 'stamp' }, el('span', { textContent: r.mode === 'race' ? 'Race again' : 'Drive again' })), home = el('button', { className: 'line', textContent: 'Back to title' }); again.onclick = () => this.again(); home.onclick = () => this.quit();
    const mark = el('div', { className: `mark-stamp${r.mode === 'race' ? (r.rank > 3 ? ' low' : '') : r.won ? '' : ' low'}`, 'aria-label': r.mode === 'race' ? `Finished ${good}` : `Grade ${good}` }, r.mode === 'race' ? String(r.rank) : good);
    const left = el('div', { className: 'half' }, mark, el('h2', { className: 'place', textContent: title }), el('div', { className: 'time', textContent: clock(r.time) }), el('p', {}, `${r.points.toLocaleString('en-GB')} points. `, ...(best && (r.won || r.mode === 'race') ? [el('span', { className: 'new', textContent: d0 ? 'Your best yet.' : 'Your first time here.' })] : []), ...(!r.won && r.mode === 'tour' ? [`${r.close ? 'The next line was in sight. ' : ''}${r.level === 'relaxed' ? 'Hold turbo on the straights.' : 'Relaxed gives you more time.'}`] : [])), table(rows)), right = el('div', { className: 'half' });
    if (r.mode === 'tour') { const m = el('div', { className: 'map' }); m.innerHTML = this.map(r.trail); right.append(m); this.map(); } right.append(table(tally), el('div', { className: 'row' }, again, home)); $('#s-results').replaceChildren(left, right);
    if (r.mode === 'tour' && r.won && this.shot) { $('#front-img').src = this.shot; $('#front-text').textContent = r.stage.card || r.stage.name; this.show('front'); $('#b-flip').focus(); } else this.show('results');
  }
}
void grade;
