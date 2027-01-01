// node work/beasts_pack.mjs <folder with bison_raw.glb, macaw_raw.glb, basin_raw.glb> — the bison, the macaws (work/blender/macaw.py) and the stone basin (beasts.py) made small
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { prune, dedup, meshopt, textureCompress, resample, weld } from '@gltf-transform/functions'; import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'node:fs';
await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const only = process.argv[3];
for (const [a, b, px] of [['bison_raw', 'bison', 1024], ['macaw_raw', 'parrots', 1024], ['basin_raw', 'find_basin', 1536]].filter((q) => !only || q[1] === only)) {
  const d = await io.read(`${process.argv[2]}/${a}.glb`), f = `public/models/${b}.glb`; await d.transform(dedup(), weld(), resample({ tolerance: 2e-4 }), prune({ keepAttributes: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 84, resize: [px, px] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(f, d);
  console.log(b, fs.statSync(f).size, d.getRoot().listAnimations().map((x) => x.getName() + ' ' + x.listChannels().length).join(', '), d.getRoot().listNodes().filter((n) => n.getMesh()).map((n) => n.getName() + ' ' + n.getMesh().listPrimitives()[0].getIndices().getCount() / 3).join(', '));
}
