// The player's body: the user's cowboy, auto-rigged by Mixamo, with the user's Mixamo motions.
//
// Two sources pose the skeleton every frame and are blended per bone:
//  · procedural — the invisible Wanderer keeps solving its planted-foot walk, fishing, sitting,
//    and HumanRetarget copies that pose onto the rig;
//  · motion clips — walk, run, swim, jump, kneel, lie, sleep, pet, stretch, falls and the "moves",
//    played by an AnimationMixer.
// play() fades a clip in over the procedural pose, stop() fades back. Clips with travel (falls,
// struts, the sword combo) hand their hip travel to the player as root motion, so the body never
// snaps back when the clip ends; looping clips (run, swim) are made to play in place.
// The fishing rod (and the old hat, for other rigs) ride on holders that follow the rig's hand/head.
import * as THREE from 'three';
import { HumanRetarget } from './retarget.js';

const Q = THREE.Quaternion, V = THREE.Vector3;
const RUN_LEFT_STRIKE = 0.3, WALK_LEFT_STRIKE = 0.155;      // how far through each clip the left heel comes down
const WALK_OPEN = 0.028, UP = new V(0, 1, 0);               // metres each foot is set out from the captured walk's own track
const sstep = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// how each clip is used — names are set by work/build_motions.mjs
const HEEL = 0.11, ANKLE = 0.115;      // his ankle above the sole of the boot
export const CLIP_META = {
  run: { loop: true, inPlace: true }, walk: { loop: true, inPlace: true },
  turnBack: { rootTurn: true },      // about-turn on the move: 180° to his right, travel and turn taken out and given to the player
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

// Hair, beard and moustache came as one mesh of some twelve hundred little cards. The ones that sit in front of his ears and
// below the cheekbones are the beard: they are left out, and the hair stays. (bind pose, metres, face toward +z)
function shave(geo) {
  if (!geo.index || geo.userData.shaved) return; geo.userData.shaved = true;
  const P = geo.attributes.position, ix = geo.index.array, up = new Map(), at = new Map(), id = (i) => { const k = `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`; let j = at.get(k); if (j === undefined) { at.set(k, j = i); up.set(i, i); } return j; };
  const find = (i) => { while (up.get(i) !== i) { up.set(i, up.get(up.get(i))); i = up.get(i); } return i; }, sum = new Map(), keep = [];
  for (let t = 0; t < ix.length; t += 3) { const a = find(id(ix[t])); up.set(find(id(ix[t + 1])), a); up.set(find(id(ix[t + 2])), a); }
  for (let t = 0; t < ix.length; t++) { const r = find(id(ix[t])); let q = sum.get(r); if (!q) sum.set(r, q = [0, 0, 0]); q[0]++; q[1] += P.getY(ix[t]); q[2] += P.getZ(ix[t]); }
  for (let t = 0; t < ix.length; t += 3) { const [n, y, z] = sum.get(find(id(ix[t]))); if (!(z / n > 0.012 && y / n < 1.545)) keep.push(ix[t], ix[t + 1], ix[t + 2]); }
  if (keep.length > 300) geo.setIndex(keep);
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
          // (it came as a blended material, which writes no depth: once opaque, his own skin was painted over his beard and only
          // scraps of it showed behind the jaw. Hair is not metal either: it shone like tin)
          if (/moustache|beard|hair/i.test(m.name)) { shave(o.geometry); m.alphaTest = 0.35; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.alphaToCoverage = true; m.metalness = 0; m.metalnessMap = null; m.roughness = 0.62; m.specularIntensity = 0.45; }
          if (/yeux/i.test(m.name)) { m.roughness = 0.12; m.color.setRGB(0.66, 0.62, 0.6); }      // (an eye is wet, and lies in the shade of its lid)
          // one shine for everything is how it was exported, and it made a wool coat look like oilcloth in the sun
          if (/vestes/i.test(m.name)) m.roughness = 0.9; else if (/haut/i.test(m.name)) m.roughness = 0.8; else if (/t.te/i.test(m.name)) m.roughness = 0.6; else if (/cuir/i.test(m.name)) m.roughness = 0.62;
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
      if ((meta.rootYaw || meta.rootTurn) && hq) {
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
        if (meta.root || meta.rootTurn) {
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
          if (c0.name === 'walk') this.walkStep = Math.hypot(dx, dz) * (t1 - t0) / 2;      // clip units per step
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
    if (prev && prev !== a && this.wgt > 0.01) { prev.crossFadeTo(a, fade, false); for (const x of this.mixer._actions) if (x !== a && x !== prev && x.isRunning()) x.fadeOut(fade); }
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
    if (this.unmapped && (haveClip || this._dirty || this.reach || this.hands)) { for (const b of this.unmapped) b.quaternion.copy(rt.restLocal.get(b)); this._dirty = haveClip || !!(this.reach || this.hands); }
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
      // in the water the legs hang lower than the chest, more so the slower he goes: no boot breaks the surface
      const p = this.player, sw = p?.swimming && this.action?._auto ? 0.36 - 0.13 * Math.min(1, this.w.speed / 1.4) : 0; this.swimTilt = (this.swimTilt || 0) + (sw - (this.swimTilt || 0)) * Math.min(1, dt * 2.5);
      if (this.swimTilt > 0.004) this.hips.quaternion.premultiply((this._sq ||= new Q()).setFromAxisAngle((this._sx ||= new V()).set(1, 0, 0), -this.swimTilt * k));
      this.model.updateMatrixWorld(true);
      // leaning on a back that stands straighter than the one the pose was made against: the trunk comes up to it from the waist
      if (this.upright && this.meta.anchor === true) { const sp = this._spine ||= this.hips.children.find((o) => o.isBone && /spine/i.test(o.name)); if (sp) { const q = this._uq ||= new Q(), pw = this._up ||= new Q(), bw = this._ub ||= new Q(); q.setFromAxisAngle((this._ux ||= new V()).set(1, 0, 0).applyQuaternion(this.model.quaternion), this.upright * k); this.rt._wq(sp.parent, pw); this.rt._wq(sp, bw); sp.quaternion.copy(pw.invert().multiply(q.multiply(bw))); sp.updateWorldMatrix(false, true); } }
      if (this.sole != null && this.meta.anchor === true) this._letDown(k);
      if (this.runK > 0.001 && this.action?._auto) this._openLegs(0.085 * k * this.runK);
    }
    this._bearing(dt, haveClip ? sstep(this.wgt) : 0);
    this._feet(dt, haveClip ? sstep(this.wgt) : 0);
    if (this.plant) this._plant(dt);
    if (this.reach || this.hands) this._reach(dt);
    this._holders();
  }

  // leaned back with his legs crossed on a seat of any height: both thighs come down together, as they lie, until the lower heel is on the floor
  _letDown(k) {
    const b = this.rt.bones, a = this._la ||= new V(), h = this._lh ||= new V(), x = this._lx ||= new V(), q = this._lq ||= new Q(), pw = this._lp ||= new Q(), bw = this._lb ||= new Q(); let low = Infinity, run = 0.6;
    for (const s of ['L', 'R']) { b['ankle' + s].getWorldPosition(a); b['hip' + s].getWorldPosition(h); if (a.y < low) { low = a.y; run = Math.max(0.35, Math.hypot(a.x - h.x, a.z - h.z)); } }
    const by = Math.max(-0.1, Math.min(0.3, (low - HEEL - this.sole) / run)) * k; x.set(1, 0, 0).applyQuaternion(this.model.quaternion); q.setFromAxisAngle(x, by);
    for (const s of ['L', 'R']) { const o = b['hip' + s]; this.rt._wq(o.parent, pw); this.rt._wq(o, bw); o.quaternion.copy(pw.invert().multiply((this._lt ||= new Q()).copy(q).multiply(bw))); o.updateWorldMatrix(false, true); }
  }
  // feet where they are wanted: plant = { L: {p: the ground under the ankle, yaw, pitch, w: 0..1}, R: … }. The leg bends to it, the sole
  // lies flat on it; whatever the body does meanwhile, that foot does not move. unplant(t) lets go of them over t seconds
  _plant(dt) {
    const P = this.plant, b = this.rt.bones; if (this._let > 0) { this._letT += dt; if (this._letT >= this._let) { this.plant = null; this._let = 0; return; } } const k = this._let > 0 ? 1 - this._letT / this._let : 1;
    const a = this._pa ||= new V(), pw = this._pp ||= new Q(), bw = this._pb ||= new Q(), q = this._pq ||= new Q(), eu = this._pe ||= new THREE.Euler(), to = this._pt ||= new V();
    for (const s of ['L', 'R']) {
      const g = P[s]; if (!g) continue; const wt = g.w * k; if (wt < 0.002) continue; const an = b['ankle' + s]; a.setFromMatrixPosition(an.matrixWorld); to.copy(g.p); to.y += ANKLE * Math.cos(g.pitch || 0); a.lerp(to, wt); (this._pk ||= new V()).set((s === 'L' ? 0.16 : -0.16), 0.35, 1).applyQuaternion(this.model.quaternion); this._legTo(s, a, 0, 0, this._pk);
      this.rt._wq(an, bw); q.setFromEuler(eu.set(g.pitch || 0, g.yaw, 0, 'YXZ')).multiply(this.rt.byBone.get(an).restT); bw.slerp(q, wt); this.rt._wq(an.parent, pw); an.quaternion.copy(pw.invert().multiply(bw)); an.updateWorldMatrix(false, true);
    }
  }
  unplant(t = 0.25) { if (this.plant) { this._let = t; this._letT = 0; } }
  footAt(s, out) { out.setFromMatrixPosition(this.rt.bones['ankle' + s].matrixWorld); out.y = this._groundUnder(out.x, out.z, this.model.position.y); return out; }

  // hands to where they are wanted: hands (for things he does; it comes before what he carries) or reach = { R: {p: world point, w: 0..1, pole: world direction for the elbow, curl}, L: … }
  // (after everything else has posed him: a two-bone arm bent to the point, the fingers closed round what is there)
  _reach() {
    const b = this.rt.bones, S = this._r1 ||= new V(), E = this._r2 ||= new V(), H = this._r3 ||= new V(), T = this._r4 ||= new V(), n = this._r5 ||= new V(), e = this._r6 ||= new V(), q = this._rq ||= new Q(), pw = this._rp ||= new Q(), bw = this._rb ||= new Q();
    const swing = (bone, from, to, k) => { q.setFromUnitVectors(from.normalize(), to.normalize()); if (k < 1) q.slerp(this._rid ||= new Q(), 1 - k); bone.parent.getWorldQuaternion(pw); bone.getWorldQuaternion(bw); bone.quaternion.copy(pw.invert().multiply(q.multiply(bw))); bone.updateWorldMatrix(false, true); };
    for (const s of ['R', 'L']) {
      const r = this.hands?.[s] || this.reach?.[s]; if (!r || !(r.w > 0.001)) continue;
      const up = b['sh' + s], fore = b['elbow' + s], hand = b['hand' + s]; up.getWorldPosition(S); fore.getWorldPosition(E); hand.getWorldPosition(H);
      const l1 = S.distanceTo(E), l2 = E.distanceTo(H); T.copy(r.p).sub(S); const d = Math.min(T.length(), (l1 + l2) * 0.995), dir = (this._r7 ||= new V()).copy(T).normalize(), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      n.copy(r.pole).addScaledVector(dir, -r.pole.dot(dir)).normalize(); e.copy(dir).multiplyScalar(a).addScaledVector(n, h);
      swing(up, E.sub(S), e.clone(), r.w); fore.getWorldPosition(E); hand.getWorldPosition(H); swing(fore, H.sub(E), T.copy(S).addScaledVector(dir, d).sub(E), r.w);
      if (r.hand) { hand.getWorldQuaternion(bw); hand.parent.getWorldQuaternion(pw); q.copy(bw).slerp(r.hand, r.w); hand.quaternion.copy(pw.invert().multiply(q)); hand.updateWorldMatrix(false, true); }
      // the fingers close from their open rest (never from last frame's), knuckle most, tip least
      if (r.curl) { let i = 0; hand.traverse((o) => { if (o.isBone && o !== hand) o.quaternion.copy(this.rt.restLocal.get(o)).multiply(q.setFromAxisAngle(this._rx ||= new V(1, 0, 0), (Array.isArray(r.curl) ? r.curl[i++] ?? 0 : r.curl) * r.w)); }); }
    }
  }

  // the hand's own turn when the arm hangs and the palm faces his side (as it rests), turned to face `yaw`
  handHang(s, yaw, out, pitch = 0, roll = 0) { const p = this.rt.byBone.get(this.rt.bones['hand' + s]); return out.setFromEuler((this._he ||= new THREE.Euler()).set(pitch, yaw, roll, 'YXZ')).multiply(p.restT); }
  // where a bar lies in a closed hand: out along the palm to the crook of the fingers
  gripAt(s, out) { const h = this.rt.bones['hand' + s], p = this.rt.byBone.get(h), q = this._gq ||= new Q(), i = this._gi ||= new Q(); h.getWorldPosition(out); this.rt._wq(h, q); q.multiply(i.copy(p.restT).invert()); return out.add((this._gv ||= new V()).set(s === 'R' ? 0.026 : -0.026, -0.098, 0.004).applyQuaternion(q)); }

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

  // walk, run and swim play by themselves from the player's state, unless a chosen clip owns the body
  _auto(dt) {
    const w = this.w, p = this.player;
    if (this.action && !this.action._auto && this.target > 0) { this._onFoot = false; return; }
    if ((p?.swimming || p?.under) && this.clips.swim) {
      if (this.name !== 'swim' && this.name !== 'swim#2') this.play('swim', { auto: true, loop: true, fade: 0.6 });
      this.action.timeScale = 0.8 + Math.min(1, w.speed / 1.4) * 0.4; this.target = 1; this.rate = 1.6; this.runK = this.walkK = 0; this._onFoot = false; return;
    }
    // On foot: the captured walk and the captured run, both read at the Wanderer's own step phase (his left heel comes down
    // at phase 0), mixed by speed. So the feet land with the footstep sounds and the two never fall out of step.
    if (this.clips.walk && w.mode === 'move' && w.speed > 0.16 && !(w.airW > 0.25 || w.air)) {
      const r = p?.locked ? 0 : sstep((w.speed - 2.4) / 1.4), A = this._loco ||= { walk: this.mixer.clipAction(this.clips.walk), run: this.mixer.clipAction(this.clips.run) };
      if (!this.action?._auto || !this._onFoot) {
        const others = this.wgt > 0.01 ? this.mixer._actions.filter((x) => x.isRunning() && x !== A.walk && x !== A.run) : []; if (!others.length) this.mixer.stopAllAction();
        this._from = others.map((x) => [x, x.getEffectiveWeight()]); this._in = others.length ? 0 : 1; this._onFoot = true; this.meta = {}; this.onEnd = null; this._root = this._anchor = null;
        for (const x of [A.walk, A.run]) { x.reset(); x.setLoop(THREE.LoopRepeat, Infinity); x.timeScale = 0; x._auto = true; x.play(); }
      }
      this._in = Math.min(1, this._in + dt / 0.28); const g = sstep(this._in);
      for (const [x, k] of this._from) if (g < 1) x.setEffectiveWeight(k * (1 - g)); else x.stop(); if (g >= 1) this._from.length = 0;
      const u = w.phase / (Math.PI * 2), at = (x, o) => { x.time = ((u + o) % 1 + 1) % 1 * x.getClip().duration; };
      at(A.walk, WALK_LEFT_STRIKE); at(A.run, RUN_LEFT_STRIKE); A.walk.setEffectiveWeight(g * (1 - r)); A.run.setEffectiveWeight(g * r);
      this.runK = r; this.walkK = 1 - r; this.action = r > 0.5 ? A.run : A.walk; this.name = r > 0.5 ? 'run' : 'walk'; this.target = 1; this.rate = 5.5; return;
    }
    if (this.action?._auto) { this.stop(w.air ? 0.12 : 0.34); }
  }

  // walking one way and wanting to go the other: the captured about-turn, turned by exactly the angle asked for (always round
  // by his right, as it was performed). True while it runs; the player gives him back at the end of it, already in step.
  aboutTurn(by) {
    if (!this.ok || !this.clips?.turnBack || this.lockedByMotion || !this._onFoot || this.name !== 'walk') return false;
    const d = by > 0 ? by - Math.PI * 2 : by; return this.play('turnBack', { fade: 0.16, speed: 1.22, turnK: d / -Math.PI, hold: true });
  }
  get turning() { return this.name === 'turnBack' && this.target > 0; }
  endTurn() { if (this.name === 'turnBack') { this.target = 0; this.rate = 5; } }

  // how he carries himself, over whatever is playing: into a hill, into a start or a stop, into a bend; and his head goes a
  // little ahead of him, to where the player is looking
  _bearing(dt, k) {
    const w = this.w, p = this.player, B = this._be ||= { p: 0, r: 0, h: 0 }, b = this.rt.bones; if (!p) return;
    const own = (!this.action || this.action._auto) && !p.swimming && !p.locked, foot = own && this._onFoot ? k : 0, sp = Math.min(1, w.speed / 1.4);
    let hill = 0; if (foot > 0.01 && this.terrain && !p.surface && !w.air) { const T = this.terrain, sx = Math.sin(p.yaw), sz = Math.cos(p.yaw); hill = Math.max(-0.5, Math.min(0.6, (T.height(p.pos.x + sx * 0.8, p.pos.z + sz * 0.8) - T.height(p.pos.x - sx * 0.6, p.pos.z - sz * 0.6)) / 1.4)); }
    const run = this.runK || 0, want = foot * sp * (0.055 * (1 - run) + hill * (hill > 0 ? 0.34 : 0.2) + Math.max(-0.06, Math.min(0.08, w.accel * 0.022)));
    B.p += (want - B.p) * Math.min(1, dt * 5); B.r += (foot * Math.max(-0.09, Math.min(0.09, -w.turn * 0.028 * sp * (1 + run))) - B.r) * Math.min(1, dt * 5);
    let look = 0; if (own && !w.air && p.camYaw != null && !this.noLook && (w.mode === 'move' || w.mode === 'idle')) { let d = p.camYaw + Math.PI - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); look = Math.abs(d) < 1.9 ? Math.max(-0.62, Math.min(0.62, d * 0.55)) : 0; }
    B.h += (look - B.h) * Math.min(1, dt * 2.6);
    const q = this._bq ||= new Q(), pw = this._bp ||= new Q(), bw = this._bb ||= new Q(), ax = this._bx ||= new V();
    const turn = (bone, x, y, z, a) => { if (!bone || Math.abs(a) < 0.002) return; ax.set(x, y, z).applyQuaternion(this.model.quaternion); this.rt._wq(bone.parent, pw); this.rt._wq(bone, bw); q.setFromAxisAngle(ax, a).multiply(bw); bone.quaternion.copy(pw.invert().multiply(q)); bone.updateWorldMatrix(false, true); };
    turn(b.spine, 1, 0, 0, B.p * 0.6); turn(b.chest, 1, 0, 0, B.p * 0.4); turn(b.spine, 0, 0, 1, B.r); turn(b.neck, 1, 0, 0, -B.p * 0.7); turn(b.neck, 0, 1, 0, B.h * 0.45); turn(b.head, 0, 1, 0, B.h * 0.55);
    // Fitted to this skeleton his neck tips his face to the sky. In his own (procedural) stance he looks exactly where that body looks;
    // in the captured clips the slow part of the tilt is taken out, so that every nod and glance on top of it stays.
    if (b.neck && this.rt.gaze) {
      const g = this._bg ||= new V(), pitch = (v) => Math.asin(Math.max(-1, Math.min(1, v.normalize().y))), up = pitch(g.copy(this.rt.gaze).applyQuaternion(this.rt._wq(b.head, bw))), mean = pitch(g.set(0, 0, 1).applyQuaternion(this.rt._wq(w.head, bw)));
      B.up = B.up === undefined ? up : B.up + (up - B.up) * Math.min(1, dt * 1.4); const on = own && !w.air && (w.mode === 'move' || w.mode === 'idle') ? 1 : 0; B.lv = (B.lv || 0) + (on - (B.lv || 0)) * Math.min(1, dt * 4);
      const c = ((up - mean) * (1 - k) + (B.up + 0.035) * k) * B.lv, m = Math.max(-0.12, Math.min(0.6, c)); this.chin = up - m; turn(b.neck, 1, 0, 0, m * 0.45); turn(b.head, 1, 0, 0, m * 0.55);
    }
  }

  // The feet, last of all. While he walks, the captured stride is stretched to the ground he really covers (so a planted foot
  // stays planted at any pace) and each foot kept a little out on its own track; and walking, running or standing, each foot
  // finds the ground under it, on a slope, a step or a stone, with the pelvis sinking to let the lower one reach.
  _feet(dt, k) {
    const w = this.w, p = this.player, b = this.rt.bones, F = this._ft ||= { L: { g: 0, s: 1 }, R: { g: 0, s: -1 }, drop: 0, on: 0 };
    const own = !this.action || this.action._auto, on = own && p && !p.swimming && !w.air && (w.mode === 'move' || w.mode === 'idle') && !this.noFeet ? 1 : 0;
    F.on += (on - F.on) * Math.min(1, dt * (on ? 7 : 22)); if (F.on < 0.01) { F.L.g = F.R.g = F.drop = 0; return; }
    const m = this.model, yaw = m.quaternion, inv = this._fi ||= new Q(), wk = on && this.action ? k * (this.walkK || 0) : 0, sc = m.scale.x;
    inv.copy(yaw).invert(); const st = wk > 0.001 ? w.stepLen(w.speed, 0) / (this.walkStep * sc) : 1, warp = 1 + (Math.min(1.45, st) - 1) * wk;
    let low = 0;
    for (const s of ['L', 'R']) {
      const f = F[s], an = b['ankle' + s], a = f.a ||= new V(), l = f.l ||= new V(); a.setFromMatrixPosition(an.matrixWorld); l.copy(a).sub(m.position).applyQuaternion(inv);
      l.z *= warp; l.x += f.s * WALK_OPEN * wk; a.copy(l).applyQuaternion(yaw).add(m.position);
      const G = this._groundUnder(a.x, a.z, m.position.y), want = Math.max(-0.42, Math.min(0.46, G - m.position.y)); f.up = l.y; f.g += (want - f.g) * Math.min(1, dt * 16); low = Math.min(low, f.g);
    }
    F.drop += (low - F.drop) * Math.min(1, dt * 11);
    const flat = Math.abs(F.L.g) + Math.abs(F.R.g) < 0.004; if (flat && wk < 0.001) return;
    if (F.drop < -0.002) { const h = b.hips, v = this._fh ||= new V(); v.setFromMatrixPosition(h.matrixWorld); v.y += F.drop * F.on; h.position.copy(v.applyMatrix4((this._fm ||= new THREE.Matrix4()).copy(h.parent.matrixWorld).invert())); h.updateWorldMatrix(false, true); }
    for (const s of ['L', 'R']) { const f = F[s]; f.a.y += f.g * F.on; this._legTo(s, f.a, f.up, flat ? 0 : F.on); }
  }
  _groundUnder(x, z, y) { const p = this.player, h = this.terrain ? this.terrain.height(x, z) : y, s = p.colliders?.surfaceHeight?.(x, z, y, 0.42); this._onSurf = !!s && s.y > h; const g = this._onSurf ? s.y : h; return p.onIce && g < y ? y : g; }
  // hip, knee and ankle bent so the ankle is at `to`; the knee keeps the way it was pointing, the foot keeps its own angle to
  // the ground it stands on
  _legTo(s, to, up, slope, knee_ = null) {
    const b = this.rt.bones, hip = b['hip' + s], knee = b['knee' + s], an = b['ankle' + s], H = this._l1 ||= new V(), K = this._l2 ||= new V(), A = this._l3 ||= new V(), D = this._l4 ||= new V(), n = this._l5 ||= new V(), e = this._l6 ||= new V(), q = this._lq ||= new Q(), pw = this._lp ||= new Q(), bw = this._lb ||= new Q(), foot = this._lf ||= new Q();
    H.setFromMatrixPosition(hip.matrixWorld); K.setFromMatrixPosition(knee.matrixWorld); A.setFromMatrixPosition(an.matrixWorld); this.rt._wq(an, foot);
    const l1 = H.distanceTo(K), l2 = K.distanceTo(A); D.copy(to).sub(H); const full = D.length(), d = Math.min(full, (l1 + l2) * 0.9985); D.normalize();
    if (knee_) n.copy(knee_); else { n.copy(K).sub(H); e.set(0, 0, 0.05).applyQuaternion(this.model.quaternion); n.add(e); } n.addScaledVector(D, -n.dot(D)).normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const swing = (bone, from, dir) => { q.setFromUnitVectors(from.normalize(), dir.normalize()); this.rt._wq(bone.parent, pw); this.rt._wq(bone, bw); bone.quaternion.copy(pw.invert().multiply(q.multiply(bw))); bone.updateWorldMatrix(false, true); };
    e.copy(D).multiplyScalar(a).addScaledVector(n, h); swing(hip, K.sub(H), e.clone()); K.setFromMatrixPosition(knee.matrixWorld); A.setFromMatrixPosition(an.matrixWorld); swing(knee, A.sub(K), e.copy(H).addScaledVector(D, d).sub(K));
    if (slope > 0.01 && this.terrain) {
      this._groundUnder(to.x, to.z, this.model.position.y);
      if (!this._onSurf && !this.player.onIce) { const T = this.terrain, r = 0.14, touch = slope * sstep((0.24 - up) / 0.12); n.set(T.height(to.x - r, to.z) - T.height(to.x + r, to.z), 2 * r, T.height(to.x, to.z - r) - T.height(to.x, to.z + r)).normalize(); if (n.y < 0.8) n.lerp(UP, (0.8 - n.y) * 2).normalize(); q.setFromUnitVectors(UP, n); foot.premultiply((this._lid ||= new Q()).identity().slerp(q, touch)); }
    }
    this.rt._wq(an.parent, pw); an.quaternion.copy(pw.invert().multiply(foot)); an.updateWorldMatrix(false, true);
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
    if (clip.rootYaw) p.yaw = this._yaw0 + sampleCurve(clip.rootYaw.times, clip.rootYaw.yaw, t) * (this.meta.turnK ?? 1);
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
