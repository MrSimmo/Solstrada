// Renders the radio's songs and encodes them: assets/audio/<id>.mp3, plus loop points.
//   node tools/bake-music.mjs [song …]     One worker thread per song.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../assets/audio/', import.meta.url));
if (!isMainThread) {
  const { SCORES } = await import('./music/songs.mjs'), { SR } = await import('./music/synth.mjs'), id = workerData, { bus, loop } = SCORES[id](), pcm = new Int16Array(bus.n * 2);
  // Around the loop's end the sound is what surrounds the loop's start, for longer than any
  // decoder's delay (tens of milliseconds), so the jump cannot be heard whichever way it falls.
  { const a = Math.round(loop[0] * SR), b = Math.round(loop[1] * SR), n = Math.round(0.14 * SR), f = Math.round(0.05 * SR); for (const c of [bus.l, bus.r]) for (let i = -n; i < n; i++) { const w = Math.min(1, (n - Math.abs(i)) / f); c[b + i] = c[b + i] * (1 - w) + c[a + i] * w; } }
  let peak = 0, sum = 0;
  for (let i = 0; i < bus.n; i++) { const l = bus.l[i], r = bus.r[i]; peak = Math.max(peak, Math.abs(l), Math.abs(r)); sum += l * l + r * r; const d = (Math.random() - Math.random()) / 32768; pcm[i * 2] = Math.max(-1, Math.min(1, l + d)) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r + d)) * 32767; }
  const raw = join(tmpdir(), `solstrada-${id}.pcm`); writeFileSync(raw, Buffer.from(pcm.buffer)); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(SR), '-ac', '2', '-i', raw, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '5', `${out}${id}.mp3`]); rmSync(raw);
  parentPort.postMessage({ id, loop, sec: bus.n / SR, peak, rms: Math.sqrt(sum / bus.n / 2) }); process.exit(0);
}
mkdirSync(out, { recursive: true });
const want = process.argv.slice(2).length ? process.argv.slice(2) : ['costa', 'overdrive', 'cassette', 'fireworks'], file = out + 'loops.json', loops = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
await Promise.all(want.map((id) => new Promise((res, rej) => new Worker(new URL(import.meta.url), { workerData: id }).once('message', (r) => { loops[id] = r.loop.map((v) => +v.toFixed(5)); console.log(id, `${r.sec.toFixed(0)} s, loop ${r.loop.map((v) => v.toFixed(2)).join('–')}, peak ${r.peak.toFixed(2)}, rms ${(20 * Math.log10(r.rms)).toFixed(1)} dB`); res(); }).once('error', rej))));
writeFileSync(file, JSON.stringify(loops) + '\n');
