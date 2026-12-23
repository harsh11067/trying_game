// node work/clip_analyse.mjs public/models/cowboy_anim.glb — timing facts used by rig.js
import fs from 'node:fs';
globalThis.window = globalThis; globalThis.self = globalThis;
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const b = fs.readFileSync(process.argv[2]);
const g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const hips = g.scene.getObjectByName('mixamorigHips');
let chain = []; for (let o = hips.parent; o; o = o.parent) chain.push(`${o.name || o.type} p=${o.position.toArray().map((v) => +v.toFixed(3))} q=${o.quaternion.toArray().map((v) => +v.toFixed(3))} s=${o.scale.toArray().map((v) => +v.toFixed(3))}`);
console.log('hips parents:', chain.join('  <-  '));
console.log('hips rest pos', hips.position.toArray().map((v) => +v.toFixed(1)));
const m = new THREE.AnimationMixer(g.scene);
const bones = []; g.scene.traverse((o) => { if (o.isBone) bones.push(o); });
const snap = () => bones.map((b) => b.quaternion.clone());
const dist = (A, B) => A.reduce((s, q, i) => s + q.angleTo(B[i]), 0);
for (const c of g.animations) {
  const a = m.clipAction(c); m.stopAllAction(); a.reset().play();
  const hp = c.tracks.find((t) => t.name.endsWith('Hips.position'));
  const N = Math.max(2, Math.round(c.duration * 30)); const ys = [], poses = [], yaws = [];
  for (let i = 0; i <= N; i++) { m.setTime(Math.min(c.duration - 1e-4, (i / N) * c.duration)); ys.push(hips.position.y); poses.push(snap()); const f = new THREE.Vector3(0, 0, 1).applyQuaternion(hips.quaternion); yaws.push(Math.atan2(f.x, f.z)); }
  const minI = ys.indexOf(Math.min(...ys)), maxI = ys.indexOf(Math.max(...ys));
  let best = null; for (let i = Math.round(N * 0.15); i < N; i++) { const d = dist(poses[0], poses[i]); if (!best || d < best.d) best = { i, d }; }
  const v = hp.values, n = v.length;
  console.log(`${c.name.padEnd(13)} dur ${c.duration.toFixed(2)} hipsY ${Math.min(...ys).toFixed(0)}..${Math.max(...ys).toFixed(0)} (min@${(minI / N * c.duration).toFixed(2)}s max@${(maxI / N * c.duration).toFixed(2)}s) drift ${(v[n - 3] - v[0]).toFixed(0)},${(v[n - 1] - v[2]).toFixed(0)} yawΔ ${((yaws[N] - yaws[0]) * 57.3).toFixed(0)}° loop@${(best.i / N * c.duration).toFixed(2)}s(err ${best.d.toFixed(2)})`);
}
