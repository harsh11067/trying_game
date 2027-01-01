// The long swing under the great limb. A real pendulum: he leans and stretches at the right moment and it goes higher; left alone
// it dies away. W to work it up, S to let it down, Space to leap off at the front of it, E to stop and step down.
import * as THREE from 'three';
import { clamp } from '../core/noise.js';
import { ROPE, LIMB } from '../world/treeout.js';

const V = THREE.Vector3, G = 9.81, MAX = 0.5, SEATED = 0.245;
export function swing(A) {
  const app = A.app, T = app.treehouse, { player, rig, cam, env } = app, w = player.w, O = T.outside.sw, P = player.pos, yaw = T.yaw, f = new V(Math.sin(yaw), 0, Math.cos(yaw)), x = new V(f.z, 0, -f.x), top = T.toWorld(LIMB.x, T.deckH + LIMB.y, LIMB.z), from = P.clone(), root = new V(), d = new V(), pole = new V(), at = new V();
  let t = 0, phase = 'in', lean = 0, creak = 0, last = 0, legs = 0; O.ridden = true; O.tw = 0; player.locked = true; player.auto = null; player.vel.set(0, 0); w.root.rotation.order = 'YXZ';
  const seat = () => { d.copy(f).multiplyScalar(Math.sin(O.a)).setY(-Math.cos(O.a)); return at.copy(top).addScaledVector(d, ROPE); };      // the way down the ropes, and the seat at the end of them
  const hands = (k) => { if (!rig?.ok) return; const s = seat(), H = (g) => ({ p: new V().copy(s).addScaledVector(d, -0.78).addScaledVector(x, 0.26 * g).addScaledVector(f, 0.03), pole: pole.clone().set(-f.x * 0.5 + x.x * g, -0.7, -f.z * 0.5 + x.z * g), w: k, curl: 1.3 }); rig.hands = { L: H(1), R: H(-1) }; };
  const done = () => { O.ridden = false; O.v *= 0.6; w.root.rotation.x = 0; w.bend = 0; w.kick = 0; if (rig) rig.hands = null; player.locked = false; A.active = null; A.showPrompt(null); };
  let leave = false; A.active = {
    kind: 'swing', resting: true, label: 'on the long swing', exitText: 'Step down (W higher, Space to leap off)', get angle() { return O.a; }, get phase() { return phase; },
    update: (dt, input) => {
      t += dt; if (t > 0.12 && (input.hit('e') || input.hit('escape'))) leave = true; w.speed = 0; const up = input.down('w') || input.down('arrowup'), dn = input.down('s') || input.down('arrowdown'), n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
      const drive = phase !== 'on' ? 0 : up ? 1 : dn ? -1 : t < 9 ? 0.55 : 0;      // (he gets it going himself, to begin with)
      for (let i = 0; i < n; i++) { const amp = Math.sqrt(O.a * O.a + O.v * O.v * ROPE / G), go = drive > 0 ? drive * 0.42 * (1 - amp / MAX) * Math.sign(O.v || 1) : 0; O.v += (-G / ROPE * Math.sin(O.a) + go * (Math.abs(O.v) > 0.02 || amp < 0.05 ? 1 : 0) - (drive < 0 || phase === 'stop' ? 0.75 : 0.035) * O.v) * h; O.a = clamp(O.a + O.v * h, -MAX, MAX); }
      // out in front he lies back with his legs stretched; coming back he folds forward and tucks them under
      const fw = O.v / (Math.sqrt(G / ROPE) * 0.35); lean += (clamp(fw, -1, 1) - lean) * Math.min(1, dt * 3.2); w.kick = lean; w.bend = -0.24 * lean - 0.02; const s = seat(), a = O.a; root.copy(s).addScaledVector(d, SEATED).addScaledVector(f, -0.07 * Math.cos(a));
      if (phase === 'in') { const k = Math.min(1, t / 0.9), e = k * k * (3 - 2 * k); O.a *= 1 - Math.min(1, dt * 5); O.v *= 1 - Math.min(1, dt * 5); P.lerpVectors(from, root, e); player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 9); if (k > 0.2) w.setMode('dangle'); hands(e); if (k >= 1) { phase = 'on'; t = 0; O.v = -0.3; player.yaw = yaw; A.toast('The rope creaks on the limb. W to swing higher, Space to leap off at the front.', 5); } return; }
      P.copy(root); player.yaw = yaw; w.setMode('dangle'); w.root.rotation.x = -a * 0.92; hands(1); if (O.v * last < 0) { app.audio?.fx?.('creak', { vol: 0.1 + 0.14 * Math.abs(a) / MAX, rate: 0.72 + Math.random() * 0.12, rev: 0.05 }); if (Math.abs(a) > 0.3 && a > 0) app.audio?.fx?.('swish', { vol: 0.06, rate: 0.8 }); } last = O.v || last;
      if (phase === 'on' && t > 0.6 && input.hit(' ') && O.a > -0.05) { const sp = O.v * ROPE, vx = Math.max(1.2, sp * Math.cos(a)), vy = Math.max(1.2, sp * Math.sin(a) + 2.1); done(); w.setMode('move'); player.air = { t: 0, T: 0.9, vx: f.x * vx, vz: f.z * vx, moving: true, tuck: 0.35, lead: 1, H: 0.5 }; player.vy = vy; app.audio?.whoosh?.(); return; }
      if (phase === 'on' && t > 0.6 && leave) { phase = 'stop'; t = 0; }
      if (phase === 'stop' && ((Math.abs(O.a) < 0.05 && Math.abs(O.v) < 0.09) || t > 7)) { phase = 'off'; t = 0; from.copy(P); }
      if (phase === 'off') { const k = Math.min(1, t / 0.8), e = k * k * (3 - 2 * k), g = T.spots.swing.approach; O.a *= 1 - Math.min(1, dt * 6); O.v *= 0.9; P.lerpVectors(root, g, e); w.root.rotation.x = 0; hands(1 - Math.min(1, k * 2)); if (k > 0.3) w.setMode('idle'); if (k >= 1) { P.copy(g); done(); } }
    },
  };
}
