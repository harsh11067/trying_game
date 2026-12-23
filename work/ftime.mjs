import { chromium } from 'playwright';
const [q, w = '640', h = '360', n = '30'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
await page.addInitScript(() => { window.__raf = { req: 0, run: 0 }; const o = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => { window.__raf.req++; return o((t) => { window.__raf.run++; window.__raf.lastStart = performance.now(); cb(t); window.__raf.lastEnd = performance.now(); }); }; });
page.on('pageerror', (e) => console.log('ERR', e.message, e.stack?.split('\n').slice(0,4).join(' / ')));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console.' + m.type(), m.text().slice(0, 400)); });
const t0 = Date.now();
await page.goto(`http://localhost:5173/?${q}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 200000 });
console.log('ready', Date.now() - t0, 'ms');
if (process.env.EVAL) console.log('EVAL', await page.evaluate(process.env.EVAL));
let last = 0, lt = Date.now();
for (let i = 0; i < +n; i++) {
  await page.waitForTimeout(3000);
  const f = await page.evaluate(() => window.__frames || 0);
  console.log('raf', JSON.stringify(await page.evaluate(() => ({ ...window.__raf, now: performance.now(), audio: __app.audio.ctx?.state, bank: __app.audio.bank.done }))));
  console.log(`t=${((Date.now() - t0) / 1000).toFixed(0)}s frames=${f} (+${f - last} in ${((Date.now() - lt) / 1000).toFixed(1)}s)`);
  last = f; lt = Date.now();
  if (f >= 40) break;
}
await browser.close();
