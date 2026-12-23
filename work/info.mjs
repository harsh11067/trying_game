import { chromium } from 'playwright';
const [q] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(`http://localhost:5173/?${q}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await page.waitForFunction(() => (window.__frames || 0) >= 4, null, { timeout: 300000 });
const r = await page.evaluate(() => {
  const app = __app, R = app.renderer;
  R.info.autoReset = false; R.info.reset();
  return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const i = R.info; res({ calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures, progs: i.programs?.length, pr: R.getPixelRatio() });
  })));
});
console.log(JSON.stringify(r));
await browser.close();
