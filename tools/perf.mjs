// Frame-time benchmark with the frame-rate cap off: drives part of each stage with the pilot.
//   node tools/perf.mjs [w] [h] [dpr] [query] [stage,stage…]
// Stages run one after another in one browser, because they would compete for the same GPU.
import { launch, chromiumArgs } from './browser.mjs';
const [w = '1920', h = '1080', dpr = '1', query = '', only = ''] = process.argv.slice(2);
const browser = await launch('chromium', { args: [...chromiumArgs, '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, serviceWorkers: 'block' })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${process.env.PORT || 8123}/?${query}`);
await page.waitForFunction(() => window.__booted, null, { timeout: 40000 });
console.log(await page.evaluate(() => ({ webgpu: solstrada.gfx.isWebGPU, tier: solstrada.gfx.tierName, size: solstrada.gfx.renderer.domElement.width + 'x' + solstrada.gfx.renderer.domElement.height })));
console.log('stage        avg    p95    p99    max   js   draws   Mtris');
for (const id of only ? only.split(',') : ['cala', 'vigna', 'redgate', 'elder', 'marsh', 'thunder', 'whitecrown', 'tramonto', 'neon', 'aurora']) {
  const r = await page.evaluate(async (stage) => {
    const d = solstrada; await d.play('race', stage, 900); if (d.governor) d.governor.off = true;
    const t = []; let last = performance.now(); await new Promise((done) => { let warm = 40; const tick = (n) => { const dt = n - last; last = n; if (warm-- < 0) t.push(dt); t.length < 300 ? requestAnimationFrame(tick) : done(); }; requestAnimationFrame(tick); });
    const js = d.times.slice(-280).reduce((a, b) => a + b, 0) / 280, i = d.gfx.renderer.info.render; t.sort((a, b) => a - b);
    return { avg: t.reduce((a, b) => a + b, 0) / t.length, p95: t[(t.length * 0.95) | 0], p99: t[(t.length * 0.99) | 0], max: t.at(-1), js, draws: i.drawCalls ?? i.calls, tris: i.triangles };
  }, id);
  console.log(id.padEnd(11), r.avg.toFixed(2).padStart(5), r.p95.toFixed(1).padStart(6), r.p99.toFixed(1).padStart(6), r.max.toFixed(0).padStart(5), r.js.toFixed(1).padStart(5), String(r.draws).padStart(6), (r.tris / 1e6).toFixed(2).padStart(7));
}
await browser.close();
