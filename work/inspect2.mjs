import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const counts = {};
for (const n of doc.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m) continue;
  let tris = 0; for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
  const key = m.getName() + ' [' + m.listPrimitives().map(p=>p.getMaterial()?.getName()).join(',') + ']';
  counts[key] = counts[key] || { n: 0, tris, t: n.getTranslation().map(v=>v.toFixed(1)).join(','), s: n.getScale().map(v=>v.toFixed(2)).join(',') };
  counts[key].n++;
}
for (const [k,v] of Object.entries(counts).sort((a,b)=>b[1].tris-a[1].tris).slice(0,40)) console.log(v.n, 'x', v.tris, 'tris', k, 't', v.t, 's', v.s);
