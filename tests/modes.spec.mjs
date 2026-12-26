import { test } from '@playwright/test';
import { boot, dark, expect, run, state } from './helpers.mjs';

for (const [name, side] of [['left', -1], ['right', 1]]) test(`AC1: Grand Tour, ${name} at every fork, reaches a destination and prints a postcard`, async ({ page }) => {
  const problems = await boot(page); await dark(page); // Relaxed, because traffic is random: on Standard the built-in driver loses about one tour in 24.
  await page.evaluate(async (s) => { const d = solstrada; d.store.data.level = 'relaxed'; await d.play('tour', 'cala'); d.game.fork = s; }, side);
  await run(page, 420, "d.ui.screen !== 'hud'"); const r = await state(page, '({ won: g.result.won, trail: g.result.trail, screen: d.ui.screen, saved: d.store.data.tours })');
  expect(r.won).toBe(true); expect(r.trail.length).toBe(4); expect(r.trail.at(-1)).toBe(side < 0 ? 'whitecrown' : 'aurora'); expect(r.saved[r.trail.at(-1)].time).toBeGreaterThan(150); expect(['front', 'results']).toContain(r.screen); expect(problems).toEqual([]);
});

test('AC1: the clock ends a tour that stops', async ({ page }) => {
  await boot(page); await dark(page); await page.evaluate(async () => { const d = solstrada; await d.play('tour', 'cala'); d.game.auto = false; d.game.pilot = null; }); await run(page, 60, "d.ui.screen === 'results'"); const r = await state(page, '({ won: g.result.won, text: document.querySelector("#s-results h2").textContent })'); expect(r.won).toBe(false); expect(r.text).toContain('Out of time');
});

test('AC1: Rival Race runs from the grid to a result', async ({ page }) => {
  const problems = await boot(page); await dark(page); await page.evaluate(() => solstrada.play('race', 'tramonto')); expect(await state(page, 'g.traffic.rivals.length')).toBe(11); expect(await state(page, 'g.rank')).toBe(12);
  await run(page, 130, "d.ui.screen === 'results'"); const r = await state(page, '({ rank: g.result.rank, saved: d.store.data.races.tramonto })'); expect(r.rank).toBeGreaterThanOrEqual(1); expect(r.rank).toBeLessThanOrEqual(12); expect(r.saved.rank).toBe(r.rank); expect(problems).toEqual([]);
});

test('AC1: Open Road keeps going past the last row of the map', async ({ page }) => {
  const problems = await boot(page); await dark(page); await page.evaluate(() => solstrada.play('open', 'neon')); const seen = []; for (let i = 0; i < 3; i++) { const now = await state(page, 'g.stage.id'); seen.push(now); await run(page, 110, `g.stage.id !== '${now}'`); } expect(new Set(seen).size).toBe(3); expect(seen[1] === 'cala' || seen[1] === 'redgate').toBe(true); expect(await state(page, 'g.clock')).toBe(Infinity); expect(problems).toEqual([]);
});

test('AC2: keyboard drives, drifts, uses turbo and works the menus', async ({ page }) => {
  await boot(page); await page.keyboard.press('Enter'); await expect(page.locator('#s-tour')).toBeVisible(); await expect(page.locator('#b-tour')).toBeFocused(); await page.keyboard.press('Enter'); await expect(page.locator('#hud')).toBeVisible(); await dark(page);
  await page.keyboard.down('ArrowUp'); await run(page, 9); expect(await state(page, 'g.me.v')).toBeGreaterThan(30); await page.evaluate(() => solstrada.game.me.reset(560, 0, 66)); await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowDown'); await run(page, 0.4); expect(await state(page, 'g.me.drift')).toBe(1); await page.keyboard.up('ArrowDown'); await page.keyboard.up('ArrowRight');
  await page.evaluate(() => { solstrada.game.me.reset(420, 0, 60); solstrada.game.me.turbo = 1; }); await page.keyboard.down('Space'); await run(page, 0.5); expect(await state(page, 'g.me.boosting')).toBe(true); await page.keyboard.up('Space'); await page.keyboard.press('Escape'); await expect(page.locator('#s-pause')).toBeVisible(); await page.keyboard.press('Enter'); await expect(page.locator('#hud')).toBeVisible(); expect(await state(page, 'g.paused')).toBe(false);
});

test('AC2: a gamepad drives and works the menus', async ({ page }) => {
  await boot(page, 'tier=low', { init: () => { const pad = window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad]; } });
  const press = async (i) => { await page.evaluate((k) => { pad.buttons[k] = { pressed: true, value: 1 }; }, i); await page.waitForTimeout(120); await page.evaluate((k) => { pad.buttons[k] = { pressed: false, value: 0 }; }, i); await page.waitForTimeout(120); };
  await press(13); await page.evaluate(() => document.querySelector('#s-title .stamp').focus()); await press(0); await expect(page.locator('#s-tour')).toBeVisible(); await press(0); await expect(page.locator('#hud')).toBeVisible({ timeout: 10_000 }); await dark(page);
  await page.evaluate(() => { pad.buttons[7] = { pressed: true, value: 1 }; pad.axes[0] = 0.6; }); await run(page, 8); const r = await state(page, '({ v: g.me.v, x: g.me.steer, dev: d.input.device })'); expect(r.v).toBeGreaterThan(20); expect(r.x).toBeGreaterThan(0.2); expect(r.dev).toBe('pad'); await press(9); await expect(page.locator('#s-pause')).toBeVisible(); await press(1); await press(0);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  test('AC2: thumbs drive, brake and boost; the menus work by tapping', async ({ page }) => {
    await boot(page); await page.locator('#s-title .stamp').tap(); await page.locator('#b-tour').tap(); await expect(page.locator('#touch')).toBeVisible({ timeout: 10_000 }); await dark(page); await run(page, 8); expect(await state(page, 'g.me.v')).toBeGreaterThan(25); // gas is automatic
    const c = await page.context().newCDPSession(page), send = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); await send('touchStart', [{ x: 150, y: 300, id: 1 }]); await send('touchMove', [{ x: 215, y: 300, id: 1 }]); await run(page, 0.3); expect(await state(page, 'd.input.touch.x')).toBeGreaterThan(0.9); expect(await state(page, 'g.me.steer')).toBeGreaterThan(0.5);
    const b = await page.locator('#t-turbo').boundingBox(); await page.evaluate(() => { solstrada.game.me.reset(420, 0, 60); solstrada.game.me.turbo = 1; }); await send('touchStart', [{ x: 215, y: 300, id: 1 }, { x: b.x + 40, y: b.y + 40, id: 2 }]); await run(page, 0.3); expect(await state(page, 'g.me.boosting')).toBe(true); await send('touchEnd', []); await run(page, 0.3); expect(await state(page, 'd.input.touch.x')).toBe(0); expect(await state(page, 'g.me.boosting')).toBe(false);
    await page.locator('#b-pause').tap(); await expect(page.locator('#s-pause')).toBeVisible(); await expect(page.locator('#touch')).toBeHidden();
  });
});
