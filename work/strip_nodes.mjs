// node work/strip_nodes.mjs file.glb name… — takes the named things out of a packed model that no longer needs them
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), [f, ...names] = process.argv.slice(2), a = fs.statSync(f).size, d = await io.read(f);
for (const n of d.getRoot().listNodes()) if (names.includes(n.getName())) { n.traverse((c) => { if (c !== n) c.dispose(); }); n.dispose(); }
await d.transform(prune()); await io.write(f, d); console.log(f, a, '->', fs.statSync(f).size, d.getRoot().listScenes()[0].listChildren().map((n) => n.getName()).join(' '));
