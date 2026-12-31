// usage: node work/build_motions.mjs <motions dir> <out.glb>
// Packs the user's Mixamo FBX files (the cowboy, auto-rigged by Mixamo, one motion per file) into one GLB:
// the skinned mesh and skeleton once, every motion as a named animation clip. Textures are not included;
// the game takes the cowboy's materials from cowboy.glb by name.
import fs from 'node:fs'; import path from 'node:path';
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => null }) };
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onload?.(); this.onloadend?.(); }); }
  readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = 'data:application/octet-stream;base64,' + Buffer.from(r).toString('base64'); this.onload?.(); this.onloadend?.(); }); }
};
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
const { mergeVertices } = await import('three/examples/jsm/utils/BufferGeometryUtils.js');
THREE.TextureLoader.prototype.load = function () { return new THREE.Texture(); };

const [dir, out] = process.argv.slice(2);
// file → clip key used by the game
const KEYS = {
  'Run Forward': 'run', 'Jump': 'jump', 'Sitting Idle': 'sitIdle', 'Male Sitting Pose': 'sitPose',
  'Laying Idle': 'lieIdle', 'Male Laying Pose': 'liePose', 'Sleeping Idle': 'sleep', 'Kneeling Down': 'kneel',
  'Crouched To Standing': 'crouchToStand', 'Petting Animal': 'pet', 'Arm Stretching': 'stretch',
  'Swimming To Edge': 'swim', 'Sweep Fall': 'sweepFall', 'Standing React Death Forward': 'fallForward',
  'Dying': 'dying', 'Standing Melee Attack 360 Low': 'spinStrike', 'Two Hand Sword Combo': 'swordCombo',
  'Sword And Shield Power Up': 'powerUp', 'Catwalk Walk Forward Arc 90R': 'catwalkTurn', 'Catwalk Walk Stop': 'catwalkStop',
  'Brutal To Happy Walking': 'walk', 'Walking Turn 180': 'turnBack',
};
const loader = new FBXLoader();
const parse = (f) => { const b = fs.readFileSync(path.join(dir, f)); return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.fbx')).sort();
const base = parse('Male Sitting Pose.fbx');
const clips = [];
for (const f of files) {
  const name = f.replace(/\.fbx$/i, ''); const key = KEYS[name];
  if (!key) { console.log('skip (no key)', f); continue; }
  const g = name === 'Male Sitting Pose' ? base : parse(f);
  const c = g.animations[0]; if (!c) { console.log('no clip', f); continue; }
  c.name = key;
  // drop end-bone tracks and scale tracks; keep rotations + the hips' translation
  c.tracks = c.tracks.filter((t) => !/_End\b|\.scale$/.test(t.name) && (/\.quaternion$/.test(t.name) || /Hips\.position$/.test(t.name)));
  for (const t of c.tracks) t.optimize();
  c.resetDuration();
  clips.push(c);
  console.log(`clip ${key.padEnd(14)} ${c.duration.toFixed(2)}s tracks ${c.tracks.length} keys ${c.tracks.reduce((s, t) => s + t.times.length, 0)}`);
}
// mesh: index it, plain PBR materials named like cowboy.glb's
base.traverse((o) => {
  if (!o.isSkinnedMesh) return;
  const g = o.geometry;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  // FBX counts a texture's height from the bottom, glTF from the top: unturned, he wears every texture upside down
  // (hands on the back of the coat, no iris in the eye) and only the face, painted the same both ways, looks right
  { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
  const before = g.attributes.position.count;
  o.geometry = mergeVertices(g, 1e-4);
  console.log('mesh', o.name, 'verts', before, '→', o.geometry.attributes.position.count, 'groups', o.geometry.groups.length);
  const ms = Array.isArray(o.material) ? o.material : [o.material];
  const nm = ms.map((m) => new THREE.MeshStandardMaterial({ name: m.name, color: 0xffffff, roughness: 0.8 }));
  o.material = Array.isArray(o.material) ? nm : nm[0];
});
base.animations = [];
new GLTFExporter().parse(base, (glb) => { fs.writeFileSync(out, Buffer.from(glb)); console.log('wrote', out, fs.statSync(out).size); },
  (e) => { console.error('export failed', e); process.exit(1); }, { binary: true, animations: clips, onlyVisible: false });
