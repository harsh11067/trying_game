import { mountainHeight } from '../src/world/mountains.js';
const e = 15; let cnt = 0, steep = 0, hs = [];
for (let th = -0.6; th <= 0.6; th += 0.01) for (let r = 1100; r < 2600; r += 25) {
  const x = Math.sin(th) * r, z = -20 - Math.cos(th) * r;
  const h = mountainHeight(x, z);
  if (h < 300) continue;
  const gx = (mountainHeight(x + e, z) - mountainHeight(x - e, z)) / (2 * e), gz = (mountainHeight(x, z + e) - mountainHeight(x, z - e)) / (2 * e);
  const ny = 1 / Math.sqrt(1 + gx * gx + gz * gz);
  cnt++; hs.push(1 - ny);
}
hs.sort((a, b) => a - b);
console.log('n', cnt, 'slope p10', hs[Math.floor(cnt * 0.1)].toFixed(2), 'p50', hs[Math.floor(cnt * 0.5)].toFixed(2), 'p90', hs[Math.floor(cnt * 0.9)].toFixed(2));
