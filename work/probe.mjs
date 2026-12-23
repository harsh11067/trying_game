// usage: node work/probe.mjs "query" '<js returning JSON>' — runs JS in the page after N frames, prints the result
import { chromium } from 'playwright';
const [q, js] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const logs = []; page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`)); page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(`http://localhost:5173/?${q}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__still === true, null, { timeout: 300000 });
console.log(JSON.stringify(await page.evaluate(js), null, 1));
console.log(logs.filter((l) => !l.includes('[vite]')).slice(0, 20).join('\n'));
await browser.close();
