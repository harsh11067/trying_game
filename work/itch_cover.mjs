// node work/itch_cover.mjs <frame.jpg> <out.png> [objectPositionX%] [titleTop px] — a 1260×1000 itch.io cover: a still with the title
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const [img, out, ox = '0%', top = '70'] = process.argv.slice(2);
const F = '/home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-';
const faces = ['latin', 'latin-ext', 'japanese'].flatMap((s) => [500, 700].map((w) => `@font-face { font-family: 'SM ${s}'; font-weight: ${w}; src: url('file://${F}${s}-${w}-normal.woff2'); }`)).join('\n');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${faces}
* { margin: 0; } html, body { width: 1260px; height: 1000px; overflow: hidden; background: #120d09; }
img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: ${ox} 50%; }
.shade { position: absolute; inset: 0; background: linear-gradient(rgba(12, 8, 18, 0.42), rgba(12, 8, 18, 0) 42%); }
.t { position: absolute; left: 0; right: 0; top: ${top}px; text-align: center; color: #f6ecdc; font-family: 'SM latin', 'SM latin-ext', 'SM japanese', serif; text-shadow: 0 3px 26px rgba(10, 6, 14, 0.7), 0 0 3px rgba(10, 6, 14, 0.5); }
.jp { font-size: 40px; font-weight: 500; letter-spacing: 0.34em; margin-left: 0.34em; color: #efe2f6; }
.big { font-size: 168px; font-weight: 700; line-height: 1.02; letter-spacing: 0.015em; }
.sub { font-size: 40px; font-weight: 500; letter-spacing: 0.06em; margin-top: 6px; }
</style></head><body><img src="file://${path.resolve(img)}"><div class="shade"></div><div class="t"><p class="jp" lang="ja">夕暮れ</p><p class="big">Yūgure</p><p class="sub">a valley at dusk</p></div></body></html>`;
const tmp = path.join(path.dirname(path.resolve(out)), '_cover.html'); fs.writeFileSync(tmp, html);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' } });
const page = await browser.newPage({ viewport: { width: 1260, height: 1000 } });
await page.goto('file://' + tmp, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out }); fs.unlinkSync(tmp);
await browser.close(); console.log('saved', out);
