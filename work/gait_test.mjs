// Numeric gait check: walk the wanderer along +z; measure planted-foot slide, penetration and float.
import * as THREE from 'three';
import { Wanderer } from '../src/actors/wanderer.js';
const speeds = (process.argv[2] || '0.8,1.85,3.5,5.4').split(',').map(Number);
for (const spd of speeds) {
  const w = new Wanderer(); w.setMode('move'); w.speed = spd;
  const dt = 1 / 60; let z = 0, t = 0;
  const pts = w.legs.map((l) => [[0, -0.078, -0.075], [0, -0.078, 0.175]].map((q) => { const o = new THREE.Object3D(); o.position.set(...q); l.ankle.add(o); return o; }));
  let pen = 0, slide = 0, slideN = 0, bodyMin = 9, bodyMax = -9, air = 0, n = 0, maxFloat = 0;
  const prev = [null, null];
  for (let i = 0; i < 60 * 8; i++) {
    t += dt; z += spd * dt; w.root.position.set(0, 0, z); w.update(dt, t, {}); w.root.updateMatrixWorld(true);
    if (i < 120) continue;
    n++;
    let lowAll = 9;
    pts.forEach((pp, j) => {
      const ws = pp.map((o) => o.getWorldPosition(new THREE.Vector3()));
      const low = ws[0].y < ws[1].y ? ws[0] : ws[1];
      lowAll = Math.min(lowAll, low.y);
      pen = Math.min(pen, low.y);
      // a planted foot pivots on its heel or its toes: the slower of the two touching points is the pivot
      if (prev[j]) {
        const c = [0, 1].filter((q) => ws[q].y < 0.012 && prev[j][q].y < 0.012).map((q) => Math.hypot(ws[q].z - prev[j][q].z, ws[q].x - prev[j][q].x));
        if (c.length) { slide += Math.min(...c); slideN++; }
      }
      prev[j] = ws.map((v) => v.clone());
    });
    if (lowAll > 0.012) air++;
    maxFloat = Math.max(maxFloat, lowAll);
    bodyMin = Math.min(bodyMin, w.body.position.y); bodyMax = Math.max(bodyMax, w.body.position.y);
  }
  console.log(`${spd.toFixed(2)} m/s | sink ${(-pen * 100).toFixed(1)} cm | planted-foot slide ${(slide / Math.max(1, slideN) * 60).toFixed(3)} m/s | hip bob ${((bodyMax - bodyMin) * 100).toFixed(1)} cm | airborne ${(air / n * 100).toFixed(0)}% (max ${(maxFloat * 100).toFixed(1)} cm)`);
}
