import { heightAt, forestDensity, pathDist, lakeDist, CABINS, ORCHARD, BLOSSOM_TREES, TREEHOUSE, START, DOCK, BRANCH_TREE, slopeAt } from '../src/world/layout.js';
const BARN = { x: -88, z: 36 };
const keep = [...CABINS.map(c => [c.x, c.z, 14]), ...ORCHARD.map(o => [o.x, o.z, 10]), ...BLOSSOM_TREES.map(b => [b.x, b.z, 12]),
  [TREEHOUSE.x, TREEHOUSE.z, 30], [START.x, START.z, 16], [DOCK.x, DOCK.z, 28], [BRANCH_TREE.x, BRANCH_TREE.z, 18], [BARN.x, BARN.z, 22]];
const clear = (x, z) => keep.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r);
// 1. knolls: prominence = h - mean ring height at 28 m
const knolls = [];
for (let x = -230; x <= 230; x += 6) for (let z = -90; z <= 200; z += 6) {
  if (forestDensity(x, z) > 0.05 || lakeDist(x, z) < 1.35 || !clear(x, z)) continue;
  const h = heightAt(x, z); let ring = 0;
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; ring += heightAt(x + Math.cos(a) * 28, z + Math.sin(a) * 28); }
  const prom = h - ring / 12; const pd = pathDist(x, z);
  if (pd < 16) continue;
  knolls.push({ x, z, prom: +prom.toFixed(2), h: +h.toFixed(1), pd: +pd.toFixed(0), r: Math.round(Math.hypot(x, z + 20)) });
}
knolls.sort((a, b) => b.prom - a.prom);
// de-duplicate within 40 m
const kk = []; for (const k of knolls) if (kk.every(o => Math.hypot(o.x - k.x, o.z - k.z) > 40)) kk.push(k);
console.log('knolls', JSON.stringify(kk.slice(0, 8)));
// 2. NE slope for a ponderosa stand (x>100, z<-10), open, sloping, off the trail
const ne = [];
for (let x = 100; x <= 260; x += 8) for (let z = -140; z <= 10; z += 8) {
  const ld = lakeDist(x, z); if (ld < 1.25) continue;
  const fd = forestDensity(x, z), s = slopeAt(x, z), pd = pathDist(x, z);
  if (pd < 8 || !clear(x, z)) continue;
  ne.push({ x, z, fd: +fd.toFixed(2), s: +s.toFixed(2), h: +heightAt(x, z).toFixed(1), pd: +pd.toFixed(0), r: Math.round(Math.hypot(x, z + 20)) });
}
const good = ne.filter(p => p.fd < 0.3 && p.s > 0.05);
good.sort((a, b) => b.s - a.s);
console.log('NE', good.length, JSON.stringify(good.slice(0, 14)));
// 3. shore boulder spots west & east (lakeDist 1.0..1.06), away from dock
const shore = [];
for (let i = 0; i < 360; i += 4) {
  const a = i * Math.PI / 180;
  for (let s = 0.96; s < 1.15; s += 0.005) {
    const x = 10 + Math.cos(a) * 135 * s, z = -165 + Math.sin(a) * 58 * s;
    if (heightAt(x, z) > 0.05) { if (Math.hypot(x - DOCK.x, z - DOCK.z) > 30 && pathDist(x, z) > 6 && z > -140) shore.push({ deg: i, x: +x.toFixed(1), z: +z.toFixed(1), pd: +pathDist(x, z).toFixed(0) }); break; }
  }
}
console.log('shore', JSON.stringify(shore.filter((p, i) => i % 3 === 0)));
