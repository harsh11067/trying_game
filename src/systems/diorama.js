// The valley from above, as if it stood on a table: a long lens from high up, everything sharp only where he is, and a click on the
// ground to send him there. V goes up and comes down again. The title screen uses the same lens to look in on the places.
import * as THREE from 'three';
import { clamp, damp } from '../core/noise.js';
import { WATER_LEVEL, TREEHOUSE, KHATA, LAKE, FACTORY } from '../world/layout.js';
import { BASIN_AT } from '../world/finds.js';

const V = THREE.Vector3, ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), rad = Math.PI / 180;
const FOV = 19, NEAR = 30, FAR = 210;

// lens settings for a view from d metres away; k: how much of it
function lens(app, d, k) {
  const f = app.film, P = f.print.material.uniforms, day = 1 - app.env.nightFactor; app.lensHeld = k > 0.02; if (!app.lensHeld) { f.dof.gain = 1.4; f.dof.r = 7.5; f.dof.amount = 0; f.airK = undefined; app.exposureK = 1; P.uSat.value = 1.16; P.uVig.value = 0.5; return; }
  f.dof.amount = Math.min(1, k * 1.4); f.dof.focus = d; f.dof.r = 7.5 + 4.5 * k; f.dof.gain = 1.4 + 1.9 * k; const snow = app.env.snowCover * day; f.airK = 1 - (0.62 + 0.2 * snow) * k; app.exposureK = 1 + ((0.34 + 0.3 * day) * (1 - snow) - 0.2 * snow) * k;      // from above there is nothing but ground: snow in sunshine must be stopped down for
  P.uSat.value = 1.16 + 0.1 * k; P.uVig.value = 0.5 - 0.22 * k;
}

export class Diorama {
  constructor(app) {
    this.app = app; this.on = false; this.k = 0; this.dist = this.want = 66; this.pitch = 0.64; this.at = new V(); this.pos = new V(); this.dir = new V(); this.lod = new V(); this.ray = new THREE.Raycaster(); this.p2 = new THREE.Vector2(); this.hit = new V();
    const g = new THREE.RingGeometry(0.62, 0.8, 40); g.rotateX(-Math.PI / 2); this.ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, depthWrite: false, opacity: 0, fog: false })); this.ring.renderOrder = 3; this.ring.visible = false; this.ring.userData.noWeather = true; app.scene.add(this.ring); this.ringT = 9;
  }
  toggle(on = !this.on) {
    const { app } = this, A = app.activities, cam = app.cam; if (on === this.on) return;
    if (on && (cam.room || A.active?.holdShot)) { A.toast(cam.room ? 'Step outside to see the valley from above.' : 'Finish here first.', 2.6); return; }
    this.on = on; cam.still = on; document.body.classList.toggle('above', on); document.getElementById('btn-above')?.setAttribute('aria-pressed', String(on)); app.audio?.fx?.('whoosh', { vol: 0.07, rate: 0.7 });
    if (on) { if (document.pointerLockElement) document.exitPointerLock(); if (cam.shot) cam.clearShot(); if (!this.told) { this.told = true; A.toast('Click the ground to send him there. Drag to turn, wheel to come closer, V to come down.', 6); } }
  }
  // where the long lens stands for a look at `at`; lifted if a hill is in the way
  stand(at, yaw, pitch, d) {
    const T = this.app.terrain; for (let n = 0; n < 9; n++) {
      const c = Math.cos(pitch); this.dir.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c); let clear = true;
      for (let t = 12; t <= d; t += 8) { const x = at.x + this.dir.x * t, z = at.z + this.dir.z * t; if (at.y + this.dir.y * t < T.height(x, z) + 3) { clear = false; break; } }
      if (clear) break; pitch += 0.07;
    }
    return this.pos.copy(at).addScaledVector(this.dir, d);
  }
  update(dt, input) {
    const { app } = this, cam = app.cam, C = app.camera, p = app.player.pos;
    if (this.on && (cam.room || app.activities.active?.holdShot)) this.toggle(false);
    this.k = clamp(this.k + (this.on ? dt / 2.1 : -dt / 1.5), 0, 1); this.mark(dt); if (this.k <= 0) { if (this.held) { this.held = false; app.lodAt = null; lens(app, 5, 0); } return; }
    if (!this.held) { this.held = true; this.at.copy(p).y += 1; }
    if (this.on) { if (input.wheel) this.want = clamp(this.want * Math.exp(input.wheel * 0.1), NEAR, FAR); this.pitch = clamp(this.pitch + input.mdy * 0.0026, 0.34, 1.15); cam.distTarget = this.keep ?? cam.distTarget; cam.pitch = this.keepP ?? cam.pitch; this.keep = cam.distTarget; this.keepP = cam.pitch; if (input.clicked) this.send(input); } else this.keep = this.keepP = null;
    this.dist = damp(this.dist, this.want, 5, dt); this.at.x = damp(this.at.x, p.x, 5, dt); this.at.z = damp(this.at.z, p.z, 5, dt); this.at.y = damp(this.at.y, p.y + 1, 3, dt);
    const k = ease(this.k), from = C.position, d0 = Math.max(1, from.distanceTo(cam.lookAt)), h0 = Math.tan(C.fov * rad / 2), h1 = Math.tan(FOV * rad / 2);
    this.stand(this.at, cam.yaw, this.pitch, this.dist);
    // rise first, then draw the lens out: what he fills of the picture shrinks evenly all the way
    const a = this._a ||= new V(), b = this._b ||= new V(), look = this._l ||= new V(); a.subVectors(from, cam.lookAt).normalize(); b.subVectors(this.pos, this.at).normalize(); a.lerp(b, k).normalize(); look.copy(cam.lookAt).lerp(this.at, k);
    const d = Math.exp(Math.log(d0) + (Math.log(this.dist) - Math.log(d0)) * k); C.position.copy(look).addScaledVector(a, d); C.position.y = Math.max(C.position.y, app.terrain.height(C.position.x, C.position.z) + 0.6, WATER_LEVEL + 0.4);
    C.fov = 2 * Math.atan(h0 + (h1 - h0) * k) / rad; C.updateProjectionMatrix(); cam.fov = C.fov; C.lookAt(look); this.lod.copy(this.at); app.lodAt = this.k > 0.12 ? this.lod : null; lens(app, d, k);
  }
  // a click on the ground: he goes there by the way he would find on the map
  send(input) {
    const { app } = this, r = this.ray, T = app.terrain; if (app.activities.active) return; this.p2.set(input.mx / innerWidth * 2 - 1, 1 - input.my / innerHeight * 2); r.setFromCamera(this.p2, app.camera); const o = r.ray.origin, d = r.ray.direction; let a = this.dist * 0.45, b = -1;
    for (let t = a; t < this.dist * 2.6; t += 1.2) if (o.y + d.y * t < Math.max(WATER_LEVEL, T.height(o.x + d.x * t, o.z + d.z * t))) { b = t; break; } if (b < 0) return; a = b - 1.2; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(WATER_LEVEL, T.height(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; }
    const h = this.hit.copy(o).addScaledVector(d, b), ok = app.routes?.set({ name: 'A spot you pointed at', x: h.x, z: h.z }); if (!ok) { app.activities.toast('He can’t find a way there.', 2); return; }
    app.routes.go(true); this.ring.position.copy(h).y += 0.07; this.ringT = 0; app.audio?.fx?.('tick', { vol: 0.1 });
  }
  mark(dt) { const r = this.ring; this.ringT += dt; r.visible = this.ringT < 1.3; if (r.visible) { const t = this.ringT / 1.3; r.scale.setScalar(1.9 - 0.9 * (1 - (1 - t) ** 3)); r.material.opacity = (1 - t) * 0.9; } }

  // ---------------------------------------------------------------- the title: one place after another
  places() {
    const H = (x, z, up = 2) => new V(x, Math.max(WATER_LEVEL, this.app.terrain.height(x, z)) + up, z);
    return this._p ||= [null, { at: H(TREEHOUSE.x, TREEHOUSE.z, 7), d: 105, yaw: 0.5, p: 0.5 }, { at: H(BASIN_AT.x, BASIN_AT.z, 1), d: 48, yaw: -0.7, p: 0.52 }, { at: H(KHATA.x, KHATA.z, 2), d: 88, yaw: 0.6, p: 0.55 }, { at: H(LAKE.x + 4, LAKE.z + 64, 1), d: 120, yaw: 0.25, p: 0.42 }, { at: H(FACTORY.x, FACTORY.z, 3), d: 110, yaw: -2.2, p: 0.56 }];
  }
  // returns the place being looked at, or null for the meadow (main.js flies that one). `veil`: how dark the cut between two is
  title(dt) {
    const S = 15, P = this.places(); this.tt = (this.tt ?? 0) + dt; const t = this.tt % S, i = Math.floor(this.tt / S) % P.length, s = P[i]; this.veil = Math.max(0, 1 - t / 1.1, 1 - (S - t) / 1.1); if (this.tt < 2) this.veil = 0;
    const C = this.app.camera; if (!s) { if (this.was) { this.app.lodAt = null; lens(this.app, 5, 0); C.fov = 55; C.updateProjectionMatrix(); } this.was = null; return null; }
    const d = s.d * (1 - 0.1 * (t / S)); C.position.copy(this.stand(s.at, s.yaw + (t / S - 0.5) * 0.34, s.p, d)); C.fov = FOV; C.updateProjectionMatrix(); C.lookAt(s.at);
    // the words stand on the left: the place keeps to the right of them
    if (innerWidth > 720) { const a = this._a ||= new V(); a.set(1, 0, 0).applyQuaternion(C.quaternion); C.position.addScaledVector(a, -d * 0.066 * C.aspect / 1.78); C.position.y -= 0; } this.app.lodAt = s.at; lens(this.app, d, 1); return (this.was = s);
  }
  // the same lens set by hand, for films: at, from which side, how steep, how far; k: how much of the long lens
  pose(at, yaw, pitch, d, k = 1) { const C = this.app.camera; C.position.copy(this.stand(at, yaw, pitch, d)); C.fov = FOV; C.updateProjectionMatrix(); C.lookAt(at); this.app.lodAt = this.lod.copy(at); lens(this.app, d, k); }
  leaveTitle() { this.app.lodAt = null; lens(this.app, 5, 0); this.veil = 0; }
}
