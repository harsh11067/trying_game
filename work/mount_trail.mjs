// Switchbacks up the lighthouse mount on the real ground (like work/hike_trail.mjs): from the end of the west forest
// trail, each 1 m step takes the heading (along the contour, turned up to 80° uphill or 10° down) whose climb is
// closest to G; it may not come within 14 m of the waterline; legs turn back when the way ahead is barred or the
// bearing from the summit passes a limit. Ends on the edge of the levelled terrace.
import { heightAt, MOUNT, LIGHTHOUSE, coastDist } from '../src/world/layout.js';
const G = +(process.env.G || 0.12);
const B0 = +(process.env.B0 || 1.0), B1 = +(process.env.B1 || 4.2);   // allowed bearings (rad, 0 = +z), unwrapped
let p = [-262, 170], dir = +(process.env.DIR || 1), legs = 0, s = 0, last = 0, worst = 0;
const pts = [p.slice()];
const bearing = (q) => { let b = Math.atan2(q[0] - MOUNT.x, q[1] - MOUNT.z); if (b < B0 - 1) b += Math.PI * 2; return b; };
const ok = (q) => coastDist(...q) > +(process.env.CD || 20);
for (let it = 0; it < 3000; it++) {
  const h0 = heightAt(...p), b = bearing(p);
  if (Math.hypot(p[0] - LIGHTHOUSE.x, p[1] - LIGHTHOUSE.z) < LIGHTHOUSE.r + 3.5 || h0 > LIGHTHOUSE.pad - 0.3) break;
  let best = null, bs = 1e9, bg = 0;
  for (let k = -10; k <= 80; k += 2) {
    const a = k * Math.PI / 180, t = Math.atan2(p[0] - MOUNT.x, p[1] - MOUNT.z) + dir * (Math.PI / 2 + a);
    const q = [p[0] + Math.sin(t), p[1] + Math.cos(t)];
    if (!ok(q)) continue;
    const gr = heightAt(...q) - h0;
    const score = Math.abs(gr - G) + (gr < 0.02 ? 0.5 : 0) + Math.abs(a) * 0.002;
    if (score < bs) { bs = score; best = q; bg = gr; }
  }
  const bb = best && bearing(best);
  if (!best || bb < B0 || bb > B1) { dir = -dir; legs++; pts.push(p.map((v) => Math.round(v))); last = s; if (legs > 14) break; continue; }
  p = best; s += 1; worst = Math.max(worst, Math.abs(bg));
  if (s - last >= 7) { pts.push(p.map((v) => Math.round(v))); last = s; }
}
pts.push([LIGHTHOUSE.x + (p[0] - LIGHTHOUSE.x) / Math.hypot(p[0] - LIGHTHOUSE.x, p[1] - LIGHTHOUSE.z) * (LIGHTHOUSE.r - 1), LIGHTHOUSE.z + (p[1] - LIGHTHOUSE.z) / Math.hypot(p[0] - LIGHTHOUSE.x, p[1] - LIGHTHOUSE.z) * (LIGHTHOUSE.r - 1)].map((v) => Math.round(v * 10) / 10));
console.log(JSON.stringify(pts));
console.error('len', s, 'legs', legs, 'worst', (worst * 100).toFixed(0) + '%', 'end', p.map(Math.round), 'h', heightAt(...p).toFixed(1));
