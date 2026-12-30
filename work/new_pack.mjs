// node work/new_pack.mjs <folder of unpacked packs> [voc|fire|barrel] — the ship, the firewood and the barrel made light enough for the game
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, textureCompress, simplify, weld, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp'; import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), D = process.argv[2] + '/', what = process.argv[3] || 'all';
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
if (what === 'all' || what === 'voc') {
  const d = await io.read(D + 'voc/source/VOC_Ship.glb'), t0 = tris(d); for (const n of d.getRoot().listNodes()) if (/Barrel_|Lashings/.test(n.getName())) n.dispose();
  await d.transform(flatten(), dedup(), join({ keepNamed: false }), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.42, error: 0.0015 }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [512, 512] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write('public/models/voc.glb', d); console.log('voc', t0, '->', tris(d), fs.statSync('public/models/voc.glb').size, d.getRoot().listNodes().filter((n) => n.getMesh()).length, 'meshes');
}
if (what === 'all' || what === 'fire') {
  const P = [], T = [], N = [], p = [], t = [], n = [], ix = [], seen = new Map();
  for (const l of fs.readFileSync(D + 'fire/source/firewood_HP_x/firewood_HP.obj', 'utf8').split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'v') P.push(w.slice(1, 4).map(Number)); else if (w[0] === 'vt') T.push(w.slice(1, 3).map(Number)); else if (w[0] === 'vn') N.push(w.slice(1, 4).map(Number)); else if (w[0] === 'f') { const f = w.slice(1).map((k) => { if (!seen.has(k)) { const [a, b, c] = k.split('/').map((e) => +e - 1); seen.set(k, p.length / 3); p.push(...P[a]); t.push(T[b][0], 1 - T[b][1]); n.push(...N[c]); } return seen.get(k); }); for (let i = 1; i + 1 < f.length; i++) ix.push(f[0], f[i], f[i + 1]); } }
  const d = new Document(), b = d.createBuffer(), A = (ty, a) => d.createAccessor().setType(ty).setArray(a).setBuffer(b), S = D + 'fire/textures/firewood_HP_', tex = async (name, f) => d.createTexture(name).setImage(new Uint8Array(await f)).setMimeType('image/png');
  const rough = await sharp(S + 'roughness.png').resize(1024, 1024).greyscale().raw().toBuffer(), orm = Buffer.alloc(1024 * 1024 * 3); for (let i = 0; i < 1024 * 1024; i++) { orm[i * 3] = 255; orm[i * 3 + 1] = rough[i]; }
  const m = d.createMaterial('firewood').setBaseColorTexture(await tex('c', sharp(S + 'colour.png').resize(1024, 1024).png().toBuffer())).setNormalTexture(await tex('n', sharp(S + 'normal.png').resize(1024, 1024).png().toBuffer())).setMetallicRoughnessTexture(await tex('r', sharp(orm, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer())).setMetallicFactor(0);
  d.createScene().addChild(d.createNode('firewood').setMesh(d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', A('VEC3', new Float32Array(p))).setAttribute('NORMAL', A('VEC3', new Float32Array(n))).setAttribute('TEXCOORD_0', A('VEC2', new Float32Array(t))).setIndices(A('SCALAR', new Uint32Array(ix))).setMaterial(m))));
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); } const t0 = tris(d);
  await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.14, error: 0.006 }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write('public/models/firewood.glb', d); console.log('firewood', t0, '->', tris(d), fs.statSync('public/models/firewood.glb').size, 'box', lo, hi);
}
if (what === 'all' || what === 'barrel') {      // only the cask itself: the grass, sky and ivy round it belong to another picture
  globalThis.window = globalThis.self = globalThis; const im = () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }); globalThis.document = { createElementNS: im, createElement: im };
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'), f = fs.readFileSync(D + 'barrel/source/barrellscene.fbx'), g = new FBXLoader().parse(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), ''); g.updateMatrixWorld(true);
  let o; g.traverse((c) => { if (c.name === 'barrel') o = c; }); const q = o.geometry.clone().applyMatrix4(o.matrixWorld); q.computeBoundingBox(); const b0 = q.boundingBox, k = 0.92 / (b0.max.y - b0.min.y); q.translate(-(b0.min.x + b0.max.x) / 2, -b0.min.y, -(b0.min.z + b0.max.z) / 2).scale(k, k, k); const uv = q.attributes.uv.array.slice(); for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i];
  const d = new Document(), b = d.createBuffer(), A = (ty, a) => d.createAccessor().setType(ty).setArray(new Float32Array(a)).setBuffer(b), png = async (r) => new Uint8Array(await r.png().toBuffer());
  const raw = await sharp(D + 'barrel/textures/barrel_Base_color.png').resize(1024, 1024).removeAlpha().raw().toBuffer(); for (let i = 0; i < raw.length; i += 3) { const [r, g0, b1] = [raw[i], raw[i + 1], raw[i + 2]], w = Math.max(0, Math.min(1, (g0 - Math.max(r, b1)) / 26)), l = r * 0.3 + g0 * 0.6 + b1 * 0.1; raw[i] = r + (l * 0.72 - r) * w * 0.85; raw[i + 1] = g0 + (l * 0.66 - g0) * w * 0.85; raw[i + 2] = b1 + (l * 0.44 - b1) * w * 0.85; }      // painted moss-green down to damp wood
  const src = sharp(raw, { raw: { width: 1024, height: 1024, channels: 3 } }), m = d.createMaterial('barrel').setBaseColorTexture(d.createTexture('c').setImage(await png(src.modulate({ saturation: 0.62, brightness: 0.82 }))).setMimeType('image/png')).setMetallicFactor(0).setRoughnessFactor(0.86);
  d.createScene().addChild(d.createNode('barrel').setMesh(d.createMesh().addPrimitive(d.createPrimitive().setAttribute('POSITION', A('VEC3', q.attributes.position.array)).setAttribute('NORMAL', A('VEC3', q.attributes.normal.array)).setAttribute('TEXCOORD_0', A('VEC2', uv)).setMaterial(m))));
  await d.transform(weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write('public/models/barrel.glb', d); console.log('barrel', tris(d), fs.statSync('public/models/barrel.glb').size);
}
if (what === 'all' || what === 'bridge') {      // the arched bridge: 14 m long, rails at 1 m, the arch kept; the grain runs along every timber
  const P = [], T = []; for (const l of fs.readFileSync(D + 'jbridge/source/Japanese Bridge.obj', 'utf8').split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'v') P.push(w.slice(1, 4).map(Number)); else if (w[0] === 'f') { const f = w.slice(1).map((q) => parseInt(q) - 1); for (let i = 1; i < f.length - 1; i++) T.push([f[0], f[i], f[i + 1]]); } }
  // timbers = pieces that hang together
  const key = new Map(), id = P.map((p) => { const k = p.map((v) => v.toFixed(3)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k); }), par = [...key.values()], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }; for (const t of T) { par[find(id[t[0]])] = find(id[t[1]]); par[find(id[t[1]])] = find(id[t[2]]); }
  const L = 14.1, RISE = 1.3, W = 1.9, top = (z) => 6.7 - 3.7 * (z / 26.08) ** 2, bend = ([x, y, z]) => [x * (W / 18.62), RISE * (1 - (z / 26.08) ** 2) + (y - top(z)) * 0.092, z * (L / 52.16)], box = new Map();
  T.forEach((t) => { const r = find(id[t[0]]), b = box.get(r) || [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const i of t) bend(P[i]).forEach((v, k) => { b[k] = Math.min(b[k], v); b[k + 3] = Math.max(b[k + 3], v); }); box.set(r, b); });
  const out = { deck: [[], [], []], beam: [[], [], []] };
  for (const t of T) {
    const q = t.map((i) => bend(P[i])), r = find(id[t[0]]), b = box.get(r), e = [0, 1, 2].map((k) => q[1][k] - q[0][k]), g = [0, 1, 2].map((k) => q[2][k] - q[0][k]), n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...n); if (l < 1e-9) continue; n.forEach((v, k) => { n[k] = v / l; });
    const size = [0, 1, 2].map((k) => b[k + 3] - b[k]), long = size.indexOf(Math.max(...size)), isDeck = Math.abs(n[1]) > 0.8 && q.every((v) => Math.abs(v[0]) < W / 2 - 0.02) && size[0] > W * 0.6, o = out[isDeck ? 'deck' : 'beam'], ax = [0, 1, 2].sort((a, c) => Math.abs(n[c]) - Math.abs(n[a]))[0], grain = isDeck ? 0 : long === ax ? (ax === 1 ? 2 : 1) : long, cross = [0, 1, 2].find((k) => k !== ax && k !== grain) ?? 0, off = (r * 0.37) % 1;
    for (const v of q) { o[0].push(...v); o[1].push(...n); o[2].push(isDeck ? v[2] / 1.35 : v[cross] / 1.1 + off, v[grain] / (isDeck ? 2.2 : 1.6) + off); }
  }
  const d = new Document(), b = d.createBuffer(), sc = d.createScene(), A = (ty, a) => d.createAccessor().setType(ty).setArray(new Float32Array(a)).setBuffer(b);
  for (const k of ['deck', 'beam']) { console.log(k, out[k][0].length / 9); if (out[k][0].length) sc.addChild(d.createNode(k).setMesh(d.createMesh(k).addPrimitive(d.createPrimitive().setAttribute('POSITION', A('VEC3', out[k][0])).setAttribute('NORMAL', A('VEC3', out[k][1])).setAttribute('TEXCOORD_0', A('VEC2', out[k][2])).setMaterial(d.createMaterial(k))))); }
  await d.transform(weld(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write('public/models/bridge.glb', d); console.log('bridge', tris(d), fs.statSync('public/models/bridge.glb').size);
}
