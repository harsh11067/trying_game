// node work/state_probe.mjs "query" — load, wait for __still, print player/rig/camera state
import { chromium } from 'playwright';
const q = process.argv[2] || '';
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const logs = [];
page.on('console', (m) => { if (!m.text().includes('[vite]')) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
await page.goto(`${process.env.BASE || 'http://127.0.0.1:5190'}/?debugapp&${q}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 400000 });
if (q.includes('frames=')) await page.waitForFunction(() => window.__still === true, null, { timeout: 600000 }).catch(() => logs.push('TIMEOUT still'));
const r = await page.evaluate(() => {
  const a = window.__app, r = a.rig, f = (v) => v ? [v.x, v.y, v.z].map((x) => +x.toFixed(2)) : null;
  const hp = r?.hips ? r.hips.getWorldPosition(new a.player.pos.constructor()) : null;
  return { player: f(a.player.pos), yaw: +a.player.yaw.toFixed(2), locked: a.player.locked, swimming: a.player.swimming, canSwim: a.player.canSwim,
    rigOk: r?.ok, clips: r?.clips ? Object.keys(r.clips).length : 0, playing: r?.playing, time: r && +r.time.toFixed(2), wgt: r && +r.wgt.toFixed(2),
    model: f(r?.model?.position), scale: r?.model && +r.model.scale.x.toFixed(4), modelVisible: r?.model?.visible, hipsW: f(hp),
    cam: f(a.cam.camera?.position), active: a.activities.active?.kind || null, mode: a.player.w.mode };
});
console.log(JSON.stringify(r));
if (process.env.EVAL) console.log('EVAL', JSON.stringify(await page.evaluate(process.env.EVAL)));
console.log(logs.slice(0, 30).join('\n'));
await browser.close();
