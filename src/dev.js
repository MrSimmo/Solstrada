// Temporary harness: the game without its interface.
import { Gfx } from './core/gfx.js';
import { detectTier } from './core/quality.js';
import { StageWorld } from './world/stage-world.js';
import { CarLibrary } from './cars/model.js';
import { Game } from './game/game.js';
import { Pilot } from './game/drive.js';
const Q = new URLSearchParams(location.search), gfx = new Gfx(document.getElementById('view')); await gfx.init({ forceWebGL: Q.has('webgl') }); gfx.setTier(Q.get('tier') || detectTier(gfx.isWebGPU));
const lib = new CarLibrary(gfx.tier), world = new StageWorld(gfx); await lib.load();
const store = { data: { car: Q.get('car') || 'vela', paint: +(Q.get('paint') || 0), level: 'standard', assist: 0 } }, input = { active: false, device: 'keys', release() {}, read: () => ({ x: 0, gas: 1, brake: 0, turbo: false }) };
const game = new Game({ gfx, world, lib, input, audio: null, store }); await game.load('cala'); game.title();
gfx.buildPipeline(world.scene, world.camera); const size = () => { gfx.resize(innerWidth, innerHeight); world.resize(innerWidth / innerHeight); }; size(); addEventListener('resize', size);
let last = performance.now(), n = 0; const times = [];
window.solstrada = { gfx, world, game, lib, Pilot, scene: world.scene, camera: world.camera, times, async play(mode, stage, s, opts = {}) { await game.start(mode, { stage }); game.auto = true; game.pilot = new Pilot(1); if (s) { game.state = 'drive'; game.me.reset(s, opts.d || 0, opts.v ?? 72); game.cam.reset(); game.traffic.fill = true; } }, async skip(sec) { for (let i = 0; i < sec * 60; i++) { game.frame(1 / 60); if (i % 10 === 9) await new Promise((r) => requestAnimationFrame(r)); } } };
gfx.renderer.setAnimationLoop((t) => { const dt = Math.min(0.1, (t - last) / 1000); last = t; const a = performance.now(); if (!window.freeze) game.frame(dt); gfx.render(); times.push(performance.now() - a); if (++n === 3) window.__booted = true; });
