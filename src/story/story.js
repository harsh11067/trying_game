// The thread through the valley: a broken lantern frame, the old works where it can be mended, the dark beacon on the
// ridge, and the last page of a diary. step 0: not begun (the opening has not been seen); 1: he has the frame; 2: he
// carries Nao's lantern, mended; 3: the beacon burns. Nothing is ever forced: the valley is there to live in either way.
import * as THREE from 'three';
import { Cinema } from './cinema.js';
import { opening, lastPage } from './films.js';
import { makeLantern, makeBeacon, makeCups, makeBlanket, glow } from './props.js';
import { placeWood } from '../world/woodpile.js';
import { damp } from '../core/noise.js';

const V = THREE.Vector3, UP = new V(0, 1, 0);

export class Story {
  constructor(app) {
    this.app = app; app.story = this; this.step = 0; this.seen = false; this.group = new THREE.Group(); this.group.name = 'story'; app.scene.add(this.group);
    const q = { x: 42, z: -306 }; this.beaconAt = new V(q.x, app.terrain.height(q.x, q.z), q.z);
    app.colliders.addCircle(q.x, q.z, 0.78, 'beacon');
    this.beaconK = 0; this.beaconW = 0; this.beacon = { set: (k, now) => { this.beaconW = k; if (now) this.beaconK = k; } };
    this.beaconSpot = Object.assign(this.beaconAt.clone().add(new V(0, 2.0, 0)), { indoor: 0, color: new THREE.Color('#ff8b3c'), fire: true, flick: 1, range: 26 });
    this.lampSpot = Object.assign(new V(), { indoor: 0, color: new THREE.Color('#ffa552'), fire: true, flick: 1, range: 13 });
    this.wispSpot = Object.assign(new V(), { indoor: 0, color: new THREE.Color('#ffb066'), fire: true, flick: 1, range: 18 });
    this.heldAt = new V(); this.held = null; this.swing = new V(); this.swingV = new V(); this.lastHand = new V(); this.reachW = 0; this.crackle = 0;
    this.lanterns = { broken: makeLantern({ broken: true }), mended: makeLantern() }; for (const l of Object.values(this.lanterns)) { l.visible = false; this.group.add(l); }
    // a cedar post with an iron hook beside the beacon: where a traveller's lantern can wait
    const wood = new THREE.MeshStandardMaterial({ color: '#7a5c44', roughness: 0.92, map: new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/khata/beam.webp', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.4, 1.6); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }) });
    const px = this.beaconAt.x + 1.35, pz = this.beaconAt.z + 0.35, py = app.terrain.height(px, pz), post = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.95, 0.085, 1, 8, 1), wood); post.position.set(px, py + 0.9, pz); post.rotation.set(0.012, 0.5, -0.016); post.castShadow = post.receiveShadow = true;
    const iron = new THREE.MeshStandardMaterial({ color: '#443a34', roughness: 0.7, metalness: 0.55 }), hook = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.12, 0.05, 0], [0.24, 0.035, 0], [0.28, -0.03, 0], [0.25, -0.06, 0], [0.225, -0.035, 0]].map((a) => new V(...a))), 30, 0.007, 6), iron); hook.position.set(px, py + 1.72, pz); hook.rotation.y = -0.6; hook.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.06, 4), wood); cap.rotation.y = 0.5 + Math.PI / 4; cap.position.set(px, py + 1.9, pz); this.group.add(post, hook, cap); app.colliders.addCircle(px, pz, 0.09, 'post');
    const hk = new V(0.255, -0.056, 0).applyAxisAngle(UP, -0.6).add(hook.position); this.hook = hk; this.hungAt = hk.clone().add(new V(0, -0.27, 0)); this.hung = false;
    this.wispG = glow(3.4, '#ffbe78', 1.1); this.wispCore = glow(0.7, '#fff0d0', 1.8); this.wispG.visible = this.wispCore.visible = false; this.group.add(this.wispG, this.wispCore);
    this.lampGlow = glow(1.25, '#ffae62', 0.55); this.lampGlow.visible = false; this.group.add(this.lampGlow);
    this.cinema = app.cinema = new Cinema(app);
  }

  async load(loader) {
    const a = this.app, get = (n) => loader.loadAsync(`${import.meta.env.BASE_URL}models/${n}.glb`).catch((e) => { console.warn(n, e); return null; }), [f, cask] = await Promise.all([get('firewood'), get('barrel')]); let wood = null; placeWood(a, f?.scene.clone(true), cask?.scene);
    if (f) { wood = new THREE.Group(); const s = f.scene, b = new THREE.Box3().setFromObject(s), c = b.getCenter(new V()), d = b.getSize(new V()), k = 0.62 / Math.max(d.x, d.y, d.z); s.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); s.position.sub(c).multiplyScalar(1); const w = new THREE.Group(); w.add(s); w.scale.setScalar(k); wood.add(w); this.firewood = wood; }
    const B = this.fireG = makeBeacon(wood); B.position.copy(this.beaconAt); this.group.add(B);
    this.smoke = { pos: this.beaconAt.clone().add(new V(0, 2.5, 0)), smoking: false, dynamic: true, scale: 1.15 };
    // grandma's table and chair
    const K = a.khata; this.cups = makeCups(); this.blanket = makeBlanket(); this.cups.position.copy(K.toWorld(3.12, 0.965 + 0.05, 1.16)); this.cups.rotation.y = K.yaw ?? 0; this.group.add(this.cups, this.blanket); this.setBlanket();
  }
  setBlanket() { const K = this.app.khata; this.blanket.position.copy(K.toWorld(4.15, 1.195, 0.078)); this.blanket.rotation.set(0.15, (K.yaw ?? 0) - 0.2 + Math.PI, 0, 'YXZ'); }

  // ---------------------------------------------------------------- the arc
  state() { return { step: this.step, seen: this.seen }; }
  restore(s) { if (!s) return; this.step = s.step || 0; this.seen = !!s.seen; this.settle(); }
  settle() { const lit = this.step >= 3; this.beacon.set(lit ? 1 : 0, true); this.hang(lit); this.app.activities?.renderJournal(); this.app.panels?.map?.draw?.(); }
  playOpening(then) { this.seen = true; this.cinema.play(opening(this.app), (skipped) => { this.hold(null); this.wisp(false); if (this.step < 1) this.step = 1; this.settle(); then?.(skipped); }); }
  playLast() {
    const a = this.app, p = a.player; this.cinema.play(lastPage(a), () => {
      this.hold(null); this.wisp(false); this.step = 3; this.settle(); a.env.hour = Math.max(a.env.hour, 0); if (a.env.hour > 5 && a.env.hour < 19.4) a.env.hour = 19.6; a.env.update(0); a.sky.map.flush();
      p.pos.set(this.beaconAt.x + 0.7, 0, this.beaconAt.z + 2.1); p.pos.y = a.terrain.height(p.pos.x, p.pos.z); p.yaw = 0.2; a.cam.yaw = p.yaw + Math.PI + 0.5; a.cam.pitch = 0.16; a.cam.target.copy(p.pos).y += 1.5;
      a.activities.toast('The beacon burns over the valley. It can be seen from every window by the lake.', 6); a.save?.();
    });
  }
  journalLine() { return ['', 'a <b>broken lantern frame</b>, in your bag', '<b>Nao’s lantern</b>, mended; the ridge is still dark', 'the <b>beacon</b> is burning on the ridge'][this.step]; }
  // where the thread leads next (the map marks it)
  goal() { const F = this.app.factory; return this.step === 1 ? { x: F.spots.benches[0].seat.x, z: F.spots.benches[0].seat.z, name: 'Nao’s bench, in the lantern works' } : this.step === 2 ? { x: this.beaconAt.x, z: this.beaconAt.z, name: 'The dark beacon' } : null; }

  candidates(near, out) {
    const a = this.app, F = a.factory;
    if (this.step === 1) for (const b of F.benches || F.spots.benches) if (near(b.approach, 0.95, 1)) out.push({ text: 'Mend the lantern frame', d: -1, go: () => this.mend(b) });
    if (this.step >= 2 && near(this.beaconAt, 2.3, 2)) out.push(this.step === 2 ? { text: 'Light the beacon', d: -1, go: () => this.playLast() } : { text: 'Read the last page again', d: 0.6, go: () => this.playLast() });
    else if (this.step === 1 && near(this.beaconAt, 2.3, 2)) out.push({ text: 'Look at the beacon', d: -0.5, go: () => a.activities.toast('Cold iron, old ash. You put it out yourself. There is nothing in your bag to light it with, only the broken frame.', 6) });
  }
  mend(b) {
    const a = this.app, A = a.activities, F = a.factory;
    if (!F.running) { A.toast('The hall is cold and nothing moves. Paste won’t take in the cold; Nao always woke the engine first. The lever is by the flywheel.', 6); return; }
    const on = b.seat.clone().setY(F.floorY + 0.19 + 0.391); on.x += 0.12; on.z -= 0.55;      // on the low table, before his hands
    const at = (x, y, z) => new THREE.Vector3(b.seat.x + x, F.floorY + y, b.seat.z + z), shot = { pos: at(1.72, 1.12, -1.2), look: at(-0.05, 0.56, -0.34), fov: 48 };      // from across it: his face, his hands, the light
    this.stand('broken', on);
    A.sit({ ...b, shot, from: b.approach, mode: 'sit', label: 'mending the frame', toast: 'One new rib, split from green bamboo. A brush of paste. Then the washi, panel by panel, the way he showed you…',
      after: { t: 10, fn: () => { this.stand('mended', on); this.step = 2; this.settle(); A.journal.lanterns = (A.journal.lanterns || 0) + 1; A.renderJournal(); a.audio?.chime?.(); A.toast('It holds. You light the candle, and for the first time in fifteen years it is a lantern. The beacon on the ridge has been dark as long.', 8); this.takeUp = true; a.save?.(); } } });
  }

  // ---------------------------------------------------------------- things in the hand, on the bench, on the hook
  hold(kind, o = {}) { this.held = kind; this.holdO = { r: 0.2, f: 0.26, d: 0.4, ...o }; this.stood = null; this.reachW = kind ? 1 : 0; for (const [k, l] of Object.entries(this.lanterns)) l.visible = k === kind || (k === 'mended' && this.hung && kind !== 'mended'); this.app.lampsDirty = true; }
  stand(kind, at) { this.hold(null); this.stood = { kind, at }; const l = this.lanterns[kind]; l.visible = true; l.position.copy(at); l.rotation.set(0, 0.4, 0); }
  hang(v) { this.hung = v; if (v) { if (this.held === 'mended') this.hold(null); const l = this.lanterns.mended; l.visible = true; l.position.copy(this.hook); l.rotation.set(0, 0.7, 0); } else if (this.held !== 'mended' && this.stood?.kind !== 'mended') this.lanterns.mended.visible = false; this.app.lampsDirty = true; }
  wisp(v) { this.wispG.visible = this.wispCore.visible = v; this.wispSpot.indoor = 0; this.app.lampsDirty = true; }
  wispAt(x, y, z, k) { this.wispG.position.set(x, y, z); this.wispCore.position.set(x, y, z); this.wispG.material.opacity = this.wispCore.material.opacity = k; this.wispSpot.set(x, y + 0.2, z); this.wispSpot.indoor = 5.5 * k; }
  get spots() { return [this.beaconSpot, this.lampSpot, this.wispSpot].filter((s) => s.indoor > 0.03); }

  // before the body is posed: is he carrying the lantern, and where should the hand be?
  pre(dt) {
    const a = this.app, rig = a.rig, p = a.player; if (!rig?.ok) return;
    if (a.mode === 'play') {
      if (this.stood && !a.activities.active) { this.stood = null; for (const l of Object.values(this.lanterns)) l.visible = false; }
      const free = this.step === 2 && !a.activities.active && !p.swimming && !p.locked && !(rig.wgt > 0.3 && !rig.action?._auto) && !(p.air);
      if (free && this.held !== 'mended') { this.held = 'mended'; this.holdO = { r: 0.16, f: 0.27, d: 0.44 }; } this.reachW = damp(this.reachW, free ? 1 : 0, 7, dt); if (!free && this.reachW < 0.05) this.held = null;
      if (!this.hung && !this.stood) this.lanterns.mended.visible = this.held === 'mended';
      if (this.step !== 2 && this.held && a.mode === 'play') this.hold(null);
    }
    if (!this.held || this.reachW < 0.01) { rig.reach = null; return; }
    const o = this.holdO, y = p.yaw, s = this._s ||= new V(), R = this._reach ||= { p: new V(), pole: new V(), w: 1, curl: 1.15 }, bob = p.w.speed > 0.2 ? Math.sin(p.w.phase * 2) * 0.012 : 0;
    s.copy(p.pos); const rx = -Math.cos(y), rz = Math.sin(y), fx = Math.sin(y), fz = Math.cos(y), sh = 1.42;      // his right hand is at -x of the way he faces
    R.p.set(s.x + rx * (0.19 + o.r * 0.6) + fx * o.f, s.y + sh - o.d + bob, s.z + rz * (0.19 + o.r * 0.6) + fz * o.f); R.pole.set(rx * 0.55 - fx * 0.35, -1, rz * 0.55 - fz * 0.35).normalize(); R.w = this.reachW * (rig.name === 'run' ? 0.92 : 1); rig.reach = { R };
  }
  // after: the lantern hangs from the fingers and swings
  late(dt) {
    const a = this.app, env = a.env, rig = a.rig, t = env.elapsed; if (!this.fireG) return;
    if (this.held && rig?.ok) {
      const l = this.lanterns[this.held], hand = rig.rt.bones.handR, h = this._h ||= new V(), f = this._f ||= new V(); hand.getWorldPosition(h); (hand.children.find((c) => c.isBone) || hand).getWorldPosition(f); h.lerp(f, 0.92); h.y -= 0.018;
      if (this.lastHand.distanceToSquared(h) > 1) { this.lastHand.copy(h); this.swing.set(0, 0, 0); this.swingV.set(0, 0, 0); }
      const d = Math.max(dt, 1 / 200); this.swingV.x += ((h.x - this.lastHand.x) / d * -2.2 - this.swing.x * 38 - this.swingV.x * 1.9 + Math.sin(t * 1.7) * env.wind * 1.4) * dt; this.swingV.z += ((h.z - this.lastHand.z) / d * -2.2 - this.swing.z * 38 - this.swingV.z * 1.9 + Math.cos(t * 1.31) * env.wind) * dt; this.swing.addScaledVector(this.swingV, dt).clampLength(0, 0.55); this.lastHand.copy(h);
      l.position.copy(h); const q = this._q ||= new THREE.Quaternion(), n = this._n ||= new V(); q.setFromAxisAngle(UP, a.player.yaw + 0.5 + Math.sin(t * 0.8) * 0.12); l.quaternion.setFromUnitVectors(n.set(0, -1, 0), f.set(this.swing.x, -1, this.swing.z).normalize()).multiply(q); this.heldAt.copy(l.userData.centre).applyQuaternion(l.quaternion).add(h);
    }
    const lit = this.lanterns.mended, on = lit.visible, fl = 0.86 + 0.09 * Math.sin(t * 11.7) * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 27); this.lampGlow.visible = on;
    if (on) { const c = this._c ||= new V(); c.copy(lit.userData.centre).applyQuaternion(lit.quaternion).add(lit.position); this.lampSpot.copy(c); this.lampGlow.position.copy(c); this.lampGlow.material.opacity = (0.12 + 0.55 * env.lampFactor) * fl; lit.userData.paper.emissiveIntensity = (0.5 + 1.25 * env.lampFactor) * fl; this.lampSpot.indoor = 1.9; this.lampSpot.flick = fl; } else this.lampSpot.indoor = 0;
    if (this.wispG.visible) this.wispSpot.flick = 1;
    // the beacon
    this.beaconK += (this.beaconW - this.beaconK) * Math.min(1, dt * (this.beaconW > this.beaconK ? 0.55 : 1.1)); const k = this.beaconK, U = this.fireG.userData, m = U.flames.userData.mat, flick = 0.84 + 0.1 * Math.sin(t * 9.7) + 0.06 * Math.sin(t * 21.3 + 1);
    U.flames.visible = k > 0.02; m.uniforms.uTime.value = t; m.uniforms.uF.value = Math.min(1, k * 1.2) * (0.92 + 0.08 * flick); U.flames.scale.set(0.6 + 0.4 * k, 0.25 + 0.75 * k * (0.9 + 0.1 * flick), 0.6 + 0.4 * k);
    const dark = 0.12 + 0.88 * env.lampFactor; U.ember.material.opacity = Math.max(k, this.beaconW ? 0 : Math.min(1, k * 3)) * dark; { const D = a.camera.position.distanceTo(this.beaconAt), h0 = U.h0 ||= U.halo.scale.x; U.halo.scale.setScalar(h0 * (1 + Math.max(0, D - 40) / 130)); U.halo.material.opacity = k * flick * dark * 0.8; }     // far off it is a star on the ridge this.beaconSpot.indoor = 9 * k; this.beaconSpot.flick = flick; if (this.smoke) this.smoke.smoking = this.beaconW > 0;
    const lis = a.mode === 'film' ? a.camera.position : a.player.pos, dist = lis.distanceTo(this.beaconAt); if (k > 0.2 && dist < 24 && (this.crackle -= dt) < 0) { this.crackle = 0.22 + Math.random() * 0.5; a.audio?.started && a.audio.fx?.('crackle', { vol: 0.3 * k * (1 - dist / 24), rate: 0.75 + Math.random() * 0.35 }); }
  }
}
