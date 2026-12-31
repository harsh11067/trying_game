// node work/walk_facts.mjs <file.fbx> — what a walking capture holds: hip height and sway, foot spread, strikes, turn, speed
import fs from 'node:fs';
globalThis.window = globalThis; globalThis.self = globalThis; globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => null }) };
const THREE = await import('three'); const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'); THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f), g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''), c = g.animations[0], mx = new THREE.AnimationMixer(g); mx.clipAction(c).play();
  const B = {}; g.traverse((o) => { if (o.isBone) B[o.name.replace(/^mixamorig\d*:?/, '')] ||= o; }); const meshes = []; g.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o.name + ' ' + o.geometry.attributes.position.count); });
  console.log(`\n== ${f}: ${c.duration.toFixed(2)} s, ${c.tracks.length} tracks, meshes ${meshes.join(', ')}, bones ${Object.keys(B).length}`);
  const P = (n) => B[n].getWorldPosition(new THREE.Vector3()), Q = (n) => B[n].getWorldQuaternion(new THREE.Quaternion()); let prev = null;
  for (let t = 0; t <= c.duration + 1e-3; t += 1 / 15) { mx.setTime(Math.min(t, c.duration - 1e-4)); g.updateMatrixWorld(true); const h = P('Hips'), l = P('LeftFoot'), r = P('RightFoot'), lt = P('LeftToeBase'), rt = P('RightToeBase'), fw = P('LeftUpLeg').sub(P('RightUpLeg')); const yaw = Math.atan2(-fw.z, fw.x) * 57.3; const sl = P('LeftArm').sub(P('RightArm')), sy = Math.atan2(-sl.z, sl.x) * 57.3; const F = new THREE.Vector3(Math.sin(yaw / 57.3), 0, Math.cos(yaw / 57.3)), S = new THREE.Vector3(F.z, 0, -F.x);
    const roll = Math.atan2(fw.y, Math.hypot(fw.x, fw.z)) * 57.3, sroll = Math.atan2(sl.y, Math.hypot(sl.x, sl.z)) * 57.3; const v = prev ? Math.hypot(h.x - prev.x, h.z - prev.z) * 15 : 0; prev = h;
    console.log(`${t.toFixed(2)} hip ${h.x.toFixed(0)},${h.y.toFixed(1)},${h.z.toFixed(0)} v${v.toFixed(0)} yaw ${yaw.toFixed(0)} sh ${(sy - yaw).toFixed(0)} roll ${roll.toFixed(1)}/${sroll.toFixed(1)} | L up ${Math.min(l.y, lt.y + 8).toFixed(0)} fwd ${l.clone().sub(h).dot(F).toFixed(0)} side ${l.clone().sub(h).dot(S).toFixed(0)} | R up ${Math.min(r.y, rt.y + 8).toFixed(0)} fwd ${r.clone().sub(h).dot(F).toFixed(0)} side ${r.clone().sub(h).dot(S).toFixed(0)}`); }
}
