import { test } from '@playwright/test';
import { boot, dark, expect, run, state } from './helpers.mjs';

test('AC4: every request stays inside the folder the game is served from', async ({ page, baseURL }) => { const out = []; page.on('request', (r) => { if (!r.url().startsWith(baseURL) && !/^(data|blob):/.test(r.url())) out.push(r.url()); }); const problems = await boot(page); await page.mouse.click(300, 100); await page.waitForTimeout(800); expect(out).toEqual([]); expect(problems).toEqual([]); });

test('AC5: WebGPU when there is one, WebGL 2 when there is not', async ({ page, browser, baseURL }) => {
  const a = await boot(page, 'tier=high'); expect(await state(page, 'd.gfx.isWebGPU')).toBe(true); expect(await state(page, 'd.gfx.tier.ssr')).toBe(true); expect(a).toEqual([]);
  const c = await browser.newContext({ baseURL, viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }), p = await c.newPage(), b = await boot(p, 'webgl'); expect(await state(p, 'd.gfx.isWebGPU')).toBe(false); await p.evaluate(() => solstrada.play('open', 'thunder', 900)); await p.waitForTimeout(700); expect(b).toEqual([]);
  // The picture is not blank.
  const px = await p.evaluate(async () => { await new Promise((r) => requestAnimationFrame(r)); const c2 = document.createElement('canvas'); c2.width = c2.height = 16; const g = c2.getContext('2d'); return new Promise((done) => { solstrada.ui.photo = (u) => { const i = new Image(); i.onload = () => { g.drawImage(i, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; let lo = 255, hi = 0; for (let k = 0; k < d.length; k += 4) { lo = Math.min(lo, d[k + 1]); hi = Math.max(hi, d[k + 1]); } done(hi - lo); }; i.src = u; }; solstrada.game.wantShot = true; }); }); expect(px).toBeGreaterThan(40); await c.close();
});

test('AC5: resolution drops when frames are slow and comes back', async ({ page }) => { await boot(page, 'tier=high'); const r = await page.evaluate(() => { const g = solstrada.governor, x = solstrada.gfx; g.off = false; g.reset(); const s = [x.dynamicScale]; // A GPU that needs time in proportion to the pixels drawn, then one that is suddenly quicker.
  const play = (n, full) => { for (let i = 0; i < n; i++) g.sample(1 / Math.min(60, full / x.dynamicScale ** 2), true); }; play(700, 34); s.push(x.dynamicScale); g.ceiling = 1; play(9000, 200); s.push(x.dynamicScale); return s; }); expect(r[0]).toBe(1); expect(r[1]).toBeLessThan(0.85); expect(r[2]).toBeGreaterThan(r[1]); });

test('AC5: the tier can be changed in settings and is remembered', async ({ page }) => { await boot(page, ''); await page.getByRole('button', { name: 'Settings' }).click(); await page.locator('#set-b select').first().selectOption('medium'); await page.waitForFunction(() => window.__booted && solstrada.gfx.tierName === 'medium', null, { timeout: 40_000 }); expect(await state(page, 'd.store.data.tier')).toBe('medium'); });

test('AC8: progress survives a reload', async ({ page }) => { await boot(page); await page.evaluate(() => { const s = solstrada.store; s.data.races.cala = { rank: 2, time: 61.5 }; s.data.tours.neon = { time: 280, points: 60000, grade: 'B', date: 1 }; s.data.car = 'magna'; s.saveCard('neon', 'data:image/jpeg;base64,/9j/4AAQ'); s.write(); }); await page.reload(); await page.waitForFunction(() => window.__booted); const r = await state(page, '({ r: d.store.data.races.cala, t: d.store.data.tours.neon.grade, car: g.car.name, card: d.store.card("neon") })'); expect(r).toEqual({ r: { rank: 2, time: 61.5 }, t: 'B', car: 'magna', card: 'data:image/jpeg;base64,/9j/4AAQ' }); await page.getByRole('button', { name: 'Postcards' }).click(); await expect(page.locator('.slot.have')).toHaveCount(1); await expect(page.locator('.slot:not(.have)')).toHaveCount(3); });

for (const [name, save] of [['nonsense', '{{{'], ['wrong types', '{"car":7,"paint":"red","races":[1],"tours":{"neon":"x","moon":{"time":1}},"music":"loud","v":99}'], ['null', 'null'], ['extremes', '{"paint":1e99,"song":-5,"view":44,"music":1e9,"races":{"cala":{"rank":-3,"time":1e300}}}']]) test(`AC8: a damaged save (${name}) does not stop the game`, async ({ page }) => { const problems = await boot(page, 'tier=low', { save }); await page.evaluate(() => solstrada.play('race', 'cala')); await run(page, 5); expect(await state(page, 'd.ui.screen')).toBe('hud'); expect(problems).toEqual([]); });

test('AC8: blocked storage does not stop the game', async ({ page }) => { const problems = await boot(page, 'tier=low', { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); } }); await page.evaluate(() => solstrada.play('tour', 'cala')); expect(await state(page, 'd.ui.screen')).toBe('hud'); expect(problems).toEqual([]); });

test('AC12: music and effects have their own volumes', async ({ page }) => { await boot(page); await page.mouse.click(300, 100); await page.waitForFunction(() => solstrada.audio.songSrc, null, { timeout: 15_000 }); await page.getByRole('button', { name: 'Settings' }).click(); const [m, s] = [page.locator('#set-a input[type=range]').nth(0), page.locator('#set-a input[type=range]').nth(1)]; await m.fill('0'); await s.fill('100'); await page.waitForTimeout(400); const r = await state(page, '({ m: d.audio.music.gain.value, s: d.audio.fx.gain.value, saved: d.store.data.music })'); expect(r.m).toBeLessThan(0.01); expect(r.s).toBeGreaterThan(0.9); expect(r.saved).toBe(0); });

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('AC3: after one visit the game plays with no network, twenty years later', async ({ page, context }) => {
    await boot(page); await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30_000 }); const n = await page.evaluate(async () => { const k = (await caches.keys()).find((x) => x.startsWith('solstrada-')); return (await (await caches.open(k)).keys()).length; }); expect(n).toBeGreaterThan(80);
    await context.setOffline(true); await page.clock.install({ time: new Date('2046-12-26') }).catch(() => {}); const failed = []; page.on('requestfailed', (r) => failed.push(r.url())); const p2 = await context.newPage(), problems = await boot(p2); p2.on('requestfailed', (r) => failed.push(r.url()));
    await p2.mouse.click(300, 100); await dark(p2); await p2.evaluate(() => solstrada.play('tour', 'cala')); await run(p2, 90, "g.stage.id !== 'cala'"); expect(await state(p2, 'g.stage.id')).not.toBe('cala'); await p2.waitForFunction(() => solstrada.audio.songSrc, null, { timeout: 15_000 }); expect(failed).toEqual([]); expect(problems).toEqual([]);
  });
});

test('a stage is let go once it is behind: no growth over a long Open Road drive', async ({ page }) => {
  await boot(page); await page.evaluate(() => solstrada.play('open', 'redgate')); await page.evaluate(() => { const w = solstrada.world.current; window.refs = Object.fromEntries(Object.entries({ stage: w, data: w.data, ground: w.ground.chunks[3], road: w.road.meshes[5], plants: w.flora.sets[0].meshes[0].mesh, signs: w.signs.list[0], group: w.group }).map(([k, v]) => [k, new WeakRef(v)])); solstrada.governor.off = true; });
  // Drawing has to run here: it is the renderer that would hold on.
  for (let i = 0; i < 2; i++) await page.evaluate(async () => { const g = solstrada.game, now = g.stage.id; for (let k = 0; k < 9000 && g.stage.id === now; k++) { g.frame(1 / 60); if (k % 60 === 59) await new Promise((r) => requestAnimationFrame(r)); if (g.next && !g.next.ready && g.me.s > 380) await new Promise((r) => setTimeout(r, 20)); } for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r)); });
  const c = await page.context().newCDPSession(page); await c.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(150); await c.send('HeapProfiler.collectGarbage'); expect(await page.evaluate(() => Object.keys(refs).filter((k) => refs[k].deref()))).toEqual([]);
});
