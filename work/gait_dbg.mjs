import * as THREE from 'three';
import { Wanderer } from '../src/actors/wanderer.js';
const spd = +(process.argv[2] || 1.85);
const w = new Wanderer(); w.setMode('move'); w.speed = spd;
const dt = 1 / 60; let z = 0, t = 0;
const R = w.legs.find((l) => l.s > 0);
const sole = new THREE.Object3D(); sole.position.set(0, -0.078, 0.05); R.ankle.add(sole);
for (let i = 0; i < 60 * 3; i++) {
  t += dt; z += spd * dt; w.root.position.set(0, 0, z); w.update(dt, t, {}); w.root.updateMatrixWorld(true);
  if (i >= 120 && i % 2 === 0) {
    const p = sole.getWorldPosition(new THREE.Vector3());
    const u = ((w.phase / (2 * Math.PI)) % 1);
    console.log(`u=${u.toFixed(2)} hip=${R.hip.rotation.x.toFixed(2)} knee=${R.knee.rotation.x.toFixed(2)} ank=${R.ankle.rotation.x.toFixed(2)} bodyY=${w.body.position.y.toFixed(3)} sole z=${p.z.toFixed(3)} y=${p.y.toFixed(3)}`);
  }
}
