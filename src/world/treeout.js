// What has grown up round the outside of the house in the tree (work/blender/treehouse_out.py): crooked braces out of the trunk
// under the deck, a porch pole with an old wisteria on it, a raised vent on the ridge that glows at night, a lookout of woven withies
// up on the left-hand limb with its ladder, a long rope swing under the great limb, a hoist and its basket, strings of small paper
// lanterns. The parts are laid in the deck's frame, as the rest of the house is.
import * as THREE from 'three';
import { Dress, lay } from './treehome.js';
import { stir } from './life.js';
import { oneShadow } from '../render/still.js';
import { damp, clamp } from '../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const NEST = V(-4.4, 5.0, -0.55), LIMB = V(7.2, 2.98, 1.0), SEAT_Y = -4.55, ROPE = LIMB.y - SEAT_Y, PULLEY = V(6.34, 2.2, -1.15);
const LADDER = [V(-4.4, 0, 1.42), V(-4.4, 5.0, 0.76)];
// lantern strings: from, to, how far they sag, how many
const STRINGS = [[V(-3.3, 5.98, -0.05), V(-0.05, 5.06, 3.66), 0.5, 4], [V(0.05, 5.04, 3.7), V(3.2, 2.52, 4.86), 0.42, 3], [V(5.07, 2.28, -1.15), V(3.22, 2.5, 4.8), 0.62, 5], [V(-3.2, 2.52, 4.86), V(-5.0, 1.12, 6.4), 0.2, 2]];
const HANG = [V(5.55, 2.72, 1.5), V(8.3, 3.42, 0.72)];      // and two by themselves, on the great limb

export async function buildOutside(T, loader, colliders, app) {
  const src = (await loader.loadAsync(import.meta.env.BASE_URL + 'models/treehouse_out.glb')).scene, G = new THREE.Group(); G.position.y = T.deckH; G.name = 'treehouse-outside'; T.root.add(G); const O = T.outside = { G, anim: [] };
  const weather = new Dress({ damp: 0.4, runs: 0.3, floor: -0.2, ceil: 9, dust: 0.2, crevice: 0.5 }), low = new Dress({ damp: 0.7, floor: -5.4, ceil: 12, runs: 0.2, dust: 0 }), plain = new Dress({ dust: 0.1 });
  // paper lit from inside after dusk: brightest low down where the flame is, darker at the ribs
  const glow = O.glow = new THREE.MeshStandardMaterial({ color: '#e9dcc0', vertexColors: true, roughness: 0.85, emissive: '#ff9c48', emissiveIntensity: 0, side: THREE.DoubleSide }); glow.name = 'tree-Globe'; glow.userData.noAge = true;
  const flat = (c, r, side) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: r, vertexColors: true, side: side ? THREE.DoubleSide : THREE.FrontSide }); m.userData.noAge = true; return m; };
  const own = { Globe: glow, Wist: flat('#9a78b0', 0.7, 1), WistPale: flat('#d3bedb', 0.7, 1), WLeaf: flat('#5d7f36', 0.72, 1), Trunkwood: weather.of('Hewn'), Peach: flat('#d8895c', 0.78) }; for (const [k, m] of Object.entries(own)) { m.name ||= 'tree-' + k; m.userData.key ||= k; }
  for (const D of [weather, low, plain]) Object.assign(D.special, own);
  lay(src, ['TX_Posts', 'TX_Vent', 'TX_Nest', 'TX_Ladder', 'TX_SwingTop', 'TX_Hoist', 'TX_WVine'], weather, G, { name: 'tx-' }); lay(src, ['TX_Braces', 'TX_Under'], low, G, { name: 'tx-low-' });
  const set = (names) => { const g = new THREE.Group(); G.add(g); g.userData.meshes = lay(src, names, plain, g, { name: 'tx-' }); return g; };
  O.leaves = set(['TX_WLeaves']); O.blooms = set(['TX_WBlooms']); G.updateWorldMatrix(true, true);
  // racemes swing from the pole, leaves flutter; both a good deal more out over the gable
  const hang = (p) => Math.max(0, (p.y < 3 ? 2.62 : 5.4) - p.y);
  for (const [g, a] of [[O.leaves, 0.05], [O.blooms, 0.13]]) g.userData.meshes.forEach((m) => stir(m, G, { out: true, dir: [1, 0.1, 0.5], weight: (p) => a * (0.12 + Math.min(1.1, hang(p))), phase: (p) => p.x * 5.1 + p.z * 3.3 - p.y * 1.2 }));
  O.leafMats = [...new Set([...O.leaves.userData.meshes, ...O.blooms.userData.meshes].map((m) => m.material).filter((m) => m.userData.key === 'WLeaf' || /WLeaf/.test(m.name)))];

  // the swing: seat and both ropes one body, turning about the limb
  const S = O.swing = new THREE.Group(); S.position.copy(LIMB); G.add(S); lay(src, ['TX_Seat'], plain, S, { name: 'swing-' }).forEach((m) => { m.position.y = -ROPE; }); const rope = plain.of('Rope');
  for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.013, 0.013, ROPE - 0.2, 6, 1, true); g.translate(s * 0.27, -(ROPE - 0.2) / 2, 0); const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.85), 3)); const m = new THREE.Mesh(g, rope); m.castShadow = true; m.name = 'swing-rope'; S.add(m); }
  O.sw = { a: 0, v: 0, tw: 0 };
  // the hoist: basket and rope over the pulley
  const C = O.creel = new THREE.Group(); G.add(C); lay(src, ['TX_Creel'], plain, C, { name: 'creel-' }); const rg = new THREE.CylinderGeometry(0.008, 0.008, 1, 5, 1, true); rg.translate(0, -0.5, 0); rg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rg.attributes.position.count * 3).fill(0.8), 3)); const R = O.line = new THREE.Mesh(rg, rope); R.position.copy(PULLEY); R.position.x -= 0.07; R.castShadow = true; R.name = 'hoist-rope'; G.add(R); O.drop = 1.1; O.dropTo = 1.1; O.dropV = 0;

  // the lanterns: one mesh, many times, each turning on its own bit of string
  const at = [], line = []; for (const [a, b, sag, n] of STRINGS) { const P = []; for (let i = 0; i <= 22; i++) { const f = i / 22; P.push(V().lerpVectors(a, b, f).setY(a.y + (b.y - a.y) * f - sag * 4 * f * (1 - f))); } line.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 26, 0.006, 4)); for (let i = 0; i < n; i++) { const f = (i + 0.75) / (n + 0.5); at.push(V().lerpVectors(a, b, f).setY(a.y + (b.y - a.y) * f - sag * 4 * f * (1 - f))); } } at.push(...HANG);
  const strings = new THREE.Mesh(line[0], new THREE.MeshStandardMaterial({ color: '#3a3026', roughness: 1 })); { const all = line.map((g) => g.toNonIndexed()), n = all.reduce((k, g) => k + g.attributes.position.count, 0), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const f = new Float32Array(n * 3); let o = 0; for (const q of all) { f.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(f, 3)); } strings.geometry = g; } strings.material.userData.noAge = true; strings.name = 'lantern-strings'; G.add(strings);
  const tmp = new THREE.Group(); O.globes = lay(src, ['TX_Globe'], plain, tmp, { name: 'globe-' }).map((m) => { const im = new THREE.InstancedMesh(m.geometry, m.material, at.length); im.name = m.name; im.castShadow = false; im.frustumCulled = false; G.add(im); return im; }); O.at = at; O.hung = at.map((p, i) => ({ p, s: 0.92 + ((i * 37) % 10) * 0.026, y: i * 1.9, f: 1.6 + ((i * 53) % 10) * 0.09 }));
  // (what is out of sight for being small is judged by the whole string of them, not by one)
  const all = new THREE.Sphere(); new THREE.Box3().setFromPoints(at).getBoundingSphere(all); all.radius += 0.6; O.globes.forEach((m) => { at.forEach((p, i) => m.setMatrixAt(i, new THREE.Matrix4().setPosition(p))); m.boundingSphere = all.clone(); });
  O.globes.forEach((m) => { m.userData.moving = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); });
  oneShadow(G, (o) => o === S || o === T.musicBox || o === C || o === R || o === O.leaves || o === O.blooms || O.globes.includes(o));

  // ---------------- what of it is solid, and what can be stood on
  const y = T.deckY, W = (x, yy, z) => T.toWorld(x, T.deckH + yy, z), circ = (x, z, r, a, b, tag) => { const w = W(x, 0, z); colliders.addCircle(w.x, w.z, r, tag, y + a, y + b); }, box = (x, z, hx, hz, a, b, tag) => { const w = W(x, 0, z); colliders.addBox(w.x, w.z, hx, hz, T.yaw, tag, y + a, y + b); };
  for (const s of [-1, 1]) circ(s * 3.2, 4.86, 0.13, -0.4, 2.6, 'post'); circ(5.07, -1.15, 0.09, -0.4, 2.4, 'post'); for (const [x, z] of [[-5.05, 0.42], [-5.05, -1.75], [-3.42, -1.72]]) circ(x, z, 0.08, -0.4, 4.6, 'post'); box(-4.4, 1.3, 0.27, 0.12, -0.4, 2.6, 'ladder');
  box(-4.8, -0.05, 0.42, 2.0, -9, -3.5, 'woodstack'); { const w = W(-2.9, 0, -1.35), g = app.terrain.height(w.x, w.z); colliders.addCircle(w.x, w.z, 0.28, 'block', g - 1, g + 0.46); }
  const nw = W(NEST.x, 0, NEST.z); colliders.addSurface(nw.x, nw.z, 1.1, 1.1, T.yaw, () => y + NEST.y, 'nest'); { const c = Math.cos(T.yaw), s = Math.sin(T.yaw); colliders.addRing(nw.x, nw.z, () => [1.18, 1.3], c, s, 'rail', y + NEST.y - 0.5, y + NEST.y + 0.95, []); }
  // ---------------- the places
  const d = V().subVectors(LADDER[1], LADDER[0]), L = d.length(), u = d.clone().divideScalar(L), gap = L / 16.6, dir = (v) => V(v.x * Math.cos(T.yaw) + v.z * Math.sin(T.yaw), v.y, -v.x * Math.sin(T.yaw) + v.z * Math.cos(T.yaw)), r1 = LADDER[0].clone().addScaledVector(u, gap);
  T.spots.nestLadder = { foot: W(-4.4, 0, 1.86), base: W(r1.x, r1.y, r1.z), rungs: 16, step: dir(u.clone().multiplyScalar(gap)), yaw: T.yaw + Math.PI, half: 0.19, top: NEST.y, exit: W(-4.4, NEST.y, -0.3) };
  T.spots.nest = { seat: W(-4.55, NEST.y + 0.42, -1.02), facing: T.yaw - 0.15, from: W(-4.4, NEST.y, -0.3), shot: { pos: W(-5.9, NEST.y + 1.9, -3.2), look: W(-2.6, NEST.y - 0.2, 14), fov: 56 } };
  T.spots.swing = { at: W(LIMB.x, SEAT_Y, LIMB.z), approach: W(LIMB.x, SEAT_Y - 0.5, LIMB.z + 0.75), facing: T.yaw }; const q = T.spots.swing.approach; q.y = app.terrain.height(q.x, q.z);
  T.spots.hoist = W(4.45, 0, -1.1); T.spots.basketLow = W(PULLEY.x, -4.6, PULLEY.z);
  // indoors, on the nightstand: a music box, its cylinder on show (audio.js musicBox)
  { const M = T.musicBox = new THREE.Group(), wood = plain.of('DarkWood'), brass = plain.of('Brass'), bx = (w, h, d, x, y, z, m, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(0.9), 3)); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.receiveShadow = true; M.add(o); return o; };
    bx(0.15, 0.008, 0.1, 0, 0.004, 0, wood); for (const s of [-1, 1]) { bx(0.15, 0.05, 0.007, 0, 0.029, s * 0.047, wood); bx(0.007, 0.05, 0.094, s * 0.0715, 0.029, 0, wood); } bx(0.15, 0.007, 0.1, 0, 0.098, -0.066, wood, -1.25); bx(0.105, 0.003, 0.03, -0.005, 0.04, 0.024, brass);
    const c = new THREE.CylinderGeometry(0.0145, 0.0145, 0.1, 18, 40), P = c.attributes.position; for (let i = 0; i < P.count; i++) if (Math.sin(i * 91.7) > 0.86 && Math.abs(P.getY(i)) < 0.045) { P.setX(i, P.getX(i) * 1.12); P.setZ(i, P.getZ(i) * 1.12); } c.rotateZ(Math.PI / 2); c.computeVertexNormals(); c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(1), 3)); M.drum = new THREE.Mesh(c, brass); M.drum.position.set(-0.004, 0.04, -0.012); M.add(M.drum); M.position.set(-0.972, 0.553, 0.672); M.rotation.y = 0.16; G.add(M); M.stand = T.toWorld(-0.8, T.deckH, 1.32); }
  // up in the lookout: a round sawn off the limb to sit on, a folded blanket over it
  { const hue = (g, v) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3)); return g; }, log = new THREE.CylinderGeometry(0.165, 0.185, 0.37, 18, 3), P = log.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.045 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } log.computeVertexNormals();
    const pad = new THREE.BoxGeometry(0.4, 0.05, 0.34, 10, 3, 10), R = pad.attributes.position; for (let i = 0; i < R.count; i++) { const x = R.getX(i), z = R.getZ(i), e = Math.max(0, Math.abs(x) - 0.14) / 0.06; R.setY(i, R.getY(i) * (1 - 0.25 * e) - 0.03 * e * e - 0.008 * Math.cos(x * 9) * Math.cos(z * 11)); } pad.computeVertexNormals();
    for (const [g, m, y] of [[hue(log, 0.85), plain.of('DarkWood'), 0.185], [hue(pad, 0.9), plain.of('Wool'), 0.395]]) { const o = new THREE.Mesh(g, m); o.position.set(-4.55, NEST.y + y, -1.02); o.rotation.y = 0.25; o.castShadow = o.receiveShadow = true; o.name = 'nest-stool'; G.add(o); } const s = T.spots.nest.seat; app.colliders.addCircle(s.x, s.z, 0.16, 'stool', s.y - 0.5, s.y); }
  // two warm lights among the strings, for the lamp pool
  O.lamps = [W(-1.7, 5.0, 2.0), W(4.3, 1.75, 1.9), W(-4.1, 1.9, 5.7)].map((p) => Object.assign(p, { noPerch: true, range: 11 })); app.lanternSpots.push(...O.lamps);
  return O;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), SC = V(1, 1, 1), H = new THREE.Color();
export function stirOutside(T, env, dt, camPos, audio) {
  const O = T.outside; if (!O) return; const t = env.elapsed, w = env.wind, far = camPos ? camPos.distanceTo(T.root.position) : 0;
  const S = O.sw; if (!S.ridden) { const push = w * 0.05 * Math.sin(t * 0.83) * Math.sin(t * 0.21 + 1); S.v += (-9.81 / ROPE * Math.sin(S.a) - 0.12 * S.v + push) * dt; S.a += S.v * dt; S.tw = damp(S.tw, 0.12 * w * Math.sin(t * 0.37), 1, dt); }
  O.swing.rotation.set(-S.a, S.tw, 0);
  if (T.musicBox && O.boxOn?.()) T.musicBox.drum.rotation.x += dt * 0.55;
  O.glow.emissiveIntensity = env.lampFactor * (1.5 + 0.08 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 11.9));
  // the hoist runs at a steady hand-over-hand pace
  if (Math.abs(O.dropTo - O.drop) > 0.004) { const v = clamp((O.dropTo - O.drop) * 2, -0.85, 0.95); O.dropV = damp(O.dropV, v * (0.72 + 0.28 * Math.sin(t * 7)), 6, dt); O.drop += O.dropV * dt; if ((O.creakT = (O.creakT ?? 0) - dt) < 0) { O.creakT = 0.75; O.onCreak?.(); } } else O.dropV = damp(O.dropV, 0, 4, dt);
  if (far < 160) {
    O.creel.position.set(PULLEY.x - 0.07, PULLEY.y - O.drop, PULLEY.z); O.line.scale.y = O.drop; const sw = 0.05 * w * Math.sin(t * 1.3) * Math.min(1, O.drop / 2); O.creel.rotation.set(sw, t * 0.05 * w, sw * 0.6); O.creel.position.x += sw * 0.3;
    O.hung.forEach((h, i) => { E.set(w * (0.13 * Math.sin(t * h.f + h.y) + 0.06), h.y + w * 0.4 * Math.sin(t * 0.6 + h.y), w * 0.11 * Math.sin(t * h.f * 0.87 + h.y * 2)); M.compose(h.p, Q.setFromEuler(E), SC.setScalar(h.s)); for (const g of O.globes) g.setMatrixAt(i, M); }); for (const g of O.globes) g.instanceMatrix.needsUpdate = true;
  }
  // the vine keeps the year: racemes in spring, green through summer, gold in autumn, bare wood in the snow. It changes while he is away
  if ((O.dressT = (O.dressT ?? 0) - dt) < 0) { O.dressT = 1.2; if (!O.dressed || far > 45 || T.insideW > 0.9) { O.dressed = true; O.leaves.visible = env.snowCover < 0.35; O.blooms.visible = env.springW > 0.4; H.copy(env.seasonCols.leaf); if (env.springW > 0.4) H.set('#7f9a45'); for (const m of O.leafMats) m.color.copy(H).multiplyScalar(1.15); } }
}
