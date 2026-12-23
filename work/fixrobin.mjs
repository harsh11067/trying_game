import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read('work/conv/robin.glb');
const root = doc.getRoot();
const dir = 'assets/raw/eurasian-robin-free-download/source/eurasian robin_free/';
const mk = (f) => doc.createTexture(f).setImage(fs.readFileSync(dir + f)).setMimeType('image/png');
const color = mk('UV1_eurasianrobin_color.png'), normal = mk('UV1_eurasianrobin_normal.png');
for (const m of root.listMaterials()) {
  console.log('mat', m.getName(), 'baseColor', m.getBaseColorFactor());
  if (['feather','body'].includes(m.getName())) { m.setBaseColorTexture(color).setNormalTexture(normal).setBaseColorFactor([1,1,1,1]).setRoughnessFactor(0.85).setMetallicFactor(0); }
}
// remove ground plane / helper cylinder
for (const n of root.listNodes()) { const me = n.getMesh(); if (me && ['Cylinder','Plane'].includes(me.getName())) { console.log('drop', me.getName()); n.dispose(); } }
await io.write('work/conv/robin_tex.glb', doc);
