// Static file server for local play, tests and other devices on the network.
//   node tools/serve.mjs [port] [base] [--lan]
// `base` mimics a GitHub Pages project path, e.g. /solstrada/
// `--lan` lets other devices in. With a certificate in .lan/ it also serves HTTPS, which
// browsers require for WebGPU and offline install anywhere but localhost (README, "Other devices").
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { hostname, networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHIP } from './build-sw.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const lan = args.includes('--lan');
const [port = '8123', base = '/'] = args.filter((a) => !a.startsWith('--'));
const HTTPS_PORT = 8443;
// Only the game itself: the folder also holds git history, tickets and the certificate key.
const PUBLIC = new Set([...SHIP, 'sw.js']);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8',
};

async function handle(req, res) {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith(base)) { res.writeHead(404).end('not found'); return; }
    const file = resolve(root, './' + (path.slice(base.length) || 'index.html'));
    if (!file.startsWith(root + sep) || !PUBLIC.has(file.slice(root.length + 1).split(sep)[0]) || !(await stat(file)).isFile()) { res.writeHead(404).end('not found'); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}

const hosts = ['localhost'];
if (lan) {
  hosts.push(hostname());
  for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) hosts.push(a.address);
}
const listen = (server, scheme, p) => server.listen(Number(p), lan ? '0.0.0.0' : '127.0.0.1', () => { for (const h of hosts) console.log(`${scheme}://${h}:${p}${base}`); });

listen(createServer(handle), 'http', port);
const cert = join(root, '.lan/cert.pem'), key = join(root, '.lan/key.pem');
if (lan && existsSync(cert) && existsSync(key)) listen(createSecureServer({ cert: readFileSync(cert), key: readFileSync(key) }, handle), 'https', HTTPS_PORT);
else if (lan) console.log('No certificate in .lan/, so HTTP only: other devices get WebGL 2 and no offline install.');
