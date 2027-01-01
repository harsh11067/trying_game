// Two macaws that came off a ship and never left: a scarlet one that holds the porch rail of the treehouse as its own, and a blue
// and gold one that goes round over the meadow and comes back. Hold out an arm and the blue one will land on it.
// The body is one sculpt (Blender: work/blender/macaw.py); the skeleton, the colours of the second bird and everything they do are
// made here. A perched bird has its wings folded in the sculpt. To fly it opens real ones: some seventy feathers a side, each set on the
// arm where a feather sits and turned as the joints turn, so that they slide over one another and shut like a fan.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { damp, dampAngle, clamp, lerp } from '../core/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }, D2R = Math.PI / 180;
const SPEED = 6.8, ARM = [0.092, 0.12, 0.086];      // upper arm, forearm, hand

// every feather of one wing: on which bone and how far along it, its length, where it points when the wing is open and when it is shut
// (degrees from straight out, forward +), how high it lies over the plane of the wing, and which colour
const PLAN = []; {
  const f = (bone, t, len, open, shut, lift, row, wide = 1, drop = 0) => PLAN.push({ bone, t, len, open, shut, lift, row, wide, drop });
  for (let i = 0; i < 10; i++) { const k = i / 9; f(2, 0.04 + 0.94 * k, 0.172 + 0.085 * Math.sin(k * 2.25) - 0.012 * k * k * k, lerp(-84, -13, k ** 1.12), -93 + 3 * k, 0.0008 * (9 - i), 'prim', 0.94 - 0.16 * k); }
  for (let i = 0; i < 11; i++) { const k = i / 10; f(1, 0.03 + 0.95 * k, 0.148 + 0.018 * k, lerp(-103, -86, k), -94, 0.002 + 0.0008 * (10 - i), 'sec', 1.08); }
  for (let i = 0; i < 5; i++) { const k = i / 4; f(0, 0.1 + 0.85 * k, 0.118 + 0.022 * k, lerp(-112, -104, k), -96, 0.004 + 0.0008 * (4 - i), 'sec', 1.15); }
  for (let i = 0; i < 9; i++) { const k = i / 8; f(2, 0.02 + 0.92 * k, 0.088 - 0.012 * k, lerp(-82, -20, k), -93, 0.0075, 'great', 1.3, 2.5); }
  for (let i = 0; i < 11; i++) { const k = i / 10; f(1, 0.03 + 0.95 * k, 0.082, lerp(-103, -86, k), -94, 0.0085, 'great', 1.35, 3); }
  for (let i = 0; i < 4; i++) { const k = i / 3; f(0, 0.05 + 0.9 * k, 0.075, -108, -96, 0.009, 'great', 1.4, 3); }
  for (let i = 0; i < 20; i++) { const k = i / 19, b = k < 0.24 ? 0 : k < 0.66 ? 1 : 2, t = b === 0 ? k / 0.24 : b === 1 ? (k - 0.24) / 0.42 : (k - 0.66) / 0.34; f(b, t, 0.05 - 0.008 * k, lerp(-106, -42, k ** 1.6), -95, 0.0165, 'med', 1.75, 5); }
  for (let i = 0; i < 22; i++) { const k = i / 21, b = k < 0.24 ? 0 : k < 0.66 ? 1 : 2, t = b === 0 ? k / 0.24 : b === 1 ? (k - 0.24) / 0.42 : (k - 0.66) / 0.34; f(b, t, 0.035 - 0.005 * k, lerp(-104, -50, k ** 1.6), -95, 0.02, 'less', 2.3, 14); }
  for (let i = 0; i < 20; i++) { const k = i / 19, b = k < 0.24 ? 0 : k < 0.66 ? 1 : 2, t = b === 0 ? k / 0.24 : b === 1 ? (k - 0.24) / 0.42 : (k - 0.66) / 0.34; f(b, t, 0.072 - 0.014 * k, lerp(-106, -34, k ** 1.5), -95, -0.009, 'under', 1.6, -4); }
  for (let i = 0; i < 22; i++) { const k = i / 21, b = k < 0.24 ? 0 : k < 0.66 ? 1 : 2, t = b === 0 ? k / 0.24 : b === 1 ? (k - 0.24) / 0.42 : (k - 0.66) / 0.34; f(b, t, 0.04 - 0.006 * k, lerp(-106, -34, k ** 1.5), -95, -0.019, 'under', 2.3, -14); }
}
const COL = {
  blue: { prim: '#17407f', sec: '#1b4f8a', great: '#215c93', med: '#2a6a99', less: '#36779c', under: '#c98a22', belly: '#b97c1e', arm: '#2c6c98' },
  red: { prim: '#173a86', sec: '#1a4a98', great: '#2a6a86', med: '#d39a1c', less: '#b32418', under: '#8f2a1c', belly: '#7d241a', arm: '#a82218' },
};

class Parrot {
  constructor(P, gltf, kind, at) {
    this.P = P; this.kind = kind; this.at = at; this.home = at; this.t = 0; this.state = 'perch'; this.wait = kind === 'red' ? rnd(40, 70) : rnd(16, 30); this.pos = V(); this.yaw = at.yaw; this.pitch = 0; this.bank = 0; this.call = rnd(4, 12); this.time = rnd(0, 50);
    const m = this.model = SkeletonUtils.clone(gltf.scene); this.holder = new THREE.Group(); this.holder.rotation.order = 'YXZ'; this.holder.name = 'parrot-' + kind; this.holder.add(m); this.b = {}; let body = null, quill = null;
    m.traverse((o) => { if (o.isSkinnedMesh) body = o; else if (o.isMesh) quill = o; if (o.isBone) { this.b[o.name] = o; o.userData.p0 = o.position.clone(); o.rotation.order = 'YXZ'; } }); quill.removeFromParent();
    body.castShadow = body.receiveShadow = true; body.frustumCulled = false; body.material = this.skin(body.material, kind);
    // ---- the wings, on the back: a frame that stays with the trunk
    const S = this.b.Spine; S.updateWorldMatrix(true, false); this.wings = []; this.bend = { value: 0 }; this.spread = 0; this.beat = 0; this.amp = 0;
    for (const s of [1, -1]) {
      const g = P.quill(quill, s), im = new THREE.InstancedMesh(g, this.vane(kind), PLAN.length), C = COL[kind], c = new THREE.Color(); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.name = 'wing';
      PLAN.forEach((q, i) => { c.set(C[q.row]); c.offsetHSL(rnd(-0.008, 0.008), rnd(-0.03, 0.03), rnd(-0.022, 0.022)); im.setColorAt(i, c); }); S.add(im);
      const arm = new THREE.InstancedMesh(P.ball ||= new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: C.arm, roughness: 0.75 }), 3); arm.material.userData.noWeather = arm.material.userData.noAge = true; arm.castShadow = true; arm.frustumCulled = false; arm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.add(arm);
      const J = this.b[s > 0 ? 'WingL' : 'WingR']; this.wings.push({ s, im, arm, J, at: J.userData.p0.clone().add(V(-0.012 * s, 0.004, 0)) });
    }
    this.cast = [body, ...this.wings.flatMap((w) => [w.im, w.arm])]; this.pose = { root: 0, tail: 0, neck: 0, head: 0, feet: 0, sink: 0 }; this.look = { yaw: 0, pitch: 0, roll: 0, ty: 0, tp: 0, tr: 0, next: 0 }; this.act = null; this.next = rnd(3, 8); this.up = [0, 0]; this.fluff = 0;
    P.scene.add(this.holder); this.put(); this.move(0.016);
  }
  // the one sculpt for both birds: on the blue one every feather takes the colour painted on the corner, and keeps the light and dark
  // of the photograph; what is not feather (the bare white face, the bill, the feet) stays as it is
  skin(from, kind) {
    const m = from.clone(); m.vertexColors = kind === 'blue'; m.roughness = 0.66; m.metalness = 0; m.envMapIntensity = 0.75; m.userData.noWeather = m.userData.noAge = true; m.customProgramCacheKey = () => 'macaw-' + kind;
    m.onBeforeCompile = (s) => { if (kind === 'blue') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `{ vec3 c = diffuseColor.rgb; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), sat = (hi - lo) / max(hi, 1e-3); float f = smoothstep(0.34, 0.6, sat) * smoothstep(0.02, 0.06, hi); float l = clamp(hi / 0.42, 0.16, 1.7); diffuseColor.rgb = mix(c, vColor.rgb * mix(0.55, 1.2, l * 0.6), f); }`); };
    return m;
  }
  vane(kind) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.58, side: THREE.DoubleSide, envMapIntensity: 0.8 }), U = { uBend: this.bend ||= { value: 0 }, uUnder: { value: new THREE.Color(COL[kind].belly) } }; m.userData.noWeather = m.userData.noAge = true; m.customProgramCacheKey = () => 'macaw-vane';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBend; varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = uv; transformed.z += uBend * uv.y * uv.y;');
      if (!/attribute vec2 uv/.test(s.vertexShader)) s.vertexShader = s.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uUnder; varying vec2 vF;').replace('#include <color_fragment>', `#include <color_fragment>
        { float a = abs(vF.x - 0.5) * 2.0, barb = sin((vF.y * 1.0 - a * 0.16) * 330.0) * 0.5 + 0.5, w = fwidth(vF.y) * 330.0; barb = mix(barb, 0.5, clamp(w * 0.5 - 0.3, 0.0, 1.0)); if (!gl_FrontFacing) diffuseColor.rgb = mix(uUnder, diffuseColor.rgb, 0.22 * smoothstep(0.75, 1.0, vF.y)) * (0.82 + 0.18 * vF.y);
          diffuseColor.rgb *= (0.84 + 0.24 * barb) * mix(0.62, 1.0, smoothstep(0.02, 0.1, a)) * mix(1.0, 0.7, smoothstep(0.55, 1.0, a)) * mix(0.72, 1.08, smoothstep(0.0, 0.45, vF.y)); }`);
    };
    return m;
  }
  put() { const q = this.at.pos; this.pos.copy(q); this.holder.position.copy(q); this.holder.rotation.set(0, this.yaw, 0); }

  // off it goes: up over the rail, a wide round of the meadow (or straight there), and down on to the next place from the front of it
  go(to, { rounds = 1 } = {}) {
    if (this.state !== 'perch' || !to) return false; this.from = this.at; this.to = to; this.at = null; this.state = 'off'; this.t = 0; this.act = null; this.P.onFlap?.(this.pos); this.cry(0.8); this.rounds = rounds; return true;
  }
  path() {
    const a = this.pos.clone(), f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), end = this.to.pos.clone().setY(this.to.pos.y + 0.12), g = V(Math.sin(this.to.yaw), 0, Math.cos(this.to.yaw)), C = this.P.centre, pts = [a, a.clone().addScaledVector(f, 2.2).add(V(0, 0.5, 0))];
    if (this.rounds) { const a0 = Math.atan2(a.x - C.x, a.z - C.z), s = this.P.turn = -(this.P.turn || 1), R = rnd(19, 27), n = 9, a1 = Math.atan2(end.x + g.x * 9 - C.x, end.z + g.z * 9 - C.z); let by = (a1 - a0) * s; by = ((by % 6.283) + 6.283) % 6.283 + (this.rounds - 1) * 6.283; if (by < 2.6) by += 6.283; for (let i = 1; i < n; i++) { const u = a0 + s * by * i / n, r = R * (0.85 + 0.15 * Math.sin(i * 1.7)), x = C.x + Math.sin(u) * r, z = C.z + Math.cos(u) * r; pts.push(V(x, Math.max(this.P.ground(x, z) + 6, C.y + 2.5 + 2.4 * Math.sin(i / n * 3.14)), z)); } }
    else if (a.distanceTo(end) < 7) { const r = V(f.z, 0, -f.x).multiplyScalar(this.P.turn = -(this.P.turn || 1)); for (const [u, w, h] of [[6, 1, 1.2], [10.5, 3.6, 2.2], [12, 7.5, 2.6], [9.6, 9.6, 2.4], [7.8, 6.4, 2.0]]) pts.push(a.clone().addScaledVector(f, u).addScaledVector(r, w).add(V(0, h, 0))); }
    pts.push(end.clone().addScaledVector(g, 6).add(V(0, 1.5, 0)), end.clone().addScaledVector(g, 1.6).add(V(0, 0.2, 0)), end); this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); this.len = this.curve.getLength(); this.s = 0;
  }
  cry(v = 1) { this.P.onCry?.(this.pos, this.kind, v); this.open = 0.5; }

  // ---- what a parrot does all day: looks at things with one eye and then the other, puts a feather right, shakes itself, stretches a wing
  // down a leg, and nods when somebody it knows comes up
  habits(dt, near) {
    const L = this.look; if ((L.next -= dt) < 0) { L.next = rnd(0.35, 2.6); L.ty = rnd(-1, 1) ** 3 * 1.5; L.tp = rnd(-0.22, 0.28); L.tr = Math.random() < 0.3 ? rnd(-0.55, 0.55) : rnd(-0.08, 0.08); }
    if (near) { L.ty = damp(L.ty, near.yaw, 5, dt); L.tp = near.pitch; }
    if (!this.act && (this.next -= dt) < 0) { const k = Math.random(); this.act = { n: near && k < 0.45 ? 'nod' : k < 0.5 ? 'preen' : k < 0.68 ? 'shake' : k < 0.86 ? 'stretch' : 'sit', t: 0, side: Math.random() < 0.5 ? 1 : 0, d: 0 }; this.act.d = { nod: 2.6, preen: rnd(4, 8), shake: 1.3, stretch: 3.4, sit: 5 }[this.act.n]; }
    const o = { yaw: L.ty, pitch: L.tp, roll: L.tr, k: 15, sink: 0, root: 0, fluff: 0, up: [0, 0], turn: 0 }, a = this.act; if (!a) return o;
    a.t += dt; const u = a.t / a.d, e = ease(Math.min(u, 1 - u) * a.d / 0.45), s = a.side ? 1 : -1;
    if (a.n === 'preen') { const w = Math.sin(a.t * 1.1) * 0.35; o.yaw = s * lerp(0, 2.25 + w * 0.3, e); o.pitch = lerp(0, 0.55 + w * 0.35 + 0.05 * Math.sin(a.t * 21), e); o.roll = s * 0.35 * e; o.k = 7; o.fluff = 0.5 * e; o.turn = s * 0.14 * e; o.up[a.side ? 0 : 1] = 0.0; }
    else if (a.n === 'shake') { const q = Math.sin(a.t * 46) * e; o.fluff = e; o.yaw = q * 0.35; o.roll = q * 0.5; o.turn = q * 0.1; o.k = 40; o.root = 0.1 * e; }
    else if (a.n === 'stretch') { const q = ease(Math.min(u / 0.3, (1 - u) / 0.25)); o.up[a.side ? 0 : 1] = q * 0.82; o.root = 0.16 * q; o.turn = -s * 0.1 * q; o.yaw = -s * 0.3; }
    else if (a.n === 'nod') { const q = Math.sin(a.t * 9.5) * e; o.sink = 0.016 * (0.5 - 0.5 * Math.cos(a.t * 9.5)) * e; o.pitch = 0.25 * q; o.root = 0.12 * q; }
    else { o.fluff = 0.7 * e; o.sink = 0.014 * e; o.pitch = 0.18 * e; o.k = 4; }
    if (a.t > a.d) { this.act = null; this.next = rnd(2.5, 9); } return o;
  }

  // bones and feathers as they are at this moment
  move(dt) {
    const B = this.b, L = this.look, p = this.pose, perched = this.state === 'perch', fly = this.state === 'fly', h = perched ? this.habits(dt, this.near) : null; this.time += dt;
    const air = this.state === 'land' ? 1 - ease(this.t / 0.42) : perched ? 0 : this.state === 'off' ? ease((this.t - 0.1) / 0.3) : 1, near = fly && this.len - this.s < 3.2 ? ease(1 - (this.len - this.s) / 3.2) : 0, flare = Math.max(near, this.state === 'land' ? air : 0);
    // in the air it lies along its flight, tail straight out behind, feet put away; coming in it stands up on its tail and reaches for the perch
    const beat = Math.sin(this.beat), want = perched ? { root: h.root, tail: 0.02 * Math.sin(this.time * 1.9), neck: 0, head: 0, feet: 0, sink: h.sink } : { root: lerp(0, 0.4, air) * (1 - 0.9 * flare) - (this.state === 'off' && this.t < 0.14 ? -0.28 : 0), tail: lerp(0.36, -0.25, flare) * air, neck: 0.1 * air, head: -0.42 * air * (1 - 0.7 * flare), feet: lerp(1.45, -0.55, flare) * air, sink: this.state === 'off' && this.t < 0.14 ? 0.03 : 0 }, k = perched ? 12 : 11;
    for (const n in want) p[n] = damp(p[n], want[n], k, dt); this.fluff = damp(this.fluff, perched ? h.fluff : 0, 9, dt);
    if (perched) { L.yaw = damp(L.yaw, h.yaw, h.k, dt); L.pitch = damp(L.pitch, h.pitch, h.k, dt); L.roll = damp(L.roll, h.roll, h.k, dt); this.turn = damp(this.turn || 0, h.turn, 10, dt); } else { L.yaw = damp(L.yaw, clamp(-this.bank * 0.5, -0.5, 0.5), 5, dt); L.pitch = damp(L.pitch, 0, 6, dt); L.roll = damp(L.roll, this.bank * 0.7, 5, dt); this.turn = damp(this.turn || 0, 0, 8, dt); }
    const breath = Math.sin(this.time * 2.3) * 0.006 + this.fluff * 0.055; B.Root.position.copy(B.Root.userData.p0); B.Root.position.y += -p.sink + (perched ? 0 : -beat * 0.018 * this.amp); B.Root.rotation.set(p.root, this.turn, 0); B.Spine.scale.setScalar(1 + breath);
    const back = Math.abs(L.yaw) > 0.9 ? 0.5 : 0.36; B.Neck.rotation.set(p.neck + L.pitch * 0.35, L.yaw * back, 0); B.Head.rotation.set(p.head + L.pitch * 0.65, L.yaw * (1 - back), L.roll); B.Tail.rotation.set(p.tail + (perched ? -this.fluff * 0.05 : beat * 0.05 * this.amp), perched ? this.fluff * 0.12 * Math.sin(this.time * 31) : clamp(-this.bank * 0.25, -0.2, 0.2), perched ? 0 : -this.bank * 0.35);
    for (const f of [B.FootL, B.FootR]) { f.rotation.x = p.feet - (perched ? p.root : 0); f.position.copy(f.userData.p0); f.position.y += perched ? p.sink / (1 + breath) : 0.012 * air; f.scale.setScalar(1 - 0.22 * air * (1 - flare)); }
    // the beat: down with the wing wide, up with the wrist drawn in
    const want2 = perched ? 0 : this.state === 'land' ? 1 - ease((this.t - 0.16) / 0.3) : this.state === 'off' ? ease((this.t - 0.1) / 0.16) : 1; this.spread = damp(this.spread, want2, this.state === 'off' ? 30 : 16, dt); if (this.spread < 0.004) this.spread = 0;
    const load = Math.cos(this.beat) * this.amp; this.bend.value = damp(this.bend.value, 0.05 - load * 0.16 + (1 - this.amp) * 0.05, 30, dt);
    for (let i = 0; i < 2; i++) { const w = this.wings[i], lone = perched ? h.up[i] : 0; this.up[i] = damp(this.up[i], lone, 7, dt); const s = Math.max(this.spread, this.up[i]), on = s > 0.02; w.im.visible = w.arm.visible = on; w.J.scale.setScalar(on ? Math.max(0.02, 1 - s * 7) : 1); if (on) this.wing(w, s, this.up[i] > this.spread); }
  }
  wing(w, s, lone) {
    const q = this.P.tmp, sg = w.s, amp = this.amp, b = this.beat, up = Math.max(0, -Math.cos(b)) * amp, k = lone ? s : s * (1 - 0.42 * up);      // (cos < 0: the wing is on its way up)
    const flap = lone ? -0.75 * s : (Math.sin(b) * 0.78 + 0.1) * amp + 0.13 * (1 - amp) * s, late = lone ? 0.15 : (Math.sin(b - 0.85) * 0.5 - 0.06) * amp + 0.05 * (1 - amp), twist = lone ? 0.2 : -Math.cos(b) * 0.3 * amp - 0.05;
    const a = [lerp(-104, -16, k) * D2R, lerp(72, 24, k) * D2R, lerp(-98, -9, k) * D2R], size = lerp(0.35, 1, ease(s * 3.2)), P = [w.at.clone()], N = [], F = [], O = [];
    for (let j = 0; j < 3; j++) { const up_ = j === 2 ? flap + late : j === 1 ? flap + late * 0.35 : flap, c = Math.cos(up_), n = Math.sin(up_), t = twist * (j === 2 ? 1.5 : j ? 0.8 : 0.4); O[j] = V(sg * c, n, 0); N[j] = V(-sg * n, c, 0); F[j] = V(0, 0, 1).multiplyScalar(Math.cos(t)).addScaledVector(N[j], -Math.sin(t)); N[j].multiplyScalar(Math.cos(t)).add(V(0, 0, Math.sin(t))); const d = O[j].clone().multiplyScalar(Math.cos(a[j])).addScaledVector(F[j], Math.sin(a[j])); P[j + 1] = P[j].clone().addScaledVector(d, ARM[j] * size);
      q.q.setFromUnitVectors(q.X, d); q.m.compose(q.p.copy(P[j]).add(P[j + 1]).multiplyScalar(0.5).addScaledVector(N[j], 0.001), q.q, q.s.set(ARM[j] * 0.6 * size, [0.014, 0.01, 0.006][j], [0.016, 0.012, 0.008][j])); w.arm.setMatrixAt(j, q.m); }
    for (let i = 0; i < PLAN.length; i++) {
      const f = PLAN[i], j = f.bone, g = lerp(f.shut, f.open, k) * D2R, n = N[j], blend = j < 2 && f.t > 0.6 ? (f.t - 0.6) * 1.25 : 0; q.n.copy(n); q.o.copy(O[j]); q.f.copy(F[j]); if (blend) { q.n.lerp(N[j + 1], blend).normalize(); q.o.lerp(O[j + 1], blend).normalize(); q.f.lerp(F[j + 1], blend).normalize(); }
      q.y.copy(q.o).multiplyScalar(Math.cos(g)).addScaledVector(q.f, Math.sin(g)).addScaledVector(q.n, -Math.sin(f.drop * D2R)).normalize(); q.x.crossVectors(q.y, q.n).normalize(); q.z.crossVectors(q.x, q.y);
      // each lies a little over its neighbour, like slates
      const r = (f.row === 'prim' || f.row === 'sec' ? 0.13 : 0.05) * sg; q.x.multiplyScalar(Math.cos(r)).addScaledVector(q.z, Math.sin(r)); q.z.crossVectors(q.x, q.y);
      q.p.copy(P[j]).lerp(P[j + 1], f.t).addScaledVector(n, f.lift * size); const l = f.len * size * 1.12; q.m.makeBasis(q.x.multiplyScalar(l * f.wide), q.y.multiplyScalar(l), q.z.multiplyScalar(l)); q.m.setPosition(q.p); w.im.setMatrixAt(i, q.m);
    }
    w.im.instanceMatrix.needsUpdate = w.arm.instanceMatrix.needsUpdate = true;
  }

  update(dt, env, player) {
    this.t += dt; const H = this.holder, red = this.kind === 'red';
    if (this.state === 'perch') {
      const o = this.at, p = player.pos, d = Math.hypot(p.x - o.pos.x, p.z - o.pos.z); if (o.live) { o.live(o); }
      // it turns to watch whoever comes close
      const to = Math.atan2(p.x - o.pos.x, p.z - o.pos.z), by = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)), close = d < 5 && Math.abs(p.y - o.pos.y) < 2.5; this.near = o.live ? { yaw: clamp(by, -1.1, 1.1), pitch: -0.1 } : close ? { yaw: clamp(by, -1.7, 1.7), pitch: clamp((o.pos.y + 0.25 - p.y - 1.6) * 0.3, -0.3, 0.3) } : null;
      this.yaw = dampAngle(this.yaw, o.yaw, o.live ? 12 : 1.6, dt); this.put(); this.amp = damp(this.amp, 0, 8, dt);
      if ((this.call -= dt) < 0) { this.call = d < 12 ? rnd(9, 24) : rnd(20, 50); if (env.lampFactor < 0.7) this.cry(0.7); }
      const free = () => this.P.perches.filter((q) => q !== o && !this.P.list.some((b) => b !== this && (b.at === q || b.to === q)) && (red || !q.red));
      if (!o.live && env.lampFactor < 0.6 && env.rain < 0.3) {
        if (this.t > this.wait) { this.wait = red ? rnd(45, 100) : rnd(22, 50); const L = free(); this.go(red ? (o === this.home ? L[Math.floor(Math.random() * L.length)] : this.home) : L[Math.floor(Math.random() * L.length)], { rounds: Math.random() < 0.75 ? 1 : 0 }); }
        else if (d < 1.5 && player.w.speed > 3 && Math.abs(p.y - o.pos.y) < 2) this.go(free()[0], { rounds: 1 });
      }
    } else if (this.state === 'off') {      // down on its legs, wings up, and away with the first stroke
      const u = this.t; this.amp = 1; this.beat = u < 0.16 ? Math.PI * 0.5 : Math.PI * 0.5 + (u - 0.16) * 34; const up = ease((u - 0.13) / 0.4); H.position.copy(this.pos); H.position.y += up * 0.62; H.position.x += Math.sin(this.yaw) * up * 0.25; H.position.z += Math.cos(this.yaw) * up * 0.25; H.rotation.set(-0.35 * up, this.yaw, 0);
      if (u > 0.5) { this.pos.copy(H.position); this.state = 'fly'; this.t = 0; this.path(); this.flap = 2.2; this.v = 2.6; this.pitch = -0.35; }
    } else if (this.state === 'fly') {
      if (this.to.live) { this.to.live(this.to); const L = this.curve.points, e = L[L.length - 1], g = V(Math.sin(this.to.yaw), 0, Math.cos(this.to.yaw)); e.copy(this.to.pos).y += 0.12; L[L.length - 2].copy(e).addScaledVector(g, 1.6).y += 0.2; this.curve.updateArcLengths(); this.len = this.curve.getLength(); }
      const left = this.len - this.s, want = left < 5 ? Math.max(1.5, left * 1.15) : SPEED; this.v = damp(this.v, want, 2.2, dt); this.s = Math.min(this.len, this.s + this.v * dt); const u = clamp(this.s / this.len, 0, 1), y0 = this.pos.y, p = this.curve.getPointAt(u), q = this.curve.getTangentAt(Math.min(0.999, u)), to = Math.atan2(q.x, q.z), by = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw));
      this.pos.copy(p); const yr = clamp(by * 5, -2.6, 2.6); this.yaw += yr * dt; this.bank = damp(this.bank, clamp(yr * 0.5, -0.85, 0.85), 3, dt); const climb = (this.pos.y - y0) / Math.max(1e-3, dt); this.pitch = damp(this.pitch, left < 2.6 ? -0.42 : clamp(-climb * 0.1, -0.45, 0.35), 3, dt);
      // a few strokes, then the wings held out; always beating when it climbs, or comes in
      this.flap -= dt; const hard = climb > 0.6 || left < 6; if (this.gliding && (this.flap < 0 || climb > 0.7 || left < 8)) { this.gliding = false; this.flap = rnd(1.6, 3.6); } else if (!this.gliding && this.flap < 0 && climb < 0.4 && left > 9) { this.gliding = true; this.flap = rnd(0.9, 2.3); }
      this.amp = damp(this.amp, this.gliding ? 0 : hard ? 1 : 0.78, this.gliding ? 4 : 7, dt); const b0 = Math.floor((this.beat - 1.57) / 6.283); this.beat += dt * (hard ? 30 : 25) * (this.gliding && this.amp < 0.15 ? 0 : 1); if (Math.floor((this.beat - 1.57) / 6.283) !== b0 && this.amp > 0.4) this.P.onFlap?.(this.pos, 0.5 * this.amp);
      if ((this.call -= dt) < 0) { this.call = rnd(5, 11); this.cry(1); }
      H.position.copy(this.pos); H.rotation.set(this.pitch, this.yaw, -this.bank);
      if (left < 0.06) { this.state = 'land'; this.t = 0; this.at = this.to; this.to = null; this.gliding = false; }
    } else if (this.state === 'land') {
      const o = this.at; o.live?.(o); const u = this.t, k = ease(u / 0.16); this.beat += dt * 30; this.amp = 1 - ease((u - 0.1) / 0.26); this.yaw = dampAngle(this.yaw, o.yaw, 7, dt); this.pitch = damp(this.pitch, 0, 8, dt); this.bank = damp(this.bank, 0, 8, dt); H.position.copy(o.pos); H.position.y += 0.12 * (1 - k); H.rotation.set(this.pitch, this.yaw, this.bank); this.pos.copy(o.pos);
      if (u >= 0.5) { this.state = 'perch'; this.t = 0; this.next = 1.2; this.P.onLanded?.(this, o); }
    }
    this.move(dt);
  }
}

export class Parrots {
  constructor(app, scene) { this.app = app; this.scene = scene; this.list = []; this.ground = (x, z) => app.terrain.height(x, z); this.tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), X: V(1, 0, 0), x: V(), y: V(), z: V(), n: V(), o: V(), f: V(), p: V(), s: V() }; this.q = {}; }
  // the one feather, unpacked; and its mirror for the other wing (narrow vane forward on both)
  quill(o, side) {
    if (this.q[side]) return this.q[side]; o.updateMatrix(); const s = o.geometry, n = s.attributes.position.count, g = new THREE.BufferGeometry(), v = V(), p = new Float32Array(n * 3), uv = new Float32Array(n * 2), ix = Array.from(s.index.array), N = new THREE.Matrix4().copy(o.matrix); { let q = o.parent; while (q && !q.userData.holder) { q.updateMatrix(); N.premultiply(q.matrix); q = q.parent; } }
    // (laid flat in Blender, along +Y: here it comes in along -Z with its face up)
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(N); p.set([v.x * (side > 0 ? -1 : 1), -v.z, v.y], i * 3); uv.set([s.attributes.uv.getX(i), 1 - clamp(1 - -v.z, 0, 1)], i * 2); uv[i * 2] = s.attributes.uv.getX(i); }
    if (side > 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return (this.q[side] = g);
  }
  async load(loader) {
    const g = await loader.loadAsync(import.meta.env.BASE_URL + 'models/parrots.glb'), T = this.app.treehouse, ray = new THREE.Raycaster(), meshes = []; T.root.updateMatrixWorld(true); T.root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && !/leaf|leaves|canopy|blossom|petal/i.test(o.name + o.material.name)) meshes.push(o); });
    // where there is something to hold on to: the top of it is looked for from above. x, z in the deck's frame, how high over the deck to start looking, facing
    const find = (x, up, z, yaw, o = {}) => { const a = T.toWorld(x, T.deckH + up, z), d = V(0, -1, 0); let best = null; for (let i = 0; i < 5 && !best; i++) for (const s of [1, -1]) { const q = T.toWorld(x, T.deckH + up, z + s * i * 0.03); ray.set(q, d); ray.far = 0.8; const h = ray.intersectObjects(meshes, false)[0]; if (h && (!best || h.point.y > best.y)) best = h.point.clone(); } return { pos: best || a.setY(a.y - 0.3), yaw: T.yaw + yaw, sure: !!best, ...o }; };
    const Z = T.railZ ?? 6.55, P = this.perches = [find(1.25, 1.35, Z, 0.2, { red: true }), find(-2.3, 1.35, Z, -0.2), find(3.35, 1.35, Z, 0.25), find(-3.2, 1.35, Z, 0.15)].filter((p, i) => p.sure || i < 2); this.centre = T.toWorld(0, T.deckH + 3, 12);
    this.red = new Parrot(this, g, 'red', P[0]); this.blue = new Parrot(this, g, 'blue', P[1]); this.list = [this.red, this.blue]; return this;
  }
  // the arm held out: a place to land that moves with him
  arm() { const { player, rig } = this.app, o = { live: (q) => { const b = rig?.ok && rig.rt.bones; if (b) { const h = b.handR.getWorldPosition(V()), e = b.elbowR.getWorldPosition(V()); q.pos.lerpVectors(e, h, 0.72); q.pos.y += 0.045; } q.yaw = player.yaw + 0.9; }, pos: player.pos.clone().add(V(0, 1.3, 0)), yaw: player.yaw }; o.live(o); return o; }
  update(dt, env, player, cam) { const far = this.list.length && cam.distanceTo(this.centre) > 190; for (const p of this.list) { p.holder.visible = !far; if (!far || p.state !== 'perch') p.update(dt, env, player); } }
}
