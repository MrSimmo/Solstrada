import { expect } from '@playwright/test';
export { expect };

// Opens the game and collects anything that goes wrong on the page.
export async function boot(page, query = 'tier=low', { save, init } = {}) {
  const problems = []; page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  if (save !== undefined) await page.addInitScript((s) => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('solstrada/save', s); } }, typeof save === 'string' ? save : JSON.stringify(save)); if (init) await page.addInitScript(init);
  await page.goto('./?' + query); await page.waitForFunction(() => window.__booted || document.querySelector('#boot.failed'), null, { timeout: 40_000 });
  await page.waitForFunction(() => document.getElementById('boot').hidden || document.querySelector('#boot.failed'), null, { timeout: 5000 }).catch(() => {});
  return problems;
}
// Turns drawing off, so rules can be played through many times faster than real time.
export const dark = (page) => page.evaluate(() => { solstrada.gfx.render = () => {}; solstrada.governor.off = true; });
// Runs the game forward. Yields often enough for stage loading to finish.
export const run = (page, seconds, until = 'false') => page.evaluate(async ([s, u]) => { const d = solstrada, g = d.game, done = new Function('d', 'g', 'return ' + u); for (let i = 0; i < s * 60 && !done(d, g); i++) { g.frame(1 / 60); if (i % 20 === 19) await new Promise((r) => setTimeout(r)); if (g.next && !g.next.ready && g.me.s > 380) await new Promise((r) => setTimeout(r, 30)); } return { screen: d.ui.screen, stage: g.stage.id, s: g.me.s, v: g.me.v }; }, [seconds, until]);
export const state = (page, code) => page.evaluate(`(() => { const d = solstrada, g = d.game; return ${code}; })()`);
