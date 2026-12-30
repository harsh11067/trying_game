// The arched bridge out to the islet: the user's Japanese bridge (work/new_pack.mjs bends it to a walkable size and lays
// the grain along every timber), in photo-scanned grey planks and beams, on four posts driven into the lake bed.
import * as THREE from 'three';
import { ISLE } from './layout.js';

export async function loadBridge(app, loader) {
  const { scene, terrain: T, colliders: C } = app, B = ISLE.bridge, len = B.z0 - B.z1, mid = (B.z0 + B.z1) / 2, y0 = 0.9;
  // you walk on its back; the rails stop you, but only while you are up there (a swimmer passes beneath)
  const deck = (u) => y0 + B.rise * (1 - (2 * u / len) ** 2);
  C.addSurface(B.x, mid, B.w / 2, len / 2 + 0.25, 0, (lx, lz) => deck(Math.max(-len / 2, Math.min(len / 2, lz))), 'bridge');
  for (const s of [-1, 1]) C.addBox(B.x + s * (B.w / 2 - 0.03), mid, 0.05, len / 2, 0, 'rail', 0.35, y0 + B.rise + 1.1);
  const tl = new THREE.TextureLoader(), tex = async (n, srgb) => { const t = await tl.loadAsync(`${import.meta.env.BASE_URL}textures/khata/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [gltf, planks, planksN, beam, beamN] = await Promise.all([loader.loadAsync(import.meta.env.BASE_URL + 'models/bridge.glb'), tex('planks', 1), tex('planks_n'), tex('beam', 1), tex('beam_n')]);
  const mat = { deck: new THREE.MeshStandardMaterial({ name: 'bridge-deck', map: planks, normalMap: planksN, roughness: 0.92, color: '#d8cfc2' }), beam: new THREE.MeshStandardMaterial({ name: 'bridge-beam', map: beam, normalMap: beamN, roughness: 0.9, color: '#b9a48f' }) };
  const g = app.bridge = new THREE.Group(); g.name = 'bridge'; g.position.set(B.x, y0, mid);
  gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, mat[/deck/.test(o.material.name) ? 'deck' : 'beam']); m.applyMatrix4(o.matrixWorld); m.castShadow = m.receiveShadow = true; g.add(m); } });
  for (const u of [-len * 0.2, len * 0.2]) for (const s of [-1, 1]) {
    const x = s * (B.w / 2 - 0.16), top = deck(u) - y0 - 0.12, bot = T.height(B.x + x, mid + u) - y0 - 0.4, geo = new THREE.CylinderGeometry(0.095, 0.115, top - bot, 12, 1, true), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.7, uv.getY(i) * (top - bot) * 0.6);
    const p = new THREE.Mesh(geo, mat.beam); p.position.set(x * 1.0, (top + bot) / 2, u); p.castShadow = p.receiveShadow = true; g.add(p);
    if (s > 0) { const b = new THREE.Mesh(new THREE.BoxGeometry(B.w + 0.1, 0.16, 0.18), mat.beam); b.position.set(0, top - 0.1, u); b.castShadow = b.receiveShadow = true; g.add(b); }
  }
  scene.add(g);
}
