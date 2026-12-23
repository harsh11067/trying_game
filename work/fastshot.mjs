// node work/fastshot.mjs out.png "query" steps [w h] — load (query should have frames=2&fixed=…),
// step the game `steps` frames without drawing, then draw one and screenshot
import { chromium } from 'playwright';
const [out, q, steps = '100', w = '480', h = '270'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
try {
  await page.goto(`${process.env.BASE || 'http://127.0.0.1:5190'}/?debugapp&${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 400000 });
  await page.waitForFunction(() => window.__still === true, null, { timeout: 600000 });
  const st = await page.evaluate((n) => { window.__noRender = true; for (let i = 0; i < n; i++) window.__frame(); window.__noRender = false; window.__frame(); const a = window.__app; return { playing: a.rig?.playing, time: a.rig && +a.rig.time.toFixed(2), active: a.activities.active?.kind || null, env: +a.env.hour.toFixed(2) }; }, +steps);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out, timeout: 600000 });
  console.log(JSON.stringify(st));
} catch (e) { console.log('ERR ' + e.message.split('\n')[0]); }
console.log(logs.join('\n'));
await browser.close();
