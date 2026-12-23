// node work/khata_pack.mjs house|furniture|nature — packs the grandma's-house pieces for the game: cut-out textures as alpha
// tests, webp, meshopt; furniture: one node per Poly Haven model, simplified to what a room needs.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, textureCompress, simplify, weld, mergeDocuments, unpartition, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const what = process.argv[2], G = '/mnt/c/Users/kumar/yugure_blender/grandma/', PH = new URL('../assets/raw/polyhaven/', import.meta.url).pathname, OUT = new URL('../public/models/', import.meta.url).pathname;
if (what === 'house') {
  const doc = await io.read(G + 'khata_raw.glb');
  for (const m of doc.getRoot().listMaterials()) if (m.getAlphaMode() === 'BLEND') { m.setAlphaMode('MASK').setAlphaCutoff(/Mural/.test(m.getName()) ? 0.35 : 0.45); }
  // the diorama's plinth is a solid block that comes up through the bedroom: cut the part inside the walls away
  const clipOut = (node, mats, [x0, x1, z0, z1], yMin, yMax = 99) => {
    for (const p of node.getMesh().listPrimitives()) {
      if (!mats.test(p.getMaterial().getName())) continue;
      const sem = p.listSemantics(), acc = sem.map((q) => p.getAttribute(q)), ix = p.getIndices(), t = node.getTranslation(), iP = sem.indexOf('POSITION'), out = [];
      const V = (i) => acc.map((a) => a.getElement(i, [])), mix = (a, b, k) => a.map((e, j) => e.map((v, q) => v + (b[j][q] - v) * k));
      const split = (poly, d) => { const A = [], B = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = d(a), db = d(b); (da >= 0 ? A : B).push(a); if ((da >= 0) !== (db >= 0)) { const m = mix(a, b, da / (da - db)); A.push(m); B.push(m); } } return [A, B]; };
      const emit = (poly) => { for (let i = 1; i + 1 < poly.length; i++) out.push(poly[0], poly[i], poly[i + 1]); };
      const X = (v) => v[iP][0] + t[0], Yy = (v) => v[iP][1] + t[1], Z = (v) => v[iP][2] + t[2];
      for (let i = 0; i < ix.getCount(); i += 3) {
        let poly = [V(ix.getScalar(i)), V(ix.getScalar(i + 1)), V(ix.getScalar(i + 2))];
        for (const d of [(v) => x0 - X(v), (v) => X(v) - x1, (v) => z0 - Z(v), (v) => Z(v) - z1, (v) => yMin - Yy(v), (v) => Yy(v) - yMax]) { if (poly.length < 3) break; const [keep, rest] = split(poly, d); emit(keep); poly = rest; }
      }
      acc.forEach((a, j) => p.setAttribute(sem[j], a.clone().setArray(new Float32Array(out.flatMap((v) => v[j])))));
      p.setIndices(ix.clone().setArray(new Uint32Array(out.length).map((_, i) => i)));
    }
  };
  clipOut(doc.getRoot().listNodes().find((n) => n.getName() === 'KH_House'), /^T_TileBricksDark_C$/, [-6.12, 6.12, -3.2, 3.2], -0.35);
  // and whatever sticks through the walls into the rooms (planks, brackets, a box on the back wall)
  clipOut(doc.getRoot().listNodes().find((n) => n.getName() === 'KH_House'), /^(?!T_Decal|T_TileRoof)/, [-5.975, 5.975, -3.045, 3.045], 0.055, 2.815);
  // the sacks lying in the boat go with the boat
  {
    const all = doc.getRoot().listNodes().find((n) => n.getName() === 'KH_Sacks'), boat = doc.getRoot().listNodes().find((n) => n.getName() === 'KH_Boat');
    const cargo = doc.createNode('KH_Cargo').setTranslation(all.getTranslation()), mesh = doc.createMesh('KH_Cargo');
    for (const p of all.getMesh().listPrimitives()) mesh.addPrimitive(p.clone());
    cargo.setMesh(mesh); all.listParents().find((q) => q.propertyType !== 'Root').addChild(cargo);
    clipOut(all, /./, [6, 8.6, 10.2, 12.4], -9);
    for (const box of [[-20, 6, -20, 20], [8.6, 20, -20, 20], [6, 8.6, -20, 10.2], [6, 8.6, 12.4, 20]]) clipOut(cargo, /./, box, -9);
    void boat;
  }
  await doc.transform(prune({ keepAttributes: true }), dedup({ propertyTypes: ['Accessor', 'Texture'] }),   // the plain KH_ materials look alike to dedup, and stay apart
     textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 84 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(OUT + 'khata.glb', doc);
} else {
  // id: [triangles to keep, texture size]
  const LIST = { painted_wooden_table: [900, 1024], painted_wooden_bench: [900, 1024], painted_wooden_chair_02: [1300, 512], painted_wooden_cabinet: [2300, 1024], painted_wooden_cabinet_02: [1000, 1024], painted_wooden_shelves: [600, 512], painted_wooden_stool: [700, 512],
    painted_wooden_nightstand: [500, 512], painted_wooden_sofa: [4000, 1024], spinning_wheel_01: [14000, 1024], vintage_day_bed: [2800, 1024], treasure_chest: [7000, 1024], wicker_basket_01: [5000, 512], wicker_basket_02: [5000, 512], wooden_bowl_01: [1800, 512], wooden_bowl_02: [1200, 256], jug_01: [2200, 512],
    brass_pot_01: [2000, 512], brass_pot_02: [1800, 512], pot_enamel_01: [2600, 512], vintage_oil_lamp: [3000, 512], wooden_broom: [3500, 512], wooden_bucket_01: [2600, 512], antique_ceramic_vase_01: [2000, 512], food_apple_01: [700, 256], yellow_onion: [700, 256], carved_wooden_plate: [1200, 512],
    mantel_clock_01: [4000, 512], fishermans_hat: [3000, 512], wooden_lantern_01: [5000, 512] };
  const NATURE = { rock_moss_set_01: [5200, 1024], rock_moss_set_02: [5200, 1024], tree_stump_01: [2600, 1024], dead_tree_trunk_02: [3200, 1024], wooden_picnic_table: [1600, 1024], stone_fire_pit: [2600, 1024], celandine_01: [1400, 512], dandelion_01: [1400, 512], nettle_plant: [2400, 512] };
  const out = new Document(); out.createBuffer(); const S = out.createScene('furniture');
  for (const [id, [tris, size]] of Object.entries(what === 'nature' ? NATURE : LIST)) {
    const d = await io.read(`${PH}${id}/${id}.gltf`), sc = d.getRoot().listScenes()[0], top = d.createNode(id);
    for (const n of [...sc.listChildren()]) { sc.removeChild(n); top.addChild(n); } sc.addChild(top);
    let n = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) n += p.getIndices().getCount() / 3;
    for (const m of d.getRoot().listMaterials()) { m.setName(id + (/(glass|flame)/i.exec(m.getName())?.[0] ? '_' + /(glass|flame)/i.exec(m.getName())[0].toLowerCase() : '')); if (m.getAlphaMode() === 'BLEND' && !/glass/i.test(m.getName())) m.setAlphaMode('MASK'); }
    const tr = [weld()]; if (n > tris * 1.15) tr.push(simplify({ simplifier: MeshoptSimplifier, ratio: tris / n, error: 0.02 }));
    await d.transform(...tr, textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [size, size], slots: /baseColor/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [size / 2, size / 2], slots: /^(?!baseColor)/ }));
    let k = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) k += p.getIndices().getCount() / 3;
    const map = mergeDocuments(out, d); S.addChild(map.get(top)); map.get(sc).dispose(); console.log(id, n, '→', Math.round(k));
  }
  await out.transform(unpartition(), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(OUT + (what === 'nature' ? 'nature.glb' : 'khata_furniture.glb'), out);
}
for (const f of ['khata.glb', 'khata_furniture.glb', 'nature.glb']) if (fs.existsSync(OUT + f)) console.log(f, (fs.statSync(OUT + f).size / 1e6).toFixed(2), 'MB');
