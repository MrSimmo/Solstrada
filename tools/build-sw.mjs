// Regenerates the precache list in sw.js from the files that make up the game.
// Run after any change to a shipped file: npm run sw
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const SHIP = ['index.html', 'manifest.webmanifest', 'css', 'src', 'vendor', 'assets'];
const SKIP = /(\.DS_Store|LICENSE|OFL\.txt|\.map)$/;

export function shippedFiles() {
  const out = [];
  const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f)); else if (!SKIP.test(p)) out.push(relative(root, p).split('\\').join('/')); };
  for (const s of SHIP) walk(join(root, s));
  return out;
}

export function precache() {
  const files = shippedFiles(), h = createHash('sha256');
  for (const f of files) h.update(f).update('\0').update(readFileSync(join(root, f)));
  return { version: h.digest('hex').slice(0, 12), files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version, files } = precache(), path = join(root, 'sw.js');
  const block = `/* precache:start */\nconst VERSION = '${version}';\nconst FILES = ${JSON.stringify(files, null, 1)};\n/* precache:end */`;
  const src = readFileSync(path, 'utf8');
  writeFileSync(path, src.replace(/\/\* precache:start \*\/[\s\S]*?\/\* precache:end \*\//, () => block));
  console.log(`sw.js: ${files.length} files, version ${version}, ${(files.reduce((a, f) => a + statSync(join(root, f)).size, 0) / 1e6).toFixed(1)} MB`);
}
