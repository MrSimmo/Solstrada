// Starts a Playwright browser from whatever build is in the local cache. The Playwright install
// next to this repo expects a different build number from the ones downloaded on this machine.
import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const pw = createRequire(import.meta.url)('playwright');
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const TAIL = {
  chromium: ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'],
  webkit: ['pw_run.sh'],
};

export function executable(engine) {
  if (!existsSync(cache)) return undefined;
  const builds = readdirSync(cache).filter((d) => d.startsWith(engine + '-')).sort((a, b) => b.split('-')[1] - a.split('-')[1]);
  for (const b of builds) for (const t of TAIL[engine]) { const p = join(cache, b, t); if (existsSync(p)) return p; }
  return undefined;
}

// ANGLE on Metal plus WebGPU, so headless runs use the real GPU.
export const chromiumArgs = ['--headless=new', '--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

export function launch(engine = 'chromium', options = {}) {
  const executablePath = executable(engine);
  return pw[engine].launch({ executablePath, ...(engine === 'chromium' ? { args: chromiumArgs } : {}), ...options });
}
