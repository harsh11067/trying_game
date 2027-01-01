// node scout.mjs outdir [views] [hours] [seasons] : contact sheets of the valley, view by view, hour by hour
import { open } from './lib.mjs'; import fs from 'node:fs';
const [out, only, hs = '5.2,5.8,6.6,17.2,18.3,18.9,19.5,21.5', ss = '1'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
// [camera x, metres up, z], [look at], lens
const V = {
  meadow: [[22, 5, -78], [0, 3, -150], 50], house: [[-20, 9, 104], [-46, 9, 78], 42], houselow: [[-62, 2, 104], [-46, 9, 78], 48], ridge: [[41, 3, -311], [10, 2, -120], 48], ridgeN: [[46, 2, -309], [60, 30, -420], 50], light: [[-262, 6, 292], [-291, 22, 245], 42], lightsea: [[-240, 4, 226], [-291, 20, 245], 40], dock: [[16, 1.3, -96], [6, 2, -190], 50], lakeW: [[52, 1.2, -150], [-60, 10, -170], 46], lakeE: [[-34, 1.2, -160], [90, 12, -190], 46],
  khata: [[70, 3, -190], [98, 4, -216], 40], mill: [[66, 2.2, -206], [79, 3, -222], 42], works: [[128, 7, -38], [150, 6, -66], 46], cedar: [[-208, 2, 128], [-222, 12, 112], 60], yard: [[28, 2.2, 42], [42, 3, 26], 46], plainW: [[92, 2, 140], [40, 6, 155], 32], plainN: [[62, 2, 190], [62, 12, 100], 32], basin: [[34, 1.7, 131], [19, 1.5, 118], 40], cove: [[2, 3, 292], [-20, 3, 360], 50], coveW: [[30, 3, 300], [-120, 8, 320], 44],
  path: [[0, 1.8, 66], [0, 3, 0], 46], orchard: [[-20, 2, 66], [-8, 2, 50], 44],
};
const P = await open({ w: 640, h: 360 }); console.log('sun', await P.page.evaluate(() => [5, 5.5, 6, 7, 12, 17, 18, 18.5, 19, 19.5, 20].map((h) => { K.sky(1, h); const d = A.env.sunDir || A.env.sun || A.sky.sunDir; return h + ':' + (d?.toArray ? d.toArray().map((v) => v.toFixed(2)).join(',') : Object.keys(A.env).join(' ')); }).join('  ')));
const H = hs.split(',').map(Number), S = ss.split(',').map(Number), names = only && only !== 'all' ? only.split(',') : Object.keys(V);
process.on("uncaughtException", (e) => { console.log("STOP", String(e.message).slice(0, 700)); process.exit(1); });
for (const n of names) for (const s of S) for (const h of H) {
  const [c, l, f] = V[n]; await P.page.evaluate(async ({ c, l, f, s, h, far }) => { K.reset(); K.see(false); K.sky(s, h, { snow: s === 3 ? 1 : 0 }); K.camG(c, l, f); A.lodAt = null; if (far) K.fast(30); else K.fast(2); for (let i = 0; i < 4; i++) { K.hold(); window.__frame(); await new Promise((r) => setTimeout(r, 12)); } }, { c, l, f, s, h, far: h === H[0] && s === S[0] });
  await P.page.screenshot({ path: `${out}/${n}_${s}_${h}.jpg`, type: 'jpeg', quality: 88 });
}
await P.close(); process.exit(0);
