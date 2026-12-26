// The engine iPhones and iPads use.
import { test } from '@playwright/test';
import { executable } from '../tools/browser.mjs';
import { boot, expect, state } from './helpers.mjs';
test.use({ browserName: 'webkit', launchOptions: { executablePath: executable('webkit') } });
test('WebKit starts, drives and changes stage', async ({ page }) => { const problems = await boot(page, 'tier=low'); await page.evaluate(() => solstrada.play('tour', 'cala', 4480)); await page.waitForFunction(() => solstrada.game.stage.id !== 'cala', null, { timeout: 40_000 }); expect(await state(page, 'g.me.v')).toBeGreaterThan(20); expect(problems.filter((p) => !/Service Worker/i.test(p))).toEqual([]); });
