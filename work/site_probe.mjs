// node work/site_probe.mjs x z r — load the game headless and list what stands around a site: colliders (with tags),
// ground heights over a grid, and the path distance, so new buildings can be fitted to where they go.
import { chromium } from 'playwright';
const [x = '150', z = '-70', r = '22'] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
await page.goto(`${process.env.BASE || 'http://127.0.0.1:5173'}/?debugapp&play&frames=2&fixed=0.0333&noprewarm`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 900000 });
const res = await page.evaluate(([x, z, r]) => {
  const a = window.__app, T = a.terrain;
  const near = a.colliders.nearby(x, z, r).filter((o) => Math.hypot(o.x - x, o.z - z) < r + 2)
    .map((o) => ({ tag: o.tag, x: +o.x.toFixed(1), z: +o.z.toFixed(1), r: o.r ? +o.r.toFixed(2) : undefined, hx: o.hx ? +o.hx.toFixed(1) : undefined, hz: o.hz ? +o.hz.toFixed(1) : undefined }));
  const grid = [];
  for (let dz = -r; dz <= r; dz += r / 4) { const row = []; for (let dx = -r; dx <= r; dx += r / 4) row.push(+T.height(x + dx, z + dz).toFixed(1)); grid.push(row.join(' ')); }
  return { near, grid, path: +T.pathDistAt(x, z).toFixed(1) };
}, [+x, +z, +r]);
console.log(JSON.stringify(res.near)); console.log('heights (rows north→south, cols west→east):'); console.log(res.grid.join('\n')); console.log('path dist', res.path);
await browser.close();
