// usage: BASE=... node work/fps_probe.mjs "query" [seconds]
import { chromium } from 'playwright';
const [q = '', secs = '30'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const logs = [];
page.on('console', (m) => { if (m.type() !== 'debug') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message} ${(e.stack || '').split('\n')[1] || ''}`));
try {
  const t0 = Date.now();
  await page.goto(`${process.env.BASE || 'http://localhost:5173'}/?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
  console.log('ready', Date.now() - t0, 'ms');
  const f0 = await page.evaluate(() => window.__frames || 0); const t1 = Date.now();
  await page.waitForTimeout(+secs * 1000);
  const f1 = await page.evaluate(() => window.__frames || 0, null, { timeout: 120000 });
  console.log('frames', f1 - f0, 'in', ((Date.now() - t1) / 1000).toFixed(1), 's');
} catch (e) { console.log('ERR ' + e.message.split('\n')[0]); }
console.log(logs.filter((l) => !l.includes('[vite]')).slice(0, 25).join('\n'));
await browser.close().catch(() => {});
