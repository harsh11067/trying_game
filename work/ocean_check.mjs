// node work/ocean_check.mjs — checks the WGSL ocean against the JavaScript one on the same spectrum, that the wave
// field has the statistics it was asked for, and times it (needs my screenshot Chrome on CDP :9333 and the dev server).
import { chromium } from 'playwright';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333'), c = await b.newContext(), p = await c.newPage();
p.on('console', (m) => console.log(m.type(), m.text())); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' }));
await p.goto((process.argv[2] || 'http://127.0.0.1:8137/') + 'blank.html');
const r = await p.evaluate(async () => {
  const O = await import('/src/sim/ocean.js');
  const N = 128, spec = O.buildSpectrum(N), T = O.__test, js = new T.JsSolver(N, spec), gpu = await T.GpuSolver.create(N, spec);
  if (!gpu) return { gpu: null };
  const out = { gpu: gpu.name, cmp: [] };
  for (const t of [0, 3.7, 251.3]) {
    js.foam.fill(0); js.solve(t, 0.03, 1); await new Promise((r) => gpu.solve(t, 0.03, 1, r));
    const names = ['Dx', 'h', 'Dz', 'foam'], H = T.HALF, NN = N * N;
    for (let k = 0; k < 3; k++) {
      const e = {}, sl = {};
      for (let ch = 0; ch < 4; ch++) { let d = 0, m = 0, d2 = 0, m2 = 0; for (let q = 0; q < NN; q++) { const o = (k * NN + q) * 4 + ch; if (ch < 3) { d = Math.max(d, Math.abs(H[js.disp[o]] - H[gpu.disp[o]])); m = Math.max(m, Math.abs(H[js.disp[o]])); } d2 = Math.max(d2, Math.abs(H[js.slope[o]] - H[gpu.slope[o]])); m2 = Math.max(m2, Math.abs(H[js.slope[o]])); } if (ch < 3) e[names[ch]] = +(d / m).toExponential(1); sl[['sx', 'sz', 'xx', 'zz'][ch]] = +(d2 / m2).toExponential(1); }
      out.cmp.push({ t, tile: k, ...e, ...sl });
    }
  }
  // the significant wave height asked for is 0.62 m
  let v = 0; for (let k = 0; k < 3; k++) for (let q = 0; q < N * N; q++) v += T.HALF[gpu.disp[(k * N * N + q) * 4 + 1]] ** 2 / (N * N);
  out.hs = +(4 * Math.sqrt(v)).toFixed(3);
  let f = 0; for (let q = 0; q < N * N * 3; q++) f += T.HALF[gpu.disp[q * 4 + 3]] > 0.2 ? 1 : 0; out.foamShare = f / (N * N * 3);
  // the slope is really the gradient of the height (tile 0, central differences)
  { let e = 0, m = 0; const L = O.TILES[0], at = (i, j, s, ch) => T.HALF[s[(((j + N) % N) * N + ((i + N) % N)) * 4 + ch]]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const g = (at(i + 1, j, gpu.disp, 1) - at(i - 1, j, gpu.disp, 1)) / (2 * L / N), s = at(i, j, gpu.slope, 0); e += (g - s) ** 2; m += s * s; } out.slopeRms = +Math.sqrt(e / m).toFixed(3); }
  let t0 = performance.now(); for (let i = 0; i < 60; i++) await new Promise((r) => gpu.solve(i, 0.03, 1, r)); out.gpuRoundTripMs = +((performance.now() - t0) / 60).toFixed(2);
  const js64 = new T.JsSolver(64, O.buildSpectrum(64)); js64.solve(0, .03, 1); t0 = performance.now(); for (let i = 0; i < 30; i++) js64.solve(i, 0.03, 1, i % 3); out.jsTileMs = +((performance.now() - t0) / 30).toFixed(2);
  return out;
});
console.log(JSON.stringify(r, null, 1).replace(/\n\s{3,}/g, ' '));
await c.close(); process.exit(0);
