// usage: node work/walk.mjs "query" '[["w",30],["d",10]]'  -> holds keys for N frames each, logs player state
import { chromium } from 'playwright';
const [q, plan] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(`http://localhost:5173/?${q}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
const st = () => page.evaluate(() => { const p = __app.player; return `f${__frames} pos ${p.pos.x.toFixed(2)},${p.pos.y.toFixed(2)},${p.pos.z.toFixed(2)} yaw ${p.yaw.toFixed(2)} surf ${p.surface} mode ${p.w.mode} prompt "${__app.activities.prompt?.text || ''}" hour ${__app.env.hour.toFixed(2)} day ${__app.env.day} fade ${document.getElementById("fade").className} peaches ${__app.activities.journal.peaches} ground ${__app.orchard.fruits.filter(f=>f.state==="rest"||f.state==="ground").map(f=>Math.hypot(f.pos.x-p.pos.x,f.pos.z-p.pos.z).toFixed(1)+"@"+f.pos.y.toFixed(1)).join(" ")}`; });
if (process.env.EVAL) await page.evaluate(process.env.EVAL);
const T0 = Date.now(); console.log(await st());
for (const [key, n] of JSON.parse(plan)) {
  const f0 = await page.evaluate(() => __frames || 0);
  if (key !== '-') await page.evaluate((k) => dispatchEvent(new KeyboardEvent('keydown', { key: k })), key);
  await page.waitForFunction((t) => (window.__frames || 0) >= t, f0 + n, { timeout: 900000, polling: 50 });
  if (key !== '-') await page.evaluate((k) => dispatchEvent(new KeyboardEvent('keyup', { key: k })), key);
  console.log(key, n, ((Date.now() - T0) / 1000).toFixed(0) + 's', await st());
}
await browser.close();
