import fs from 'node:fs';
globalThis.window = globalThis; globalThis.self = globalThis;
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const b = fs.readFileSync('public/models/cowboy_anim.glb');
const g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const S = g.scene, m = new THREE.AnimationMixer(S);
const get = (n) => S.getObjectByName('mixamorig' + n);
const hips = get('Hips'), lf = get('LeftFoot'), rf = get('RightFoot'), head = get('Head'), rh = get('RightHand'), lh = get('LeftHand');
const wp = (o) => o.getWorldPosition(new THREE.Vector3());
const f = (v) => v.toArray().map((x) => x.toFixed(0)).join(',');
for (const name of (process.argv[2] || 'run').split(',')) {
  const c = g.animations.find((x) => x.name === name); m.stopAllAction(); m.clipAction(c).play();
  const rows = [];
  const N = name === 'run' ? 18 : 6;
  for (let i = 0; i <= N; i++) { const t = Math.min(c.duration - 1e-3, (i / N) * c.duration); m.setTime(t); S.updateMatrixWorld(true);
    rows.push(`t${t.toFixed(2)} hips ${f(wp(hips))} head ${f(wp(head))} lf ${f(wp(lf))} rf ${f(wp(rf))} rh ${f(wp(rh))} lh ${f(wp(lh))}`); }
  console.log('== ' + name + '\n' + rows.join('\n'));
}
