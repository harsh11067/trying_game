// usage: node work/keys.mjs — loads the game in play mode, presses B and P for real and checks the panels open/close
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
const logs = []; page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto('http://localhost:5173/?play&noprewarm&grass=0.3', { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 300000 });
const state = () => page.evaluate(() => ({ about: window.__app?.panels?.about.open, music: window.__app?.panels?.music.open }));
// a key must be held across at least one game frame (input.hit is polled per frame)
const press = async (k) => { await page.keyboard.down(k); await page.waitForTimeout(1500); await page.keyboard.up(k); await page.waitForTimeout(1500); };
const out = { start: await state() };
await press('b'); out.afterB = await state();
await press('b'); out.afterB2 = await state();
await press('p'); out.afterP = await state();
await press('p'); out.afterP2 = await state();
console.log(JSON.stringify(out), logs.join('\n'));
await browser.close();
