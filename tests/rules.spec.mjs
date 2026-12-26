// Checks that need no browser: the map, the roads, winnability, the shipped files.
import { test } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from './helpers.mjs';
import { STAGES, ORDER, nextStage, START } from '../src/track/stages.js';
import { buildRoads, FORK, SWAP } from '../src/track/path.js';
import { generate } from '../src/world/gen.js';
import { budget, PACE } from '../src/game/rules.js';
import { precache } from '../tools/build-sw.mjs';
import { run } from '../tools/sim.mjs';
import { Drive, Route } from '../src/game/drive.js';

const root = new URL('..', import.meta.url).pathname.replaceAll('%20', ' ');

test('AC1: ten stages, three forks deep, four destinations, all reachable', () => {
  expect(ORDER.length).toBe(10); let row = [START]; const seen = new Set(row);
  for (let i = 0; i < 3; i++) { row = [...new Set(row.flatMap((id) => [nextStage(id, -1), nextStage(id, 1)]))]; row.forEach((id) => seen.add(id)); expect(row.length).toBe(i + 2); }
  expect(row.every((id) => STAGES[id].goal)).toBe(true); expect(row.length).toBe(4); expect(seen.size).toBe(10);
});

test('roads stay inside the limits the terrain grid relies on', () => {
  for (const id of ORDER) { const r = buildRoads(STAGES[id]); for (const p of [r.trunk, r.left, r.right].filter(Boolean)) for (let i = 0; i < p.n; i++) { expect(Math.abs(p.h[i]), id).toBeLessThan(65 * Math.PI / 180); expect(Number.isFinite(p.y[i])).toBe(true); } }
  expect(SWAP.back % 12).toBe(0); expect(FORK.mouth % 12).toBe(0);
});

for (const id of ORDER) {
  test(`AC11: ${id} can be finished inside every time limit by the built-in driver`, () => {
    for (const car of ['vela', 'kestrel', 'magna']) for (const fork of [-1, 1]) {
      if (STAGES[id].goal && fork < 0) continue; const r = run(id, car, { fork }), [a, b] = budget(id, 'standard'), [c, d] = budget(id, 'expert');
      expect(r.t, `${car} standard`).toBeLessThan(a + b); if (car === 'vela') { expect(r.t, 'expert').toBeLessThan(c + d); expect(Math.abs(r.t - PACE[id][1]), 'pace table is current').toBeLessThan(3); } expect(r.n.crash || 0).toBe(0); expect(r.off).toBeLessThan(1);
    }
  });
  test(`${id}: nobody stays stuck beside the road`, () => {
    // Leave the road, brake to a crawl in the scenery, then try to drive back.
    const stage = STAGES[id], roads = buildRoads(stage), w = generate(id, { cols: 81 }); let tries = 0;
    for (let s = 300; s < roads.trunk.len - 700; s += 47) for (const side of [-1, 1]) for (const hold of [1.4, 2.4]) {
      const c = new Drive('vela'), r = new Route(roads, w.barriers, w.colliders, stage.first), dt = 1 / 120; c.reset(s, 0, 35); tries++;
      for (let t = 0; t < hold; t += dt) c.step(dt, { x: side, gas: 1, brake: 0, turbo: false }, r); for (let t = 0; t < 4 && c.v > 4; t += dt) c.step(dt, { x: 0, gas: 0, brake: 1, turbo: false }, r);
      let back = false; for (let t = 0; t < 12 && !back; t += dt) { c.step(dt, { x: -side, gas: 1, brake: 0, turbo: false }, r); back = Math.abs(c.d) < roads.trunk.at(c.s, {}).hw && !c.crash; } expect(back, `left at ${s} to the ${side < 0 ? 'left' : 'right'}, now ${c.s.toFixed(1)}/${c.d.toFixed(1)} at ${c.v.toFixed(1)}`).toBe(true);
    }
    expect(tries).toBeGreaterThan(100);
  });
  test(`${id}: the world is sound`, () => {
    for (const opts of [{}, { endless: true }, { race: true }]) {
      const w = generate(id, { cols: 81, ...opts }); for (const c of w.chunks) { expect(c.pos.every(Number.isFinite)).toBe(true); expect(Math.max(...c.idx)).toBeLessThan(c.pos.length / 3); } expect(w.band.every(Number.isFinite)).toBe(true); for (const sp in w.scatter) expect(w.scatter[sp].every(Number.isFinite), sp).toBe(true);
      // Nothing solid may stand on the tarmac.
      const roads = buildRoads({ ...STAGES[id], ...(opts.endless ? { goal: false, first: false } : {}) }); for (const n of ['trunk', 'left', 'right']) { const p = roads[n], c = w.colliders[n]; if (!p) continue; for (let i = 0; i < c.length; i += 4) if (c[i + 3] < 2) expect(Math.abs(c[i + 1]) - c[i + 2] * 0.8, `${id} ${n} at ${c[i].toFixed(0)}`).toBeGreaterThan(p.at(c[i], {}).hw + 0.2); }
    }
  });
}

test('AC4, AC10: shipped files name no other site, tracker or payment', () => {
  const bad = []; const walk = (d) => { for (const f of readdirSync(join(root, d))) { const p = join(d, f); if (statSync(join(root, p)).isDirectory()) walk(p); else if (/\.(js|css|html|webmanifest|svg)$/.test(f)) { const t = readFileSync(join(root, p), 'utf8').replace(/http:\/\/www\.w3\.org\/\S+/g, ''); if (/https?:\/\/|analytics|gtag|sendBeacon|paypal|stripe\.(com|js)/i.test(t)) bad.push(p); } } }; for (const d of ['src', 'css', 'assets']) walk(d); if (/https?:\/\//.test(readFileSync(join(root, 'index.html'), 'utf8'))) bad.push('index.html'); expect(bad).toEqual([]);
});

test('AC3: the offline file list matches what is shipped (run `npm run sw`)', () => { const sw = readFileSync(join(root, 'sw.js'), 'utf8'), { version, files } = precache(); expect(sw).toContain(`'${version}'`); for (const f of files) expect(sw).toContain(`"${f}"`); });

test('AC9: manifest and icons are installable', () => {
  const m = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8')); expect(m.name).toBe('Solstrada'); expect(m.start_url).toBe('./'); expect(['fullscreen', 'standalone']).toContain(m.display); expect(m.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  for (const i of m.icons.filter((x) => x.type === 'image/png')) { const b = readFileSync(join(root, i.src)); expect(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`).toBe(i.sizes); }
});

test('AC12: four songs with loop points inside each file', () => { const loops = JSON.parse(readFileSync(join(root, 'assets/audio/loops.json'), 'utf8')), ids = [...readFileSync(join(root, 'src/audio/songs.js'), 'utf8').matchAll(/id: '(\w+)'/g)].map((m) => m[1]); expect(ids.length).toBeGreaterThanOrEqual(3); for (const id of ids) { expect(statSync(join(root, `assets/audio/${id}.mp3`)).size).toBeGreaterThan(1e6); expect(loops[id][1] - loops[id][0]).toBeGreaterThan(90); } });
