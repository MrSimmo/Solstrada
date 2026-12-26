// Drives every stage with the built-in pilot, no graphics, and reports times and trouble.
//   node tools/sim.mjs [stage] [car]
import { generate } from '../src/world/gen.js';
import { STAGES, ORDER } from '../src/track/stages.js';
import { buildRoads, FORK } from '../src/track/path.js';
import { Drive, Pilot, Route, SPECS } from '../src/game/drive.js';
import { LOOKS } from '../src/world/looks.js';

export function run(id, car = 'vela', { fork = 1, skill = 1, assist = 0.38, start } = {}) {
  const stage = STAGES[id], roads = buildRoads(stage), w = generate(id, { cols: 81 }), route = new Route(roads, w.barriers, w.colliders, stage.first), c = new Drive(car), p = new Pilot(skill);
  c.reset(start ?? (stage.first ? 200 : 18), 0, stage.first ? 0 : 62); c.turbo = 0.5;
  const goal = roads.finish ?? roads.trunk.len, n = {}, marks = []; let t = 0, top = 0, air = 0, off = 0; const dt = 1 / 120;
  while (t < 200) { c.step(dt, p.think(c, route, [], fork), route, { wet: LOOKS[id].wet, assist }); t += dt; top = Math.max(top, c.v); if (!c.grounded) air += dt; if (c.off) off += dt; for (const e of c.events) n[e.type] = (n[e.type] || 0) + 1; c.events.length = 0; if (!marks.length && c.s > goal / 2) marks.push(t); if (roads.left ? route.branch && c.s > FORK.mouth + 100 : c.s >= goal) break; if (!roads.left && c.s >= goal) break; if (!isFinite(c.s)) throw new Error('NaN'); }
  return { t, half: marks[0], top: top * 3.6, avg: c.dist / t * 3.6, air, off, n };
}
if (process.argv[1].endsWith('sim.mjs')) for (const id of process.argv[2] ? [process.argv[2]] : ORDER) for (const car of process.argv[3] ? [process.argv[3]] : Object.keys(SPECS)) { const r = run(id, car); console.log(id.padEnd(11), car.padEnd(8), `${r.t.toFixed(1)}s half ${r.half?.toFixed(1)} avg ${r.avg.toFixed(0)} top ${r.top.toFixed(0)} air ${r.air.toFixed(1)} off ${r.off.toFixed(1)}`, JSON.stringify(r.n)); }
