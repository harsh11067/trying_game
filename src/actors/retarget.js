// Drive any rigged humanoid (Mixamo-style or similar naming) from the procedural Wanderer
// skeleton, so the planted-foot walk, fishing, sitting and lying poses all carry over to a
// skinned body.
//
//  1. rest alignment: each target segment (thigh, shin, upper arm, …) is swung to point the
//     same way as the Wanderer's at rest, so T-pose and A-pose rigs both line up;
//  2. every frame, each source joint's world-space rotation *relative to its rest* is applied
//     to the matching target bone in world space, then converted back to the bone's local
//     space — independent of how each rig orients its bone axes;
//  3. the hips follow the Wanderer's hips, and the model is scaled to his leg length, so the
//     feet land exactly where the gait plants them.
import * as THREE from 'three';

const Q = THREE.Quaternion, V = THREE.Vector3, M4 = THREE.Matrix4;

// target bone name patterns, matched against names with any "mixamorig" prefix removed
// (GLTFLoader strips the colon: "mixamorig:LeftArm" arrives as "mixamorigLeftArm")
const side = (parts, L) => {
  const w = L ? 'left' : 'right', c = L ? 'l' : 'r';
  const out = [];
  for (const p of parts) out.push(new RegExp(`^${w}[ _.]?${p}$`, 'i'), new RegExp(`^${p}[ _.]?${c}$`, 'i'), new RegExp(`^${c}[ _.]${p}$`, 'i'), new RegExp(`^${p}[ _.]${w}$`, 'i'));
  return out;
};
const PATTERNS = {
  hips: [/^hips?$/i, /pelvis/i],
  spine: [/^spine$/i, /^spine0?1$/i, /^spine/i],
  chest: [/^spine[ _.]?0?2$/i, /^spine[ _.]?0?3$/i, /chest/i, /^spine[ _.]?0?1$/i],
  neck: [/^neck/i, /neck/i],
  head: [/^head$/i, /^head(?!.*(end|top))/i],
};
for (const L of [true, false]) {
  const k = L ? 'L' : 'R';
  PATTERNS['sh' + k] = side(['arm', 'upper.?arm'], L);
  PATTERNS['elbow' + k] = side(['fore.?arm', 'lower.?arm'], L);
  PATTERNS['hand' + k] = side(['hand', 'wrist'], L);
  PATTERNS['hip' + k] = side(['up.?leg', 'thigh', 'upper.?leg'], L);
  PATTERNS['knee' + k] = side(['leg', 'calf', 'shin', 'lower.?leg'], L);
  PATTERNS['ankle' + k] = side(['foot', 'ankle'], L);
  PATTERNS['toe' + k] = side(['toe.?base', 'toes?', 'ball'], L);
}

export function findBones(root) {
  const bones = [];
  root.traverse((o) => { if (o.isBone) bones.push(o); });
  const norm = (n) => n.replace(/^mixamorig\d*[:_]?/i, '').replace(/^.*[|]/, '');
  const used = new Set(), map = {};
  const order = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elbowL', 'handL', 'hipL', 'kneeL', 'ankleL', 'toeL', 'shR', 'elbowR', 'handR', 'hipR', 'kneeR', 'ankleR', 'toeR'];
  for (const key of order) {
    for (const re of PATTERNS[key]) {
      const b = bones.find((x) => !used.has(x) && re.test(norm(x.name)));
      if (b) { map[key] = b; used.add(b); break; }
    }
  }
  return map;
}

export class HumanRetarget {
  // src: Wanderer; model: loaded glTF scene (skinned); opts.map overrides automatic bone matching
  constructor(src, model, opts = {}) {
    this.src = src; this.model = model; this.opts = opts;
    this.bones = { ...findBones(model), ...(opts.map || {}) };
    const b = this.bones;
    const missing = ['hips', 'spine', 'head', 'shL', 'elbowL', 'handL', 'hipL', 'kneeL', 'ankleL', 'shR', 'elbowR', 'handR', 'hipR', 'kneeR', 'ankleR'].filter((k) => !b[k]);
    this.ok = missing.length === 0;
    if (!this.ok) { console.warn('retarget: missing bones', missing, Object.keys(b)); return; }
    const L = src.legs.find((l) => l.s > 0), R = src.legs.find((l) => l.s < 0);   // +x = the character's left
    const AL = src.arms.find((a) => a.s > 0), AR = src.arms.find((a) => a.s < 0);
    // [source joint, target bone, source child (segment end), target child]
    const pair = (sj, key, sChild, tChild) => (b[key] ? { sj, tb: b[key], sChild, tChild } : null);
    this.pairs = [
      pair(src.hips, 'hips', src.spine, b.spine),
      pair(src.spine, 'spine', src.chest, b.chest || b.neck),
      b.chest && pair(src.chest, 'chest', src.neck, b.neck),
      b.neck && pair(src.neck, 'neck', src.head, b.head),
      pair(src.head, 'head', null, null),
      pair(AL.sh, 'shL', AL.elbow, b.elbowL), pair(AL.elbow, 'elbowL', AL.hand, b.handL), pair(AL.hand, 'handL', null, null),
      pair(AR.sh, 'shR', AR.elbow, b.elbowR), pair(AR.elbow, 'elbowR', AR.hand, b.handR), pair(AR.hand, 'handR', null, null),
      pair(L.hip, 'hipL', L.knee, b.kneeL), pair(L.knee, 'kneeL', L.ankle, b.ankleL), pair(L.ankle, 'ankleL', null, b.toeL),
      pair(R.hip, 'hipR', R.knee, b.kneeR), pair(R.knee, 'kneeR', R.ankle, b.ankleR), pair(R.ankle, 'ankleR', null, b.toeR),
    ].filter(Boolean);
    this.byBone = new Map(this.pairs.map((p) => [p.tb, p]));
    this.handL = b.handL; this.handR = b.handR; this.headB = b.head;
    this._calibrate();
    model.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; } });
  }

  _wp(o, out = new V()) { return out.setFromMatrixPosition(o.matrixWorld); }
  _wq(o, out = new Q()) { o.matrixWorld.decompose(this._t1 || (this._t1 = new V()), out, this._t2 || (this._t2 = new V())); return out; }

  _calibrate() {
    const { src, model } = this;
    // source at rest: identity joints, standing at the origin facing +z
    const saved = [];
    src.root.traverse((o) => { saved.push([o, o.position.clone(), o.quaternion.clone()]); });
    for (const p of this.pairs) p.sj.quaternion.identity();
    src.body.position.set(0, 0, 0); src.body.quaternion.identity();
    const rootM = src.root.matrixWorld.clone();
    src.root.position.set(0, 0, 0); src.root.quaternion.identity(); src.root.scale.set(1, 1, 1);
    src.root.updateMatrixWorld(true);
    // model at the origin, upright, unscaled
    model.position.set(0, 0, 0); model.quaternion.identity(); model.scale.set(1, 1, 1);
    model.updateMatrixWorld(true);
    this.gaze = new V(0, 0, 1).applyQuaternion(this._wq(this.bones.head, new Q()).invert());      // straight ahead, as his head bone knows it
    // scale so the target leg (hip → ankle) matches the Wanderer's
    const b = this.bones;
    const legT = this._wp(b.hipL).distanceTo(this._wp(b.kneeL)) + this._wp(b.kneeL).distanceTo(this._wp(b.ankleL));
    const legS = this._wp(this.pairs.find((p) => p.tb === b.hipL).sj).distanceTo(this._wp(src.legs[0].knee)) + this._wp(src.legs[0].knee).distanceTo(this._wp(src.legs[0].ankle));
    this.scale = legS / legT;
    // or by overall height (a rig whose legs are short for its height would otherwise come out a giant)
    if (this.opts.height) { const box = new THREE.Box3().setFromObject(model); this.scale = this.opts.height / Math.max(1e-6, box.max.y - box.min.y); }
    model.scale.setScalar(this.scale);
    model.updateMatrixWorld(true);
    // swing each target segment to the source's rest direction, parents first
    const dir = (a, c, out) => out.subVectors(this._wp(c, new V()), this._wp(a, new V())).normalize();
    const sd = new V(), td = new V(), q = new Q(), pw = new Q(), bw = new Q();
    const visit = (bone) => {
      const p = this.byBone.get(bone);
      if (p && p.sChild && p.tChild) {
        dir(p.sj, p.sChild, sd); dir(p.tb, p.tChild, td);
        if (sd.lengthSq() > 0 && td.lengthSq() > 0) {
          q.setFromUnitVectors(td, sd);
          this._wq(bone, bw); this._wq(bone.parent, pw);
          bone.quaternion.copy(pw.invert().multiply(q.multiply(bw)));
          bone.updateMatrixWorld(true);
        }
      }
      for (const c of bone.children) if (c.isBone) visit(c);
    };
    visit(b.hips);
    model.updateMatrixWorld(true);
    // rest world rotations of both sides, and the hips offset
    for (const p of this.pairs) { p.restS = this._wq(p.sj).clone(); p.restT = this._wq(p.tb).clone(); }
    this.hipsRestT = this._wp(b.hips).clone();
    this.hipsRestS = this._wp(src.hips).clone();
    // put the source back as it was
    for (const [o, pos, quat] of saved) { o.position.copy(pos); o.quaternion.copy(quat); }
    src.root.matrixWorld.copy(rootM);
    src.root.updateMatrixWorld(true);
    this.restLocal = new Map();
    model.traverse((o) => { if (o.isBone) this.restLocal.set(o, o.quaternion.clone()); });
  }

  // call after the Wanderer has posed itself for this frame
  update() {
    if (!this.ok) return;
    const { src, model } = this;
    src.root.updateMatrixWorld(true);
    // the model stands where the Wanderer's root is
    model.position.copy(src.root.position); model.quaternion.copy(src.root.quaternion);
    model.updateMatrixWorld(true);
    const dq = this._dq || (this._dq = new Q()), sw = this._sw || (this._sw = new Q()), pw = this._pw || (this._pw = new Q());
    const visit = (bone) => {
      const p = this.byBone.get(bone);
      if (p) {
        // Δ = sourceWorld · sourceRest⁻¹ ; targetWorld = Δ · targetRest
        this._wq(p.sj, sw);
        dq.copy(p.restS).invert().premultiply(sw);
        const tw = dq.multiply(p.restT);
        this._wq(bone.parent, pw);
        bone.quaternion.copy(pw.invert().multiply(tw));
        if (bone === this.bones.hips) {
          // hips translation: follow the source hips (rest offsets removed), in the parent's space
          const sp = this._wp(src.hips, this._v1 || (this._v1 = new V()));
          const off = (this._v2 || (this._v2 = new V())).subVectors(this.hipsRestT, this.hipsRestS);
          off.applyQuaternion(src.root.quaternion);
          const target = sp.add(off);
          const inv = (this._m || (this._m = new M4())).copy(bone.parent.matrixWorld).invert();
          bone.position.copy(target.applyMatrix4(inv));
        }
      }
      bone.updateWorldMatrix(false, false);
      for (const c of bone.children) { if (c.isBone) visit(c); else c.updateMatrixWorld(true); }
    };
    visit(this.bones.hips);
  }
}
