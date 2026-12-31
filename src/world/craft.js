// How the things people have made here are dressed: farmhouses, the barn, the resting place on the ridge, guide posts, wood stacks.
// Twenty materials a house would be twenty draws a house. Everything of wood is one surface and everything of earth and stone
// another; what tells cedar from bamboo is the colour in the corners of each piece and how large the grain lies on it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOKS, age, grain } from '../render/aged.js';
import { mossy } from './shrine.js';
import { partsOf } from './treehome.js';

const I = new THREE.Matrix4(), V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), WOOD = 0.6;
export const at = (x, y, z, ry = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(1, 1, 1));
const TINT = { Soot: '#0d0b0a', Doma: '#6d5b45', Ware: '#4b5047', Rice: '#d2cdbb', Nori: '#161a17', Sheath: '#7d7b47', Tea: '#5d5a20', Thatch: '#7c7264', Rick: '#cba565', Water: '#1b2826', Leaf: '#48622f', Persimmon: '#a5430f', Lacquer: '#17110f', Ceramic: '#b9ad93', Paper2: '#c4b592', Bamboo: '#8f7c4c', Straw: '#9c8660', Rope: '#7d6844', Hewn: '#54412d', Cut: '#8d6d45', TBark: '#54432f', Earth: '#bfa078', RiverStone: '#8d8980', Charred: '#453c34',
  Flag: '#827d73', Bengara: '#7d3423', PaleWood: '#8f7757', Bib: '#8e2f26', Ash: '#8a857c', Kettle: '#2b2623', Rust: '#4d3a30', Embers: '#2a1a14', Felt: '#6e231b', Kasa: '#6c2a20', KasaPale: '#b9ab88', Coal: '#121113', Petal: '#4b4c8c', PetalPale: '#d3cfe2' };
const kind = (key) => (LOOKS['T' + key] || LOOKS[key])?.t;
// which surface a thing belongs to: in and about a house; and by the wayside, where stone has moss on it and iron rusts
export const family = (key) => { if (/^(Paper|LampPaper)$/.test(key)) return key; if (/^(Thatch|Rick)$/.test(key)) return 'thatch'; const t = kind(key); return t === 'timber' || t === 'wood' ? 'wood' : /^(Soot|Doma|Earth|RiverStone|Iron)$/.test(key) ? 'earth' : 'small'; };
export const wayFamily = (key) => (key === 'Paper' ? 'glow' : key === 'Embers' ? 'embers' : key === 'Brass' ? 'brass' : /^(Rust|Kettle|Iron)$/.test(key) ? 'iron' : /^(RiverStone|Flag|Soot|Doma|Earth)$/.test(key) ? 'stone' : /^Kasa/.test(key) ? 'kasa' : /^(Bib|Ash|Felt)$/.test(key) ? 'matte' : key === 'Bengara' ? 'wood' : family(key));

const S = { wood: { t: 'timber', k: 0.95, n: 1.1, r: [0.68, 1], s: WOOD }, earth: { t: 'lime', k: 0.72, n: 1.0, r: [0.78, 1], s: 1.15, box: 1 }, thatch: { t: 'thatch', k: 1, n: 1.5, r: [0.86, 1] }, stone: { t: 'lime', k: 0.85, n: 1.5, r: [0.66, 0.97], s: 0.9, box: 1 }, iron: { t: 'plate', k: 0.95, n: 0.9, r: [0.5, 0.92], metal: 0.4, s: 1.1 } };
function make(what, opt) { const look = S[what], m = new THREE.MeshStandardMaterial({ vertexColors: true }); m.userData.key = 'Hamlet'; m.userData.hasUv = !look.box && what !== 'iron'; m.userData.grain = what === 'wood'; age(m, look, { local: true, soot: 0, dust: 0.2, ...opt }); m.userData.noAge = true; m.name = 'craft-' + what; return m; }
const plain = (o) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); m.userData.noAge = true; return m; };
const HOUSE = { damp: 0.55, runs: 0.32, floor: 0.05, ceil: 6 }, OPEN = { damp: 0, runs: 0.2 };
// the surfaces: `Out` for what stands in the open and is already in its place, the others in the frame of a house
export function houseSurfaces() { return { wood: make('wood', HOUSE), earth: make('earth', HOUSE), thatch: make('thatch', { ...HOUSE, damp: 0, runs: 0.12 }), woodOut: make('wood', OPEN), earthOut: make('earth', OPEN), thatchOut: make('thatch', OPEN), small: plain({ roughness: 0.62 }) }; }
// oiled paper: the light that falls on its other side comes through
function oiled(m) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.directDiffuse += max(0.0, dot(-geometryNormal, directionalLights[0].direction)) * directionalLights[0].color * pow(diffuseColor.rgb, vec3(0.8)) * 0.2;
    #endif
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ambientLightColor * 0.25;`); };
  m.customProgramCacheKey = () => 'oiled-paper'; return m;
}
let shared = null;
export function waySurfaces() {
  return (shared ||= { ...houseSurfaces(), stone: mossy(make('stone', { damp: 0.6, floor: -1.6, ceil: 1e3, runs: 0.35, dust: 0.1 }), 0.3), stoneOut: mossy(make('stone', { damp: 0, runs: 0.3, dust: 0.1 }), 0.4), iron: make('iron', OPEN), brass: plain({ roughness: 0.4, metalness: 0.75 }), matte: plain({ roughness: 1 }), kasa: oiled(plain({ roughness: 0.86 })),
    glow: Object.assign(plain({ color: '#d8cdb0', roughness: 0.9, emissive: '#ff9d4a', emissiveIntensity: 0, side: THREE.DoubleSide }), { name: 'ToroGlow' }), embers: Object.assign(plain({ roughness: 1, emissive: '#ff4d12', emissiveIntensity: 0 }), { name: 'Embers' }) });
}

// give a part the colour of what it is made of, in its corners, and lay the grain at its own size
function fold(g, key, fam) {
  if (/Paper$|^glow$/.test(fam)) return { g, fam };
  const L = LOOKS['T' + key] || LOOKS[key], t = new THREE.Color(TINT[key] || L?.c || '#777777'), c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * t.r, c.getY(i) * t.g, c.getZ(i) * t.b);
  if (fam === 'wood') { grain(g, I); const w = g.attributes.agW, k = WOOD / (L?.s || 0.55); for (let i = 0; i < w.count; i++) w.setXY(i, w.getX(i) * k, w.getY(i) * k); }
  else if (fam === 'thatch') { const u = g.attributes.uv, k = key === 'Rick' ? 2.1 : 1; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * k, (1 - u.getY(i)) * k); }      // (glTF counts v downward: the reeds point down the roof)
  return { g, fam };
}

// The parts of one Blender file, and copies of them put where they belong.
export class Kit {
  constructor(src, mats, fam = family) { this.src = src; this.mats = mats; this.fam = fam; this.done = new Map(); }
  parts(name, all) { const id = name + (all || ''); if (!this.done.has(id)) this.done.set(id, partsOf(this.src, name).map(({ g, key }) => fold(g, key, all || this.fam(key)))); return this.done.get(id); }
  // items: [part's name, matrix, family it is all to be] → one mesh a surface; `out`: they stand in the open, each worn in its own way
  join(items, name, into, out) {
    const by = new Map(); items.forEach(([n, M, all], k) => { for (const { g, fam } of this.parts(n, all)) { const c = g.clone().applyMatrix4(M); c.normalizeNormals(); const w = c.attributes.agW; if (w && out) for (let i = 0; i < w.count; i++) w.setXY(i, w.getX(i) + k * 0.37, w.getY(i) + k * 0.61); if (!by.has(fam)) by.set(fam, []); by.get(fam).push(c); } });
    return [...by].map(([fam, gs]) => { const m = new THREE.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], this.mats[fam + (out ? 'Out' : '')] || this.mats[fam]); m.name = name + '-' + fam; m.castShadow = !/Paper|small|glow|embers|brass/.test(fam); m.receiveShadow = true; into?.add(m); return m; });
  }
}
// what stands along the ways (work/blender/wayside.py), fetched once for everyone who sets some of it down
let way = null;
export const wayside = (loader) => (way ||= loader.loadAsync(import.meta.env.BASE_URL + 'models/wayside.glb').then(({ scene }) => { const mats = waySurfaces(); return { mats, kit: new Kit(scene, mats, wayFamily), house: new Kit(scene, mats) }; }));
