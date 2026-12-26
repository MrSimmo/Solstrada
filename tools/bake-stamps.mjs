// Photographs each stage from the running game for the stamps in the menus: assets/stages/<id>.jpg
//   node tools/bake-stamps.mjs [stage …]      (needs `npm start` running)
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { launch } from './browser.mjs';
// Where to stand: road position, seconds of driving first, side to face.
const SPOTS = { cala: [430, 1.2], vigna: [860, 1], redgate: [1250, 1], elder: [900, 1], marsh: [900, 1], thunder: [1180, 1], whitecrown: [1000, 1], tramonto: [2700, 1], neon: [470, 1], aurora: [2000, 1] };
const out = new URL('../assets/stages/', import.meta.url).pathname.replaceAll('%20', ' '); mkdirSync(out, { recursive: true });
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPOTS), browser = await launch('chromium');
const work = [...ids]; await Promise.all([0, 1, 2].map(async () => {
  for (let id; (id = work.shift()); ) {
    const page = await (await browser.newContext({ viewport: { width: 960, height: 640 }, serviceWorkers: 'block' })).newPage(); await page.goto(`http://localhost:${process.env.PORT || 8123}/?tier=ultra`); await page.waitForFunction(() => window.__booted, null, { timeout: 40000 });
    await page.evaluate(async ([id, s, t]) => { const d = solstrada; await d.play('open', id); document.querySelector('#hud').style.visibility = 'hidden'; d.game.me.reset(s, 1.4, 60); d.game.cam.view = 1; d.game.cam.reset(); d.game.traffic.clear(); d.game.traffic.density = 0; await d.skip(t); d.game.me.boosting = false; for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r)); }, [id, ...SPOTS[id]]);
    await page.waitForTimeout(300); const png = `${out}${id}.png`; await page.screenshot({ path: png }); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=480:320:flags=lanczos', '-q:v', '4', `${out}${id}.jpg`]); execFileSync('rm', [png]); await page.context().close(); console.log(id);
  }
}));
await browser.close();
