// Procedural quadruped locomotion for the rigged hoofed animals (cow, horse).
//
// Each leg is a small state machine driven by one gait clock:
//   stance – the hoof is pinned to the ground in WORLD space, so it cannot slide; the body
//            walks over it and two-bone IK bends the leg to keep it there.
//   swing  – the hoof lifts, carpus/hock and fetlock fold, and it travels on an arc to the
//            touchdown point predicted for the next stance (stride = speed × cycle time).
// Footfalls follow the lateral-sequence walk (LH 0, LF .25, RH .5, RF .75) and blend into a
// diagonal trot at speed. The body bobs twice per cycle and rolls over the supporting hind
// leg, the head nods with the forelegs, and when idle the animal grazes, looks around,
// shifts its weight, flicks its ears and swishes its tail.
import * as THREE from 'three';

const V = THREE.Vector3;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const frac = (x) => x - Math.floor(x);

// footfall offsets in the cycle (lateral-sequence walk → diagonal trot)
const WALK = { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 };
const TROT = { LH: 0, LF: 0.5, RH: 0.5, RF: 1.0 };

export const RIGS = {
  cow: {
    root: 'Cow_ROOTSHJnt',
    walkV: 0.85, walkT: 1.1, trotV: 2.6, trotT: 0.74,
    lift: [0.13, 0.1], crouch: 0.012, bob: 0.009, roll: 0.02, nod: 0.06, post: 0.984,
    legs: [
      { id: 'LF', front: true, a: 'Cow_l_FrontLeg_HipSHJnt', b: 'Cow_l_FrontLeg_Knee1SHJnt', c: 'Cow_l_FrontLeg_Knee2SHJnt', toe: 'Cow_l_FrontLeg_BallSHJnt', pre: 'Cow_l_Clavicle_01_01SHJnt', preK: 0.8, flex: 1.25 },
      { id: 'RF', front: true, a: 'Cow_r_FrontLeg_HipSHJnt', b: 'Cow_r_FrontLeg_Knee1SHJnt', c: 'Cow_r_FrontLeg_Knee2SHJnt', toe: 'Cow_r_FrontLeg_BallSHJnt', pre: 'Cow_r_Clavicle_01_01SHJnt', preK: 0.8, flex: 1.25 },
      { id: 'LH', front: false, a: 'Cow_l_HindLeg_HipSHJnt', b: 'Cow_l_HindLeg_Knee1SHJnt', c: 'Cow_l_HindLeg_Knee2SHJnt', toe: 'Cow_l_HindLeg_BallSHJnt', flex: 0.85 },
      { id: 'RH', front: false, a: 'Cow_r_HindLeg_HipSHJnt', b: 'Cow_r_HindLeg_Knee1SHJnt', c: 'Cow_r_HindLeg_Knee2SHJnt', toe: 'Cow_r_HindLeg_BallSHJnt', flex: 0.85 },
    ],
    // [bone, graze angle, share of nod / look]
    neck: [['Cow_Neck_01SHJnt', 1.0, 0.45], ['Cow_Neck_02SHJnt', 0.3, 0.3], ['Cow_Neck_TopSHJnt', 0.1, 0.25]],
    head: ['Cow_Head_TopSHJnt', 0.2],
    tail: ['Cow_Tail_01_01SHJnt', 'Cow_Tail_01_02SHJnt', 'Cow_Tail_01_04SHJnt', 'Cow_Tail_01_05SHJnt', 'Cow_Tail_01_06SHJnt', 'Cow_Tail_01_07SHJnt'],
    ears: ['Cow_l_Ear_01_01SHJnt', 'Cow_r_Ear_01_01SHJnt'],
  },
  horse: {
    root: 'Body',
    walkV: 1.2, walkT: 1.04, trotV: 3.4, trotT: 0.62,
    lift: [0.14, 0.12], crouch: 0.045, bob: 0.010, roll: 0.018, nod: 0.09,
    legs: [
      // the hooves are skinned to detached IK control bones; they are carried on the chain end
      { id: 'LF', front: true, a: 'FrontUpperLegL', b: 'FrontLowerLegL', hoof: 'IKFrontLegL', toe: 'FFL', flex: 1.1 },
      { id: 'RF', front: true, a: 'FrontUpperLegR', b: 'FrontLowerLegR', hoof: 'IKFrontLegR', toe: 'FFR', flex: 1.1 },
      { id: 'LH', front: false, a: 'BackUpperLegL', b: 'BackLowerLegL', hoof: 'IKBackLegL', toe: 'FFBL', pre: 'BackLegL', preK: 0.55, flex: 0.8 },
      { id: 'RH', front: false, a: 'BackUpperLegR', b: 'BackLowerLegR', hoof: 'IKBackLegR', toe: 'FFBR', pre: 'BackLegR', preK: 0.55, flex: 0.8 },
    ],
    neck: [['Neck1', 1.55, 0.4], ['Neck2', 0.25, 0.3], ['Neck3', 0.1, 0.3]],
    head: ['Head', -0.55],
    tail: ['Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6', 'Tail7'],
    ears: ['Ear1L', 'Ear1R'],
  },
};

const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _p = new V(), _t = new V(), _u = new V(), _w = new V();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _hq = new THREE.Quaternion();

// rotate a bone so that its world orientation is pre-multiplied by the world rotation q
function rotateWorld(bone, q) {
  bone.parent.getWorldQuaternion(_q2);
  const pinv = _q2.clone().invert();
  bone.quaternion.premultiply(pinv.multiply(q).multiply(_q2));
}
function rotateAbout(bone, axisW, ang) {
  if (Math.abs(ang) < 1e-5) return;
  rotateWorld(bone, _q.setFromAxisAngle(axisW, ang));
}
function aim(bone, fromW, toW) {
  const lf = fromW.length(), lt = toW.length();
  if (lf < 1e-6 || lt < 1e-6) return;
  rotateWorld(bone, _q.setFromUnitVectors(_u.copy(fromW).divideScalar(lf), _w.copy(toW).divideScalar(lt)));
}

export class QuadGait {
  constructor(model, holder, rig, rnd = Math.random) {
    this.model = model; this.holder = holder; this.rig = rig; this.rnd = rnd;
    const bones = {};
    model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const get = (n) => n && (bones[n] || bones[n.replace(/\./g, '')]);
    this.touched = [];
    const touch = (b) => { if (b && !this.touched.includes(b)) this.touched.push(b); return b; };
    this.legs = rig.legs.map((L) => ({
      ...L, A: touch(get(L.a)), B: touch(get(L.b)), C: touch(get(L.c)), T: get(L.toe), P: touch(get(L.pre)), H: touch(get(L.hoof)),
      state: 'stance', s: 0, dur: 0.4, lastP: 0, planted: new V(), from: new V(), foot: new V(), home: new V(),
      off: new V(), cOff: null, rest: new THREE.Quaternion(), len: 1, err: 0,
    }));
    this.legs = this.legs.filter((L) => L.A && L.B);
    this.neck = rig.neck.map(([n, g, s]) => ({ bone: touch(get(n)), graze: g, share: s })).filter((n) => n.bone);
    this.head = rig.head && { bone: touch(get(rig.head[0])), graze: rig.head[1] };
    this.tail = rig.tail.map((n) => touch(get(n))).filter(Boolean);
    this.ears = rig.ears.map((n) => ({ bone: touch(get(n)), yaw: 0, pitch: 0, ty: 0, tp: 0, next: 0 })).filter((e) => e.bone);
    this.base = this.touched.map((b) => b.quaternion.clone());
    this.basePos = this.touched.map((b) => b.position.clone());
    this.modelPos = model.position.clone();
    this.phase = rnd(); this.amt = 0; this.trot = 0; this.T = rig.walkT; this.duty = 0.64;
    this.time = rnd() * 100; this.grazeW = 0; this.lookYaw = 0; this.lookPitch = 0;
    this.swat = 0; this.nextSwat = 4 + rnd() * 8; this.shift = rnd() * TAU;
    this.fw = new V(); this.lat = new V(); this.up = new V();
    this.ready = false; this.stale = true;
    this.onStep = null;
  }

  // restore touched bones to their bind values; call BEFORE mixer.update so bones the clip
  // does not key do not accumulate our rotations
  reset() {
    for (let i = 0; i < this.touched.length; i++) { this.touched[i].quaternion.copy(this.base[i]); this.touched[i].position.copy(this.basePos[i]); }
    this.model.position.copy(this.modelPos);
    this.model.quaternion.identity();
  }

  // measure the rest stance (call once after the first mixer update, holder placed)
  init() {
    const H = this.holder;
    H.updateMatrixWorld(true);
    H.getWorldQuaternion(_hq);
    const hinv = _hq.clone().invert();
    for (const L of this.legs) {
      const pA = L.A.getWorldPosition(new V());
      let contact;
      if (L.H && L.T) {
        // detached hoof bone: the chain ends at its pivot (fetlock), carried rigidly by the cannon
        const hw = L.H.getWorldPosition(new V());
        L.cOff = L.B.worldToLocal(hw.clone());
        contact = H.worldToLocal(L.T.getWorldPosition(new V()));
        L.off.copy(H.worldToLocal(hw.clone())).sub(contact);
        L.rest.copy(hinv).multiply(L.H.getWorldQuaternion(new THREE.Quaternion()));
      } else if (L.C && L.T) {
        contact = H.worldToLocal(L.T.getWorldPosition(new V()));
        const cl = H.worldToLocal(L.C.getWorldPosition(new V()));
        L.off.copy(cl).sub(contact);
        L.rest.copy(hinv).multiply(L.C.getWorldQuaternion(new THREE.Quaternion()));
      } else {
        // no hoof bone: the contact is where the lower bone's axis meets the ground
        const Bw = L.B.getWorldPosition(new V());
        const dir = new V().setFromMatrixColumn(L.B.matrixWorld, 1).normalize();
        const Bl = H.worldToLocal(Bw.clone());
        const dl = dir.clone().applyQuaternion(hinv);
        const t = Bl.y / Math.max(0.2, -dl.y);
        contact = Bl.clone().addScaledVector(dl, t);
        L.cOff = L.B.worldToLocal(H.localToWorld(contact.clone()));
      }
      L.home.copy(contact);
      L.len = pA.distanceTo(H.localToWorld(contact.clone()));
      const pB = L.B.getWorldPosition(new V()), pE = this.end(L, new V());
      L.reach = pA.distanceTo(pB) + pB.distanceTo(pE);
    }
    // average left/right so the neutral stance is square
    for (const front of [true, false]) {
      const pair = this.legs.filter((L) => L.front === front);
      if (pair.length !== 2) continue;
      // stance is centred under the shoulder / stifle joint, not where the rest pose left the hoof
      const az = pair.reduce((s2, L) => s2 + H.worldToLocal(L.A.getWorldPosition(new V())).z, 0) / 2;
      const z = lerp((pair[0].home.z + pair[1].home.z) / 2, az, 0.85), x = (Math.abs(pair[0].home.x) + Math.abs(pair[1].home.x)) / 2;
      const y = Math.min(pair[0].home.y, pair[1].home.y);
      for (const L of pair) L.home.set(Math.sign(L.home.x) * x, y, z);
    }
    this.legLen = this.legs.reduce((s, L) => s + L.len, 0) / this.legs.length;
    this.height = this.legLen;
    this.ready = true;
    this.replant();
  }

  replant(ground) {
    for (const L of this.legs) {
      this.holder.localToWorld(L.planted.copy(L.home));
      if (ground) L.planted.y = ground(L.planted.x, L.planted.z) + L.home.y;
      L.state = 'stance'; L.s = 0;
    }
    this.stale = false;
  }

  offset(L) {
    const w = WALK[L.id], t = TROT[L.id];
    return lerp(w, t, this.trot);
  }

  // o: { speed, ground(x,z), graze 0..1, look: world V3|null, alert 0..1 }
  update(dt, o) {
    if (!this.ready) return;
    const R = this.rig, H = this.holder;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const back = o.speed < 0 ? -1 : 1, v = Math.abs(o.speed);      // (stepping back: the same feet, landing behind)
    H.updateMatrixWorld(true);
    H.getWorldQuaternion(_hq);
    this.fw.set(0, 0, 1).applyQuaternion(_hq);
    this.lat.set(1, 0, 0).applyQuaternion(_hq);
    this.up.set(0, 1, 0).applyQuaternion(_hq);
    if (this.stale) this.replant(o.ground);

    // ---- gait clock -------------------------------------------------------------------
    const moving = v > 0.05;
    this.trot = damp(this.trot, smooth(R.walkV * 1.45, R.trotV * 0.75, v), 3, dt);
    const Tw = R.walkT * clamp(Math.pow(R.walkV / Math.max(v, 0.05), 0.4), 0.82, 1.8);
    const Tt = R.trotT * clamp(Math.pow(R.trotV / Math.max(v, 0.05), 0.25), 0.85, 1.25);
    this.T = lerp(Tw, Tt, this.trot);
    this.duty = lerp(0.64, 0.42, this.trot);
    this.amt = damp(this.amt, clamp(v / (R.walkV * 0.6), 0, 1), 4, dt);
    if (moving) this.phase = frac(this.phase + dt / this.T);
    const ph = this.phase, duty = this.duty, T = this.T;

    // ---- body: bob twice per cycle, roll over the supporting hind leg, idle weight shift --
    const amt = this.amt;
    // walk: the shoulders dip as each forefoot takes weight (LF .25, RF .75)
    const bobW = -Math.cos(TAU * 2 * (ph - 0.27));
    const bobT = -Math.cos(TAU * 2 * (ph - duty / 2));
    const bob = (lerp(bobW, bobT * 2.4, this.trot) * R.bob - R.crouch * (0.6 + 0.4 * this.trot)) * amt * this.legLen;
    this.shift += dt * TAU / 7.5;
    const roll = Math.sin(TAU * ph - 0.6) * R.roll * amt * (1 - this.trot * 0.6) + Math.sin(this.shift) * 0.018 * (1 - amt);
    const pitch = Math.sin(TAU * 2 * ph) * 0.012 * amt * (0.5 + this.trot);
    this.model.position.copy(this.modelPos);
    this.model.position.y += bob;
    this.model.quaternion.setFromEuler(new THREE.Euler(pitch, 0, roll, 'XYZ'));
    this.model.updateMatrixWorld(true);

    // ---- neck & head: graze, look, nod with the forelegs -------------------------------
    this.grazeW = damp(this.grazeW, o.graze ?? 0, o.graze > this.grazeW ? 0.9 : 1.6, dt);
    let wantYaw = 0, wantPitch = 0;
    if (o.look && this.neck.length) {
      const hp = this.neck[0].bone.getWorldPosition(_a);
      _d.subVectors(o.look, hp);
      const lx = _d.dot(this.lat), lz = _d.dot(this.fw), ly = _d.dot(this.up);
      wantYaw = clamp(Math.atan2(lx, lz), -1.1, 1.1);
      wantPitch = clamp(-Math.atan2(ly, Math.hypot(lx, lz)) * 0.5, -0.3, 0.3);
      if (Math.abs(Math.atan2(lx, lz)) > 2.2) wantYaw = 0;
    } else if (o.lookYaw != null) wantYaw = o.lookYaw;
    this.lookYaw = damp(this.lookYaw, wantYaw * (1 - this.grazeW * 0.6), 2.2, dt);
    this.lookPitch = damp(this.lookPitch, wantPitch, 2.2, dt);
    const nod = R.nod * amt * (0.5 + 0.5 * Math.cos(TAU * 2 * (ph - 0.3))) * (1 + this.trot * 0.5);
    const chew = this.grazeW * (1 - amt) * Math.max(0, Math.sin(this.time * 7.5)) * 0.025;
    for (const n of this.neck) {
      rotateAbout(n.bone, this.lat, n.graze * this.grazeW + (nod + chew + this.lookPitch) * n.share);
      rotateAbout(n.bone, this.up, this.lookYaw * n.share);
    }
    if (this.head?.bone) rotateAbout(this.head.bone, this.lat, this.head.graze * this.grazeW - nod * 0.4);

    // ---- ears: idle flicks and turns ----------------------------------------------------
    for (const e of this.ears) {
      e.next -= dt;
      if (e.next < 0) {
        e.next = 1.5 + this.rnd() * 5;
        e.ty = (this.rnd() - 0.5) * 0.9; e.tp = (this.rnd() - 0.4) * 0.6;
        if (this.rnd() < 0.3) { e.yaw += (this.rnd() - 0.5) * 1.2; } // flick
      }
      e.yaw = damp(e.yaw, e.ty + this.lookYaw * 0.3, 6, dt); e.pitch = damp(e.pitch, e.tp, 6, dt);
      rotateAbout(e.bone, this.up, e.yaw); rotateAbout(e.bone, this.lat, e.pitch);
    }

    // ---- tail: slow pendulum + swing with the stride + occasional fly swat ---------------
    this.nextSwat -= dt;
    if (this.nextSwat < 0) { this.swat = 1; this.nextSwat = 3 + this.rnd() * 10; this.swatDir = this.rnd() < 0.5 ? -1 : 1; }
    this.swat = Math.max(0, this.swat - dt * 0.9);
    const n = this.tail.length;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n;
      const sway = Math.sin(this.time * 1.7 - i * 0.55) * 0.05 * k + Math.sin(TAU * ph - i * 0.5) * 0.06 * amt * k;
      const sw = this.swat > 0 ? Math.sin((1 - this.swat) * Math.PI * 2.5 - i * 0.6) * this.swat * 0.32 * (this.swatDir || 1) : 0;
      rotateAbout(this.tail[i], this.fw, sway + sw);
    }

    // ---- legs ----------------------------------------------------------------------------
    const stride = v * T;
    const reach = this.legLen * 0.62;
    let swinging = 0;
    for (const L of this.legs) if (L.state === 'swing') swinging++;
    for (const L of this.legs) {
      const p = frac(ph - this.offset(L));
      const homeW = H.localToWorld(_t.copy(L.home));
      if (L.state === 'stance') {
        const crossed = moving && ((L.lastP < duty && p >= duty) || (p < L.lastP && (L.lastP < duty || p >= duty)));
        L.err = Math.hypot(L.planted.x - homeW.x, L.planted.z - homeW.z);
        if (crossed || L.err > reach) this.lift(L, moving ? (1 - duty) * T : 0.42);
      }
      L.lastP = p;
    }
    // standing still: shuffle one foot at a time back under the body
    if (!moving && swinging === 0) {
      let worst = null;
      for (const L of this.legs) if (L.err > this.legLen * 0.16 && (!worst || L.err > worst.err)) worst = L;
      if (worst) this.lift(worst, 0.45);
    }
    for (const L of this.legs) this.leg(L, dt, o, stride * back, v * back);
  }

  lift(L, dur) {
    L.state = 'swing'; L.s = 0; L.dur = Math.max(0.2, dur);
    L.from.copy(L.planted);
  }

  leg(L, dt, o, stride, v) {
    const H = this.holder;
    const foot = L.foot;
    let s = 0;
    if (L.state === 'swing') {
      L.s = Math.min(1, L.s + dt / L.dur);
      s = L.s;
      // touchdown target: neutral + half the stance travel ahead, where the body will be then
      _t.copy(L.home); _t.z += stride * this.duty * 0.5;
      H.localToWorld(_t);
      _t.addScaledVector(this.fw, v * (1 - s) * L.dur);
      _t.y = (o.ground ? o.ground(_t.x, _t.z) : _t.y) + L.home.y;
      const e = s - Math.sin(TAU * s) / TAU; // cycloid: zero velocity at lift-off and touchdown
      foot.lerpVectors(L.from, _t, e);
      const hump = Math.sin(Math.PI * s) * (1 + 0.35 * Math.cos(Math.PI * s)) / 1.08;
      const lift = (L.front ? this.rig.lift[0] : this.rig.lift[1]) * this.legLen * (0.45 + 0.55 * Math.min(1, this.amt + 0.2)) * (1 + this.trot * 0.6);
      foot.addScaledVector(this.up, lift * hump);
      if (L.s >= 1) {
        L.state = 'stance'; L.planted.copy(_t);
        this.onStep?.(L, L.planted);
      }
    } else {
      foot.copy(L.planted);
    }

    // shoulder blade / femur swings with the hoof's fore-aft offset
    if (L.P) {
      const pA = L.A.getWorldPosition(_a);
      _d.subVectors(foot, pA);
      const dz = _d.dot(this.fw), h = -_d.dot(this.up);
      if (this.rig.post && L.front) this.post(L, foot, s);
      else rotateAbout(L.P, this.lat, -L.preK * Math.atan2(dz, Math.max(0.1, h)));
    }
    // IK target for the chain end
    const tgt = _p.copy(foot);
    if (L.C || L.H) {
      tgt.add(_c.copy(L.off).applyQuaternion(_hq));
      // break-over: when the fetlock is out of reach, the hoof tips about its toe so the
      // fetlock rises toward the hip (sphere–sphere intersection nearest the rest offset)
      const pA = L.A.getWorldPosition(_a);
      const reachMax = L.reach * 0.995, r = L.off.length();
      if (tgt.distanceTo(pA) > reachMax) {
        const e = _b.subVectors(pA, foot); const D = e.length(); e.divideScalar(D);
        if (D >= reachMax + r) tgt.copy(foot).addScaledVector(e, r);
        else {
          const xx = (D * D + r * r - reachMax * reachMax) / (2 * D);
          const hh = Math.sqrt(Math.max(0, r * r - xx * xx));
          const perp = _c.subVectors(tgt, foot); perp.addScaledVector(e, -perp.dot(e));
          if (perp.lengthSq() > 1e-8) perp.normalize();
          tgt.copy(foot).addScaledVector(e, xx).addScaledVector(perp, hh);
        }
      }
    }
    this.solve(L, tgt);

    // hoof: flat on the ground in stance (rolling onto the toe at break-over), curled in swing
    const hb = L.C || L.H;
    if (hb && L.T) {
      if (L.H) L.H.position.copy(L.H.parent.worldToLocal(this.end(L, _a)));
      hb.parent.getWorldQuaternion(_q2);
      hb.quaternion.copy(_q2.invert().multiply(_q.copy(_hq).multiply(L.rest)));
      if (L.state === 'stance') {
        const pc = hb.getWorldPosition(_a), pt = L.T.getWorldPosition(_b);
        aim(hb, _d.subVectors(pt, pc), _c.subVectors(foot, pc));
      } else {
        const curl = Math.sin(Math.PI * Math.pow(s, 0.8)) * L.flex * (0.5 + 0.5 * Math.min(1, this.amt + 0.2));
        rotateAbout(hb, this.lat, curl);
      }
    }
  }

  // A cow's foreleg is a post: while it carries her it stays all but straight, and it is the shoulder blade that slides and
  // turns to let the body pass over it. Turn the blade so the shoulder joint sits a leg's length from the fetlock.
  post(L, foot, s) {
    const P = L.P.getWorldPosition(new V()), A = L.A.getWorldPosition(new V()), C = _c.copy(L.off).applyQuaternion(_hq).add(foot), r = P.distanceTo(A), R = L.reach * (this.rig.post - 0.05 * Math.sin(Math.PI * s));
    const pa = new V().subVectors(A, P), pc = new V().subVectors(C, P), D = pc.length() || 1e-6, now = Math.atan2(pa.dot(this.fw), -pa.dot(this.up)), line = Math.atan2(pc.dot(this.fw), -pc.dot(this.up));
    // the triangle blade–shoulder–fetlock in her own side plane; the shoulder lies ahead of the line
    const c = clamp((r * r + D * D - R * R) / (2 * r * D), -1, 1), want = line + Math.acos(c), d = clamp(want - now, -0.55, 0.5);
    L.blade = L.blade === undefined ? d : lerp(L.blade, d, s > 0 ? 0.35 : 0.6); rotateAbout(L.P, this.lat, -L.blade);
  }

  end(L, out) {
    return L.C ? L.C.getWorldPosition(out) : L.B.localToWorld(out.copy(L.cOff));
  }

  // analytic two-bone IK: hip A, joint B, chain end → target, bending toward the pole
  solve(L, T) {
    const A = L.A, B = L.B;
    const pA = A.getWorldPosition(new V()), pB = B.getWorldPosition(new V()), pC = this.end(L, new V());
    const a = pA.distanceTo(pB), b = pB.distanceTo(pC);
    const dv = _d.subVectors(T, pA);
    const len = dv.length() || 1e-6;
    const dir = dv.divideScalar(len);
    const d = clamp(len, Math.abs(a - b) + 1e-3, (a + b) * 0.9995);
    L.short = len - d;
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const pole = _u.copy(this.fw).multiplyScalar(L.front ? 1 : -1);
    pole.addScaledVector(dir, -pole.dot(dir));
    if (pole.lengthSq() < 1e-8) pole.copy(this.up); else pole.normalize();
    const bd = new V().copy(pA).addScaledVector(dir, a * cosA).addScaledVector(pole, a * sinA);
    aim(A, new V().subVectors(pB, pA), new V().subVectors(bd, pA));
    B.getWorldPosition(pB); this.end(L, pC);
    const td = new V().copy(pA).addScaledVector(dir, d);
    aim(B, new V().subVectors(pC, pB), new V().subVectors(td, pB));
  }
}
