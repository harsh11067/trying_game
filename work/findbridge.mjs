import { heightAt, LAKE, DOCK, pathDist, PATHS } from '../src/world/layout.js';
const out = [];
for (let i = 0; i < 720; i++) {
  const a = (i / 720) * Math.PI * 2;
  for (let s = 0.9; s < 1.12; s += 0.004) {
    const x = LAKE.x + Math.cos(a) * LAKE.rx * s, z = LAKE.z + Math.sin(a) * LAKE.rz * s;
    if (heightAt(x, z) > -0.05) continue;
    // try orientations: is this water point a narrow gap between two land points 1.6–2.0 m away?
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI, dx = Math.cos(t), dz = Math.sin(t);
      const h1 = heightAt(x + dx * 1.9, z + dz * 1.9), h2 = heightAt(x - dx * 1.9, z - dz * 1.9);
      if (h1 > 0.25 && h2 > 0.25 && h1 < 1.4 && h2 < 1.4) {
        const pd = pathDist(x, z), dd = Math.hypot(x - DOCK.x, z - DOCK.z);
        out.push({ x: +x.toFixed(1), z: +z.toFixed(1), yaw: +t.toFixed(2), h1: +h1.toFixed(2), h2: +h2.toFixed(2), mid: +heightAt(x, z).toFixed(2), pd: +pd.toFixed(1), dd: +dd.toFixed(0) });
      }
    }
    break;
  }
}
out.sort((a, b) => a.pd - b.pd);
console.log(out.length, JSON.stringify(out.slice(0, 12)));
