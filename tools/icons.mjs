// Renders assets/icons/*.png from icon.svg. Usage: node tools/icons.mjs
import { readFileSync } from 'node:fs';
import { launch } from './browser.mjs';
const dir = new URL('../assets/icons/', import.meta.url).pathname.replaceAll('%20', ' '), svg = readFileSync(dir + 'icon.svg', 'utf8'), browser = await launch('chromium');
for (const [name, size, pad, bg] of [['icon-192', 192, 0, 'transparent'], ['icon-512', 512, 0, 'transparent'], ['icon-maskable-512', 512, 64, '#00a9b4'], ['apple-touch-icon', 180, 8, '#00a9b4']]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:${bg};padding:${pad}px;box-sizing:border-box;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${size - pad * 2}" height="${size - pad * 2}" `)}</body>`);
  await page.screenshot({ path: `${dir}${name}.png`, omitBackground: bg === 'transparent' }); await page.close();
}
await browser.close();
