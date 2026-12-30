// node work/rally_pack.mjs <pack folder> — trees of the user's "gravel rally tree pack" made ready for the forest: one piece
// each (bark and leaves together), a metre-less height of 1, leaf normals turned out from the crown so the cards read as a
// volume, colour kept only as light and dark (red) with leaf or bark in green. Out: public/models/trees.glb + textures/trees/*.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), dir = process.argv[2], src = (await io.read(dir + '/source/gravel_rally_tree_pack.glb')).getRoot();
const WANT = { birch: 'Birch', beech: 'Beech', oak: 'Oak', willow: 'Willow', poplar: 'Poplar', pine: 'Tall black pine', pine2: 'Black pine', hazel: 'Hazel', thicket: 'Thicket', sapling: 'Sapling', juniper: 'Juniper' };
const KEEP = { birch: 0.5, beech: 0.5, oak: 0.72, willow: 0.6, poplar: 0.7, pine: 0.85, hazel: 0.6, thicket: 0.6, juniper: 0.5 };
const out = new Document(), buf = out.createBuffer(), sc = out.createScene('trees'); let tris = 0;
for (const [id, name] of Object.entries(WANT)) {
  const node = src.listNodes().find((n) => n.getName() === name + ' (summer)'), P = [], N = [], U = [], C = [], I = []; let H = 0;
  const pr = node.getMesh().listPrimitives(); for (const p of pr) { const m = p.getAttribute('POSITION').getMax([]); H = Math.max(H, m[1]); }
  for (const p of pr) {
    const leaf = p.getMaterial().getAlphaMode() === 'MASK' ? 1 : 0, a = p.getAttribute('POSITION'), n = p.getAttribute('NORMAL'), u = p.getAttribute('TEXCOORD_0'), c = p.getAttribute('COLOR_0'), b = P.length / 3, lo = a.getMin([]), hi = a.getMax([]), mid = [(lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * 0.35, (lo[2] + hi[2]) / 2], half = hi.map((v, i) => Math.max(0.2, (v - lo[i]) / 2)); let mean = 0;
    const lum = (i) => { const q = c ? c.getElement(i, []) : [1, 1, 1]; return 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]; }; for (let i = 0; i < a.getCount(); i++) mean += lum(i) / a.getCount();
    for (let i = 0; i < a.getCount(); i++) {
      const v = a.getElement(i, []), m = n.getElement(i, []), t = u.getElement(i, []); P.push(v[0] / H, v[1] / H, v[2] / H); U.push(...t);
      let o = m, deep = 1; if (leaf) { const r = v.map((e, k) => (e - mid[k]) / half[k]), l = Math.hypot(...r) || 1; deep = Math.min(1, 0.35 + 0.75 * l); const f = Math.sign(m[0] * r[0] + m[1] * r[1] + m[2] * r[2]) || 1; o = r.map((e, k) => (e / l) * 0.6 + m[k] * f * 0.55 + (k === 1 ? 0.16 : 0)); const q = Math.hypot(...o); o = o.map((e) => e / q); }
      N.push(...o); C.push(Math.min(1, 0.72 * Math.pow(lum(i) / mean, 0.7) * deep), leaf, 0);
    }
    // every other leaf card or so is enough, a little larger, when a wood is made of hundreds of these
    const ix = p.getIndices().getArray(), n0 = a.getCount(), root = Array.from({ length: n0 }, (_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, keep = leaf ? (KEEP[id] ?? 1) : 1;
    for (let i = 0; i < ix.length; i += 3) { root[find(ix[i])] = find(ix[i + 1]); root[find(ix[i + 1])] = find(ix[i + 2]); }
    const parts = new Map(); for (let i = 0; i < n0; i++) { const r = find(i); (parts.get(r) || parts.set(r, []).get(r)).push(i); } let k = 0; const on = new Set();
    for (const [r, list] of parts) { k++; if (((k * 0.6180339) % 1) > keep) continue; on.add(r); if (keep < 1) { const q = [0, 1, 2].map((e) => list.reduce((t, i) => t + P[(b + i) * 3 + e], 0) / list.length), g = 1 / Math.sqrt(keep) * 0.96; for (const i of list) for (let e = 0; e < 3; e++) P[(b + i) * 3 + e] = q[e] + (P[(b + i) * 3 + e] - q[e]) * g; } }
    for (let i = 0; i < ix.length; i += 3) if (on.has(find(ix[i]))) I.push(b + ix[i], b + ix[i + 1], b + ix[i + 2]);
  }
  tris += I.length / 3; const acc = (t, arr) => out.createAccessor().setType(t).setArray(arr).setBuffer(buf), prim = out.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(C))).setIndices(acc('SCALAR', new Uint32Array(I)));
  sc.addChild(out.createNode(id).setMesh(out.createMesh(id).addPrimitive(prim)).setExtras({ height: H })); console.log(id, H.toFixed(1) + ' m', I.length / 3, 'verts', P.length / 3);
}
await out.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write('public/models/trees.glb', out); console.log('tris', tris);
const T = dir + '/textures/', O = 'public/textures/trees/';
for (const [f, o, w, h] of [['small leaves_14', 'leaf_birch', 1024, 512], ['ovate leaves_11', 'leaf_beech', 1024, 512], ['lobed leaves_15', 'leaf_oak', 1024, 512], ['narrow leaves_21', 'leaf_willow', 1024, 512], ['round leaves_5', 'leaf_poplar', 1024, 512], ['needles_2', 'leaf_pine', 1024, 1024]]) await sharp(T + f + '.png').resize(w, h, { kernel: 'lanczos3' }).webp({ quality: 86, alphaQuality: 92, exact: true }).toFile(O + o + '.webp');
// winter twigs, in the same eight frames as the leaves (root at the left): each fork thinner than the one before
{
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), L = [], W = 1024, H = 512;
  const grow = (x, y, a, len, w, d, bx) => { const n = 4; let px = x, py = y; for (let i = 0; i < n; i++) { a += (R() - 0.5) * 0.34; const qx = px + Math.cos(a) * len / n, qy = py + Math.sin(a) * len / n; if (qx < bx[0] + 4 || qx > bx[1] - 4 || qy < bx[2] + 4 || qy > bx[3] - 4) return; L.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${qx.toFixed(1)}" y2="${qy.toFixed(1)}" stroke-width="${(w * (1 - 0.12 * i)).toFixed(2)}"/>`); px = qx; py = qy; if (d > 0 && R() < 0.9) grow(px, py, a + (i % 2 ? 1 : -1) * (0.5 + R() * 0.55), len * (0.5 + R() * 0.2), w * 0.62, d - 1, bx); } };
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const bx = [i * 256, i * 256 + 256, j * 256, j * 256 + 256]; for (const k of [-0.5, -0.15, 0.15, 0.5]) grow(bx[0] + 14, bx[2] + 128, k, 150 + R() * 50, 3.4, 3, bx); }
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g stroke="#fff" stroke-linecap="round">${L.join('')}</g></svg>`)).webp({ quality: 84, alphaQuality: 92, exact: true }).toFile(O + 'twigs.webp');
}
for (const [f, o] of [['birch bark_12', 'bark_birch'], ['beech bark_9', 'bark_beech'], ['furrowed bark_3', 'bark_oak'], ['willow bark_19', 'bark_willow'], ['pine bark_0', 'bark_pine']]) await sharp(T + f + '.png').toColourspace('srgb').removeAlpha().resize(256, 512).webp({ quality: 82 }).toFile(O + o + '.webp');
