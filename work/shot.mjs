// usage: node work/shot.mjs out.png "query" [waitMs] [w] [h]
import { chromium } from 'playwright';
const [out, q = '', wait = '4000', w = '1280', h = '720'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
page.on('crash', () => logs.push('[page crashed]'));
process.on('unhandledRejection', (e) => { console.log('ERR ' + (e && e.message)); console.log(logs.filter(l => !l.includes('[vite]')).slice(0, 40).join('\n')); process.exit(1); });
try {
const t0 = Date.now();
await page.goto(`${process.env.BASE || "http://localhost:5173"}/?${q}`, { waitUntil: 'load' });
try { await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 }); } catch (e) { logs.push('TIMEOUT waiting ready'); }
const tReady = Date.now() - t0;
if (process.env.EVAL) { try { const r = await page.evaluate(process.env.EVAL); if (r !== undefined) logs.push('EVAL: ' + JSON.stringify(r)); } catch (e) { logs.push('EVAL ERR ' + e.message); } }
await page.waitForTimeout(+wait);
if (q.includes('frames=')) { try { await page.waitForFunction(() => window.__still === true, null, { timeout: 600000 }); } catch(e) { logs.push("TIMEOUT still"); } }
const fps = await page.evaluate(() => window.__fps || null);
await page.screenshot({ path: out, timeout: 600000 });
console.log(`ready in ${tReady}ms fps=${fps}`);
console.log(logs.filter(l => !l.includes('[vite]')).slice(0, 40).join('\n'));
} catch (e) { console.log('ERR ' + e.message.split('\n')[0]); console.log(logs.filter(l => !l.includes('[vite]')).slice(0, 40).join('\n')); }
await browser.close().catch(() => {});
