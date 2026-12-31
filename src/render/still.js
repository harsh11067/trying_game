// What does not change is not worked out again. Three habits of the big engines that three.js leaves to the game:
//  · an object that has not moved, and whose parents have not moved, keeps its place in the world (three.js works all of them
//    out again every frame: six thousand here, half of them the finger bones of robins)
//  · bones are never drawn, so nothing goes looking through them for things to draw (oneLook)
//  · the parts of a house that never move throw one shadow together, not one each (oneShadow)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const O = THREE.Object3D.prototype; let STAMP = 1;
// _l: the place it was last worked out from; _w: a new number each time its place in the world changes; _p, _pw: whose child it
// was then, and that parent's number. (A flag alone would not do: asking for one child's place clears its parent's flag, and the
// other children would never hear that the parent had moved.)
O.updateMatrix = function () {
  const p = this.position, q = this.quaternion, s = this.scale, v = this.pivot, l = this._l;
  if (l !== undefined && l[0] === p.x && l[1] === p.y && l[2] === p.z && l[3] === q.x && l[4] === q.y && l[5] === q.z && l[6] === q.w && l[7] === s.x && l[8] === s.y && l[9] === s.z && !v) return;
  if (l === undefined) this._l = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
  else { l[0] = p.x; l[1] = p.y; l[2] = p.z; l[3] = q.x; l[4] = q.y; l[5] = q.z; l[6] = q.w; l[7] = s.x; l[8] = s.y; l[9] = s.z; }
  const M = this.matrix; M.compose(p, q, s);
  if (v) { const e = M.elements, x = v.x, y = v.y, z = v.z; e[12] += x - e[0] * x - e[4] * y - e[8] * z; e[13] += y - e[1] * x - e[5] * y - e[9] * z; e[14] += z - e[2] * x - e[6] * y - e[10] * z; }
  this.matrixWorldNeedsUpdate = true;
};
function place(o, force) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  const p = o.parent, pw = p === null ? 0 : p._w;
  if (!(o.matrixWorldNeedsUpdate || force || o._w === undefined || o._p !== p || o._pw !== pw || !o.matrixAutoUpdate || !o.matrixWorldAutoUpdate)) return;
  if (o.matrixWorldAutoUpdate) { if (p === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(p.matrixWorld, o.matrix); }
  o.matrixWorldNeedsUpdate = false; o._w = ++STAMP; o._p = p; o._pw = pw;
}
O.updateMatrixWorld = function (force) { place(this, force); const c = this.children; for (let i = 0, n = c.length; i < n; i++) c[i].updateMatrixWorld(force); };
O.updateWorldMatrix = function (up, down, force = false) {
  if (up === true && this.parent !== null) this.parent.updateWorldMatrix(true, false);
  place(this, force); if (down === true) { const c = this.children; for (let i = 0, n = c.length; i < n; i++) c[i].updateWorldMatrix(false, true, force); }
};

// Once a frame, for the whole scene. A thing in which nothing has stirred for a while is only looked through every fourth frame
// (where the thing itself stands is still checked every time); the first stir wakes it again.
let turn = 0;
export function settle(scene) {
  place(scene, false); turn++; const c = scene.children;
  for (let i = 0, n = c.length; i < n; i++) {
    const o = c[i], k = o._still || 0;
    if (k > 40 && (turn + i) & 3) { const w = o._w; place(o, false); if (o._w === w) continue; }
    const s = STAMP; o.updateMatrixWorld(); o._still = STAMP === s ? k + 1 : 0;
  }
}

// skeletons out of sight of everything that goes through the scene looking for meshes (the skin reads its bones directly)
export function oneLook(scene) {
  let n = 0; scene.traverse((o) => { if (!o.isBone || o.parent?.isBone || o.userData.looked) return; o.userData.looked = true; let holds = false, k = 0; o.traverse((x) => { k++; if (x.isMesh || x.isPoints || x.isSprite || x.isLine || x.isLight) holds = true; }); if (!holds) { o.visible = false; n += k; } }); return n;
}

// one caster for all the solid, unmoving parts under root; moves(o) says which must keep their own shadow. It lies on layer 1, which
// only the sun looks at (render/shadows.js)
export function oneShadow(root, moves = () => false) {
  root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(), sets = new Map(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), out = [];
  const walk = (o) => {
    if (moves(o) || !o.visible) return; for (const c of o.children) walk(c);
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh || o.isInstancedMesh || o.customDepthMaterial || !o.layers.isEnabled(0)) return;
    const ms = [].concat(o.material); if (ms.some((m) => m.alphaTest > 0 || m.alphaMap || m.transparent || m.side !== ms[0].side || m.shadowSide !== ms[0].shadowSide)) return;
    const side = ms[0].shadowSide ?? (ms[0].side === THREE.DoubleSide ? THREE.DoubleSide : ms[0].side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide); let S = sets.get(side); if (!S) sets.set(side, S = { P: [], I: [], n: 0 });
    m4.multiplyMatrices(inv, o.matrixWorld); const a = o.geometry.attributes.position, ix = o.geometry.index, flip = m4.determinant() < 0, P = new Float32Array(a.count * 3), I = new Uint32Array(ix ? ix.count : a.count);
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m4); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    for (let i = 0; i < I.length; i += 3) { const x = ix ? ix.getX(i) : i, y = ix ? ix.getX(i + 1) : i + 1, z = ix ? ix.getX(i + 2) : i + 2; I[i] = x + S.n; I[i + 1] = (flip ? z : y) + S.n; I[i + 2] = (flip ? y : z) + S.n; }
    S.P.push(P); S.I.push(I); S.n += a.count; o.castShadow = false;
  };
  walk(root);
  for (const [side, S] of sets) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(S.n * 3), I = new Uint32Array(S.I.reduce((n, a) => n + a.length, 0)); let p = 0, i = 0; for (const a of S.P) { P.set(a, p); p += a.length; } for (const a of S.I) { I.set(a, i); i += a.length; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    const c = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side, shadowSide: side })); c.name = 'one-shadow'; c.castShadow = true; c.receiveShadow = false; c.layers.set(1); c.userData.noAge = c.userData.noCover = c.userData.noWeather = c.material.userData.noWeather = c.material.userData.noAge = true; root.add(c); out.push(c);
  }
  return out;
}

// still parts of one material under one root become one mesh; skip(o) leaves o and what hangs from it alone
export function fuse(root, skip = () => false) {
  root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(), sets = new Map();
  const walk = (o) => { if (skip(o)) return; for (const c of o.children) walk(c); if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o === root) return; const g = o.geometry, k = [o.material.uuid, o.castShadow, o.receiveShadow, !!g.index, Object.entries(g.attributes).map(([n, a]) => n + a.itemSize + a.array?.constructor.name + a.normalized).sort()].join(); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); };
  walk(root); let gone = 0;
  for (const os of sets.values()) {
    if (os.length < 2) continue; const g = mergeGeometries(os.map((o) => { const c = new THREE.BufferGeometry(); for (const n in o.geometry.attributes) c.setAttribute(n, o.geometry.attributes[n].clone()); if (o.geometry.index) c.setIndex(o.geometry.index.clone()); return c.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); })); if (!g) continue;
    const m = new THREE.Mesh(g, os[0].material); m.castShadow = os[0].castShadow; m.receiveShadow = os[0].receiveShadow; m.name = os[0].name || 'fused'; Object.assign(m.userData, os[0].userData); for (const o of os) o.parent.remove(o); root.add(m); gone += os.length - 1;
  }
  return gone;
}

// a coat has no facets: corners that share a place share one normal (up to a crease of about 75 degrees: hooves and horns keep theirs)
export function smooth(g, crease = 0.25) {
  if (g.userData.smooth) return g; g.userData.smooth = true; const P = g.attributes.position, ix = g.index, n = ix ? ix.count : P.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = new Map(), faces = [], own = [], N = g.attributes.normal.clone(), key = (i) => `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`;
  for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map((k) => (ix ? ix.getX(t + k) : t + k)); a.fromBufferAttribute(P, v[0]); b.fromBufferAttribute(P, v[1]).sub(a); c.fromBufferAttribute(P, v[2]).sub(a); const f = b.cross(c).clone(), u = f.clone().normalize(); faces.push([f, u]); for (const i of v) { const k = key(i); if (!at.has(k)) at.set(k, []); at.get(k).push(faces.length - 1); (own[i] ||= []).push(faces.length - 1); } }
  for (let i = 0; i < P.count; i++) { if (!own[i]) continue; const me = faces[own[i][0]][1], s = new THREE.Vector3(); for (const f of at.get(key(i))) if (faces[f][1].dot(me) > crease) s.add(faces[f][0]); if (s.lengthSq() > 0) { s.normalize(); N.setXYZ(i, s.x, s.y, s.z); } }
  g.setAttribute('normal', N); return g;
}

// An animal that came in six or seven pieces on the same bones, each its own draw (and each working out all the bones for itself),
// becomes one skin for each coat it wears, and is left out of the picture when it is not in it.
export function oneSkin(root) {
  const sets = new Map(); root.updateWorldMatrix(true, true); const same = (a, b) => a.bones.length === b.bones.length && a.bones.every((x, i) => x === b.bones[i]) && a.boneInverses.every((m, i) => m.equals(b.boneInverses[i])), bones = [];
  root.traverse((o) => { if (!o.isSkinnedMesh || Array.isArray(o.material) || o.geometry.morphAttributes.position) return; const s = bones.find((k) => same(k, o.skeleton)); if (s) o.skeleton = s; else bones.push(o.skeleton); const M = o.material, k = [M.name, M.map?.source.uuid, M.color?.getHex(), M.side, M.alphaTest, o.parent.uuid, o.matrix.elements.map((v) => v.toFixed(5)), o.bindMatrix.elements.map((v) => v.toFixed(5)), bones.indexOf(o.skeleton), !!o.geometry.index, Object.entries(o.geometry.attributes).map(([n, a]) => n + a.itemSize + a.array?.constructor.name + a.normalized).sort()].join('|'); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); });
  for (const os of sets.values()) { if (os.length < 2) continue; const g = mergeGeometries(os.map((o) => o.geometry)); if (!g) continue; os[0].geometry = g; for (const o of os.slice(1)) o.parent.remove(o); }
  root.userData.skins = []; root.traverse((o) => { if (o.isSkinnedMesh) { o.boundingSphere = new THREE.Sphere(); o.frustumCulled = false; root.userData.skins.push(o); } });
  return root;
}

// how much room such a skin takes: a ball of radius r about a point h above where it stands. (Said again every few frames: the files
// keep their sizes in all sorts of units, and some change them as they move.)
const _im = new THREE.Matrix4(), _c = new THREE.Vector3();
export function takesRoom(root, h, r) {
  const k = root.userData, n = k.roomT = (k.roomT || 0) + 1; if (n > 3 && n % 8) return;
  _c.set(0, h, 0).applyMatrix4(root.matrixWorld); for (const o of k.skins) { const s = o.matrixWorld.getMaxScaleOnAxis(); if (!(s > 0)) continue; _im.copy(o.matrixWorld).invert(); o.boundingSphere.center.copy(_c).applyMatrix4(_im); o.boundingSphere.radius = r / s; o.frustumCulled = n > 2; }
}
