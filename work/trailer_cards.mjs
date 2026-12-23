// node work/trailer_cards.mjs outdir — transparent 1920×1080 cards for the trailer (title, captions, end card)
import { chromium } from 'playwright';
import fs from 'node:fs';
const [out] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' } });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const css = `
@font-face { font-family: 'SM latin'; font-weight: 500; src: url('file:///home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-latin-500-normal.woff2'); }
@font-face { font-family: 'SM latin'; font-weight: 700; src: url('file:///home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-latin-700-normal.woff2'); }
@font-face { font-family: 'SM latin-ext'; font-weight: 500; src: url('file:///home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-latin-ext-500-normal.woff2'); }
@font-face { font-family: 'SM latin-ext'; font-weight: 700; src: url('file:///home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-latin-ext-700-normal.woff2'); }
@font-face { font-family: 'SM japanese'; font-weight: 500; src: url('file:///home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-japanese-500-normal.woff2'); }
@font-face { font-family: 'SM japanese'; font-weight: 700; src: url('file:///home/hash/game/node_modules/@fontsource/shippori-mincho/files/shippori-mincho-japanese-700-normal.woff2'); }
* { margin: 0; box-sizing: border-box; }
html, body { width: 1920px; height: 1080px; background: transparent; overflow: hidden; }
body { font-family: 'SM latin', 'SM latin-ext', 'SM japanese', serif; color: #f6ecdc; text-shadow: 0 2px 22px rgba(10, 6, 14, 0.62), 0 0 3px rgba(10, 6, 14, 0.45); }
.c { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.jp { font-size: 44px; font-weight: 500; letter-spacing: 0.32em; margin-left: 0.32em; color: #efe2f6; }
.big { font-size: 176px; font-weight: 700; letter-spacing: 0.02em; line-height: 1.02; }
.sub { font-size: 44px; font-weight: 500; letter-spacing: 0.06em; margin-top: 10px; color: #f1e6d6; }
.cap { position: absolute; left: 132px; bottom: 116px; font-size: 54px; font-weight: 500; letter-spacing: 0.015em; }
.url { font-size: 40px; font-weight: 500; letter-spacing: 0.04em; margin-top: 34px; color: #f3c98a; }
.play { font-size: 46px; font-weight: 500; margin-top: 18px; }`;
const cards = {
  title: `<div class="c" style="justify-content: flex-start; padding-top: 250px"><p class="jp" lang="ja">夕暮れ</p><p class="big">Yūgure</p><p class="sub">a valley at dusk</p></div>`,
  'cap-walk': `<p class="cap">Wander the valley</p>`,
  'cap-room': `<p class="cap">Sleep in the treehouse</p>`,
  'cap-fishing': `<p class="cap">Fish off the dock</p>`,
  'cap-shake': `<p class="cap">Shake the peach trees</p>`,
  'cap-hall': `<p class="cap">Make paper lanterns at the old works</p>`,
  'cap-hike': `<p class="cap">Climb the ridge</p>`,
  'cap-campfire': `<p class="cap">Light a fire on the summit</p>`,
  end: `<div class="c"><p class="jp" lang="ja">夕暮れ</p><p class="big" style="font-size: 150px">Yūgure</p><p class="play">Play it free in your browser</p><p class="url">madecomics.com/yugure</p></div>`,
};
for (const [name, html] of Object.entries(cards)) {
  fs.writeFileSync(`${out}/card.html`, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${html}</body></html>`);
  await page.goto(`file://${out}/card.html`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const fam = await page.evaluate(() => document.fonts.check('700 100px "SM latin-ext"', 'ū') && document.fonts.check('500 40px "SM japanese"', '夕暮れ'));
  await page.screenshot({ path: `${out}/${name}.png`, omitBackground: true });
  console.log(name, fam ? 'font ok' : 'FONT MISSING');
}
await browser.close();
