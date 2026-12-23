import * as THREE from 'three';
import { Wanderer } from '../src/actors/wanderer.js';
const spd = +(process.argv[2] || 1.85);
const w = new Wanderer(); w.setMode('move'); w.speed = spd;
const R = w.legs.find((l) => l.s > 0);
const hp = [[0, -0.078, -0.075], [0, -0.078, 0.175]].map((q) => { const o = new THREE.Object3D(); o.position.set(...q); R.ankle.add(o); return o; });
const dt = 1 / 60; let z = 0, t = 0, prev = null;
const bins = new Array(10).fill(0).map(() => [0, 0]);
for (let i = 0; i < 60 * 10; i++) {
  t += dt; z += spd * dt; w.root.position.set(0, 0, z); w.update(dt, t, {}); w.root.updateMatrixWorld(true);
  const ws = hp.map((o) => o.getWorldPosition(new THREE.Vector3()));
  const u = ((w.phase / (2 * Math.PI)) % 1 + 1) % 1;
  if (i > 120 && prev && u < 0.62) {
    const c = [0, 1].filter((q) => ws[q].y < 0.015).map((q) => Math.abs(ws[q].z - prev[q].z));
    if (c.length) { const b = bins[Math.floor(u / 0.062)]; b[0] += Math.min(...c); b[1]++; }
  }
  prev = ws.map((v) => v.clone());
}
console.log(bins.map((b, i) => `u${(i * 0.062).toFixed(2)}: ${(b[1] ? b[0] / b[1] * 60 : NaN).toFixed(2)} m/s (${b[1]})`).join('\n'));
