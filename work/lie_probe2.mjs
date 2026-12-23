import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${process.env.BASE}/?play&noprewarm&grass=0.2&pr=0.4&hour=15&debugapp&fixed=0.3`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 400000 });
await page.waitForFunction(() => !document.getElementById('hud').classList.contains('hidden'), null, { timeout: 300000 });
const st = () => page.evaluate(() => { const A = window.__app.activities; return { lying: A.isLying, kind: A.active?.kind, getUp: A.active?.getUp, locked: window.__app.player.locked, label: document.getElementById('lie-label').textContent, dis: document.getElementById('btn-lie').disabled, frames: window.__frames }; });
await page.click('#btn-lie');
for (let i = 0; i < 6; i++) { await page.waitForTimeout(2000); console.log('after lie', i, JSON.stringify(await st())); }
await page.click('#btn-lie');
for (let i = 0; i < 8; i++) { await page.waitForTimeout(2000); console.log('after getup', i, JSON.stringify(await st())); }
await browser.close();
