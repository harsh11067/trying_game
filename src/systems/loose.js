// Loose things: a leather ball, buckets, split billets, pumpkins, the glass floats in the cove. They have weight (cannon-es): kicked they
// roll off down the slope, knock against walls and one another, float on the lake and come to rest again. Each lies on its own
// piece of ground (a plane laid to the slope under it, or the boards of a deck), and only what is near a moving thing is solid for
// it, so all of this costs nothing while everything is still.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grain } from '../render/aged.js';
import { Dress } from '../world/treehome.js';
import { houseAt, CABINS, TREEHOUSE } from '../world/layout.js';
import { MILL_AT, WELL_AT } from '../world/finds.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), LOOSE = 1, FIXED = 2, HIM = 4, I = new THREE.Matrix4();
const SAY = { ball: ['thud', 0.3, 1.5], wood: ['wood', 0.34, 1.35], bucket: ['wood', 0.4, 1.05], glass: ['ting', 0.16, 1.1], gourd: ['thud', 0.34, 1.15] };

export class Loose {
  constructor(app) { this.app = app; this.list = []; this.fixed = new Map(); this.group = new THREE.Group(); this.group.name = 'loose'; app.scene.add(this.group); this.last = app.player.pos.clone(); this.acc = 0; this.make(); }
  // ---------------- what there is
  mesh(D, parts) { const g = new THREE.Group(); for (const [key, geos] of parts) { const q = geos.length > 1 ? mergeGeometries(geos) : geos[0], m = typeof key === 'string' ? D.of(key) : key; if (!q.attributes.color) q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(0.95), 3)); if (m.userData.grain) grain(q, I); const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; o.userData.moving = true; g.add(o); } this.group.add(g); return g; }
  make() {
    const D = this.D = new Dress({ dust: 0.15 }), { app } = this, H = (x, z) => app.terrain.height(x, z), out = (kind, g, shape, size, mass, x, z, o = {}) => this.list.push({ kind, g, shape, size, mass, home: V(x, (o.y ?? H(x, z)) + (o.up ?? size[0]), z), yaw: o.yaw || 0, lie: o.lie || 0, float: o.float ?? 0.5, damp: o.damp ?? 0.25, t: 0 });
    const T = (lx, lz) => { const w = app.treehouse.toWorld(lx, 0, lz); return [w.x, w.z]; };
    // a kemari ball: two rounds of deerskin sewn together at the waist
    const ball = () => { const s = new THREE.SphereGeometry(0.115, 28, 18), P = s.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 0.115, k = 1 - 0.13 * Math.exp(-((y / 0.11) ** 2)) + 0.012 * Math.sin(Math.atan2(P.getZ(i), P.getX(i)) * 12) * Math.exp(-((y / 0.2) ** 2)); P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k); } s.computeVertexNormals(); { const c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 40, y = P.getY(i) * 40, z = P.getZ(i) * 40, n = 0.8 + 0.1 * Math.sin(x * 0.7 + Math.sin(z)) + 0.07 * Math.sin(y * 1.3 + x) - 0.2 * Math.exp(-((y / 1.1) ** 2)); c.set([n, n * 0.95, n * 0.86], i * 3); } s.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
      const b = new THREE.TorusGeometry(0.101, 0.006, 6, 30); b.rotateX(Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: '#b3956a', roughness: 0.82, vertexColors: true }); m.userData.noAge = true; return this.mesh(D, [[m, [s]], ['Leather', [b]]]); };
    { const [x, z] = T(-8.4, 8.6); out('ball', ball(), 's', [0.115], 0.25, x, z, { damp: 0.32, float: 0.25 }); const [a, b] = houseAt(CABINS[0], -1.6, 6.4); out('ball', ball(), 's', [0.115], 0.25, a, b, { damp: 0.32, float: 0.25 }); }
    const bucket = () => { const st = []; for (let i = 0; i < 12; i++) { const g = new THREE.BoxGeometry(0.086, 0.27, 0.017); g.rotateX(-0.1); g.translate(0, 0, 0.152); g.rotateY((i / 12) * 6.283); st.push(g); } const b = new THREE.CylinderGeometry(0.14, 0.14, 0.018, 14); b.translate(0, -0.115, 0); st.push(b); const hoop = [0.08, -0.08].map((y) => { const g = new THREE.TorusGeometry(0.163 + y * 0.1, 0.007, 6, 24); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return g; }), bail = new THREE.TorusGeometry(0.158, 0.006, 5, 14, Math.PI); bail.rotateX(1.2); bail.translate(0, 0.13, 0); return this.mesh(D, [['Cedar', st], ['Iron', [...hoop, bail]]]); };
    for (const [x, z] of [[WELL_AT.x + 1.9, WELL_AT.z + 0.7], [MILL_AT.x - 2.6, MILL_AT.z - 1.7], T(2.6, 2.2)]) out('bucket', bucket(), 'c', [0.14, 0.175, 0.27], 1.1, x, z, { float: 0.35, up: 0.137, damp: 0.4 });
    const billet = (i) => { const r = 0.06 + 0.012 * (i % 3), l = 0.42, g = new THREE.CylinderGeometry(r * 0.96, r, l, 12, 3), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const a = Math.atan2(P.getZ(k), P.getX(k)), n = 1 + 0.07 * Math.sin(a * 3 + i) + 0.04 * Math.sin(a * 7 + i * 2); P.setX(k, P.getX(k) * n); P.setZ(k, P.getZ(k) * n); } g.computeVertexNormals(); return [this.mesh(D, [['Hewn', [g]]]), r, l]; };
    for (let i = 0; i < 5; i++) { const [g, r, l] = billet(i), [x, z] = T(-2.9 + Math.cos(i * 1.35 + 0.6) * (0.75 + 0.12 * i), -1.35 + Math.sin(i * 1.35 + 0.6) * (0.75 + 0.12 * i)); out('wood', g, 'c', [r, r, l], 1.6, x, z, { lie: 1, yaw: i * 1.9, up: r + 0.01, float: 0.6, damp: 0.45 }); }
    const gourd = (i) => { const R = 0.125 + 0.018 * i, s = new THREE.SphereGeometry(R, 36, 18), P = s.attributes.position; for (let k = 0; k < P.count; k++) { const a = Math.atan2(P.getZ(k), P.getX(k)), y = P.getY(k) / R, w = 1 - 0.085 * Math.abs(Math.cos(a * 5)) ** 6 * (1 - y * y), d = 0.72 - 0.16 * Math.exp(-((1 - Math.abs(y)) * 9)); P.setXYZ(k, P.getX(k) * w, P.getY(k) * d, P.getZ(k) * w); } s.computeVertexNormals(); const st = new THREE.CylinderGeometry(0.011, 0.02, 0.06, 7); st.translate(0, R * 0.68, 0); const m = new THREE.MeshStandardMaterial({ color: ['#2f4030', '#3a4a30', '#b1622a'][i % 3], roughness: 0.62, vertexColors: true }); m.userData.noAge = true; return [this.mesh(D, [[m, [s]], ['Twig', [st]]]), R]; };
    for (let i = 0; i < 3; i++) { const [g, R] = gourd(i), [x, z] = houseAt(CABINS[0], -2.0 + i * 0.42, 3.35 + (i % 2) * 0.32); out('gourd', g, 's', [R * 0.86], 2.2, x, z, { yaw: i * 2, damp: 0.62, float: 0.7, up: R * 0.7 }); }
    for (const f of app.shore?.floats || []) { const p = f.position.clone(), g = new THREE.Group(); f.parent.remove(f); f.position.set(0, 0, 0); f.userData.moving = true; g.add(f); this.group.add(g); out('glass', g, 's', [0.16], 0.9, p.x, p.z, { float: 0.3, damp: 0.3, up: 0.15 }); }
    for (const o of this.list) { o.g.position.copy(o.home); o.g.rotation.set(o.lie ? Math.PI / 2 : 0, 0, o.yaw, 'YXZ'); if (o.lie) o.g.rotation.set(Math.PI / 2, o.yaw, 0, 'YXZ'); else o.g.rotation.set(0, o.yaw, 0); }
  }
  // ---------------- their bodies, once the page has nothing better to do
  async wake() {
    if (this.C) return; const C = this.C = await import('cannon-es'), W = this.W = new C.World({ gravity: new C.Vec3(0, -9.81, 0), allowSleep: true }); W.solver.iterations = 8; W.defaultContactMaterial.friction = 0.45; W.defaultContactMaterial.restitution = 0.18; const bouncy = new C.Material('ball'), ground = new C.Material('ground'); W.addContactMaterial(new C.ContactMaterial(bouncy, ground, { friction: 0.5, restitution: 0.52 }));
    this.list.forEach((o, i) => {
      const s = o.size, shape = o.shape === 's' ? new C.Sphere(s[0]) : new C.Cylinder(s[1], s[0], s[2], 10), bit = 1 << (i + 3), b = o.b = new C.Body({ mass: o.mass, shape, linearDamping: 0.06, angularDamping: o.damp, material: o.kind === 'ball' ? bouncy : undefined, collisionFilterGroup: LOOSE, collisionFilterMask: LOOSE | FIXED | HIM | bit, allowSleep: true, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.7 });
      b.position.copy(o.g.position); b.quaternion.copy(o.g.quaternion); W.addBody(b); const p = o.plane = new C.Body({ mass: 0, shape: new C.Plane(), material: ground, collisionFilterGroup: bit, collisionFilterMask: LOOSE }); W.addBody(p); b.addEventListener('collide', (e) => this.knock(o, Math.abs(e.contact.getImpactVelocityAlongNormal()))); b.sleep();
    });
    const him = this.him = new C.Body({ mass: 0, type: C.Body.KINEMATIC, collisionFilterGroup: HIM, collisionFilterMask: LOOSE }); for (const [y, r] of [[0.2, 0.19], [0.62, 0.24], [1.15, 0.27]]) him.addShape(new C.Sphere(r), new C.Vec3(0, y, 0)); W.addBody(him); this.q = new THREE.Quaternion();
  }
  knock(o, v) { const now = this.app.env.elapsed; if (v < 0.5 || now - (o.said || -9) < 0.09) return; o.said = now; const p = o.g.position, d = this.app.camera.position.distanceTo(p); if (d > 32) return; const [n, vol, rate] = SAY[o.kind]; this.app.places?.at(n, p, 32, vol * Math.min(1.4, v / 3.2), rate * (0.93 + Math.random() * 0.14), 0.04); this.hits = (this.hits || 0) + 1; }
  // the walls, posts and trunks round a moving thing
  near(o) {
    const { C, W } = this, K = this.app.colliders, p = o.b.position, c = K.cell, now = this.app.env.elapsed;
    for (let i = Math.floor((p.x - 1.5) / c); i <= Math.floor((p.x + 1.5) / c); i++) for (let j = Math.floor((p.z - 1.5) / c); j <= Math.floor((p.z + 1.5) / c); j++) for (const k of K.map.get(K.key(i, j)) || []) {
      if ((k.type !== 'c' && k.type !== 'b') || k.maxY < p.y - 0.3 || k.minY > p.y + 0.6) continue; const R = k.type === 'c' ? k.r : Math.hypot(k.hx, k.hz); if (Math.hypot(k.x - p.x, k.z - p.z) > R + 1.4) continue; let f = this.fixed.get(k); if (f) { f.seen = now; continue; }
      const lo = Math.max(k.minY, p.y - 3), hi = Math.min(k.maxY, p.y + 4), h = Math.max(0.05, hi - lo), b = new C.Body({ mass: 0, collisionFilterGroup: FIXED, collisionFilterMask: LOOSE, shape: k.type === 'c' ? new C.Cylinder(k.r, k.r, h, 12) : new C.Box(new C.Vec3(k.hx, h / 2, k.hz)) }); b.position.set(k.x, (lo + hi) / 2, k.z); if (k.type === 'b') b.quaternion.setFromAxisAngle(new C.Vec3(0, 1, 0), Math.atan2(k.sin, k.cos)); W.addBody(b); this.fixed.set(k, { b, seen: now });
    }
  }
  update(dt, env) {
    const { app } = this, P = app.player.pos; let close = 1e9; for (const o of this.list) close = Math.min(close, (o.b?.position || o.g.position).distanceTo ? Math.hypot((o.b?.position || o.g.position).x - P.x, (o.b?.position || o.g.position).z - P.z) : 1e9);
    if (!this.C) { if (close < 14 && app.mode === 'play' && !this.asked) { this.asked = true; this.wake().catch((e) => console.warn('loose things stay where they are', e)); } this.last.copy(P); return; } if (!this.him) return;
    const v = V().subVectors(P, this.last).divideScalar(Math.max(dt, 0.004)), sp = Math.hypot(v.x, v.z), jump = v.length() > 14; this.last.copy(P); const him = this.him; him.position.set(P.x, P.y, P.z); if (jump || app.mode !== 'play') him.velocity.set(0, 0, 0); else him.velocity.set(v.x, Math.max(-3, Math.min(3, v.y)), v.z);
    let awake = 0; for (const o of this.list) {
      const b = o.b, dx = b.position.x - P.x, dz = b.position.z - P.z, d = Math.hypot(dx, dz), r = o.size[0], touch = d < 0.34 + r && Math.abs(b.position.y - P.y - 0.2) < 0.7 && app.mode === 'play'; o.t -= dt;
      if (touch && sp > 0.4) { if (b.sleepState) b.wakeUp(); if (o.t <= 0 && (v.x * dx + v.z * dz) > 0) { o.t = 0.35; const k = o.kind === 'ball' ? 1 : o.kind === 'glass' ? 0.55 : 0.34, run = Math.max(sp, 1), dir = V(dx / (d || 1) * 0.55 + v.x / sp * 0.6, 0, dz / (d || 1) * 0.55 + v.z / sp * 0.6).normalize(), s = (run * 1.35 + 0.7) * k; b.velocity.set(dir.x * s, (sp > 2.4 ? 0.62 * sp : 0.25 * sp) * k, dir.z * s); b.angularVelocity.set(dir.z * s / r * 0.5, 0, -dir.x * s / r * 0.5); this.knock(o, 1 + sp * 0.5); } }
      if (b.sleepState === 2) { if (d > 60 && Math.hypot(b.position.x - o.home.x, b.position.z - o.home.z) > 45) this.home(o); continue; } awake++; this.near(o);
      // its own ground
      const x = b.position.x, z = b.position.z, y = b.position.y, T = app.terrain, S = app.colliders.surfaceHeight(x, z, y - r * 0.5, 0.25); let g = T.height(x, z), nx = 0, nz = 0; if (S && S.y > g) g = S.y; else if (app.lake.iceAt?.(x, z) && g < 0) g = 0; else { nx = T.height(x - 0.2, z) - T.height(x + 0.2, z); nz = T.height(x, z - 0.2) - T.height(x, z + 0.2); }
      const n = V(nx, 0.4, nz).normalize(); this.q.setFromUnitVectors(V(0, 0, 1), n); o.plane.position.set(x, g, z); o.plane.quaternion.copy(this.q); if (y < g - 0.4) { b.position.y = g + r; b.velocity.set(0, 0, 0); }
      // grass and gravel hold a rolling thing back: it comes to rest unless the slope is steep
      if (y - g < r * 1.35 + 0.02) { const k = Math.exp(-(S && S.y >= g ? 0.7 : 1.5) * dt), slow = Math.hypot(b.velocity.x, b.velocity.z) < 0.22 && n.y > 0.955; b.velocity.x *= slow ? k * 0.86 : k; b.velocity.z *= slow ? k * 0.86 : k; b.angularVelocity.scale(slow ? k * 0.86 : k, b.angularVelocity); }
      // in the water it is held up, and the water holds it back
      const top = g < -0.05 ? app.lake.surfaceY?.(x, z) ?? 0 : -99, deep = (top - (y - r)) / (2 * r); if (deep > 0) { const k = Math.min(1, deep); b.applyForce(new this.C.Vec3(-b.velocity.x * 1.1 * b.mass * k, 9.81 * b.mass * k / o.float - b.velocity.y * 3.2 * b.mass * k, -b.velocity.z * 1.1 * b.mass * k)); b.angularVelocity.scale(Math.exp(-1.6 * dt), b.angularVelocity); if (!o.wet) { app.lake.addRipple(x, z, 0.5); app.audio?.plop?.(); } o.wet = true; } else if (y - r > top + 0.1) o.wet = false;
      // hardly moving for a while: it lies still (on a slope the solver would let it creep for ever)
      o.calm = Math.hypot(b.velocity.x, b.velocity.z) < 0.2 && Math.abs(b.velocity.y) < 0.5 && deep <= 0 && y - g < r * 2 ? (o.calm || 0) + dt : 0; if (d > 90 || o.calm > 0.9) { o.calm = 0; b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.sleep(); }
    }
    this.awake = awake; if (awake) this.W.step(1 / 60, Math.min(dt, 0.1), 5);
    for (const o of this.list) if (o.b.sleepState !== 2 || o.g.position.distanceToSquared(o.b.position) > 1e-6) { o.g.position.copy(o.b.position); o.g.quaternion.copy(o.b.quaternion); }
    if ((this.sweep = (this.sweep || 0) - dt) < 0) { this.sweep = 1; for (const [k, f] of this.fixed) if (env.elapsed - f.seen > 2 || env.elapsed < f.seen) { this.W.removeBody(f.b); this.fixed.delete(k); } }
  }
  home(o) { o.b.position.copy(o.home); o.b.velocity.set(0, 0, 0); o.b.angularVelocity.set(0, 0, 0); o.g.rotation.set(o.lie ? Math.PI / 2 : 0, o.yaw, 0, 'YXZ'); o.b.quaternion.copy(o.g.quaternion); o.g.position.copy(o.home); o.b.sleep(); }
}
