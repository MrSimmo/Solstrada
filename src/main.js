// Entry point: starts the renderer, loads assets, builds the game and runs the frame loop.
import { Gfx, fx } from './core/gfx.js';
import { detectTier, TIERS } from './core/quality.js';
import { Governor } from './core/governor.js';
import { Store } from './core/storage.js';
import { Input } from './core/input.js';
import { registerPWA } from './core/pwa.js';
import { StageWorld } from './world/stage-world.js';
import { CarLibrary } from './cars/model.js';
import { Game } from './game/game.js';
import { Pilot } from './game/drive.js';
import { AudioEngine } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { warmUp } from './core/warm.js';

const query = new URLSearchParams(location.search), breathe = () => new Promise((r) => setTimeout(r));

async function start() {
  const store = new Store(), input = new Input(), audio = new AudioEngine(store.data), ui = new UI({ store, input, audio }), gfx = new Gfx(document.getElementById('view'));
  await gfx.init({ forceWebGL: query.has('webgl') });
  const wanted = query.get('tier') || store.data.tier; gfx.setTier(TIERS[wanted] ? wanted : detectTier(gfx.isWebGPU));
  ui.progress(0.12); await breathe();
  // Signs and number plates are drawn on canvases, which do not wait for fonts.
  const lib = new CarLibrary(gfx.tier), world = new StageWorld(gfx), fonts = document.fonts ? Promise.all(['800 40px "Sansita Swashed"', '700 40px "Barlow Semi Condensed"', 'italic 700 40px "Barlow Condensed"'].map((f) => document.fonts.load(f))).catch(() => {}) : null;
  await Promise.all([lib.load(), fonts]); ui.progress(0.35, 'Unfolding the map'); await breathe();
  const game = new Game({ gfx, world, lib, input, audio, store }); game.cam.view = store.data.view; store.probe(); ui.bind(game); ui.motion();
  await game.load('cala'); ui.progress(0.62, 'Filling the tank'); await breathe();
  gfx.buildPipeline(world.scene, world.camera);
  const resize = () => { gfx.resize(innerWidth, innerHeight); world.resize(innerWidth / innerHeight); ui.side(); }; resize(); addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));
  await warmUp({ gfx, world, lib, game }, (p) => ui.progress(0.62 + p * 0.36, p > 0.4 ? 'Tuning the radio' : undefined));
  game.title(); audio.first = store.data.song; audio.radio(-1);

  document.addEventListener('visibilitychange', () => { if (document.hidden) { ui.bank(); ui.pause(); audio.suspend(); } else audio.resume(); });
  addEventListener('pagehide', () => ui.bank());
  gfx.renderer.onDeviceLost = (info) => {
    // Nothing on the GPU survives; progress is already saved, so start afresh once.
    console.warn('GPU device lost', info?.message); ui.bank(); let again = true;
    try { again = !!sessionStorage.getItem('solstrada/lost'); sessionStorage.setItem('solstrada/lost', '1'); } catch { /* no storage: do not risk a reload loop */ }
    if (!again) location.reload(); else window.__bootFail('The graphics system stopped working. Your progress is saved. Reload to carry on.', true);
  };
  // A minute without trouble means the last loss was a one-off.
  setTimeout(() => { try { sessionStorage.removeItem('solstrada/lost'); } catch { /* as above */ } }, 60_000);
  if (store.data.tilt) { if (typeof window.DeviceOrientationEvent?.requestPermission === 'function') addEventListener('click', () => input.setTilt(true), { once: true }); else input.setTilt(true); }

  const governor = new Governor(gfx, world), times = []; let last = performance.now(), frames = 0;
  window.solstrada = { gfx, world, game, lib, ui, input, audio, store, governor, fx, times, Pilot, scene: world.scene, camera: world.camera,
    // For tools and tests: start a mode under the built-in driver, or play time forward quickly.
    async play(mode, stage, s, o = {}) { const ok = await ui.play(mode, { stage }); game.auto = true; game.pilot = new Pilot(1); if (s) { game.state = 'drive'; game.me.reset(s, o.d || 0, o.v ?? 72); game.cam.reset(); game.traffic.fill = true; } return ok; },
    async skip(sec) { for (let i = 0; i < sec * 60; i++) { game.frame(1 / 60); if (i % 10 === 9) await new Promise((r) => requestAnimationFrame(r)); } } };
  gfx.renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.25, Math.max(0, (t - last) / 1000)); last = t; const a = performance.now();
    if (!window.freeze) game.frame(dt); gfx.render();
    if (game.wantShot) { game.wantShot = false; photograph(gfx.canvas, (url) => ui.photo(url)); }
    times.push(performance.now() - a); if (times.length > 900) times.splice(0, 450);
    governor.sample(dt, !document.hidden && !game.paused);
    if (++frames === 3) { window.__booted = true; ui.ready(); }
  });
  registerPWA(ui);
}

// Must run in the same task as the frame it copies: the canvas is cleared afterwards.
function photograph(canvas, done) { try { const w = 900, h = 530, c = document.createElement('canvas'), k = Math.max(w / canvas.width, h / canvas.height); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, (w - canvas.width * k) / 2, (h - canvas.height * k) / 2, canvas.width * k, canvas.height * k); done(c.toDataURL('image/jpeg', 0.82)); } catch (e) { console.warn('No photograph:', e.message); } }

start().catch((e) => { console.error(e); window.__bootFail(/adapter|WebGL|context/i.test(e.message) ? window.__bootOld : `Solstrada could not start. ${e.message}. Reload to try again.`); });
