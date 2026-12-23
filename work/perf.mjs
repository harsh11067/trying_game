import { chromium } from 'playwright';
const [q] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell', env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/chromelibs/root/usr/lib/x86_64-linux-gnu' }, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(`${process.env.BASE || "http://localhost:5173"}/?${q}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await page.waitForFunction(() => (window.__frames || 0) >= 4, null, { timeout: 300000 });
const r = await page.evaluate(async () => {
  const app = __app, R = app.renderer;
  const passes = [];
  const orig = R.render.bind(R);
  R.render = (s, c) => {
    const a = R.info.render.calls, b = R.info.render.triangles, t = performance.now();
    orig(s, c);
    passes.push({ rt: R.getRenderTarget()?.texture?.name || (R.getRenderTarget() ? 'rt' + R.getRenderTarget().width + 'x' + R.getRenderTarget().height : 'screen'), cam: c.type, calls: R.info.render.calls - a, tris: R.info.render.triangles - b });
  };
  const per = {};
  const rbd = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const a = R.info.render.triangles;
    rbd(camera, scene, geometry, material, object, group);
    const rt = R.getRenderTarget();
    const pass = material.isMeshDepthMaterial || material.isMeshDistanceMaterial ? 'shadow' : rt && rt.width < 400 ? 'reflect' : 'main';
    const key = pass + ':' + (object.name || object.parent?.name || object.geometry?.type || '?');
    (per[key] ||= [0, 0]); per[key][0]++; per[key][1] += R.info.render.triangles - a;
  };
  window.__per = per;
  R.info.autoReset = false; R.info.reset();
  const nf = () => new Promise((res) => requestAnimationFrame(res));
  await nf(); R.info.reset(); passes.length = 0; for (const k in per) delete per[k]; await nf();
  const out = { passes: passes.filter(p => p.calls > 0) };
  const sums = {}; for (const [k, v] of Object.entries(per)) { const ps = k.split(':')[0]; (sums[ps] ||= [0, 0]); sums[ps][0] += v[0]; sums[ps][1] += v[1]; }
  out.sums = sums;
  out.per = Object.entries(per).sort((a, b) => b[1][1] - a[1][1]).slice(0, 22).map(([k, v]) => `${k}: ${v[0]} calls ${(v[1] / 1e3).toFixed(0)}k`);
  // by-object breakdown of the main scene (visible meshes, instanced counts)
  const agg = {};
  app.scene.traverseVisible((o) => {
    if (!o.isMesh && !o.isPoints) return;
    const g = o.geometry; const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const inst = o.isInstancedMesh ? o.count : (g.instanceCount ?? 1);
    const key = (o.name || o.parent?.name || o.material?.type || '?') + (o.isInstancedMesh ? ' [inst]' : '');
    (agg[key] ||= { n: 0, tris: 0 }); agg[key].n++; agg[key].tris += n * (isFinite(inst) ? inst : 1);
  });
  out.top = Object.entries(agg).sort((a, b) => b[1].tris - a[1].tris).slice(0, 14).map(([k, v]) => `${k}: ${v.n} meshes ${(v.tris / 1e6).toFixed(2)}M`);
  return out;
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
