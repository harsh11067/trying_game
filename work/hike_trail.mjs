// switchbacks on the real ground. Headings: step = (sin t, cos t). b = bearing of the walker from the summit (0 = due
// south). Along the contour toward the east is t = b + pi/2 (dir +1), toward the west t = b - pi/2 (dir -1); turning
// by a > 0 toward the summit is t = b + dir * (pi/2 + a). Each 1 m step takes the a whose climb is closest to G.
import { heightAt, HILL, lakeDist, PLAY_CENTER } from '../src/world/layout.js';
const G = +(process.env.G || 0.10), LIM = (+(process.env.LIM || 60)) * Math.PI / 180;
let p = [86, -252], dir = -1, legs = 0, s = 0, last = 0, worst = 0;
const pts = [p.slice()];
const bearing = (q) => Math.atan2(q[0] - HILL.x, q[1] - HILL.z);
let top = -1, topP = null;
for (let x = HILL.x - 20; x <= HILL.x + 20; x += 2) for (let z = HILL.z - 20; z <= HILL.z + 20; z += 2) { const h = heightAt(x, z); if (h > top && Math.hypot(x - PLAY_CENTER.x, z - PLAY_CENTER.z) < 318) { top = h; topP = [x, z]; } }
for (let it = 0; it < 3000; it++) {
  const h0 = heightAt(...p), b = bearing(p);
  if (Math.hypot(p[0] - topP[0], p[1] - topP[1]) < 14 || Math.hypot(p[0] - HILL.x, p[1] - HILL.z) < 10 || h0 > top - 0.8) break;
  let best = null, bs = 1e9, bg = 0;
  for (let k = -10; k <= 40; k++) {
    const a = k * Math.PI / 90, t = b + dir * (Math.PI / 2 + a);
    const q = [p[0] + Math.sin(t), p[1] + Math.cos(t)];
    if (lakeDist(...q) < 1.16 || Math.hypot(q[0] - PLAY_CENTER.x, q[1] - PLAY_CENTER.z) > 318) continue;
    const gr = heightAt(...q) - h0;
    const score = Math.abs(gr - G) + (gr < 0.02 ? 0.5 : 0) + Math.abs(a) * 0.002;
    if (score < bs) { bs = score; best = q; bg = gr; }
  }
  if (!best) { console.error('stuck at', p); break; }
  p = best; s += 1; worst = Math.max(worst, Math.abs(bg));
  if ((dir > 0 && bearing(p) > LIM) || (dir < 0 && bearing(p) < -LIM)) { dir = -dir; legs++; pts.push(p.map(Math.round)); last = s; continue; }
  if (s - last >= 8) { pts.push(p.map(Math.round)); last = s; }
}
pts.push(topP);
console.log(JSON.stringify(pts));
console.error('len', s, 'legs', legs, 'worst step', (worst * 100).toFixed(0) + '%', 'end h', heightAt(...p).toFixed(1), 'top', top.toFixed(1), 'at', topP);
