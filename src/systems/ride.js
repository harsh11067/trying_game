// Up on the horse. W, A, S, D as on foot; Shift to trot and then to canter. It has a mind of its own about trees, deep water and cows.
// E brings it to a stand and he swings down. A folded blanket for a saddle, a rope halter for a bridle.
import * as THREE from 'three';
import { damp, clamp } from '../core/noise.js';

const V = THREE.Vector3, SEATED = 0.245, UP = new V(0, 1, 0);

// the weave of the blanket: madder, cream and indigo in bands, and a knotted edge
export function woven() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#e8ddd0'; x.fillRect(0, 0, 128, 256); for (const [y, h, k] of [[10, 9, '#3a4a5e'], [24, 4, '#f6ead2'], [34, 16, '#c9a25a'], [56, 4, '#3a4a5e'], [200, 4, '#3a4a5e'], [210, 16, '#c9a25a'], [232, 4, '#f6ead2'], [240, 9, '#3a4a5e']]) { x.fillStyle = k; x.fillRect(0, y, 128, h); } for (let i = 0; i < 8; i++) { x.fillStyle = '#f2e4c8'; x.save(); x.translate(8 + i * 16, 128); x.rotate(Math.PI / 4); x.fillRect(-4, -4, 8, 8); x.restore(); }
  for (let y = 0; y < 256; y += 2) for (let i = 0; i < 128; i += 2) { const d = ((i + y) % 4 ? 0.1 : 0) + Math.random() * 0.13; x.fillStyle = `rgba(20,12,8,${d})`; x.fillRect(i, y, 2, 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// the horse's back as it stands, once: a plain mesh to measure against
function still(a) {
  const g = new THREE.Group(), inv = new THREE.Matrix4().copy(a.holder.matrixWorld).invert(), v = new V(); a.holder.traverse((o) => {
    if (!o.isMesh || o.userData.tack) return; const n = o.geometry.attributes.position.count, p = new Float32Array(n * 3), k = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); p.set([v.x, v.y, v.z], i * 3); }
    k.setAttribute('position', new THREE.BufferAttribute(p, 3)); if (o.geometry.index) k.setIndex(o.geometry.index); g.add(new THREE.Mesh(k, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  }); return g;
}
// a wool blanket laid over the back, following it, and carried by the trunk of the horse
export function tack(a, mat) {
  if (a.tack) return a.tack; a.holder.updateMatrixWorld(true); const S = still(a), ray = new THREE.Raycaster(), L = a.S.length * (a.scale || 1) / 2.45, hit = (o, d) => { ray.set(o, d); ray.far = 3; return ray.intersectObject(S, true)[0]; }, top = (z) => hit(new V(0, 3, z), new V(0, -1, 0))?.point.y ?? 1.3;
  let low = 9, at = 0; for (let z = -0.3; z <= 0.4; z += 0.05) { const y = top(z * L); if (y < low) { low = y; at = z * L; } } const seat = new V(0, low, clamp(at, -0.05, 0.14)), nz = 11, nx = 17, p = [], u = [], ix = [], C = new V();
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const z = seat.z + (i / (nz - 1) - 0.55) * 0.78 * L, f = j / (nx - 1) * 2 - 1, an = f * 1.75, y0 = top(z) - 0.27 * L; C.set(0, y0, z); const d = new V(Math.sin(an), Math.cos(an), 0), h = hit(C.clone().addScaledVector(d, 1.4), d.clone().negate()), q = h && Math.abs(h.point.x) < 0.5 ? h.point.clone() : C.clone().addScaledVector(d, 0.3);
    q.addScaledVector(d, 0.026 + 0.005 * Math.sin(i * 2.1 + j * 1.3)); p.push(q.x, q.y, q.z); u.push(j / (nx - 1) * 1.5, i / (nz - 1)); if (i && j) { const k = i * nx + j; ix.push(k - nx - 1, k - 1, k, k - nx - 1, k, k - nx); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const B = new THREE.Mesh(g, mat); B.castShadow = B.receiveShadow = true; B.userData.tack = true; B.name = 'saddle-blanket'; a.model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(a.model.matrixWorld).invert().multiply(a.holder.matrixWorld); inv.decompose(B.position, B.quaternion, B.scale); a.model.add(B); return (a.tack = { seat, blanket: B, L });
}

export function ride(A, a) {
  const app = A.app, { player, rig, cam, audio } = app, w = player.w, P = player.pos, T = tack(a, app.tackMat), R = a.ridden = { want: 0, turn: 0, graze: false }, from = P.clone(), fw = new V(), sd = new V(), at = new V(), hand = new V(), bob = new V(), q = new THREE.Quaternion();
  a.called = 0; a.drink = null; a.petted = false; a.target = null; player.locked = true; player.auto = null; player.vel.set(0, 0); w.speed = 0; w.root.rotation.order = 'YXZ'; let t = 0, phase = 'up', side = 1, idle = 0, gone = 0, y0 = player.yaw, sy = null, lean = 0;
  const axes = () => { fw.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); sd.set(fw.z, 0, -fw.x); }; axes(); side = (P.x - a.pos.x) * sd.x + (P.z - a.pos.z) * sd.z >= 0 ? 1 : -1;
  const seat = (dt) => { a.model.updateMatrixWorld(true); at.copy(T.seat); a.holder.localToWorld(at); bob.set(0, a.model.position.y - a.gait.modelPos.y, 0); sy = sy === null ? bob.y : damp(sy, bob.y, 13, dt); at.y += sy - SEATED; return at; };      // (he gives with it: not every jolt goes through him)
  const mouth = (s, o) => { const h = a.gait.head?.bone; if (!h) return null; h.getWorldPosition(o); return o.addScaledVector(fw, 0.16).addScaledVector(sd, 0.07 * s).add(new V(0, -0.1, 0)); };
  const reins = app.reins ||= [1, -1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 1, 5, 1, true).translate(0, 0.5, 0), app.ropeMat); m.castShadow = true; m.frustumCulled = false; app.scene.add(m); return m; }); reins.forEach((r) => (r.visible = false));
  const hands = (k, dt) => { if (!rig?.ok) return; const H = (s) => { const p = at.clone().addScaledVector(fw, 0.4 + 0.03 * Math.sin(a.gait.phase * 12.566 + 1) * Math.min(1, a.speed)).addScaledVector(sd, 0.08 * s).add(new V(0, SEATED + 0.33, 0)); return { p, pole: sd.clone().multiplyScalar(s).add(new V(0, -0.9, 0)).addScaledVector(fw, -0.5), w: k, curl: 1.35 }; }; rig.hands = { L: H(1), R: H(-1) }; };
  const drawReins = (on) => { for (const [i, s] of [[0, 1], [1, -1]]) { const r = reins[i], b = rig?.ok && rig.rt.bones[s > 0 ? 'handL' : 'handR'], m = on && b && mouth(s, hand); r.visible = !!m; if (!m) continue; b.getWorldPosition(r.position); const l = r.position.distanceTo(m); r.scale.set(1, l, 1); r.quaternion.copy(q.setFromUnitVectors(UP, m.clone().sub(r.position).divideScalar(l))); } };
  const done = () => { a.ridden = null; a.state = 'idle'; a.t = 0; a.wait = 22; a.petted = false; a.hurry = false; w.root.rotation.x = 0; w.rideK = w.rideG = 0; if (rig) rig.hands = null; drawReins(false); player.locked = false; w.setMode('idle'); A.active = null; A.showPrompt(null); };
  A.showPrompt?.(null);
  let leave = false; A.active = {
    kind: 'ride', label: 'riding', exitText: 'Get down', get phase() { return phase; }, get moving() { return a.speed > 0.4; }, get speed() { return a.speed; }, horse: a,
    update: (dt, input) => {
      t += dt; if (t > 0.12 && (input.hit('e') || input.hit('escape'))) leave = true; axes(); const gait = clamp((a.speed - 1.6) / 3.4, 0, 1);
      if (phase === 'up' || phase === 'down') {      // a hand in the mane, a spring, the leg over
        const up = phase === 'up', k = Math.min(1, t / (up ? 1.15 : 1.0)), e = k * k * (3 - 2 * k), s = seat(dt); R.want = R.turn = 0; const foot = a.pos.clone().addScaledVector(sd, side * 0.78).addScaledVector(fw, 0.1); foot.y = app.terrain.height(foot.x, foot.z); const g = up ? from : foot, n = up ? e : 1 - e;
        P.lerpVectors(g, s, n); P.y += Math.sin(Math.PI * n) * 0.34; player.yaw = up ? y0 + Math.atan2(Math.sin(a.yaw - y0), Math.cos(a.yaw - y0)) * Math.min(1, k * 1.6) : a.yaw; w.setMode(n > 0.34 ? 'ride' : up && k > 0.05 ? 'idle' : 'idle'); w.root.rotation.x = 0.34 * Math.sin(Math.PI * n); hands(Math.min(1, n * 1.6)); drawReins(n > 0.8);
        if (k >= 1) { if (!up) { P.copy(foot); player.placeAt ? player.placeAt(P.clone(), a.yaw) : 0; done(); audio?.step?.('grass', 1.4, 0.8); return; } phase = 'on'; t = 0; w.root.rotation.x = 0; app.onBlow?.(a); if (!A.rode) { A.rode = true; A.toast('W, A, S, D to ride. Hold Shift to trot, and keep holding it to canter. E to get down.', 6); } } return;
      }
      // where he wants to go, as the camera sees it
      const f = (input.down('w') || input.down('arrowup') ? 1 : 0) - (input.down('s') || input.down('arrowdown') ? 1 : 0), x = (input.down('d') ? 1 : 0) - (input.down('a') ? 1 : 0), fast = input.down('shift'), any = f || x; gone = any && fast ? gone + dt : Math.max(0, gone - dt * 2);
      if (phase === 'on' && any) { const c = cam.yaw + Math.PI, to = Math.atan2(Math.sin(c) * f - Math.cos(c) * x, Math.cos(c) * f + Math.sin(c) * x), d = Math.atan2(Math.sin(to - a.yaw), Math.cos(to - a.yaw)); R.turn = clamp(d * 1.8, -1, 1); R.want = (fast ? (gone > 2.2 ? 6.2 : 3.5) : 1.65) * (Math.abs(d) > 1.9 ? 0.35 : Math.abs(d) > 0.9 ? 0.62 : 1); w.rideY = clamp(d, -0.9, 0.9); idle = 0; R.graze = false; }
      else { R.want = R.turn = 0; w.rideY = damp(w.rideY || 0, Math.sin(t * 0.3) * 0.5, 1.5, dt); idle += dt; R.graze = idle > 14 && idle % 40 < 26; }      // (left standing it puts its head down)
      if (R.held && any && !A.balked) { A.balked = true; A.toast('It will not go that way.', 2.5); setTimeout(() => (A.balked = false), 9000); }
      const s = seat(dt); P.copy(s); player.yaw = a.yaw; w.setMode('ride'); w.rideP = a.gait.phase * 12.566; w.rideK = Math.min(1, a.speed / 1.2) * (1 + gait * 0.8); w.rideG = gait; lean = damp(lean, (a.spin || 0) * a.speed * 0.045, 4, dt); w.root.rotation.x = a.lean * 0.6; w.root.rotation.z = -lean; hands(1); drawReins(true);
      if (phase === 'on' && t > 0.6 && leave) phase = 'stop'; if (phase === 'stop' && a.speed < 0.25) { phase = 'down'; t = 0; w.root.rotation.z = 0; }
    },
  };
}
