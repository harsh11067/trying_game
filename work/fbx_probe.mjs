// usage: node work/fbx_probe.mjs <dir> — reads Mixamo FBX files with three's FBXLoader and reports their contents
import fs from 'node:fs'; import path from 'node:path';
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => null }) };
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };
const dir = process.argv[2];
const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.fbx')).sort();
const loader = new FBXLoader();
let first = true;
for (const f of files) {
  const buf = fs.readFileSync(path.join(dir, f));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  let g;
  try { g = loader.parse(ab, ''); } catch (e) { console.log('FAIL', f, e.message); continue; }
  if (first) {
    first = false;
    g.traverse((o) => { if (o.isMesh) console.log('MESH', o.name, 'verts', o.geometry.attributes.position.count, 'skinned', !!o.isSkinnedMesh, 'mats', (Array.isArray(o.material) ? o.material : [o.material]).map((m) => m.name).join(',')); });
    const bones = []; g.traverse((o) => { if (o.isBone) bones.push(o.name); });
    console.log('BONES', bones.length, bones.join(' '));
    const box = new THREE.Box3().setFromObject(g); console.log('BOX', box.min.toArray().map((v) => v.toFixed(1)), box.max.toArray().map((v) => v.toFixed(1)), 'scale', g.scale.toArray());
  }
  for (const c of g.animations) {
    const hp = c.tracks.find((t) => /Hips\.position/.test(t.name));
    let mv = '';
    if (hp) { const v = hp.values, n = v.length; mv = [v[n - 3] - v[0], v[n - 2] - v[1], v[n - 1] - v[2]].map((x) => x.toFixed(0)).join(','); }
    console.log(`CLIP ${f.padEnd(36)} dur ${c.duration.toFixed(2)}s tracks ${c.tracks.length} hipsΔ(cm) ${mv}`);
  }
}
