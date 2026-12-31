// At the foot of the greatest cedar: a straw rope twisted round it with tassels and folded paper, a mossed granite lantern, a stone
// basin that a bamboo spout has been filling for as long as anyone remembers, a ladle laid across it, a low fence tied with palm rope.
// Modelled in Blender (work/blender/shrine.py); the rope is wound here, because only the game knows the tree's girth.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOKS, age, grain } from '../render/aged.js';
import { Dress, partsOf } from './treehome.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), I = new THREE.Matrix4();

// moss where the rain lies and in the damp near the ground, pale rings of lichen where it is dry; for a material `age` has been at
export function mossy(m, amount = 0.5) {
  const inner = m.onBeforeCompile, key = m.customProgramCacheKey(), U = { uMoss: { value: amount } };
  m.onBeforeCompile = function (sh, r) {
    inner.call(this, sh, r); Object.assign(sh.uniforms, U); const at = '#define roughness agRo'; if (!sh.fragmentShader.includes(at)) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMoss;').replace(at, `{
      vec3 mn = normalize(vAgN); float m1 = gvA(vAgP * 4.7 + 2.0), m2 = gvA(vAgP * 15.0 + 8.0), m3 = gvA(vAgP * 60.0), low = 1.0 - smoothstep(0.05, 0.7, vAgP.y - uAgY.x);
      float li = smoothstep(0.62, 0.7, gvA(vAgP * 8.0 + 31.0)) * smoothstep(0.35, 0.6, m3 * 0.5 + m2 * 0.5) * 0.4; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.34, 0.27), li);
      float mw = smoothstep(0.32, 0.62, mn.y * 0.3 + low * 0.24 + (m1 - 0.5) * 1.1 + (m2 - 0.5) * 0.5 + uMoss * 0.42); mw *= 0.62 + 0.38 * smoothstep(0.3, 0.6, m3);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.028, 0.04, 0.012), vec3(0.105, 0.135, 0.035), m3 * 0.7 + m2 * 0.3), mw * 0.93); agRo = mix(agRo, 1.0, mw); agD *= 1.0 - 0.6 * mw; agD += (vec3(m3, gvA(vAgP * 60.0 + 9.0), gvA(vAgP * 60.0 + 19.0)) - 0.5) * mw * 0.55;
    }
    ${at}`);
  };
  m.customProgramCacheKey = () => key + '|moss'; m.needsUpdate = true; return m;
}

// copies of the Blender parts at given places, merged to one mesh a material
function raise(src, items, dress, into, name) {
  const by = new Map(), seen = new Map();
  items.forEach(([part, M], n) => {
    if (!seen.has(part)) seen.set(part, partsOf(src, part).map(({ g, key }) => { if (dress.of(key).userData.grain) grain(g, I); else g.deleteAttribute('agW'); return { g, key }; }));
    for (const { g, key } of seen.get(part)) { const c = g.clone().applyMatrix4(M); c.normalizeNormals(); const w = c.attributes.agW; if (w) for (let i = 0; i < w.count; i++) w.setXY(i, w.getX(i) + n * 0.37, w.getY(i) + n * 0.61); if (!by.has(key)) by.set(key, []); by.get(key).push(c); }
  });
  for (const [key, gs] of by) { const m = new THREE.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], dress.of(key));  m.userData.noCover = /tassel/i.test(name); m.castShadow = !/Water|Paper/.test(key); m.receiveShadow = true; m.name = name + key; into.add(m); }
}

export async function raiseShrine(C, loader) {
  const s = C.great, P = C.shrineAt; if (!s || !P) return; const src = (await loader.loadAsync(import.meta.env.BASE_URL + 'models/shrine.glb')).scene, G = new THREE.Group(); G.name = 'shrine'; C.group.add(G);
  const a = C.toPath, ry = Math.atan2(Math.cos(a), Math.sin(a)), H = (x, z) => C.terrain.height(x, z), up = V(0, 1, 0), place = (p, r = 0, k = 1) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(up, ry + r), V(k, k, k)), time = { value: 0 };
  // ---- stone
  const S = new Dress({ local: true, damp: 0.6, floor: Math.min(P.lantern.y, P.basin.y) - 0.05, ceil: 1e3, runs: 0.35, dust: 0.1 }); mossy(S.of('RiverStone'), 0.42);
  S.special.Shuro = new THREE.MeshStandardMaterial({ color: '#231b16', roughness: 1, vertexColors: true }); S.special.Shuro.userData.noAge = true;
  const lit = S.special.Paper = new THREE.MeshStandardMaterial({ color: '#d8cdb0', roughness: 0.9, emissive: '#ff9d4a', emissiveIntensity: 0, side: THREE.DoubleSide }); lit.userData.noAge = lit.userData.noWeather = true;
  const land = place(P.basin).multiply(new THREE.Matrix4().makeTranslation(0, 0.424, 0.055)), hit = V(0, 0, 0).applyMatrix4(land), W = S.special.Water = new THREE.MeshStandardMaterial({ color: '#141d1a', roughness: 0.05, metalness: 0 }); W.userData.noAge = W.userData.noWeather = true;
  W.onBeforeCompile = (sh) => { sh.uniforms.uT = time; sh.uniforms.uHit = { value: new THREE.Vector2(hit.x, hit.z) }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp; uniform float uT; uniform vec2 uHit;').replace('#include <normal_fragment_maps>', `{ vec2 q = vWp - uHit; float d = length(q) + 1e-4, w = (cos(d * 210.0 - uT * 17.0) * 0.5 + cos(d * 128.0 - uT * 12.0 + 1.0) * 0.35) * exp(-d * 10.0) * 0.55 + sin(dot(vWp, vec2(41.0, 23.0)) + uT * 1.7) * 0.02; vec3 n = normalize(vec3(q.x / d * w, 1.0, q.y / d * w)); normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); }`); }; W.customProgramCacheKey = () => 'shrine-water';
  raise(src, [['SH_Lantern', place(P.lantern, 0.12)], ['SH_Basin', place(P.basin)]], S, G, 'shrine-');
  // ---- the fence, both ways from the gap, its posts upright whatever the ground does
  const F = new Dress({ local: true, damp: 0.75, floor: P.lantern.y - 0.4, ceil: 1e3, runs: 0.2, dust: 0.1 }); F.special.Shuro = S.special.Shuro; const L = 1.3, items = [], d = (L + 0.02) / P.fence, on = (t) => { const x = s.x + Math.cos(t) * P.fence, z = s.z + Math.sin(t) * P.fence; return V(x, H(x, z), z); };
  for (const [t0, n] of [[a + 0.24, 3], [a - 0.24 - 3 * d, 3]]) { for (let i = 0; i < n; i++) { const p = on(t0 + i * d), x = on(t0 + (i + 1) * d).sub(p).multiplyScalar(1 / L), z = V(-x.z, 0, x.x).normalize().negate(); items.push(['SH_Fence', new THREE.Matrix4().makeBasis(x, up, z).setPosition(p)]); } items.push(['SH_Post', new THREE.Matrix4().setPosition(on(t0 + n * d))]); }
  raise(src, items, F, G, 'fence-');
  // ---- the rope: two strands laid round each other, thick before the path and thinner behind, bristling a little
  const hR = 2.9, rad = (t) => { const lobe = Math.pow(Math.max(0, Math.cos(t * s.lobes + s.phase + 0.15 * Math.sin(t * 3))), 2.2); return s.R * (1 - 0.86 * Math.pow(hR / s.H, 0.85)) * (1 + 0.12 * Math.exp(-hR / 4)) * (1 + (0.95 * lobe + 0.25) * Math.exp(-hR / 2.4)) * 1.06; };
  const hull = Array.from({ length: 90 }, (_, i) => { const t = (i / 90) * TAU; return [Math.cos(t) * rad(t), Math.sin(t) * rad(t)]; }), girth = (t) => { let m = 0; const c = Math.cos(t), n = Math.sin(t); for (const [x, z] of hull) m = Math.max(m, x * c + z * n); return m; };      // (pulled tight it spans the hollows between the roots)
  const thick = (t) => 0.052 + 0.05 * Math.pow(0.5 + 0.5 * Math.cos(t - a), 1.4), sag = (t) => -0.05 * Math.pow(0.5 + 0.5 * Math.cos(t - a), 3), N = 360, RS = 9, turns = 34, pos = [], uv = [], idx = [], mid = (t, o) => { const r = thick(t), R = girth(t) + r * 1.5, w = t * turns + o; return [s.x + Math.cos(t) * (R + Math.cos(w) * r * 0.86), s.y + hR + sag(t) + Math.sin(w) * r * 0.86, s.z + Math.sin(t) * (R + Math.cos(w) * r * 0.86)]; };
  for (const o of [0, Math.PI]) { const b0 = pos.length / 3; let run = 0, was = null;
    for (let i = 0; i <= N; i++) { const t = (i / N) * TAU, c = V(...mid(t, o)), q = V(...mid(t + 0.004, o)).sub(c).normalize(), e = V(Math.cos(t), 0, Math.sin(t)), n = V(0, 0, 0).crossVectors(q, e).normalize(), r = thick(t) * 0.98; e.crossVectors(n, q); if (was) run += c.distanceTo(was); was = c;
      for (let k = 0; k <= RS; k++) { const u = (k / RS) * TAU, f = 1 + 0.07 * Math.sin(k * 5.1 + i * 0.9) * Math.sin(k * 2.3 + 1); pos.push(c.x + (e.x * Math.cos(u) + n.x * Math.sin(u)) * r * f, c.y + (e.y * Math.cos(u) + n.y * Math.sin(u)) * r * f, c.z + (e.z * Math.cos(u) + n.z * Math.sin(u)) * r * f); uv.push(k / RS * 0.5 + run * 0.35, run); } }
    for (let i = 0; i < N; i++) for (let k = 0; k < RS; k++) { const p = b0 + i * (RS + 1) + k; idx.push(p, p + 1, p + RS + 1, p + 1, p + RS + 2, p + RS + 1); } }
  for (let i = 0; i < 420; i++) { const t = a + (Math.random() - 0.5) * 3.6, c = V(...mid(t, i % 2 ? 0 : Math.PI)), q = V(...mid(t + 0.01, i % 2 ? 0 : Math.PI)).sub(c).normalize(), o = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).cross(q).normalize(), r = thick(t), l = 0.05 + Math.random() * 0.09, b = pos.length / 3, w = V(0, 0, 0).crossVectors(q, o).multiplyScalar(0.0028), p = c.clone().addScaledVector(o, r * 0.9), e = p.clone().addScaledVector(q, l).addScaledVector(o, l * (0.15 + Math.random() * 0.45)); pos.push(p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z, e.x, e.y, e.z); uv.push(0, 0, 0.01, 0, 0, l); idx.push(b, b + 1, b + 2, b + 1, b, b + 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals(); const straw = new THREE.MeshStandardMaterial(); straw.userData.key = 'Straw'; straw.userData.hasUv = true; age(straw, { ...LOOKS.Straw, c: '#94815a' }, { local: true, soot: 0, damp: 0, runs: 0.5, dust: 0, crevice: 0 }); const rope = new THREE.Mesh(rg, straw); rope.castShadow = rope.receiveShadow = true; rope.name = 'shimenawa'; rope.userData.noCover = true; G.add(rope);
  const T = new Dress({ local: true, damp: 0, dust: 0, runs: 0.3 }), hang = (t, k = 1.55) => { const r = girth(t) + thick(t) * k; return V(s.x + Math.cos(t) * r, s.y + hR + sag(t) - thick(t) * 1.1, s.z + Math.sin(t) * r); };
  raise(src, [-0.63, -0.21, 0.21, 0.63].map((o) => ['SH_Tassel', new THREE.Matrix4().compose(hang(a + o), new THREE.Quaternion().setFromAxisAngle(up, o * 9), V(1, 1 + 0.12 * Math.cos(o * 3), 1))]), T, G, 'tassel-');
  const white = new THREE.MeshStandardMaterial({ color: '#e4dfd0', roughness: 0.85, side: THREE.DoubleSide }); white.userData.noAge = true; const leaf = mergeGeometries(partsOf(src, 'SH_Shide').map(({ g }) => { g.deleteAttribute('agW'); g.deleteAttribute('color'); return g; })), shide = [-0.84, -0.42, 0, 0.42, 0.84].map((o) => { const m = new THREE.Mesh(leaf, white); m.position.copy(hang(a + o, 1.9)); m.rotation.y = Math.PI / 2 - (a + o); m.castShadow = m.receiveShadow = true; m.name = 'shide'; G.add(m); return m; });
  // ---- the water: out of the cane, down into the bowl
  const tip = V(0, 0.752, -0.022), pathAt = (f) => { const t = f * 0.258; return V(0, tip.y - 0.1 * t - 4.9 * t * t, tip.z + 0.3 * t); }, sp = [], si = [], SR = 7, SN = 14; for (let i = 0; i <= SN; i++) { const p = pathAt(i / SN), r = 0.0085 - 0.0042 * (i / SN) ** 0.6; for (let k = 0; k < SR; k++) { const u = (k / SR) * TAU; sp.push(Math.cos(u) * r * 1.2, p.y + Math.sin(u) * r * 0.25, p.z + Math.sin(u) * r); } } for (let i = 0; i < SN; i++) for (let k = 0; k < SR; k++) { const p = i * SR + k, q = i * SR + (k + 1) % SR; si.push(p, p + SR, q, q, p + SR, q + SR); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals(); const sm = new THREE.MeshStandardMaterial({ color: '#dbe8ea', roughness: 0.06, transparent: true, opacity: 0.5, depthWrite: false }); sm.userData.noAge = sm.userData.noWeather = true;
  sm.onBeforeCompile = (sh) => { sh.uniforms.uT = time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float f = 0.752 - position.y; transformed.x += (sin(uT * 23.0 - f * 60.0) * 0.0012 + sin(uT * 9.0 - f * 25.0) * 0.0016) * smoothstep(0.02, 0.3, f); transformed.xz *= 1.0; transformed.z += sin(uT * 31.0 - f * 75.0) * 0.0011 * smoothstep(0.02, 0.3, f); }'); }; sm.customProgramCacheKey = () => 'spout';
  const run = new THREE.Mesh(sg, sm); run.applyMatrix4(place(P.basin)); run.name = 'spout'; G.add(run); C.spout = hit.clone();
  C.shrine = { group: G, update(env, cam) { const near = cam.distanceToSquared(hit); time.value = env.elapsed % 1000; run.visible = near < 40 * 40; lit.emissiveIntensity = env.lampFactor * (1.5 + 0.12 * Math.sin(env.elapsed * 7.3) * Math.sin(env.elapsed * 3.1)); if (near < 90 * 90) shide.forEach((m, i) => { m.rotation.x = (0.05 + Math.sin(env.elapsed * 1.7 + i) * 0.1 + Math.sin(env.elapsed * 4.3 + i * 2) * 0.03) * (0.3 + env.wind); }); } };
}
