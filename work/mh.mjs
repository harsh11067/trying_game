// stub three for node import
import { mountainHeight } from '../src/world/mountains.js';
let max = 0, hist = {};
for (let th = -0.6; th <= 0.6; th += 0.05) {
  let best = 0, br = 0;
  for (let r = 1200; r < 3600; r += 20) {
    const x = Math.sin(th) * r, z = -20 - Math.cos(th) * r;
    const h = mountainHeight(x, z);
    if (h > best) { best = h; br = r; }
  }
  console.log(th.toFixed(2), Math.round(best), br);
}
