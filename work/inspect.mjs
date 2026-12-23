import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/core';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  try {
    const doc = await io.read(f); const r = doc.getRoot();
    const scene = r.getDefaultScene() || r.listScenes()[0];
    const b = getBounds(scene);
    const size = b.max.map((v,i)=>(v-b.min[i]).toFixed(2));
    let tris = 0; for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount())/3; }
    console.log(`\n== ${f}\n size ${size} min ${b.min.map(v=>v.toFixed(2))} tris ${Math.round(tris)} meshes ${r.listMeshes().length} skins ${r.listSkins().length} mats ${r.listMaterials().length}`);
    console.log(' anims:', r.listAnimations().map(a=>a.getName()).join(', ').slice(0,600));
    console.log(' textures:', r.listTextures().map(t=>`${t.getName()||t.getURI()}:${t.getSize()?.join('x')}`).join(', ').slice(0,400));
    console.log(' materials:', r.listMaterials().map(m=>m.getName()).join(', ').slice(0,300));
  } catch(e) { console.log('ERR', f, e.message); }
}
