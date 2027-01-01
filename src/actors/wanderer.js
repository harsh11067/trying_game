// The wanderer: an original character built from shaped primitives on a joint hierarchy,
// animated procedurally (walk, run, idle, sit, fish, shake, pick, wave, lie).
import * as THREE from 'three';
import { damp } from '../core/noise.js';
const sstep = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

const mat = (c, r = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });

function lathe(points, seg = 16) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}
function capsule(r, len, mat, seg = 10) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

// how far the legs stand apart (radians out from straight down, each side) and how much the toes turn out
export const STANCE = { idle: 0.13, walk: 0.1, run: 0.075, toeIdle: 0.24, toeWalk: 0.15 };

export class Wanderer {
  constructor() {
    const M = {
      skin: mat('#c8957a', 0.7),
      coat: mat('#5a4330', 0.82, { side: THREE.DoubleSide }),
      coatIn: mat('#5a4a3a', 0.9, { side: THREE.DoubleSide }),
      shirt: mat('#d9ccb0', 0.85),
      trousers: mat('#3b3e46', 0.9),
      boots: mat('#2a1f18', 0.6),
      hat: mat('#5d4330', 0.85),
      band: mat('#2b211b', 0.7),
      hair: mat('#3b2b20', 0.9),
      scarf: mat('#9a3a2c', 0.85),
      satchel: mat('#6a4a2f', 0.75),
      metal: mat('#9a8a6a', 0.4, { metalness: 0.6 }),
    };
    this.M = M;
    const root = new THREE.Group();
    this.root = root;
    const body = joint(root, 0, 0, 0); this.body = body;            // whole-body offset (lying, bob)
    const hips = joint(body, 0, 0.98, 0); this.hips = hips;
    // pelvis / belt
    const pelvis = new THREE.Mesh(lathe([[0, -0.08], [0.17, -0.07], [0.19, 0.02], [0.17, 0.1], [0, 0.1]], 14), M.trousers);
    pelvis.castShadow = true; hips.add(pelvis);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.025, 6, 18), M.band); belt.rotation.x = Math.PI / 2; belt.position.y = 0.07; hips.add(belt);

    // ---- torso
    const spine = joint(hips, 0, 0.1, 0); this.spine = spine;
    const chest = joint(spine, 0, 0.22, 0); this.chest = chest;
    const torsoG = lathe([[0, -0.24], [0.17, -0.22], [0.19, -0.05], [0.215, 0.12], [0.2, 0.25], [0.13, 0.33], [0.06, 0.36], [0, 0.36]], 16);
    torsoG.scale(1, 1, 0.72);
    const shirt = new THREE.Mesh(torsoG, M.shirt); shirt.castShadow = true; chest.add(shirt);
    // open coat over the torso (slightly larger shell, open at the front)
    const coatG = lathe([[0.18, -0.26], [0.205, -0.05], [0.235, 0.12], [0.225, 0.25], [0.15, 0.34], [0.08, 0.37]], 18);
    coatG.scale(1, 1, 0.76);
    // carve the front opening by removing front-facing triangles
    const coatTorso = new THREE.Mesh(openFront(coatG, 0.55), M.coat); coatTorso.castShadow = true; chest.add(coatTorso);
    const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.02), M.coat); lapelL.position.set(-0.07, 0.17, 0.165); lapelL.rotation.set(-0.15, 0, 0.35); chest.add(lapelL);
    const lapelR = lapelL.clone(); lapelR.position.x = 0.07; lapelR.rotation.z = -0.35; chest.add(lapelR);
    // scarf
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 16), M.scarf); scarf.rotation.x = Math.PI / 2; scarf.position.y = 0.34; scarf.scale.set(1, 0.8, 1); chest.add(scarf);
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.03), M.scarf); scarfTail.position.set(0.05, 0.24, 0.13); scarfTail.rotation.set(-0.2, 0, -0.15); chest.add(scarfTail);
    this.scarfTail = scarfTail;
    // satchel strap + bag
    // satchel strap: diagonal from the left shoulder to the right hip, front and back
    for (const zf of [0.175, -0.165]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.62, 0.012), M.satchel);
      strap.position.set(0.02, 0.02, zf); strap.rotation.z = 0.62 * Math.sign(zf); chest.add(strap);
    }
    // the satchel hangs from a pivot at the strap so it can swing with the stride
    const bagG = joint(hips, 0.22, -0.18, 0.02); this.bagG = bagG;
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.09), M.satchel); bag.position.set(0, -0.14, 0); bag.rotation.z = 0.1; bag.castShadow = true; bagG.add(bag);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.095), M.band); flap.position.set(0, -0.07, 0.005); bagG.add(flap);
    // a rolled blanket strapped across the back: the silhouette of someone who sleeps outdoors
    const rollG = joint(chest, 0, 0.3, -0.2); this.rollG = rollG;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 14), mat('#8a6b4a', 0.95));
    roll.rotation.z = Math.PI / 2; roll.castShadow = true; rollG.add(roll);
    for (const sx of [-0.14, 0.14]) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 4, 14), M.band);
      tie.rotation.y = Math.PI / 2; tie.position.set(sx, 0, 0); rollG.add(tie);
    }
    const rollStrap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.015), M.band);
    rollStrap.position.set(0.12, 0.12, -0.165); rollStrap.rotation.z = 0.15; chest.add(rollStrap);

    // ---- head
    const neck = joint(chest, 0, 0.36, 0); this.neck = neck;
    const neckM = capsule(0.055, 0.06, M.skin, 8); neckM.position.y = 0.03; neck.add(neckM);
    const head = joint(neck, 0, 0.1, 0.01); this.head = head;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), M.skin); skull.scale.set(0.95, 1.12, 1.02); skull.position.y = 0.1; skull.castShadow = true; head.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), M.hair); jaw.scale.set(0.95, 0.75, 0.9); jaw.position.set(0, 0.03, 0.025); head.add(jaw); // beard
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 6), M.skin); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.105, 0.118); head.add(nose);
    const eyeM = mat('#1b1512', 0.3);
    this.eyes = [];
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), eyeM); eye.position.set(s * 0.04, 0.13, 0.105); head.add(eye); this.eyes.push(eye);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.012), M.hair); brow.position.set(s * 0.042, 0.155, 0.108); brow.rotation.z = -s * 0.12; head.add(brow);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), M.skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 0.11, 0.105, 0); head.add(ear);
    }
    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), M.hair); hairBack.position.set(0, 0.1, -0.015); hairBack.rotation.x = 0.5; head.add(hairBack);
    // wide-brim hat
    // the hat sits on its own pivot so it can lag and settle a little (secondary motion)
    const hatG = joint(head, 0, 0.2, 0); this.hatG = hatG;
    const brim = new THREE.Mesh(lathe([[0, 0], [0.3, -0.008], [0.33, 0.02], [0.34, 0.035], [0.3, 0.012], [0.12, 0.02], [0, 0.02]], 28), M.hat);
    brim.castShadow = true; hatG.add(brim);
    const crownG = lathe([[0.125, 0], [0.13, 0.08], [0.115, 0.14], [0.06, 0.16], [0, 0.145]], 20);
    const crown = new THREE.Mesh(crownG, M.hat); crown.position.y = 0.005; crown.scale.z = 0.9; crown.castShadow = true; hatG.add(crown);
    const pinch = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.18), M.band); pinch.position.set(0, 0.155, 0); hatG.add(pinch);
    const hband = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.03, 20, 1, true), M.band); hband.position.y = 0.025; hatG.add(hband);
    this.hat = brim;

    // ---- arms
    this.arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(chest, s * 0.215, 0.27, 0);
      const up = capsule(0.055, 0.2, M.coat); up.position.y = -0.14; sh.add(up);
      const elbow = joint(sh, 0, -0.29, 0);
      const fo = capsule(0.047, 0.18, M.coat); fo.position.y = -0.12; elbow.add(fo);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.055, 0.05, 10), M.coatIn); cuff.position.y = -0.22; elbow.add(cuff);
      const hand = joint(elbow, 0, -0.27, 0);
      const handM = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), M.skin); handM.scale.set(0.8, 1.15, 0.55); handM.position.y = -0.03; handM.castShadow = true; hand.add(handM);
      const thumb = capsule(0.014, 0.03, M.skin, 6); thumb.position.set(-s * 0.03, -0.01, 0.02); thumb.rotation.z = s * 0.6; hand.add(thumb);
      this.arms.push({ sh, elbow, hand, s });
    }
    // ---- legs + coat skirt panels
    this.legs = [];
    for (const s of [-1, 1]) {
      const hip = joint(hips, s * 0.1, -0.02, 0);
      const th = capsule(0.075, 0.3, M.trousers); th.position.y = -0.21; hip.add(th);
      const knee = joint(hip, 0, -0.43, 0);
      const sn = capsule(0.062, 0.3, M.trousers); sn.position.y = -0.2; knee.add(sn);
      const boot = capsule(0.068, 0.12, M.boots); boot.position.y = -0.34; knee.add(boot);
      const ankle = joint(knee, 0, -0.43, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.24), M.boots); foot.position.set(0, -0.02, 0.05); foot.castShadow = true;
      foot.geometry.translate(0, 0, 0); ankle.add(foot);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.025, 0.25), mat('#1a130e')); sole.position.set(0, -0.065, 0.05); ankle.add(sole);
      const pj = new THREE.Object3D(); // legacy handle (skirt is now one deforming mesh)
      this.legs.push({ hip, knee, ankle, s, skirt: pj });
    }
    // the duster's skirt: one shell from the waist to below the knee, open at the front,
    // bent per-vertex each frame so it follows whichever thigh is nearer
    {
      const seg = 22, rows = 7, gap = 0.42;
      const pos = [], idx = [], base = [];
      for (let j = 0; j <= rows; j++) {
        const t = j / rows, y = 0.06 - t * 0.66, r = 0.2 + t * 0.085;
        for (let i = 0; i <= seg; i++) {
          const th = gap + (i / seg) * (Math.PI * 2 - gap * 2);   // 0 = front, skip the opening
          const x = Math.sin(th) * r, z = Math.cos(th) * r * 0.82;
          pos.push(x, y, z); base.push(x, y, z, th, t);
        }
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i, b = a + seg + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx); g.computeVertexNormals();
      this.skirt = new THREE.Mesh(g, M.coat); this.skirt.castShadow = true; this.skirt.frustumCulled = false;
      this.skirtBase = base;
      hips.add(this.skirt);
    }
    // fishing rod (hidden until needed): five tapering segments so it can bow under a fish's pull
    const rod = new THREE.Group();
    const rodMat = mat('#4b3424', 0.6);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), M.metal); reel.rotation.z = Math.PI / 2; reel.position.set(0.04, 0.15, 0); rod.add(reel);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.32, 8), mat('#2b1d14', 0.8)); grip.position.y = 0.06; rod.add(grip);
    this.rodSegs = [];
    let parent = rod, segLen = 0.52;
    for (let i = 0; i < 5; i++) {
      const seg = joint(parent, 0, i === 0 ? -0.08 : segLen, 0);
      const r0 = 0.018 - i * 0.0022, r1 = r0 - 0.0022;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.004, r1), r0, segLen, 6), rodMat); m.position.y = segLen / 2; seg.add(m);
      this.rodSegs.push(seg); parent = seg;
    }
    this.rodTip = new THREE.Object3D(); this.rodTip.position.y = segLen; parent.add(this.rodTip);
    rod.visible = false;
    this.arms[1].hand.add(rod);
    rod.position.set(0, -0.04, 0.02);
    this.rod = rod;
    this.rodBend = 0;

    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });

    // animation state
    this.phase = 0;
    this.speed = 0;             // m/s (smoothed)
    this.mode = 'idle';         // idle | move | sit | fish | shake | pick | lie | wave | dangle
    this.modeT = 0;
    this.fishState = 'none';
    this.cur = new Map();       // current joint rotations (smoothed)
    this.blink = 0; this.nextBlink = 2;
    this.lookYaw = 0; this.lookPitch = 0;
    this.fishSeat = null;        // null (standing) | 'edge' (dock, legs over the water) | 'ground'
    this.lastYaw = 0; this.turn = 0; this.lastSpd = 0; this.accel = 0;
    this.weight = 0; this.weightT = 3;        // idle weight shift (-1 left … 1 right)
    this.fidget = null; this.fidgetT = 6;     // idle fidget: hat | sky | stretch | warm | back | beard
    this.season = { cold: 0 };
    // secondary motion springs (angle, velocity)
    this.spr = { hat: [0, 0], hatZ: [0, 0], roll: [0, 0], bag: [0, 0], bagZ: [0, 0] };
    this.prevBodyY = 0; this.vy = 0;
  }

  // critically-damped-ish spring toward a target driven by an impulse
  spring(name, target, k, c, dt) {
    const sp = this.spr[name];
    sp[1] += (-(sp[0] - target) * k - sp[1] * c) * dt;
    sp[0] += sp[1] * dt;
    return sp[0];
  }

  setMode(m) { if (m !== this.mode) { this.mode = m; this.modeT = 0; } }

  // fraction of the gait cycle a foot is on the ground: ~0.6 walking, ~0.38 running
  stanceFrac(run) { return 0.6 - run * 0.28; }
  // step length (m) grows with speed; one step = half a gait cycle
  // (the full-run stride matches the Mixamo run clip, which is driven by this phase)
  stepLen(spd, run) { const w = Math.min(0.8, Math.max(0.42, 0.35 + 0.25 * spd)); return w + (1.37 - w) * run; }

  // target pose helper: smoothly approach angles
  rot(obj, x, y, z, dt, k = 10) {
    obj.rotation.x = damp(obj.rotation.x, x, k, dt);
    obj.rotation.y = damp(obj.rotation.y, y, k, dt);
    obj.rotation.z = damp(obj.rotation.z, z, k, dt);
  }

  // knees bend for a moment before a jump, and again to soak up the landing
  crouch(t) { this.crouchUp = true; this.crouchGoal = t > 0.1 ? 0.62 : 0.3; this.crouchT = t; }
  land(v, fwd = 0) { this.crouchUp = false; this.crouchGoal = Math.min(0.85, 0.12 + v * 0.085) * (fwd > 2.5 ? 0.6 : 1); this.crouchT = 0.07 + Math.min(0.07, v * 0.008); this.fidget = null; }
  airLeg(l) {
    const A = this.airPose, k = A.k, tk = A.tuck, key = (t, v) => { let i = 0; while (i < t.length - 2 && k > t[i + 1]) i++; return v[i] + (v[i + 1] - v[i]) * sstep((k - t[i]) / (t[i + 1] - t[i])); };
    if (!A.moving) return [key([0, 0.45, 1], [0.05, -0.75 - tk * 0.75, -0.3]), key([0, 0.45, 1], [0.1, 1.25 + tk * 0.8, 0.42]), key([0, 0.4, 1], [0.55, 0.35, -0.12])];
    if (l.s === A.lead) return [key([0, 0.35, 0.72, 1], [-0.75, -1.22 - tk * 0.4, -0.85, -0.42]), key([0, 0.35, 0.72, 1], [1.1, 1.0 + tk * 0.55, 0.34, 0.2]), key([0, 0.5, 1], [0.2, 0.15, -0.2])];
    return [key([0, 0.3, 0.68, 1], [0.52, 0.42, -0.42 - tk * 0.55, 0.05]), key([0, 0.3, 0.68, 1], [0.12, 0.95 + tk * 0.7, 1.5 + tk * 0.45, 0.75]), key([0, 0.5, 1], [0.55, 0.45, 0.1])];
  }

  // seated at the oars, facing the bow and pushing: rowL/rowR { ph, k } the two strokes (boat.js), ph 0..π in the water
  // with the hands going forward and high, π..2π coming back low
  rowing(dt, time, breathe) {
    const R = this.row || (this.row = [{ ph: 0, k: 0 }, { ph: 0, k: 0 }]);
    let lean = 0;
    for (const l of this.legs) { this.rot(l.hip, -1.32, 0, l.s * 0.13, dt, 7); this.rot(l.knee, 0.95, 0, 0, dt, 7); this.rot(l.ankle, 0.05, 0, 0, dt, 7); l.skirt.rotation.x = -0.85; }
    this.rot(this.hips, 0, 0, 0, dt, 6);
    for (const a of this.arms) {
      const o = R[a.s > 0 ? 0 : 1], fw = -Math.cos(o.ph) * o.k, up = Math.sin(o.ph) * o.k;       // −1 hands at the ribs … +1 reached out
      this.rot(a.sh, -0.72 - 0.38 * fw - 0.1 * up, 0, a.s * (0.3 - 0.08 * fw), dt, 14);
      this.rot(a.elbow, -1.15 + 0.72 * fw - 0.06 * up, 0, 0, dt, 14);
      this.rot(a.hand, 0.15, 0, 0, dt, 10);
      lean += fw * 0.5;
    }
    this.rot(this.spine, 0.1 + 0.16 * lean, 0, 0, dt, 9);
    this.rot(this.chest, 0.02 + breathe * 0.03 + 0.08 * lean, 0, 0, dt, 9);
    this.chest.scale.set(1 + breathe * 0.012, 1, 1 + breathe * 0.02);
    this.rot(this.neck, -0.06 * lean, 0, 0, dt, 5); this.rot(this.head, 0.02 - 0.12 * lean, Math.sin(time * 0.21) * 0.25, 0, dt, 2.5);
    return -0.5;
  }

  update(dt, time, ctx = {}) {
    this.modeT += dt;
    // jump: how far through the flight he is, and the springs around it
    const air = this.air;
    if (air) { const P = this.airPose ||= {}; P.k = air.fall ? Math.min(0.8, 0.45 + air.t) : Math.min(1, air.t / air.T); P.moving = air.moving; P.lead = air.lead; P.tuck = air.tuck || 0; }
    this.airW = damp(this.airW || 0, air ? 1 : 0, air ? 17 : 13, dt); if (this.airW < 0.002) this.airW = 0;
    this.crouchT = Math.max(0, (this.crouchT || 0) - dt);
    this.crouchA = damp(this.crouchA || 0, this.crouchT > 0 ? this.crouchGoal : 0, this.crouchT > 0 ? 22 : air ? 20 : 7.5, dt); if (this.crouchA < 0.002) this.crouchA = 0;
    const spd = this.speed;
    const run = Math.min(1, Math.max(0, (spd - 2.2) / 2.5));
    const moving = spd > 0.15 && this.mode === 'move';
    // setting off, the first step swings from where he stands: legs together, one foot already leaving the ground
    if (moving && !this.wasMoving && (this.moveBlend ?? 0) < 0.35) this.phase = (Math.floor(this.phase / Math.PI) + 0.5) * Math.PI;
    this.wasMoving = moving;
    if (moving) this.phase += (spd / this.stepLen(spd, run)) * Math.PI * dt;
    const ph = this.phase;
    const amp = Math.min(1, spd / 1.6);
    const L = this.legs, A = this.arms;
    const breathe = Math.sin(time * (1.6 + run * 1.4)) * 0.5 + 0.5;
    let bodyY = 0, bodyX = 0, bodyRotX = 0, bodyRotZ = 0;
    // turning and acceleration, for leaning into curves and starts
    let dy = this.root.rotation.y - this.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.lastYaw = this.root.rotation.y;
    this.turn = damp(this.turn, dt > 0 ? THREE.MathUtils.clamp(dy / dt, -4, 4) : 0, 6, dt);
    this.accel = damp(this.accel, dt > 0 ? THREE.MathUtils.clamp((spd - this.lastSpd) / dt, -6, 6) : 0, 5, dt);
    this.lastSpd = spd;
    const [la, ra] = A[0].s < 0 ? [A[0], A[1]] : [A[1], A[0]];
    const [ll, rl] = L[0].s < 0 ? [L[0], L[1]] : [L[1], L[0]];
    let rodBendT = 0;

    if (this.mode === 'move' || this.mode === 'idle') {
      if (moving) this.fidget = null;
      // ---- legs: procedural locomotion with two-bone IK.
      // Each leg's u ∈ [0,1): stance [0, st) with the foot locked where it struck the ground
      // (heel strike → flat → heel rise about the toes), then swing along an arc to the next plant.
      // The hips are lowered just enough that the leading leg can reach its foot.
      const st = this.stanceFrac(run);
      const S = this.stepLen(spd, run);
      const travel = 2 * st * S;                    // how far the body passes over a planted foot
      const zs = 0.4 * travel;                       // strike point, ahead of the hip
      this.moveBlend = damp(this.moveBlend ?? 0, moving ? 1 : 0, 9, dt);
      const mb = this.moveBlend;
      const pStrike = -0.3 * (1 - run * 0.85), pOff = 0.6 + run * 0.1;
      const footAt = (zf, p) => p >= 0
        ? [zf + 0.175 - 0.175 * Math.cos(p) + 0.078 * Math.sin(p), 0.175 * Math.sin(p) + 0.078 * Math.cos(p)]   // rolling over the toes
        : [zf - 0.075 + 0.075 * Math.cos(-p) - 0.078 * Math.sin(-p), 0.075 * Math.sin(-p) + 0.078 * Math.cos(-p)]; // rocking on the heel
      const gait = [];
      let lead = null;
      for (const l of L) {
        const u = (((ph / (Math.PI * 2)) + (l.s > 0 ? 0 : 0.5)) % 1 + 1) % 1;
        let z, y, pitch;
        if (u < st) {
          const k = u / st;
          const zf = zs - travel * k;                // flat-foot ankle position: fixed in the world
          const hr = run > 0.5 ? 0.5 : 0.55;         // heel rises from here on
          pitch = k < 0.15 ? pStrike * (1 - sstep(k / 0.15)) : k > hr ? pOff * ((k - hr) / (1 - hr)) ** 1.6 : 0;
          [z, y] = footAt(zf, pitch);
          if (!lead || u < lead.u) lead = { l, u };
        } else {
          const k = (u - st) / (1 - st);
          const [z0, y0] = footAt(zs - travel, pOff);
          const [z1, y1] = footAt(zs, pStrike);
          // Hermite swing: leaves and lands moving backward at ground speed (relative to the hips),
          // so the foot neither skids at toe-off nor slaps forward at strike (late-swing retraction)
          const m = -travel * (1 - st) / st;
          const k2 = k * k, k3 = k2 * k;
          z = (2 * k3 - 3 * k2 + 1) * z0 + (k3 - 2 * k2 + k) * m + (-2 * k3 + 3 * k2) * z1 + (k3 - k2) * m;
          const lift = (0.125 + run * 0.34) * (0.6 + 0.4 * amp);
          const bump = k * Math.pow(1 - k, 1.6 - run * 0.4) / (run > 0.5 ? 0.21 : 0.177);
          y = y0 + (y1 - y0) * k + lift * bump;
          pitch = k < 0.3 ? pOff * (1 - sstep(k / 0.3)) : pStrike * sstep((k - 0.3) / 0.7);
        }
        gait.push({ l, u, z, y, pitch, stance: u < st });
      }
      // hip height: the leading planted leg must reach (≤ 0.855 m hip→ankle); running adds
      // compression mid-stance and a small hop in flight
      const HIP = 0.96, REACH = 0.855;
      let gy;
      if (lead) {
        const g = gait.find((q) => q.l === lead.l);
        const hmax = g.y + Math.sqrt(Math.max(0, REACH * REACH - g.z * g.z)) - HIP;
        const k = lead.u / st;
        gy = Math.min(0, hmax) - run * 0.06 * Math.sin(Math.PI * k);
        this.groundY = gy;
      } else {
        const g = gait.reduce((m, q) => (q.u >= st && q.u < 0.5 ? q : m), gait[0]);
        const f = Math.min(1, Math.max(0, (g.u - st) / Math.max(0.01, 0.5 - st)));
        gy = (this.groundY ?? -0.06) + 4 * 0.05 * run * f * (1 - f);
      }
      // standing pose: weight on one leg, the other knee relaxed, feet flat
      for (const g of gait) {
        const l = g.l;
        // two-bone IK in the leg's sagittal plane (thigh = shank = 0.43)
        const hy = HIP + gy;
        const dz = g.z, dyv = hy - g.y;
        const D = Math.min(0.859, Math.hypot(dz, dyv));
        const knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, (0.43 * 0.43 * 2 - D * D) / (2 * 0.43 * 0.43))));
        const alpha = Math.acos(Math.min(1, Math.max(-1, D / (2 * 0.43))));
        const phi = Math.atan2(dz, dyv);
        let hipA = -(phi + alpha), kneeA = knee;
        let ank = g.pitch - (hipA + kneeA);
        // blend with the standing pose
        const relaxed = (l.s > 0) === (this.weight < 0), w = Math.abs(this.weight);
        const iH = relaxed ? -0.06 * w : 0.015 * w, iK = relaxed ? 0.2 * w + 0.03 : 0.02, iA = -(iH + iK);
        hipA = iH + (hipA - iH) * mb; kneeA = iK + (kneeA - iK) * mb; ank = iA + (ank - iA) * mb;
        // an easy, open stance: each foot keeps to its own track, toes a little out; standing wider still. The swinging
        // leg rounds the planted one instead of brushing past it
        const sw = g.stance ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, (g.u - st) / (1 - st))));
        const abd = STANCE.idle * (1 - mb) * (relaxed ? 1.15 : 0.85) + (STANCE.walk + (STANCE.run - STANCE.walk) * run + 0.035 * sw * amp) * mb;
        const toe = STANCE.toeIdle * (1 - mb) * (relaxed ? 1.25 : 0.8) + STANCE.toeWalk * (1 - run * 0.6) * mb;
        // soft knees for a crouch: winding up for a jump, soaking up a landing
        const cr = this.crouchA; hipA -= cr; kneeA += cr * 2; ank -= cr;
        // in the air: a stride's leap (one knee drives up, the other trails and folds under) or both knees drawn up
        if (this.airW > 0.001) {
          const [aH, aK, aA] = this.airLeg(l); const k = this.airW;
          hipA += (aH - hipA) * k; kneeA += (aK - kneeA) * k; ank += (aA - ank) * k;
        }
        l.hip.rotation.set(hipA - run * 0.04 * mb, l.s * toe, l.s * abd);
        l.knee.rotation.set(kneeA, 0, 0);
        l.ankle.rotation.set(ank, 0, -l.s * abd * 0.9);
        l.skirt.rotation.x = hipA * 0.55;
      }
      bodyY = (gy * mb + (-0.008 * Math.abs(this.weight)) * (1 - mb)) * (1 - this.airW) - 0.86 * (1 - Math.cos(this.crouchA)) - 0.004;
      // ---- pelvis: twists with the legs, hikes on the supporting side
      const pelvisYaw = moving ? -Math.cos(ph) * (0.1 + run * 0.05) * amp : 0;
      this.rot(this.hips, 0, pelvisYaw, moving ? Math.sin(ph) * 0.055 * amp : this.weight * 0.05, dt, moving ? 20 : 4);
      bodyX = moving ? Math.sin(ph - 0.25) * 0.026 * amp * (1 - run * 0.4) : this.weight * 0.03 + Math.sin(time * 0.6) * 0.006;
      // lean into turns and accelerations
      bodyRotZ = moving ? THREE.MathUtils.clamp(-this.turn * 0.05 * amp * (1 + run), -0.14, 0.14) : 0;
      const lean = 0.04 * amp + run * 0.16 + THREE.MathUtils.clamp(this.accel * 0.03, -0.08, 0.12);
      // ---- arms: counter-swing to the legs with a little lag; elbows fold more swinging forward / running
      const fo = !moving && this.modeT > 2.5 && !this.composed ? this.updateFidget(dt) : null;
      for (const a of A) {
        const sa = Math.cos(ph - 0.15 + (a.s > 0 ? 0 : Math.PI)) * (0.3 + run * 0.45) * amp;
        // standing, the arms hang loose and clear of the coat (a little out from the sides, elbows soft,
        // drifting with the breath); walking draws them in toward the swing
        const loose = 1 - Math.min(1, amp * 1.4);
        const abd = 0.11 + 0.15 * loose + 0.07 * mb + run * 0.05 + Math.sin(time * 0.55 + a.s * 1.3) * 0.015 * loose;
        let shX = sa + 0.07 * loose, shZ = a.s * (abd + 0.02 * breathe), el = -0.18 - 0.16 * loose - run * 1.2 * amp - Math.max(0, -sa) * 0.4, hd = -0.1 * amp - 0.05 - 0.08 * loose;
        shX -= this.crouchA * 0.9 * (this.crouchUp ? -1 : 0.4); el -= this.crouchA * 0.7;      // arms go back winding up
        if (this.airW > 0.001) {
          const A = this.airPose, k = this.airW, swing = A.moving ? (a.s === A.lead ? 0.75 : -1.05) : -1.25 + 1.0 * A.k;
          shX += (swing * (1 - 0.45 * Math.max(0, A.k - 0.55) / 0.45) - shX) * k; shZ += (a.s * (0.42 + 0.25 * Math.sin(Math.PI * A.k)) - shZ) * k; el += ((A.moving ? -0.75 : -0.45) - el) * k;
        }
        const o = fo && fo[a === ra ? 'ra' : 'la'];
        if (o) { const k = fo.k; shX += (o[0] - shX) * k; shZ += (o[1] - shZ) * k; el += (o[2] - el) * k; hd += ((o[3] || 0) - hd) * k; }
        this.rot(a.sh, shX, 0, shZ, dt, moving ? 16 : 9);
        this.rot(a.elbow, el, 0, 0, dt, moving ? 16 : 9);
        this.rot(a.hand, hd, 0, 0, dt, 10);
      }
      // ---- torso: counter-rotates the pelvis, leans, breathes
      const bow = this.crouchA * 0.75 + this.airW * (0.10 + 0.22 * (this.airPose?.tuck || 0) * Math.sin(Math.PI * (this.airPose?.k || 0)));
      this.rot(this.spine, lean + bow + (this.bend || 0) * 0.75, -pelvisYaw * 0.5, -bodyRotZ * 0.4, dt, 14);
      this.rot(this.chest, -0.02 + breathe * 0.025 * (1 - amp * 0.5) + (fo?.chest || 0) * (fo?.k || 0), -pelvisYaw * 0.9, 0, dt, 8);
      this.chest.scale.set(1 + breathe * 0.012, 1, 1 + breathe * 0.02);
      // ---- idle life: weight shifts and glances
      if (!moving) {
        this.weightT -= dt;
        if (this.weightT <= 0) { this.weightT = 3.5 + Math.random() * 5; this.weight = (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5); }
        const lt = time * 0.35;
        this.lookYaw = damp(this.lookYaw, Math.sin(lt) * 0.5 * Math.sin(lt * 0.37), 2, dt);
      } else { this.lookYaw = damp(this.lookYaw, THREE.MathUtils.clamp(this.turn * 0.25, -0.4, 0.4), 4, dt); this.weight = damp(this.weight, 0, 4, dt); }
      // the head steadies itself against the body's sway and looks where we're turning
      const f = this.fidget, fk = f?.k || 0;
      const headP = -0.05 + (ctx.lookUp || 0) + (f?.name === 'sky' ? -0.34 * fk : 0) + (this.bend || 0) * 0.3 + (f?.name === 'hat' ? 0.12 * fk : 0) + (f?.name === 'beard' ? 0.12 * fk : 0) - lean * 0.5;
      const headY = this.lookYaw * 0.6 + pelvisYaw * 0.4 + (f?.name === 'back' ? 0.7 * fk * f.dir : 0);
      this.rot(this.neck, -lean * 0.3, this.lookYaw * 0.4 + (f?.name === 'back' ? 0.4 * fk * f.dir : 0), 0, dt, 6);
      this.rot(this.head, headP, headY, bodyRotZ * 0.5, dt, 6);
    } else if (this.mode === 'row') { bodyY = this.rowing(dt, time, breathe);
    } else if (this.mode === 'ride') {      // astride: the thighs down and out round the barrel, heels low, the back upright and giving with every stride
      const k = this.rideK || 0, g = this.rideG || 0, c = Math.sin(this.rideP || 0);
      for (const l of L) { this.rot(l.hip, -0.92 - 0.1 * g, 0, l.s * 0.56, dt, 7); this.rot(l.knee, 0.98 + 0.22 * g + 0.05 * c * k, 0, 0, dt, 9); this.rot(l.ankle, -0.28, 0, 0, dt, 7); l.skirt.rotation.x = -0.55; }
      this.rot(this.hips, 0.06 * c * k, 0, 0, dt, 14); for (const a of A) { this.rot(a.sh, -0.45, 0, a.s * 0.16, dt, 7); this.rot(a.elbow, -0.95, 0, 0, dt, 7); this.rot(a.hand, 0.1, 0, 0, dt, 7); }
      this.rot(this.spine, 0.03 + 0.14 * g - 0.05 * c * k, 0, 0, dt, 12); this.rot(this.chest, -0.03 + 0.07 * g + 0.04 * c * k + breathe * 0.02, 0, 0, dt, 12); this.rot(this.neck, 0.02 - 0.09 * g, (this.rideY || 0) * 0.4, 0, dt, 5); this.rot(this.head, -0.06 * g - 0.03 * c * k, (this.rideY || 0) * 0.5, 0, dt, 5); bodyY = -0.5;
    } else if (this.mode === 'sit' || this.mode === 'dangle') {
      const dangle = this.mode === 'dangle';
      for (const l of L) {
        const legSwing = dangle ? Math.sin(time * 1.3 + (l.s > 0 ? 0 : 1.6)) * 0.22 : 0;
        this.rot(l.hip, -1.5 - (dangle ? (this.kick || 0) * 0.12 : 0), 0, l.s * 0.08, dt, 6);
        this.rot(l.knee, dangle ? 1.25 + legSwing - (this.kick || 0) * 0.62 : 1.45, 0, 0, dt, 6);
        this.rot(l.ankle, -0.1 + (dangle ? legSwing * 0.4 : 0), 0, 0, dt, 6);
        l.skirt.rotation.x = -0.9;
      }
      this.rot(this.hips, 0, 0, 0, dt, 6);
      for (const a of A) {
        // hands resting on the seat beside the thighs
        this.rot(a.sh, -0.25, 0, a.s * 0.22, dt, 6);
        this.rot(a.elbow, -0.55, 0, 0, dt, 6);
        this.rot(a.hand, 0.3, 0, 0, dt, 6);
      }
      const bend = this.bend || 0;      // (forward over his feet, going down and getting up)
      this.rot(this.spine, -0.05 + bend * 0.65 + Math.sin(time * 0.3) * 0.02, 0, 0, dt, bend ? 9 : 5);
      this.rot(this.chest, -0.05 + bend * 0.35 + breathe * 0.03, 0, 0, dt, bend ? 9 : 5);
      this.chest.scale.set(1 + breathe * 0.012, 1, 1 + breathe * 0.02);
      // gaze follows something interesting (birds, sunset)
      const gy = ctx.gazeYaw ?? Math.sin(time * 0.2) * 0.4;
      const gp = ctx.gazePitch ?? 0.05;
      this.rot(this.neck, 0, gy * 0.4, 0, dt, 2.5);
      this.rot(this.head, -gp, gy * 0.6, Math.sin(time * 0.23) * 0.04, dt, 2.5);
      bodyY = -0.5;
    } else if (this.mode === 'fish') {
      const st = this.fishState, t = this.modeT, seat = this.fishSeat;
      // ---- lower body: dangle over the dock edge, sit on the bank, or stand
      if (seat === 'edge') {
        for (const l of L) {
          const swing = Math.sin(time * 1.1 + (l.s > 0 ? 0 : 1.9)) * (st === 'reel' || st === 'bite' ? 0.06 : 0.2);
          this.rot(l.hip, -1.45, 0, l.s * 0.1, dt, 5);
          this.rot(l.knee, 1.35 + swing, 0, 0, dt, 5);
          this.rot(l.ankle, -0.2 + swing * 0.5, 0, 0, dt, 5);
          l.skirt.rotation.x = -0.9;
        }
        bodyY = -0.92;
      } else if (seat === 'ground') {
        // left leg stretched out, right knee up
        this.rot(ll.hip, -1.6, 0, -0.1, dt, 5); this.rot(ll.knee, 0.22, 0, 0, dt, 5); this.rot(ll.ankle, -0.2, 0, 0, dt, 5);
        this.rot(rl.hip, -2.0, 0, 0.22, dt, 5); this.rot(rl.knee, 1.2, 0, 0, dt, 5); this.rot(rl.ankle, 0.7, 0, 0, dt, 5);
        for (const l of L) l.skirt.rotation.x = -0.9;
        bodyY = -0.86;
      } else {
        for (const l of L) { this.rot(l.hip, l.s * 0.05 - 0.05, 0, l.s * 0.08, dt, 8); this.rot(l.knee, 0.12, 0, 0, dt, 8); this.rot(l.ankle, 0, 0, 0, dt, 8); l.skirt.rotation.x = 0; }
      }
      this.rot(this.hips, 0, 0, 0, dt, 6);
      // ---- upper body and the rod, by fishing state
      let lean = seat ? 0.12 : 0.06, twist = 0, rodPitch = 0.62, rodYaw = 0.05, headP = 0.32, headY = 0;
      let rShP = -0.75, rEl = -1.05, lShP = -0.62, lShZ = 0.32, lEl = -1.25, lHand = 0;
      if (st === 'cast') {
        // wind back over the shoulder, then whip forward
        const k = Math.min(1, t / 1.1);
        const back = k < 0.45 ? Math.sin(k / 0.45 * Math.PI * 0.5) : Math.max(0, 1 - (k - 0.45) / 0.25);
        const fwd = k > 0.45 ? Math.sin(Math.min(1, (k - 0.45) / 0.35) * Math.PI) : 0;
        rodPitch = 0.62 + back * 1.15 - fwd * 0.45;
        rShP = -0.75 - back * 1.3 + fwd * 0.25; rEl = -1.05 - back * 0.5;
        twist = back * 0.35 - fwd * 0.15; lean = (seat ? 0.12 : 0.06) - back * 0.18 + fwd * 0.22;
        headP = 0.1 + fwd * 0.2;
        rodBendT = -back * 0.25 + fwd * 0.35;
      } else if (st === 'bite') {
        lean += 0.12; headP = 0.42; rodPitch = 0.45 + Math.sin(time * 18) * 0.05; rodBendT = 0.35 + Math.sin(time * 22) * 0.15;
      } else if (st === 'reel') {
        const tension = this.reelTension ?? 0.4;
        lean -= 0.12 * tension; rodPitch = 0.95 + tension * 0.35; rShP = -1.05 - tension * 0.3; headP = 0.25;
        // left hand turns the reel crank in little circles
        const c = time * 11;
        lShP = -0.85 + Math.sin(c) * 0.16; lShZ = 0.45 + Math.cos(c) * 0.12; lEl = -1.35 + Math.cos(c) * 0.15;
        twist = Math.sin(time * 3) * 0.05 * tension;
        rodBendT = 0.35 + tension * 0.9 + Math.sin(time * 9) * 0.06;
      } else if (st === 'catch') {
        // lift the fish up to look at it
        const k = Math.min(1, t / 0.6);
        lShP = -0.62 - k * 1.1; lShZ = 0.32 - k * 0.1; lEl = -1.25 - k * 0.35; lHand = -0.4 * k;
        headY = -0.35 * k; headP = -0.05; lean = 0.02;
      } else {
        // waiting: settle, breathe, now and then glance up from the float
        const glance = Math.max(0, Math.sin(time * 0.21) - 0.6) * 2.2;
        headP = 0.3 - glance * 0.45; headY = Math.sin(time * 0.33) * 0.25 * glance;
        rodPitch = 0.6 + Math.sin(time * 0.9) * 0.02;
        twist = Math.sin(time * 0.27) * 0.04;
        rodBendT = 0.08;
      }
      this.rot(ra.sh, rShP, 0, 0.12, dt, 10);
      this.rot(ra.elbow, rEl, 0, 0, dt, 10);
      this.rot(ra.hand, 0, 0, 0, dt, 10);
      this.rot(la.sh, lShP, 0, lShZ, dt, 10);
      this.rot(la.elbow, lEl, 0, 0, dt, 10);
      this.rot(la.hand, lHand, 0, 0, dt, 10);
      this.rot(this.spine, lean, twist, 0, dt, 6);
      this.rot(this.chest, breathe * 0.025, twist * 0.6, 0, dt, 6);
      this.chest.scale.set(1 + breathe * 0.012, 1, 1 + breathe * 0.02);
      this.rot(this.neck, headP * 0.35, headY * 0.4, 0, dt, 4);
      this.rot(this.head, headP * 0.65, headY * 0.6, 0, dt, 4);
      this.aimRod(rodPitch, rodYaw);
    } else if (this.mode === 'shake') {
      const push = Math.sin(this.modeT * 9) * 0.5 + 0.5;
      for (const l of L) { this.rot(l.hip, l.s > 0 ? -0.35 : 0.25, 0, 0, dt, 8); this.rot(l.knee, l.s > 0 ? 0.5 : 0.15, 0, 0, dt, 8); this.rot(l.ankle, 0.1, 0, 0, dt, 8); l.skirt.rotation.x = l.hip.rotation.x * 0.5; }
      for (const a of A) { this.rot(a.sh, -1.35 - push * 0.15, 0, a.s * 0.1, dt, 14); this.rot(a.elbow, -0.4 + push * 0.3, 0, 0, dt, 14); this.rot(a.hand, -0.4, 0, 0, dt, 10); }
      this.rot(this.hips, 0, 0, 0, dt, 8);
      this.rot(this.spine, 0.25 + push * 0.08, 0, 0, dt, 10);
      this.rot(this.chest, 0.05, 0, 0, dt, 8);
      this.rot(this.head, -0.35, 0, 0, dt, 6);
      bodyY = -0.03 * push;
    } else if (this.mode === 'pick') {
      const t = Math.min(1, this.modeT / 0.5), back = this.modeT > 0.9 ? Math.min(1, (this.modeT - 0.9) / 0.4) : 0;
      const k = t * (1 - back);
      for (const l of L) { this.rot(l.hip, -0.9 * k, 0, l.s * 0.1, dt, 12); this.rot(l.knee, 1.5 * k, 0, 0, dt, 12); this.rot(l.ankle, -0.5 * k, 0, 0, dt, 12); l.skirt.rotation.x = -0.4 * k; }
      for (const a of A) { this.rot(a.sh, a.s > 0 ? -1.0 * k : -0.2 * k, 0, a.s * 0.1, dt, 12); this.rot(a.elbow, -0.2, 0, 0, dt, 12); }
      this.rot(this.hips, 0, 0, 0, dt, 8);
      this.rot(this.spine, 0.55 * k, 0, 0, dt, 12);
      this.rot(this.head, 0.3 * k, 0, 0, dt, 8);
      bodyY = -0.32 * k;
    } else if (this.mode === 'lie') {
      // on his back in the grass: one knee drawn up, one hand behind his head, the other
      // resting on his chest; slow breathing, the raised knee rocking now and then, and his
      // gaze wandering across the clouds
      const settle = sstep(this.modeT / 1.6);
      const rock = Math.sin(time * 0.35) * 0.06 + Math.sin(time * 0.13) * 0.04;
      for (const l of L) {
        const up = l.s > 0;
        this.rot(l.hip, up ? -1.05 * settle : -0.04, 0, up ? 0.1 + rock : l.s * 0.1, dt, 3);
        this.rot(l.knee, up ? 1.95 * settle : 0.14, 0, 0, dt, 3);
        this.rot(l.ankle, up ? 0.55 * settle : 0.4 + Math.sin(time * 0.5 + 1) * 0.06, 0, 0, dt, 3);
        l.skirt.rotation.x = up ? -0.55 * settle : 0.05;
      }
      for (const a of A) {
        const behind = a.s > 0;
        this.rot(a.sh, behind ? -2.75 : -0.55, 0, behind ? a.s * 0.95 : a.s * 0.05, dt, 3);
        this.rot(a.elbow, behind ? -2.3 : -1.65 - breathe * 0.04, 0, 0, dt, 3);
        this.rot(a.hand, behind ? 0.2 : 0.35, 0, 0, dt, 3);
      }
      this.rot(this.hips, 0, 0, 0, dt, 6);
      this.rot(this.spine, 0.02, 0, 0, dt, 4);
      this.rot(this.chest, breathe * 0.05, 0, 0, dt, 4);
      this.chest.scale.set(1 + breathe * 0.015, 1, 1 + breathe * 0.03);
      const gy = Math.sin(time * 0.11) * 0.35 + Math.sin(time * 0.043) * 0.2;
      this.rot(this.neck, -0.12, gy * 0.4, 0, dt, 1.5);
      this.rot(this.head, -0.18 + Math.sin(time * 0.07) * 0.06, gy * 0.6, 0, dt, 1.5);
      bodyRotX = -Math.PI / 2 * settle; bodyY = 0.16 * settle;
    } else if (this.mode === 'wave') {
      for (const l of L) { this.rot(l.hip, 0, 0, l.s * 0.04, dt, 8); this.rot(l.knee, 0.05, 0, 0, dt, 8); this.rot(l.ankle, 0, 0, 0, dt, 8); l.skirt.rotation.x = 0; }
      const w = Math.sin(this.modeT * 10) * 0.35;
      this.rot(this.hips, 0, 0, 0, dt, 6);
      this.rot(ra.sh, -2.7, 0, 0.3 + w, dt, 14);
      this.rot(ra.elbow, -0.5, 0, 0, dt, 14);
      this.rot(la.sh, 0.05, 0, -0.08, dt, 8);
      this.rot(la.elbow, -0.2, 0, 0, dt, 8);
      this.rot(this.head, -0.15, 0, 0, dt, 6);
    }

    this.bendSkirt(time);
    // ---- whole body
    const seated = this.mode === 'sit' || this.mode === 'row' || this.mode === 'dangle' || (this.mode === 'fish' && this.fishSeat);
    this.body.position.y = (this.mode === 'move' || this.mode === 'idle') && this.modeT > 0.4 ? bodyY : damp(this.body.position.y, bodyY, seated ? 4 : 8, dt);
    this.body.position.x = damp(this.body.position.x, bodyX, 4, dt);
    this.body.rotation.x = damp(this.body.rotation.x, bodyRotX, 3, dt);
    this.body.rotation.z = damp(this.body.rotation.z, bodyRotZ, 8, dt);
    // ---- secondary motion: hat, bedroll and satchel answer the body's bounce and turns
    this.vy = damp(this.vy, dt > 0 ? (this.body.position.y - this.prevBodyY) / dt : 0, 20, dt);
    this.prevBodyY = this.body.position.y;
    const kick = THREE.MathUtils.clamp(this.vy, -1.5, 1.5);
    this.hatG.rotation.x = this.spring('hat', -kick * 0.04 + this.accel * 0.006, 160, 9, dt);
    this.hatG.rotation.z = this.spring('hatZ', -this.turn * 0.01, 140, 9, dt);
    this.rollG.position.y = 0.3 + this.spring('roll', -kick * 0.012, 260, 11, dt);
    this.bagG.rotation.x = this.spring('bag', (moving ? -Math.sin(ph * 2) * 0.12 * amp : 0) - this.accel * 0.03 - (seated ? 0.6 : 0), 70, 5, dt);
    this.bagG.rotation.z = this.spring('bagZ', this.turn * 0.06 + (moving ? Math.sin(ph) * 0.05 : 0), 70, 5, dt);
    // scarf tail streams back with speed and flutters
    this.scarfTail.rotation.x = -0.2 - Math.min(0.8, spd * 0.12) + Math.sin(time * 6) * 0.05 * (1 + spd * 0.3);
    this.scarfTail.rotation.z = -0.15 + this.turn * 0.05;
    // ---- blinking
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) { this.blink = 0.13; this.nextBlink = 1.8 + Math.random() * 4.5; if (Math.random() < 0.15) this.nextBlink = 0.25; }
    this.blink = Math.max(0, this.blink - dt);
    const lid = this.blink > 0 ? 0.15 : 1;
    for (const e of this.eyes) e.scale.y = lid;
    // ---- rod
    this.rod.visible = this.mode === 'fish';
    this.rodBend = damp(this.rodBend, rodBendT, 10, dt);
    this.rodSegs.forEach((sgm, i) => { sgm.rotation.x = this.rodBend * (0.05 + i * 0.07); });
  }

  // occasional small gestures while standing still. Returns target arm poses [shX, shZ, elbow, hand]
  // and a blend weight k; the caller mixes them with the standing pose so nothing fights.
  updateFidget(dt) {
    this.fidgetT -= dt;
    if (this.bend || this.busy) { this.fidget = null; this.fidgetT = 4; }
    if (!this.fidget && this.fidgetT <= 0) {
      const opts = ['hat', 'sky', 'stretch', 'back', 'beard', 'sky', 'back'];
      if (this.season.cold > 0.5) opts.push('warm', 'warm', 'warm');
      this.fidget = { name: opts[Math.floor(Math.random() * opts.length)], t: 0, k: 0, dir: Math.random() < 0.5 ? -1 : 1, dur: 2.2 + Math.random() * 1.5 };
      this.fidgetT = 7 + Math.random() * 9;
    }
    const f = this.fidget;
    if (!f) return null;
    f.t += dt;
    f.k = sstep(Math.min(1, f.t / 0.6)) * sstep(Math.min(1, Math.max(0, (f.dur - f.t) / 0.6)));
    if (f.t >= f.dur) { this.fidget = null; return null; }
    const out = { k: f.k };
    if (f.name === 'hat') out.ra = [-2.5, -0.1, -1.9, 0.3];                       // tip the brim
    else if (f.name === 'stretch') { out.ra = [-2.9, 0.35, -0.4]; out.la = [-2.9, -0.35, -0.4]; out.chest = -0.15; }
    else if (f.name === 'warm') {                                                   // rub cold hands together
      const r = Math.sin(f.t * 16) * 0.12;
      out.ra = [-0.9 + r, -0.35, -1.4]; out.la = [-0.9 - r, 0.35, -1.4];
    } else if (f.name === 'beard') out.la = [-1.6, 0.3, -2.0 + Math.sin(f.t * 12) * 0.08];  // thoughtful chin scratch
    return out;
  }

  // point the rod along pitch (radians above horizontal) and yaw (radians, + to the right) in body space
  aimRod(pitch, yaw) {
    const hand = this.rod.parent;
    this.root.updateWorldMatrix(true, true);
    const d = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const rq = this.root.getWorldQuaternion(new THREE.Quaternion());
    d.applyQuaternion(rq);
    const want = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const hq = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.rod.quaternion.copy(hq.multiply(want));
  }
}

Wanderer.prototype.bendSkirt = function (time) {
  const L = this.legs.find((l) => l.s < 0), R = this.legs.find((l) => l.s > 0);
  const aL = L.hip.rotation.x, aR = R.hip.rotation.x;
  const p = this.skirt.geometry.attributes.position, b = this.skirtBase;
  const flutter = Math.min(1, this.speed / 5) * 0.06;
  for (let i = 0; i < p.count; i++) {
    const x = b[i * 5], y = b[i * 5 + 1], z = b[i * 5 + 2], th = b[i * 5 + 3], t = b[i * 5 + 4];
    const wR = Math.min(1, Math.max(0, (x + 0.12) / 0.24));
    let a = aL + (aR - aL) * wR;
    const back = Math.cos(th) < 0;
    // the back of the coat only follows a leg swinging back; forward swings drape the front
    if (back) a = a > 0 ? a * 0.9 : a * 0.25; else a = a < 0 ? a * 0.95 : a * 0.35;
    a *= Math.min(1, t * 1.6 + 0.2);
    a += Math.sin(time * 7 + th * 2) * flutter * t;
    const c = Math.cos(a), s = Math.sin(a);
    // flare outward a little when the legs spread
    const spread = 1 + Math.abs(aL - aR) * 0.12 * t;
    p.setXYZ(i, x * spread, y * c - z * s, y * s + z * c);
  }
  p.needsUpdate = true;
  this.skirt.geometry.computeVertexNormals();
};

function openFront(geo, cut) {
  // drop triangles whose centroid faces forward (+z) to make an open coat
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const keep = [];
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const ang = Math.atan2(cx, cz);
    if (Math.abs(ang) < cut * (cy > 0.22 ? 1.3 : 1)) continue;
    keep.push(i, i + 1, i + 2);
  }
  const ng = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name], arr = new Float32Array(keep.length * a.itemSize);
    keep.forEach((vi, j) => { for (let k = 0; k < a.itemSize; k++) arr[j * a.itemSize + k] = a.array[vi * a.itemSize + k]; });
    ng.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  ng.computeVertexNormals();
  return ng;
}

function skirtPanel(w, h, side, fb) {
  // a gently curved coat panel hanging from the hips, front (fb=1) or back (fb=-1)
  const g = new THREE.PlaneGeometry(w, h, 3, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const t = (h / 2 - y) / h; // 0 top .. 1 bottom
    const px = side * (0.1 + x * 0.9 + t * 0.04);
    const pz = fb * (0.15 + t * 0.06 - Math.abs(x) * 0.25);
    p.setXYZ(i, px, -t * h + 0.05, pz);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial();
  g.userData.side = THREE.DoubleSide;
  return g;
}
