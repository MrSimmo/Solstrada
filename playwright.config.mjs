import { defineConfig } from '@playwright/test';
import { chromiumArgs, executable } from './tools/browser.mjs';

// Served from a sub-path, as GitHub Pages serves a project site.
export const PORT = 8125, BASE = '/solstrada/';

export default defineConfig({
  testDir: './tests', testMatch: '*.spec.mjs', fullyParallel: true,
  // Browser tests drive the real GPU; more workers than this starve each other.
  workers: 6, timeout: 60_000, reporter: [['list']], outputDir: 'test-results',
  use: { baseURL: `http://localhost:${PORT}${BASE}`, browserName: 'chromium', viewport: { width: 960, height: 540 }, serviceWorkers: 'block', launchOptions: { executablePath: executable('chromium'), args: chromiumArgs }, trace: 'off' },
  webServer: { command: `"${process.execPath}" tools/serve.mjs ${PORT} ${BASE}`, url: `http://localhost:${PORT}${BASE}`, reuseExistingServer: true },
});
