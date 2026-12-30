// The player's body: the user's cowboy, auto-rigged by Mixamo, with the user's Mixamo motions.
//
// Two sources pose the skeleton every frame and are blended per bone:
//  · procedural — the invisible Wanderer keeps solving its planted-foot walk, fishing, sitting,
//    and HumanRetarget copies that pose onto the rig;
//  · motion clips — run, swim, jump, kneel, lie, sleep, pet, stretch, falls and the "moves",
//    played by an AnimationMixer.
// play() fades a clip in over the procedural pose, stop() fades back. Clips with travel (falls,
// struts, the sword combo) hand their hip travel to the player as root motion, so the body never
// snaps back when the clip ends; looping clips (run, swim) are made to play in place.
// The fishing rod (and the old hat, for other rigs) ride on holders that follow the rig's hand/head.
import * as THREE from 'three';
import { HumanRetarget } from './retarget.js';

const Q = THREE.Quaternion, V = THREE.Vector3;
const RUN_LEFT_STRIKE = 0.3;
const sstep = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// how each clip is used — names are set by work/build_motions.mjs
export const CLIP_META = {
  run: { loop: true, inPlace: true },
  swim: { loop: true, inPlace: true, window: [0.2, 2.4], xfade: 0.4 },
  jump: { speed: 1.3 },
  stretch: { speed: 1.1 },
  kneel: { clamp: true, crouchAt: 2.1 },
  crouchToStand: { clamp: true },
  // lying clips lie where the procedural body lay down (its hips), so the grass bed and the camera agree
  // (ground: tilted to the slope under him and lifted onto it)
  lieIdle: { loop: true, anchor: 'xz', ground: true }, liePose: { loop: true, anchor: 'xz', ground: true },
  sleep: { loop: true, anchor: 'xz', ground: true, yaw: -Math.PI / 2 },  // the clip lies across his facing; turn it to lie along it, like lieIdle
  sitIdle: { loop: true, ground: true }, sitPose: { loop: true, anchor: true },
  pet: {},
  sweepFall: { clamp: true, root: true }, fallForward: { clamp: true, root: true }, dying: { clamp: true, root: true },
  spinStrike: { root: true }, swordCombo: { root: true }, powerUp: {},
  catwalkStop: { root: true }, catwalkTurn: { root: true, rootYaw: true },
};

// How he is lit beyond the scene's own lights: black leather and wool take almost none of it, so he would be a hole in the
// picture. The cloth is worn and dusty, a thin edge of sky runs round him, the sun or the moon behind him draws his outline,
// and in winter snow lies on his hat and shoulders. main.js keeps the uniforms (updateLighting).
export const heroU = { uRimSky: { value: new THREE.Color(0, 0, 0) }, uRimKey: { value: new THREE.Color(0, 0, 0) }, uRimDir: { value: new THREE.Vector3(0, 1, 0) }, uSnowH: { value: 0 } };
function heroMaterial(m, k) {
  const cloth = /cuir|vestes|haut/i.test(m.name), uK = { value: k };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, heroU, { uHK: uK });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHero; uniform float uHK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHero = position * uHK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vHero; uniform vec3 uRimSky, uRimKey, uRimDir; uniform float uSnowH;
        float hh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float hn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${cloth ? `{ float wear = 0.55 + 0.6 * hn(vHero * 9.0) + 0.25 * hn(vHero * 41.0); diffuseColor.rgb = mix(diffuseColor.rgb, pow(max(diffuseColor.rgb, 0.0), vec3(0.74)) * vec3(1.02, 0.94, 0.85), 0.85) + vec3(0.021, 0.017, 0.013) * wear; }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 heroN = inverseTransformDirection(normal, viewMatrix), heroV = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
        float heroS = uSnowH * smoothstep(0.42, 0.86, heroN.y + 0.34 * (hn(vHero * 24.0) - 0.5) + 0.2 * (hn(vHero * 90.0) - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.92), heroS); roughnessFactor = mix(roughnessFactor, 0.92, heroS);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float fr = pow(1.0 - clamp(dot(heroN, heroV), 0.0, 1.0), 2.4), to = smoothstep(-0.25, 0.95, dot(-heroV, uRimDir));
          totalEmissiveRadiance += (0.16 + diffuseColor.rgb) * fr * (uRimSky * (0.45 + 0.55 * heroN.y) + uRimKey * to * smoothstep(-0.55, 0.6, dot(heroN, uRimDir))); }`);
  };
  m.customProgramCacheKey = () => 'hero' + cloth;
}

export class CharacterRig {
  // url: the rigged GLB; opts.look: a GLB whose materials (by name) dress it; opts.player: for root motion
  constructor(scene, loader, wanderer, url, opts = {}) {
    this.w = wanderer; this.scene = scene; this.ok = false; this.player = opts.player || null; this.terrain = opts.terrain || null;
    this.wgt = 0; this.target = 0; this.rate = 3; this.action = null; this.name = null; this.meta = {};
    this.onEnd = null;
    const loads = [loader.loadAsync(url), opts.look ? loader.loadAsync(opts.look).catch(() => null) : Promise.resolve(null)];
    this.ready = Promise.all(loads).then(([g, look]) => {
      const model = g.scene;
      model.name = 'character-rig';
      // dress: the look GLB's materials by name (the motion GLB carries no textures)
      const mats = {};
      look?.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats[m.name] = m; });
      model.traverse((o) => {
        if (!o.isMesh) return;
        const ms = [].concat(o.material).map((m) => mats[m.name] || m);
        for (const m of ms) {
          // hair and beard cards: alpha-tested, two-sided; leather and cloth are not metal
          if (/moustache|beard|hair/i.test(m.name)) { m.alphaTest = 0.35; m.transparent = false; m.side = THREE.DoubleSide; m.alphaToCoverage = true; }
          if (m.metalnessMap || m.metalness > 0.5) m.metalness = Math.min(m.metalness, 0.25);
          m.envMapIntensity = 1; o.geometry.computeBoundingBox(); const bs = o.geometry.boundingBox.getSize(new THREE.Vector3()); heroMaterial(m, 1.83 / Math.max(bs.x, bs.y, bs.z));
        }
        o.material = Array.isArray(o.material) ? ms : ms[0];
      });
      const rt = new HumanRetarget(wanderer, model, opts);
      if (!rt.ok) { console.warn('character rig: bones not recognised, keeping the procedural body'); return; }
      this.rt = rt; this.model = model;
      scene.add(model);
      this._setupClips(g.animations || []);
      // hide the procedural body but keep its joints posing (and the rod, re-homed below)
      const keep = new Set();
      wanderer.rod?.traverse((o) => keep.add(o));
      if (opts.keepHat) wanderer.hatG?.traverse((o) => keep.add(o));
      this.hidden = [];
      wanderer.root.traverse((o) => { if (o.isMesh && !keep.has(o) && o.visible) { o.visible = false; this.hidden.push(o); } });
      // rod and hat ride on holders that follow the rig's hand and head
      this.rodHolder = new THREE.Group(); scene.add(this.rodHolder);
      this.rodHand = wanderer.rod?.parent;
      if (wanderer.rod) this.rodHolder.add(wanderer.rod);
      if (opts.keepHat && wanderer.hatG) { this.hatHolder = new THREE.Group(); scene.add(this.hatHolder); this.hatParent = wanderer.hatG.parent; this.hatHolder.add(wanderer.hatG); }
      this.handBone = this.rodHand === wanderer.arms.find((a) => a.s > 0)?.hand ? rt.handL : rt.handR;
      this._makeStick();
      this.ok = true;
    }).catch((e) => console.warn('character rig failed', e));
    this._p = new V(); this._q = new Q(); this._s = new V(); this._p2 = new V();
  }

  get hasClips() { return !!this.mixer; }
  has(name) { return !!this.clips?.[name]; }
  get playing() { return this.action ? this.name : null; }
  get time() { return this.action ? this.action.time : 0; }
  get lockedByMotion() { return !!this.action && !this.action._auto && this.target > 0; }

  // ---------------------------------------------------------------- clips
  _setupClips(anims) {
    if (!anims.length) return;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    const hips = this.rt.bones.hips;
    this.hips = hips;
    const yAxis = new V(0, 1, 0);
    for (const c0 of anims) {
      const meta = CLIP_META[c0.name] || {};
      const c = c0.clone();
      const hp = c.tracks.find((t) => t.name === `${hips.name}.position`);
      const hq = c.tracks.find((t) => t.name === `${hips.name}.quaternion`);
      // a turned clip (sleep): rotate the whole pose about the vertical
      if (meta.yaw && hp && hq) {
        const r = new Q().setFromAxisAngle(yAxis, meta.yaw), v = new V(), q = new Q();
        for (let i = 0; i < hp.values.length; i += 3) { v.fromArray(hp.values, i).applyQuaternion(r); v.toArray(hp.values, i); }
        for (let i = 0; i < hq.values.length; i += 4) { q.fromArray(hq.values, i).premultiply(r); q.toArray(hq.values, i); }
      }
      // root yaw (the strut that turns 90°): take the hips' turn out of the clip, give it to the player
      if (meta.rootYaw && hq) {
        const times = hq.times, yaw = new Float32Array(times.length), q = new Q(), f = new V(), r = new Q();
        let y0 = null, prev = 0, unwrap = 0;
        for (let i = 0; i < times.length; i++) {
          q.fromArray(hq.values, i * 4); f.set(0, 0, 1).applyQuaternion(q);
          let a = Math.atan2(f.x, f.z); if (y0 === null) y0 = a;
          a -= y0; if (i) { const d = a - prev; if (d > Math.PI) unwrap -= 2 * Math.PI; else if (d < -Math.PI) unwrap += 2 * Math.PI; }
          prev = a; yaw[i] = a + unwrap;
          r.setFromAxisAngle(yAxis, -yaw[i]); q.premultiply(r).toArray(hq.values, i * 4);
        }
        c.rootYaw = { times: Float32Array.from(times), yaw };
      }
      if (hp) {
        const v = hp.values, n = hp.times.length;
        // hip travel kept as a curve (in the clip's frame) for root motion, then removed from the pose
        if (meta.root) {
          const xs = new Float32Array(n), zs = new Float32Array(n);
          for (let i = 0; i < n; i++) { xs[i] = v[i * 3] - v[0]; zs[i] = v[i * 3 + 2] - v[2]; v[i * 3] = v[0]; v[i * 3 + 2] = v[2]; }
          c.root = { times: Float32Array.from(hp.times), xs, zs };
        }
        // loops play in place: remove the steady travel, keep the sway
        if (meta.inPlace) {
          const [t0, t1] = meta.window || [0, c.duration];
          const at = (t, k) => sampleVec(hp.times, v, t, k);
          const dx = (at(t1, 0) - at(t0, 0)) / (t1 - t0), dz = (at(t1, 2) - at(t0, 2)) / (t1 - t0);
          for (let i = 0; i < n; i++) { const t = hp.times[i]; v[i * 3] -= dx * (t - t0); v[i * 3 + 2] -= dz * (t - t0); }
          if (c0.name === 'run') this.runSpeed = Math.hypot(dx, dz);   // clip units per second
        }
      }
      let clip = c;
      if (meta.window) clip = THREE.AnimationUtils.subclip(c, c.name, Math.round(meta.window[0] * 30), Math.round(meta.window[1] * 30), 30);
      clip.root = c.root; clip.rootYaw = c.rootYaw;
      this.clips[c0.name] = clip;
      if (meta.xfade) this.clips[c0.name + '#2'] = clip.clone();
    }
    // bones the clips drive; the ones HumanRetarget doesn't are reset to rest under the procedural pose
    const names = new Set();
    for (const c of Object.values(this.clips)) for (const t of c.tracks) if (t.name.endsWith('.quaternion')) names.add(t.name.slice(0, -11));
    this.tracked = [];
    this.model.traverse((o) => { if (o.isBone && names.has(o.name)) this.tracked.push(o); });
    this.clipQ = this.tracked.map(() => new Q());
    const mapped = new Set(this.rt.pairs.map((p) => p.tb));
    this.unmapped = this.tracked.filter((b) => !mapped.has(b));
    this.clipHips = new V(); this.clipHipsRaw = this.hips.position.clone(); this.anchorOff = new V();
    for (let i = 0; i < this.tracked.length; i++) this.clipQ[i].copy(this.tracked[i].quaternion);
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.action) return;
      const cb = this.onEnd; this.onEnd = null;
      if (cb) cb(this.name); else if (!this.meta.hold && !this.meta.clamp) this.stop(0.35);
    });
  }

  // play a clip over the procedural pose. o: { loop, speed, fade, from, hold, onEnd, auto }
  play(name, o = {}) {
    if (!this.mixer || !this.clips[name]) { o.onEnd?.(name); return false; }
    const meta = { ...(CLIP_META[name] || {}), ...o };
    const clip = this.clips[name];
    const a = this.mixer.clipAction(clip);
    const prev = this.action;
    a.reset();
    a.setLoop(meta.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = true;
    a.timeScale = meta.speed ?? 1;
    a._auto = !!o.auto;
    if (o.from) a.time = o.from;
    a.play();
    const fade = o.fade ?? 0.3;
    if (prev && prev !== a && this.wgt > 0.01) prev.crossFadeTo(a, fade, false);
    else { for (const x of this.mixer._actions) if (x !== a) x.stop(); a.setEffectiveWeight(1); }
    this.action = a; this.name = name; this.meta = meta; this.onEnd = o.onEnd || null;
    this.target = 1; this.rate = 1 / Math.max(0.05, fade);
    this._root = null; this._anchor = null; this._loopT = 0;
    this._yaw0 = this.player ? this.player.yaw : 0;
    return true;
  }
  // fade back to the procedural pose
  stop(fade = 0.35) {
    if (!this.action) return;
    this.target = 0; this.rate = 1 / Math.max(0.05, fade); this.onEnd = null;
  }

  // ---------------------------------------------------------------- per frame
  // after the Wanderer has posed itself for the frame
  update(dt = 1 / 60) {
    if (!this.ok) return;
    const rt = this.rt;
    if (this.mixer) this._auto(dt);
    let haveClip = false;
    if (this.action) {
      // The mixer only writes a bone when the clip's value changed since its last write, so a held
      // pose (sitPose, the end of a fall) would leave last frame's blended result in the bones and
      // feed it back. Put the clip's own last output back first.
      for (let i = 0; i < this.tracked.length; i++) this.tracked[i].quaternion.copy(this.clipQ[i]);
      this.hips.position.copy(this.clipHipsRaw);
      this.mixer.update(dt);
      this._loopWindow();
      for (let i = 0; i < this.tracked.length; i++) this.clipQ[i].copy(this.tracked[i].quaternion);
      this.clipHipsRaw.copy(this.hips.position);
      this.clipHips.copy(this.hips.position);
      this._rootMotion();
      haveClip = true;
    }
    // weight toward its target; when it reaches 0 the clip is done
    const d = this.target - this.wgt, step = this.rate * dt;
    this.wgt = Math.abs(d) <= step ? this.target : this.wgt + Math.sign(d) * step;
    if (this.wgt <= 0 && this.action && this.target === 0) { this.mixer.stopAllAction(); this.action = null; this.name = null; this.meta = {}; }
    // unmapped bones (shoulders, fingers, toes, mid-spine) rest under the procedural pose
    if (this.unmapped && (haveClip || this._dirty)) { for (const b of this.unmapped) b.quaternion.copy(rt.restLocal.get(b)); this._dirty = haveClip; }
    rt.update();
    if (haveClip && this.wgt > 0) {
      const k = sstep(this.wgt);
      for (let i = 0; i < this.tracked.length; i++) this.tracked[i].quaternion.slerp(this.clipQ[i], k);
      if (this.meta.anchor) {
        // seated on something: the clip's hips go where the procedural hips sit
        if (!this._anchor) this._anchor = this.clipHips.clone();
        this.anchorOff.copy(this.hips.position).sub(this._anchor);
        if (this.meta.anchor === 'xz') this.anchorOff.y = 0;
        this.clipHips.add(this.anchorOff);
      }
      let tilt = null;
      if (this.meta.ground && this.terrain) { tilt = this._groundTilt(); this.clipHips.y += tilt.lift; }
      this.hips.position.lerp(this.clipHips, k);
      if (tilt) this.hips.quaternion.premultiply(this._tq.identity().slerp(tilt.q, k));
      this.model.updateMatrixWorld(true);
      if (this.name === 'run') this._openLegs(0.085 * k);
    }
    if (this.reach) this._reach(dt);
    this._holders();
  }

  // hands to where they are wanted: reach = { R: {p: world point, w: 0..1, pole: world direction for the elbow, curl}, L: … }
  // (after everything else has posed him: a two-bone arm bent to the point, the fingers closed round what is there)
  _reach() {
    const b = this.rt.bones, S = this._r1 ||= new V(), E = this._r2 ||= new V(), H = this._r3 ||= new V(), T = this._r4 ||= new V(), n = this._r5 ||= new V(), e = this._r6 ||= new V(), q = this._rq ||= new Q(), pw = this._rp ||= new Q(), bw = this._rb ||= new Q();
    const swing = (bone, from, to, k) => { q.setFromUnitVectors(from.normalize(), to.normalize()); if (k < 1) q.slerp(this._rid ||= new Q(), 1 - k); bone.parent.getWorldQuaternion(pw); bone.getWorldQuaternion(bw); bone.quaternion.copy(pw.invert().multiply(q.multiply(bw))); bone.updateWorldMatrix(false, true); };
    for (const s of ['R', 'L']) {
      const r = this.reach[s]; if (!r || !(r.w > 0.001)) continue;
      const up = b['sh' + s], fore = b['elbow' + s], hand = b['hand' + s]; up.getWorldPosition(S); fore.getWorldPosition(E); hand.getWorldPosition(H);
      const l1 = S.distanceTo(E), l2 = E.distanceTo(H); T.copy(r.p).sub(S); const d = Math.min(T.length(), (l1 + l2) * 0.995), dir = (this._r7 ||= new V()).copy(T).normalize(), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      n.copy(r.pole).addScaledVector(dir, -r.pole.dot(dir)).normalize(); e.copy(dir).multiplyScalar(a).addScaledVector(n, h);
      swing(up, E.sub(S), e.clone(), r.w); fore.getWorldPosition(E); hand.getWorldPosition(H); swing(fore, H.sub(E), T.copy(S).addScaledVector(dir, d).sub(E), r.w);
      if (r.hand) { hand.getWorldQuaternion(bw); hand.parent.getWorldQuaternion(pw); q.copy(bw).slerp(r.hand, r.w); hand.quaternion.copy(pw.invert().multiply(q)); hand.updateWorldMatrix(false, true); }
      if (r.curl) hand.traverse((o) => { if (o.isBone && o !== hand) o.quaternion.multiply(q.setFromAxisAngle(this._rx ||= new V(1, 0, 0), r.curl * r.w)); });
    }
  }

  // the Mixamo run puts one foot straight in front of the other: turn each thigh out a little about his own forward
  // axis (and the foot back level), so the legs swing free of each other
  _openLegs(a) {
    const b = this.rt.bones, f = this._fwd ||= new V(), q = this._oq ||= new Q(), pw = this._opw ||= new Q(), bw = this._obw ||= new Q();
    f.set(0, 0, 1).applyQuaternion(this.model.quaternion);
    const turn = (bone, ang) => { if (!bone) return; this.rt._wq(bone.parent, pw); this.rt._wq(bone, bw); q.setFromAxisAngle(f, ang).multiply(bw); bone.quaternion.copy(pw.invert().multiply(q)); bone.updateMatrixWorld(true); };
    turn(b.hipL, a); turn(b.hipR, -a); turn(b.ankleL, -a * 0.9); turn(b.ankleR, a * 0.9);
  }

  // a body on the ground follows the ground: pitch along his length (head end vs foot end), roll
  // across it, and lift so the hips rest on the terrain under them rather than at his feet' height
  _groundTilt() {
    const p = this.player?.pos || this.model.position, yaw = this.player ? this.player.yaw : 0, s = this.model.scale.x;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const hx = this.clipHips.x * s, hz = this.clipHips.z * s;                 // hips, model frame → world
    const x = p.x + hx * c + hz * sn, z = p.z - hx * sn + hz * c;
    const fx = sn, fz = c, lx = c, lz = -sn;                                   // his forward and left
    this._te ||= new THREE.Euler(); this._tq ||= new Q(); this._tq2 ||= new Q();
    // on a bed (or any flat raised surface) lie flat on it instead of on the ground far below
    if (this.surfaceY != null) { this._te.set(0, 0, 0); return { q: this._tq2.setFromEuler(this._te), lift: (this.surfaceY - p.y + 0.035) / s }; }
    const T = this.terrain, h0 = T.height(x, z);
    const pitch = Math.atan2(T.height(x - fx * 0.75, z - fz * 0.75) - T.height(x + fx * 0.8, z + fz * 0.8), 1.55);
    const roll = Math.atan2(T.height(x + lx * 0.3, z + lz * 0.3) - T.height(x - lx * 0.3, z - lz * 0.3), 0.6);
    this._te.set(pitch, 0, roll, 'XZY');
    return { q: this._tq2.setFromEuler(this._te), lift: (h0 - p.y + 0.035) / s };
  }

  // run and swim play by themselves from the player's state, unless a chosen clip owns the body.
  // The run is driven by the procedural gait phase, so its feet land with the footstep sounds
  // (and with the procedural legs while the two are blended).
  _auto() {
    const w = this.w, p = this.player;
    if (this.action && !this.action._auto && this.target > 0) return;
    let want = null, ts = 1, wt = 1;
    if (p?.swimming && this.clips.swim) { want = 'swim'; ts = 0.8 + Math.min(1, w.speed / 1.4) * 0.4; }
    else if (!p?.locked && !(w.airW > 0.25 || w.air) && w.mode === 'move' && w.speed > 2.4 && this.clips.run) { want = 'run'; ts = 0; wt = sstep((w.speed - 2.4) / 1.4); }
    if (want) {
      if (this.name !== want && this.name !== want + '#2') this.play(want, { auto: true, loop: true, fade: want === 'run' ? 0.2 : 0.6, speed: ts });
      this.action.timeScale = ts;
      if (want === 'run') {
        // the clip's left heel strikes 0.3 of the way through; the Wanderer's left strikes at phase 0
        const u = (((w.phase / (Math.PI * 2)) + RUN_LEFT_STRIKE) % 1 + 1) % 1;
        this.action.time = u * this.action.getClip().duration;
      }
      this.target = wt; this.rate = want === 'run' ? 5 : 1.6;
    } else if (this.action?._auto) this.stop(w.air ? 0.12 : 0.3);
  }

  // loop a window of a clip by crossfading into a second copy of it near the end (the swim has
  // no clean loop point)
  _loopWindow() {
    const m = this.meta;
    if (!m.xfade || !this.action) return;
    if (this.action.time <= this.action.getClip().duration - m.xfade) return;
    const base = this.name.replace('#2', ''), next = this.name.endsWith('#2') ? base : base + '#2';
    const a = this.mixer.clipAction(this.clips[next]);
    a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.timeScale = this.action.timeScale; a._auto = this.action._auto; a.play();
    this.action.crossFadeTo(a, m.xfade, false);
    this.action = a; this.name = next;
  }

  // hip travel of the clip → the player walks with it (in the frame he faced when it started)
  _rootMotion() {
    const clip = this.action.getClip(), p = this.player;
    if (!clip.root || !p || this.wgt <= 0) return;
    const t = Math.min(this.action.time, clip.duration);
    const x = sampleCurve(clip.root.times, clip.root.xs, t), z = sampleCurve(clip.root.times, clip.root.zs, t);
    if (!this._root) this._root = { x, z };
    const s = this.model.scale.x, dx = (x - this._root.x) * s, dz = (z - this._root.z) * s;
    this._root.x = x; this._root.z = z;
    const c = Math.cos(this._yaw0), sn = Math.sin(this._yaw0);
    if (p.moveBy) p.moveBy(dx * c + dz * sn, -dx * sn + dz * c); else { p.pos.x += dx * c + dz * sn; p.pos.z += -dx * sn + dz * c; }
    if (clip.rootYaw) p.yaw = this._yaw0 + sampleCurve(clip.rootYaw.times, clip.rootYaw.yaw, t);
    // the procedural body (and so the model) stands where the player now is, this frame
    this.w.root.position.copy(p.pos); this.w.root.rotation.y = p.yaw;
  }

  _holders() {
    // rod: the procedural hand's orientation (so aimRod still steers it), at the rig's hand
    if (this.rodHand) {
      this.rodHand.matrixWorld.decompose(this._p, this._q, this._s);
      this.handBone.getWorldPosition(this._p2);
      this.rodHolder.position.copy(this._p2); this.rodHolder.quaternion.copy(this._q);
      this.rodHolder.visible = this.w.rod.visible && this.wgt < 0.5;
    }
    if (this.hatParent) {
      this.hatParent.matrixWorld.decompose(this._p, this._q, this._s);
      this.rt.headB.getWorldPosition(this._p2);
      this.hatHolder.position.copy(this._p2).add(this._p.set(0, 0.02, 0)); this.hatHolder.quaternion.copy(this._q);
    }
  }

  // a crooked stick for the sword moves, gripped in the right hand
  _makeStick() {
    const hand = this.rt.bones.handR; if (!hand) return;
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#6b4e33', roughness: 0.95 });
    const segs = [[0.016, 0.014, 0.34, 0], [0.014, 0.012, 0.32, 0.1], [0.012, 0.009, 0.3, -0.08]];
    let y = -0.12, tilt = 0;
    for (const [r0, r1, len, bend] of segs) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 7), mat);
      tilt += bend; m.position.set(Math.sin(tilt) * (y + len / 2) * 0.15, y + len / 2, 0); m.rotation.z = -tilt * 0.6;
      m.castShadow = true; g.add(m); y += len * 0.97;
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), mat); knot.position.set(0.01, 0.22, 0); g.add(knot);
    // the hand bone's space is in the rig's centimetres; the stick lies across the palm
    const holder = new THREE.Group(); holder.add(g);
    this.model.updateMatrixWorld(true);
    holder.scale.setScalar(1 / hand.getWorldScale(new V()).x);
    holder.position.set(0, 8, 2.5);
    holder.rotation.set(0, 0, Math.PI / 2);
    holder.visible = false;
    hand.add(holder);
    this.stick = holder;
  }
  showStick(v) { if (this.stick) this.stick.visible = v; }
}

function sampleCurve(times, vals, t) {
  const n = times.length;
  if (t <= times[0]) return vals[0];
  if (t >= times[n - 1]) return vals[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m; else hi = m; }
  const k = (t - times[lo]) / (times[hi] - times[lo]);
  return vals[lo] + (vals[hi] - vals[lo]) * k;
}
function sampleVec(times, vals, t, comp) {
  const n = times.length;
  if (t <= times[0]) return vals[comp];
  if (t >= times[n - 1]) return vals[(n - 1) * 3 + comp];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m; else hi = m; }
  const k = (t - times[lo]) / (times[hi] - times[lo]);
  return vals[lo * 3 + comp] + (vals[hi * 3 + comp] - vals[lo * 3 + comp]) * k;
}
