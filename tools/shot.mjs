// Screenshot helper for visual review; takes several views at once in one browser.
//   node tools/shot.mjs 'out.png|<query>|<js to run once the game is up>' ...
// The js runs in an async function with `d` = window.dev or window.solstrada. Environment: W, H, DPR, ENGINE, PORT, TOUCH, SAVE.
import { launch } from './browser.mjs';
const V = process.env;
const jobs = process.argv.slice(2).map((a) => { const [out, query = '', js = ''] = a.split('|'); return { out, query, js }; });
const browser = await launch(V.ENGINE || 'chromium');
for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(async ({ out, query, js }) => {
  const size = out.match(/(\d+)x(\d+)/);
  const ctx = await browser.newContext({ viewport: { width: +(size ? size[1] : V.W || 1280), height: +(size ? size[2] : V.H || 720) }, deviceScaleFactor: +(V.DPR || 1), hasTouch: !!V.TOUCH, isMobile: !!V.TOUCH && V.ENGINE !== 'webkit', serviceWorkers: 'block' });
  const page = await ctx.newPage(), logs = [];
  if (V.SAVE) await page.addInitScript((s) => localStorage.setItem('solstrada/save', s), V.SAVE);
  page.on('console', (m) => { if (m.type() !== 'log' || V.LOG) logs.push(m.type() + ': ' + m.text().slice(0, +(V.LOGLEN || 700))); });
  // A page error before the game is up ends the wait at once.
  let fail; const failed = new Promise((_, r) => { fail = r; }); failed.catch(() => {});
  page.on('pageerror', (e) => { logs.push('pageerror: ' + (e.stack || e.message).slice(0, 900)); fail(new Error('page error')); });
  await page.goto(`http://localhost:${V.PORT || 8123}/?${query}`);
  let res = '';
  try {
    await Promise.race([failed, page.waitForFunction(() => window.__booted || document.querySelector('#boot.failed'), null, { timeout: 25000 })]);
    if (js) res = await Promise.race([failed, page.evaluate(`(async () => { const d = window.solstrada || window.dev; const raf = () => new Promise((r) => requestAnimationFrame(r)), wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${js} })()`)]);
    await page.waitForTimeout(+(V.WAIT || 700));
  } catch (e) { logs.push('stopped: ' + e.message.slice(0, 400)); }
  await page.screenshot({ path: out });
  console.log(out.split('/').pop(), res === undefined || res === '' ? '' : JSON.stringify(res));
  if (logs.length) console.log([...new Set(logs)].slice(0, 4).map((l) => l.split('\n').slice(0, 5).join('\n')).join('\n'));
  await ctx.close();
}));
await browser.close();
