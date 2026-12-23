// node work/lh_pack.mjs in.glb out.glb — keep only the YG_Lighthouse scene of the Blender export (the exporter can
// write the other open scenes too), prune what's left unused — but keep every vertex attribute: the game textures the
// pieces through TEXCOORD_0 and lays the baked occlusion on TEXCOORD_1, though no glTF material uses them — then meshopt.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, meshopt, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
const [src, dst, sceneName = 'YG_Lighthouse'] = process.argv.slice(2);     // a third argument names another scene (YG_TowerProps)
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot();
const keep = sceneName === '*' ? root.listScenes()[0] : root.listScenes().find((s) => s.getName() === sceneName);   // '*': an Unreal export (one scene)
if (!keep) throw new Error('no ' + sceneName + ' scene');
for (const s of root.listScenes()) if (s !== keep) { for (const n of s.listChildren()) n.dispose(); s.dispose(); }
root.setDefaultScene(keep);
await doc.transform(prune({ keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(dst, doc);
console.log('scenes', root.listScenes().map((s) => s.getName()), 'nodes', keep.listChildren().map((n) => n.getName()).join(' '));
