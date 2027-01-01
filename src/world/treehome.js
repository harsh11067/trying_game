// What the house in the tree is made of. Modelled in Blender as a carpenter of its time would have built it (work/blender/treehouse.py,
// treehouse_room.py; the .blend files are beside them): this dresses the parts in worn wood, earth plaster and old cloth, hangs the
// things that hang, and lets the seasons change what is out on the porch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOKS, age, grain } from '../render/aged.js';
import { stir } from './life.js';
import { oneShadow } from '../render/still.js';

const B = import.meta.env.BASE_URL, V = (x, y, z) => new THREE.Vector3(x, y, z), I = new THREE.Matrix4();
export const HINGE = V(-1.35, 0.02, 4.0), HOOK = V(0.35, 2.735, 4.45), BELL = V(2.7, 2.62, 4.72);
// colours of what is not wood, earth or iron: [colour, roughness, metalness]
const PLAIN = { Leaf: ['#48622f', 0.72], Stem: ['#5b6638', 0.8], Petal: ['#4b4c8c', 0.7], PetalPale: ['#d3cfe2', 0.66], Throat: ['#e8e2d2', 0.7], Peach: ['#d8895c', 0.78], Persimmon: ['#a8481b', 0.5], Lacquer: ['#17110f', 0.3], Water: ['#1b2826', 0.08],
  Paper2: ['#c4b592', 0.9], Ink: ['#1b1815', 0.8], Page: ['#cfc09c', 0.9], Wax: ['#e6dcc2', 0.45], Soil: ['#2b2118', 1], Twig: ['#4d4032', 0.95] };
// woven things: [texture, tiles a metre of cloth, tint, how strongly the threads stand out]
const WOVEN = { Quilt: ['boro', 1, '#ffffff', 0.5, 12], QuiltBack: [null, 1, '#2c394e', 0.6, 12], Linen: [null, 1, '#cfc6b1', 0.55, 10], Ticking: ['ticking', 6, '#ffffff', 0.5, 10], Sashiko: ['sashiko', 4.2, '#ffffff', 0.5, 10], Indigo: [null, 1, '#2f415d', 0.75, 10], Cushion: [null, 1, '#6d4136', 0.9, 9], Wool: [null, 1, '#827a6a', 1.1, 7], Straw: [null, 1, '#a48a58', 1.3, 9] };
export const isCloth = (k) => !!WOVEN[k];

const tl = new THREE.TextureLoader(), texs = new Map();
function tex(name, rep, srgb = true) { const id = name + rep; if (!texs.has(id)) { const t = tl.load(`${B}textures/room/${name}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; texs.set(id, t); } return texs.get(id); }

export class Dress {
  constructor(opt = {}) { this.m = new Map(); this.opt = { local: true, soot: 0, damp: 0, runs: 0, dust: 0.2, ...opt }; this.special = {}; }
  of(key) {
    if (this.special[key]) return this.special[key]; if (this.m.has(key)) return this.m.get(key);
    const L = LOOKS['T' + key] || LOOKS[key], w = WOVEN[key], p = PLAIN[key], m = new THREE.MeshStandardMaterial({ vertexColors: true }); m.name = 'tree-' + key; m.userData.key = key;
    if (w) { m.color.set(w[2]); m.roughness = 0.95; if (w[0]) m.map = tex(w[0] + '.webp', w[1]); m.normalMap = tex('weave_n.png', w[4], false); m.normalScale.set(w[3], w[3]); m.side = THREE.DoubleSide; m.userData.key = key === 'Wool' ? 'Wool' : key === 'Straw' ? '' : 'Linen'; age(m, null, this.opt); m.userData.key = key; if (key === 'Straw') { m.userData.noAge = true; m.roughness = 0.9; } }
    else if (p) { m.color.set(p[0]); m.roughness = p[1]; if (/Leaf|Petal|Paper|Page/.test(key)) m.side = THREE.DoubleSide; m.userData.noAge = true; }
    else if (L) { m.userData.hasUv = m.userData.grain = /^(wood|timber|paintwood)$/.test(L.t); age(m, L, this.opt); }
    this.m.set(key, m); return m;
  }
}
// everything of one named object, in the frame of the deck, its shading baked by Blender in `color`
export function partsOf(scene, name) {
  const o = scene.getObjectByName(name), out = []; if (!o) return out; scene.updateMatrixWorld(true); const inv = scene.matrixWorld.clone().invert();
  o.traverse((m) => {
    if (!m.isMesh) return; const s = m.geometry, g = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = s.attributes[k], c = m.geometry.attributes.position.count, f = new Float32Array(c * n); if (a) for (let i = 0; i < c; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j); else if (k === 'color') f.fill(1); g.setAttribute(k, new THREE.BufferAttribute(f, n)); }
    g.setIndex(s.index.clone()); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); g.normalizeNormals(); out.push({ g, key: m.material.name.replace(/^YG_/, '') });
  });
  return out;
}
// lay parts down as few meshes: one for each material. `at`: where their own origin is, when they are to move
export function lay(scene, names, dress, into, { at = null, cast = true, name = '' } = {}) {
  const by = new Map(), out = []; for (const n of names) for (const { g, key } of partsOf(scene, n)) { const m = dress.of(key); if (m.userData.grain) grain(g, I); else g.deleteAttribute('agW'); if (at) g.translate(-at.x, -at.y, -at.z); if (!by.has(key)) by.set(key, []); by.get(key).push(g); }
  for (const [key, gs] of by) { const m = new THREE.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], dress.of(key)); m.castShadow = cast && !/Water|Glow|Paper/.test(key); m.receiveShadow = true; m.name = name + key; into.add(m); out.push(m); } return out;
}

export async function buildShell(T, loader) {
  const src = (await loader.loadAsync(B + 'models/treehouse_ext.glb')).scene, G = new THREE.Group(); G.position.y = T.deckH; G.name = 'treehouse-shell'; T.root.add(G); T.shell = G;
  const D = new Dress({ damp: 0.35, runs: 0.35, floor: -0.1, ceil: 9, dust: 0.25, crevice: 0.5 }), P = new Dress({ dust: 0.15 }), quiet = { cast: false };
  // the walls stand in the weather, the frame below them in the wet of the grass
  const under = new Dress({ damp: 0.7, floor: -5.4, ceil: 12, runs: 0.2, dust: 0 });
  // the lantern: oiled paper with one brushed character on it, lit from within after dusk
  const paper = tex('chochin.webp', 1); T.lanternMat = P.special.Paper = new THREE.MeshStandardMaterial({ map: tex('chochin_day.webp', 1), emissiveMap: paper, emissive: '#ffb066', emissiveIntensity: 0, roughness: 0.75, side: THREE.DoubleSide });
  lay(src, ['TH_Deck', 'TH_Rails', 'TH_House'], D, G, { name: 'th-' }); lay(src, ['TH_Frame', 'TH_Stairs'], under, G, { name: 'th-under-' }); lay(src, ['TH_Roof', 'TH_RoofTop'], D, G, { name: 'th-roof-' });
  lay(src, ['TP_Bracket', 'TP_Bench', 'TP_Basket', 'TP_Wood', 'TP_Barrel', 'TP_Pail', 'TP_Broom', 'TP_Sandals', 'TP_Pot'], P, G, { name: 'tp-' });
  T.door.position.set(HINGE.x, T.deckH + HINGE.y, HINGE.z); lay(src, ['TH_Door'], D, T.door, { at: V(HINGE.x, 0, HINGE.z), name: 'door-' });
  const hung = (n, at) => { const g = new THREE.Group(); g.position.copy(at); G.add(g); lay(src, [n], P, g, { at, name: n + '-' }); return g; }; T.hung = { lantern: hung('TP_Lantern', HOOK), bell: hung('TP_Bell', BELL) };
  // what comes and goes with the year: a sun hat on its peg, or persimmons drying; flowers up their canes; a quilt out to air
  const set = (names, o) => { const g = new THREE.Group(); G.add(g); g.userData.meshes = lay(src, names, P, g, o); return g; };
  const S = T.seasonal = { hat: set(['TP_Hat']), persimmons: set(['TP_Persimmons']), vine: set(['TP_Vine']), blooms: set(['TP_Blooms']), airing: set(['TP_Airing']) };
  G.updateWorldMatrix(true, true); const all = (g, o) => g.userData.meshes.forEach((m) => stir(m, G, { out: true, ...o }));
  for (const k of ['vine', 'blooms']) all(S[k], { dir: [1, 0.12, 0.45], weight: (p) => 0.022 * Math.max(0, p.y - 0.32) * (0.4 + 5 * Math.max(0, Math.hypot(p.x + 2.9, p.z - 4.4) - 0.1)), phase: (p) => p.x * 7 + p.y * 3 + p.z * 5 });
  all(S.persimmons, { dir: [0.3, 0, 1], weight: (p) => 0.05 * Math.max(0, 2.1 - p.y), phase: (p) => Math.round(p.x / 0.162) * 1.7 });
  all(S.airing, { dir: [1, 0, 0.25], weight: (p) => 0.07 * Math.max(0, 0.9 - p.y) ** 1.3, phase: (p) => p.z * 3.4 - p.y * 2 });
  oneShadow(G, (o) => o === T.hung.lantern || o === T.hung.bell || Object.values(S).includes(o));      // sixty parts, one shadow
  return G;
}

// the room: bed and bedding, chests, the armchair, guitar and coat take the place of what stood there
const GONE = ['Bed', 'Nightstand', 'Chest', 'Guitar', 'Armchair', 'FairyLights', 'Curtains'];
export async function furnish(T, loader) {
  const src = (await loader.loadAsync(B + 'models/treehouse_room.glb')).scene, G = new THREE.Group(); G.position.y = T.deckH; G.name = 'treehouse-room'; T.root.add(G); T.things = G;
  for (const n of GONE) { const o = T.interior?.getObjectByName('YG_Furn_' + n); o?.parent.remove(o); }
  T.interior?.getObjectByName('YG_Furn_PegRail')?.traverse((o) => { if (o.isMesh && o.material.userData.key === 'Wool') o.visible = false; });
  const D = new Dress({ dust: 0.12 }), names = src.children.map((o) => o.name).filter((n) => n.startsWith('TR_')); T.flameMat = D.special.Glow = new THREE.MeshBasicMaterial({ color: '#ffe2a8' });
  lay(src, names.filter((n) => !/Coat|Curtain/.test(n)), D, G, { cast: false, name: 'tr-' }); const coat = lay(src, ['TR_Coat'], D, G, { cast: false, name: 'coat-' }), drape = lay(src, ['TR_Curtain'], D, G, { cast: false, name: 'curtain-' }); G.updateWorldMatrix(true, true);
  for (const m of coat) stir(m, G, { dir: [1, 0, 0.3], weight: (p) => 0.01 * Math.max(0, 1.5 - p.y), phase: (p) => p.z * 4 });
  for (const m of drape) stir(m, G, { dir: [0.25, 0, -1], weight: (p) => 0.03 * Math.max(0, (2.1 - p.y) / 1.2) ** 1.5, phase: (p) => p.x * 6 - p.y * 2.4 });
  D.of('Lacquer').roughness = 0.48; D.of('Lacquer').envMapIntensity = 0.35;
  T.interior?.getObjectByName('YG_Furn_Picture')?.traverse((o) => { if (o.isMesh && o.material.map) { o.material.color.set('#9c8a72'); o.material.roughness = 1; } });      // a print that has hung there for years
  G.traverse((o) => { if (o.isMesh) o.material.userData.noWeather = true; });
  return G;
}

// every frame: hung things swing with the same wind that bends the grass
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function stirHouse(T, env, dt, camPos) {
  if (!T.hung) return; const t = env.elapsed, w = env.wind, near = !camPos || camPos.distanceTo(T.root.position) < 60;
  if (near) {
    const L = T.hung.lantern.rotation, b = T.hung.bell.rotation; L.x = w * (0.06 * Math.sin(t * 1.83) + 0.025 * Math.sin(t * 2.9 + 1)) + 0.03 * w; L.z = w * (0.045 * Math.sin(t * 1.57 + 2) + 0.02 * Math.sin(t * 3.3)); b.x = w * (0.16 * Math.sin(t * 2.6) + 0.07 * Math.sin(t * 4.1 + 1)) + 0.06 * w; b.z = w * (0.13 * Math.sin(t * 2.2 + 2) + 0.06 * Math.sin(t * 4.7)); b.y = 0.6 * Math.sin(t * 0.7) * w;
    if (T.flameMat) { const f = 0.86 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 17.3 + 1); T.flameMat.color.setRGB(1, 0.78 * f + 0.08, 0.42 * f + 0.04); }
  }
  // nobody sees the washing taken in: things change only while he is away, or before the first look
  T.dressT = (T.dressT ?? 0) - dt; if (T.dressT > 0) return; T.dressT = 1.5; const S = T.seasonal, away = !T.dressed || !camPos || camPos.distanceTo(T.root.position) > 45 || T.insideW > 0.9, cold = env.snowCover > 0.35, fall = env.autumnW > 0.45 || cold;
  // fresh stems for the vase, picked while he was out
  if (T.vase && (!T.dressed || !camPos || T.insideW < 0.1)) { const k = cold ? 3 : env.autumnW > 0.5 ? 2 : env.summerW > 0.5 ? 1 : 0; T.vase.forEach((o, i) => { o.visible = i === k; }); }
  if (!away) return; T.dressed = true; S.persimmons.visible = fall; S.hat.visible = !fall; S.vine.visible = !cold; S.blooms.visible = !cold && env.autumnW < 0.6; S.airing.visible = env.rain < 0.1 && !cold && env.hour > 7.5 && env.hour < 17.5;
}
