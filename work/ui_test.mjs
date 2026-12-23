// usage: node work/ui_test.mjs — drives the HUD buttons, map and music panel for real and checks them
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const BASE = process.env.BASE || 'http://localhost:5173';
await page.goto(`${BASE}/?play&noprewarm&grass=0.15&pr=0.4`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 400000 });
await page.waitForFunction(() => !document.getElementById('hud').classList.contains('hidden'), null, { timeout: 300000 });
await page.waitForTimeout(2500);
const out = {};
const ev = (f, a) => page.evaluate(f, a);
import { writeFileSync } from 'node:fs';
const dump = () => writeFileSync('work/shots/ui_results.json', JSON.stringify({ ...out, errors }, null, 1));
const _ev = ev;
out.buttons = await ev(() => ['btn-about', 'btn-speed', 'btn-lie', 'btn-map', 'btn-music'].map((id) => [id, !!document.getElementById(id)]));
if (!process.env.NOSHOT) await page.screenshot({ path: 'work/shots/ui_hud.png', timeout: 600000 });

// speed: four taps cycle 1 → 2 → 4 → 8 → 1 and drive env.timeScale
out.speed = [];
for (let i = 0; i < 4; i++) {
  await page.click('#btn-speed');
  await page.waitForFunction(() => window.__app.env.timeScale === window.__app.panels.settings.timeSpeed, null, { timeout: 90000 }).catch(() => {});
  out.speed.push(await ev(() => ({ label: document.getElementById('speed-label').textContent, aria: document.getElementById('btn-speed').getAttribute('aria-label'), timeScale: +window.__app.env.timeScale.toFixed(2), setting: window.__app.panels.settings.timeSpeed })));
}
out.lie = await ev(() => { const b = document.getElementById('btn-lie'); return { label: b.textContent.trim(), disabled: b.disabled, title: b.title, hasFn: typeof window.__app.activities.lieDown }; });

dump();
// map with N
await page.focus('#c');
await page.keyboard.down('n'); await page.waitForTimeout(800); await page.keyboard.up('n');
await page.waitForFunction(() => window.__app.panels.map.open && !document.getElementById('map').classList.contains('painting'), null, { timeout: 120000 });
await page.waitForTimeout(1500);
out.mapOpen = await ev(() => {
  const o = document.getElementById('map-over'), c = o.getContext('2d');
  const d = c.getImageData(0, 0, o.width, o.height).data;
  let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 120 && d[i + 2] < 100 && d[i + 3] > 200) red++;
  return { open: window.__app.panels.map.open, size: o.width, markerPixels: red, near: [...document.querySelectorAll('#map-near li')].map((l) => l.textContent), focus: document.activeElement?.id };
});
if (!process.env.NOSHOT) await page.screenshot({ path: 'work/shots/ui_map.png', timeout: 600000 });
await page.keyboard.press('n');
await page.waitForFunction(() => !window.__app.panels.map.open, null, { timeout: 90000 }).catch(() => {});
out.mapAfterN = await ev(() => ({ open: window.__app.panels.map.open, focus: document.activeElement?.id }));
await page.click('#btn-map');
await page.waitForFunction(() => document.activeElement?.id === 'map-close', null, { timeout: 30000 }).catch(() => {});
out.mapViaButton = await ev(() => ({ open: window.__app.panels.map.open, expanded: document.getElementById('btn-map').getAttribute('aria-expanded'), focus: document.activeElement?.id }));
await page.keyboard.press('Escape'); await page.waitForTimeout(600);
out.mapAfterEsc = await ev(() => ({ open: window.__app.panels.map.open, focus: document.activeElement?.id }));

dump();
// music panel: tabs + connect UI
await page.click('#btn-music'); await page.waitForTimeout(800);
out.musicFocus = await ev(() => document.activeElement?.id);
out.lieClick = await ev(async () => { const b = document.getElementById('btn-lie'); return { before: document.getElementById('lie-label').textContent }; });
if (!process.env.NOSHOT) await page.screenshot({ path: 'work/shots/ui_music_spotify.png', timeout: 600000 });
await page.focus('#tab-spotify'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
out.tabs = await ev(() => ({ selected: document.querySelector('[role=tab][aria-selected=true]').id, ytmHidden: document.getElementById('pane-ytm').hidden, spHidden: document.getElementById('pane-spotify').hidden, focus: document.activeElement?.id }));
if (!process.env.NOSHOT) await page.screenshot({ path: 'work/shots/ui_music_ytm.png', timeout: 600000 });
dump();
await page.click('#tab-spotify'); await page.waitForTimeout(200);
await page.fill('#sp-cid', 'not-a-client-id'); await page.click('#sp-connect'); await page.waitForTimeout(300);
out.badCid = await ev(() => ({ status: document.getElementById('sp-status').textContent, err: document.getElementById('sp-status').classList.contains('err'), url: location.href }));
dump();
await page.click('#sp-steps summary'); await page.waitForTimeout(300);
if (!process.env.NOSHOT) await page.screenshot({ path: 'work/shots/ui_music_setup.png', timeout: 600000 });

dump();
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
