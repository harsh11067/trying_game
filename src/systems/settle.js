// How he puts himself somewhere: down on to a seat, up a ladder, up the tower. In all three his feet and hands are where the
// thing is (rig.plant, rig.hands) while the body moves over them, so nothing slides and nothing passes through anything.
import * as THREE from 'three';
import { clamp, dampAngle } from '../core/noise.js';

const V = THREE.Vector3, ease = (k) => k * k * (3 - 2 * k), UP = new V(0, 1, 0), KEYS = ['w', 'a', 's', 'd'];
const SEAT = 0.24, HOLD = 0.46;                 // the root below the top of the seat; his feet, standing before it, in front of its middle
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const floorAt = (app, x, z, y) => { const h = app.terrain.height(x, z), s = app.colliders.surfaceHeight(x, z, y, 0.45); return s && s.y > h ? s.y : h; };

// walks him to a point on the flat (kept out of things on the way); true once he is there, or cannot get any nearer
function walker(app, to, pace = 1.35) {
  const p = app.player, q = new V(); let t = 0, held = 0;
  return (dt) => {
    const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz); t += dt; if (d < 0.05 || t > 4 || held > 0.5) return true;
    const sp = Math.min(pace, 0.5 + d * 3, 0.4 + t * 5), s = Math.min(d, sp * dt); q.set(p.pos.x + dx / d * s, p.pos.y, p.pos.z + dz / d * s); app.colliders.resolve(q, 0.26, p.pos.y);
    const got = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); held = got < s * 0.3 ? held + dt : 0; p.pos.set(q.x, floorAt(app, q.x, q.z, p.pos.y), q.z);
    if (d > 0.32) p.yaw = dampAngle(p.yaw, Math.atan2(dx, dz), 9, dt); p.w.setMode('move'); p.w.speed = sp; return false;
  };
}
// turning on the spot is two or three small steps, not a spin
function turner(app, yaw) { const p = app.player; let t = 0; return (dt) => { const by = turnTo(p.yaw, yaw), a = Math.abs(by); t += dt; if (a < 0.03 || t > 2.5) { p.yaw = yaw; p.w.speed = 0; p.w.setMode('idle'); return true; } p.yaw += Math.sign(by) * Math.min(a, dt * Math.min(4.2, 0.7 + a * 3.2, 0.8 + t * 9)); p.w.setMode(a > 0.3 ? 'move' : 'idle'); p.w.speed = a > 0.3 ? 0.75 : 0; return false; }; }

export function sit(A, o) {
  const { player, birds, cam, rig } = A.app, app = A.app, w = player.w, P = player.pos, f = o.facing, fx = Math.sin(f), fz = Math.cos(f), dangle = o.mode === 'dangle', seat = o.seat;
  player.locked = true; player.auto = null; player.vel.set(0, 0);
  const root = seat.clone(); root.y -= SEAT; const set = 0.08 - clamp(0.3 - (o.back ?? 0.5), 0, 0.06); root.x -= fx * set; root.z -= fz * set;      // (a back close behind him puts him a little forward)
  // where he stands to sit down: before the seat, if there is room there; else where one gets at it from (a chair drawn up to a table)
  const stand = new V(seat.x + fx * HOLD, P.y, seat.z + fz * HOLD); let front = !dangle;
  if (front) { const q = stand.clone(); app.colliders.resolve(q, 0.26, P.y); const dx = q.x - stand.x, dz = q.z - stand.z, side = Math.abs(dx * fz - dz * fx), on = dx * fx + dz * fz, y = floorAt(app, q.x, q.z, P.y + 0.1); if (side > 0.16 || on < -0.12 || on > 0.34 || Math.abs(y - P.y) > 0.55) front = false; else stand.copy(q).setY(y); }
  if (!front) stand.copy(o.from || P); if (!front && Math.hypot(stand.x - P.x, stand.z - P.z) > 2.6) stand.copy(P);
  // the floor before the seat: his feet rest there if they reach it
  const rest = ['L', 'R'].map((s) => { const k = s === 'L' ? 1 : -1, x = seat.x + fx * 0.4 + fz * 0.115 * k, z = seat.z + fz * 0.4 - fx * 0.115 * k; return new V(x, floorAt(app, x, z, seat.y - 0.1), z); });
  const drop = seat.y - Math.max(rest[0].y, rest[1].y), grounded = !dangle && drop < 0.6 && drop > 0.12;
  const go = walker(app, stand), turn = turner(app, f), at = [new V(), new V()], from = new V();
  let t = 0, lift = 0, phase = 'walk', birdCheck = 0, clip = false, plants = null, wait = 0; const landed = new Set();
  if (o.shot) cam.setShot(o.shot);
  if (o.perches && birds) birds.setSeat(o.perches);
  const plant = () => { if (!rig?.ok) return; plants = rig.plant = { L: { p: at[0].clone(), yaw: f + 0.07, pitch: 0, w: 1 }, R: { p: at[1].clone(), yaw: f - 0.07, pitch: 0, w: 1 } }; };
  const feet = (dt, a, b, k, w1 = 1) => { if (!plants) return; ['L', 'R'].forEach((s, i) => { const g = plants[s], u = clamp((k - (i ? 0.42 : 0.12)) / 0.42, 0, 1), e = ease(u), far = a[i].distanceTo(b[i]); g.p.lerpVectors(a[i], b[i], e).y += Math.sin(e * Math.PI) * Math.min(0.13, far * 0.35); g.w = w1; }); };
  const hands = (k) => { if (!rig?.ok) return; if (k < 0.01) { rig.hands = null; return; } const y = seat.y + 0.03, b = -0.12, H = (s) => ({ p: new V(seat.x + fx * b + fz * 0.27 * s, y, seat.z + fz * b - fx * 0.27 * s), pole: new V(-fx, 0.2, -fz), w: k, curl: 0.25 }); rig.hands = { L: H(1), R: H(-1) }; };
  let lapW = 0; const lap = (k) => { if (!rig?.ok) return; lapW += (k - lapW) * 0.12; if (lapW < 0.01) { if (k === 0) rig.hands = null; return; } const H = (s) => ({ p: new V(seat.x + fx * 0.2 + fz * 0.125 * s, seat.y + 0.235, seat.z + fz * 0.2 - fx * 0.125 * s), pole: new V(fz * s - fx * 0.6, -0.4, -fx * s - fz * 0.6), w: lapW, curl: 0.3 }); rig.hands = { L: H(1), R: H(-1) }; };
  const leaveKeys = (input) => input.hit('e') || input.hit('escape') || KEYS.some((k) => input.down(k));
  const done = () => { player.locked = false; w.bend = 0; if (rig) rig.hands = null; rig?.unplant(0.3); A.gaze = null; A.active = null; };
  A.active = {
    kind: 'sit', resting: true, relax: o.relax, label: o.label || (o.relax ? 'time drifts by…' : 'watching the birds'), exitText: 'Stand up', get phase() { return phase; },
    update: (dt, input) => {
      t += dt;
      if (phase === 'walk') { if (go(dt)) { phase = 'turn'; w.speed = 0; } return; }
      if (phase === 'turn') { if (!turn(dt)) return; phase = 'in'; t = 0; from.copy(P); if (!dangle && rig?.ok) { rig.footAt('L', at[0]); rig.footAt('R', at[1]); plant(); } else if (dangle) w.crouch?.(0.22); return; }
      if (phase === 'in') {
        const T = dangle ? 1.15 : 1.2, k = Math.min(1, t / T);
        if (dangle) {      // hands behind him on the limb, a push, and he is up on it
          const e = ease(clamp((k - 0.2) / 0.62, 0, 1)); P.lerpVectors(from, root, e); P.y = THREE.MathUtils.lerp(from.y, root.y, ease(clamp((k - 0.16) / 0.5, 0, 1))) + Math.sin(e * Math.PI) * 0.16; if (k > 0.3) w.setMode('dangle'); hands(Math.sin(Math.min(1, k / 0.92) * Math.PI) ** 0.6 * (k < 0.98 ? 1 : 0));
        } else {           // back and down over his own feet, bent forward for the balance of it
          const e = ease(clamp(k / 0.92, 0, 1)); P.lerpVectors(from, root, e); w.bend = Math.sin(Math.PI * ease(k)) * 0.62; if (k > 0.1) w.setMode('sit'); feet(dt, at, grounded ? rest : at, k, grounded ? 1 : 1 - ease(clamp((k - 0.25) / 0.5, 0, 1)));
        }
        player.yaw = f; w.speed = 0; if (k >= 1) { phase = 'sit'; t = 0; w.bend = 0; hands(0); if (!grounded) { rig?.unplant(0.2); plants = null; } } return;
      }
      if (phase === 'sit') {
        if (!dangle) lap(clip ? 0 : ease(clamp(t / 0.7, 0, 1)));
        P.copy(root); P.y += (lift += ((clip ? 0.025 : 0) - lift) * Math.min(1, dt * 2)); player.yaw = f; w.setMode(o.mode);
        if (o.relax) app.env.timeScale = 26;
        // on the bench: leaned back, hands behind his head, legs crossed (anchored to the seat)
        if (o.relax && !o.plain && !clip && t > 0.7 && rig?.has('sitPose')) { clip = true; rig.upright = o.recline ?? 0.34 + clamp((0.46 - (o.back ?? 0.46)) / 0.5, 0, 0.5); rig.sole = drop > 0.12 && drop < 0.75 ? Math.max(rest[0].y, rest[1].y) : null; rig.play('sitPose', { fade: 1.4 }); }
        if (plants) { const k = clip ? 0 : 1; for (const s of ['L', 'R']) plants[s].w += (k - plants[s].w) * Math.min(1, dt * 3); }
        let gy, gp;                  // his eyes go to the nearest robin if one is close, else drift across the view
        if (birds) {
          let best = null, bd = 9; for (const r of birds.robins) { const d = r.holder.position.distanceTo(P); if (d < bd) { bd = d; best = r; } }
          if (best) { const v = best.holder.position.clone().sub(P); gy = clamp(turnTo(f, Math.atan2(v.x, v.z)), -1.1, 1.1); gp = clamp(Math.atan2(v.y - 1, Math.hypot(v.x, v.z)), -0.5, 0.6); }
          if ((birdCheck -= dt) <= 0 && o.perches) { birdCheck = 0.5; for (const r of birds.robins) if (r.state === 'perch' && birds.focusSeat?.includes(r.perch) && !landed.has(r)) { landed.add(r); A.journal.birds++; A.renderJournal(); A.toast(A.journal.birds === 1 ? 'A robin lands beside you.' : 'Another robin comes to sit with you.'); } }
        }
        A.gaze = { gazeYaw: gy, gazePitch: gp };
        if (o.after && !o.after.done && t > o.after.t) { o.after.done = true; o.after.fn(); }
        o.each?.(dt, t);
        if ((A.active?.leave || leaveKeys(input)) && t > 0.4) { phase = 'out'; t = 0; wait = clip ? 0.5 : 0; app.env.timeScale = 1; cam.clearShot(); birds?.setSeat(null); if (clip) rig.stop(0.6); A.gaze = {}; }
        return;
      }
      if (!dangle && lapW) lap(0);
      // up again: the feet drawn in, forward over them, and the legs do it
      if (wait > 0) { wait -= dt; t = 0; if (plants) for (const s of ['L', 'R']) plants[s].w = Math.min(1, plants[s].w + dt * 2.2); return; }
      const T = dangle ? 0.95 : 1.05, k = Math.min(1, t / T), e = ease(clamp(k / 0.95, 0, 1)), a = grounded ? rest : at, b = at;
      if (dangle) { P.lerpVectors(root, stand, e); P.y = THREE.MathUtils.lerp(root.y, stand.y, ease(clamp((k - 0.2) / 0.7, 0, 1))) + Math.sin(e * Math.PI) * 0.12; hands(Math.sin(Math.min(1, k / 0.6) * Math.PI)); if (k > 0.45) w.setMode('idle'); }
      else { if (!plants && rig?.ok) { plant(); } P.lerpVectors(root, stand, e); w.bend = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.6; if (k > 0.24) w.setMode('idle'); feet(dt, a, b, k, grounded ? 1 : ease(clamp((k - 0.2) / 0.5, 0, 1))); }
      if (k >= 1) { P.copy(stand); done(); }
    },
  };
  if (o.toast) A.toast(o.toast, 3.5); else if (o.relax) A.toast('You sit and let the evening drift by.', 3);
}

// A ladder. L: base (the middle of the lowest rung), step (from a rung to the next), yaw (the way he faces on it), half (its half
// width), foot (where he stands to start), top (metres from its foot to the floor above), exit (where he steps off).
// Hand and opposite foot go together, two rungs at a time, one pair after the other; the body rises a rung with each.
export function ladder(A, L, up, then, o = {}) {
  const up0 = up; if (!A.ladderTold) { A.ladderTold = true; A.toast(up ? 'S and he comes back down.' : 'W and he goes back up.', 3); }
  const app = A.app, { player, rig, audio } = app, w = player.w, P = player.pos, rise = L.step.y, F = new V(Math.sin(L.yaw), 0, Math.cos(L.yaw)), X = new V(F.z, 0, -F.x), gap = L.step.length(), over = Math.max(3, Math.round(1.5 / gap - 1));
  const last = Math.floor((L.foot.y + L.top - L.base.y) / rise + 0.05), body = (i, out) => out.copy(L.base).addScaledVector(L.step, i).addScaledVector(F, -0.33).setY(Math.max(L.foot.y, L.base.y + rise * i + 0.02));
  const T = o.pace || 0.4, a = new V(), b = new V(), ground = (s) => new V().copy(L.foot).addScaledVector(X, s * 0.1).addScaledVector(F, 0.05), rungF = (i, s) => (i < 0 ? ground(s) : new V().copy(L.base).addScaledVector(L.step, i).addScaledVector(X, s * 0.1).addScaledVector(F, -0.1).addScaledVector(UP, 0.02));
  const rungH = (i, s) => new V().copy(L.base).addScaledVector(L.step, i).addScaledVector(X, s * L.half).addScaledVector(F, -0.03), pole = (s) => new V(X.x * s * 0.8, -0.6, X.z * s * 0.8);
  // rung each limb is on after step n (n = -1: on the floor). Even steps: right foot and left hand
  const footAt = (n, right) => { let k = n; while (k >= 0 && (k % 2 === 0) !== right) k--; return k; }, handAt = (n, right) => over + footAt(n, !right) + (footAt(n, !right) < 0 ? (right ? 0 : 1) : 0);
  let back = false, phase = 'go', n = up ? -1 : last + 1, t = 0, go = walker(app, up ? L.foot : L.exit), turn = turner(app, L.yaw), from = new V(), y0 = 0, plants = null;
  player.locked = true; player.auto = null; player.vel.set(0, 0);
  const limbs = (n0, n1, k) => {
    if (!rig?.ok) return; const e = ease(k); rig.noFeet = true; plants ||= rig.plant = { L: { p: new V(), yaw: L.yaw, pitch: 0, w: 0 }, R: { p: new V(), yaw: L.yaw, pitch: 0, w: 0 } }; rig.hands ||= { L: { p: new V(), w: 0, curl: 1.2 }, R: { p: new V(), w: 0, curl: 1.2 } };
    for (const s of ['L', 'R']) {
      const r = s === 'R', sg = r ? -1 : 1, i0 = footAt(n0, r), i1 = footAt(n1, r), h0 = handAt(n0, r), h1 = handAt(n1, r), g = plants[s], h = rig.hands[s];
      g.p.lerpVectors(rungF(i0, sg), rungF(i1, sg), e); if (i0 !== i1) g.p.addScaledVector(F, -0.1 * Math.sin(e * Math.PI)); g.pitch = i1 < 0 ? 0 : -0.12; h.p.lerpVectors(rungH(h0, sg), rungH(h1, sg), e); if (h0 !== h1) h.p.addScaledVector(F, -0.09 * Math.sin(e * Math.PI)); h.pole = pole(sg); h.curl = h0 !== h1 ? 1.25 - 0.8 * Math.sin(e * Math.PI) : 1.25;
    }
  };
  const grip = (k) => { if (plants && rig.hands) for (const s of ['L', 'R']) { plants[s].w = k; rig.hands[s].w = k; } };
  A.active = {
    kind: 'ladder', resting: true, get step() { return n; },
    update: (dt, input) => {
      t += dt; w.speed = 0;
      if (phase === 'climb' && input && (up ? input.hit('s') || input.hit('arrowdown') : input.hit('w') || input.hit('arrowup'))) back = true;
      if (phase === 'go') { if (!go(dt)) return; if (!turn(dt)) return; phase = 'on'; t = 0; from.copy(P); y0 = player.yaw; return; }
      w.setMode('idle'); player.yaw = L.yaw;
      if (phase === 'on') {      // hands to the rungs (or, at the top, backwards over the edge on to them)
        const k = Math.min(1, t / (up ? 0.45 : 0.8)), e = ease(k); limbs(n, n, 1); grip(ease(clamp(k * 1.4 - 0.4 * !up, 0, 1))); if (up) body(-1, a).setY(L.foot.y); else body(last, a); P.lerpVectors(from, a, e); if (!up) P.y = THREE.MathUtils.lerp(from.y, a.y, ease(clamp(k * 1.5 - 0.5, 0, 1)));
        if (k >= 1) { phase = 'climb'; t = 0; if (up) n = -1; else n = last + 1; } return;
      }
      if (phase === 'climb') {
        const n1 = n + (up ? 1 : -1), k = Math.min(1, t / T); limbs(n, n1, k); grip(1); body(n - 1, a); body(n1 - 1, b); if (n - 1 < -0.5) a.y = Math.max(a.y, L.foot.y); P.lerpVectors(a, b, ease(clamp(k * 1.1 - 0.05, 0, 1)));
        if (k >= 1) { t = 0; n = n1; if (back) { back = false; up = !up; } audio?.step?.(L.metal ? 'iron' : 'wood', 1.1, 0.8); if (up ? n - 1 >= last : n <= -1) { phase = 'off'; from.copy(P); } } return;
      }
      // off it: a stride on to the floor above, or a step back from its foot
      const k = Math.min(1, t / (up ? 0.85 : 0.4)), e = ease(k), to = up ? L.exit : L.foot; grip(1 - ease(clamp(k * 2.2, 0, 1))); P.lerpVectors(from, to, e); if (up) P.y = THREE.MathUtils.lerp(from.y, to.y, ease(clamp(k * 1.8, 0, 1))) + Math.sin(k * Math.PI) * 0.05; if (k > 0.3 && up) { w.setMode('move'); w.speed = 1.1; }
      if (k >= 1) { P.copy(to); if (rig) { rig.hands = null; rig.noFeet = false; rig.unplant(0.15); } w.speed = 0; w.setMode('idle'); player.locked = false; A.active = null; A.showPrompt(null); if (up === up0) then?.(); }
    },
  };
}

// Walking at a ladder is asking to climb it: over the edge at its top, or up against its foot. True once he has set off.
export function stepOn(A, L, dt, input, then) {
  const { player } = A.app, P = player.pos, F = [Math.sin(L.yaw), Math.cos(L.yaw)], top = L.foot.y + L.top, high = Math.abs(P.y - top) < 0.5, low = Math.abs(P.y - L.foot.y) < 0.5, q = high ? L.exit : L.foot;
  if ((!high && !low) || player.air || Math.hypot(P.x - q.x, P.z - q.z) > (high ? 1.0 : 0.55)) { L.ask = 0; return false; }
  const w = player.wish, to = w ? (w.x * F[0] + w.z * F[1]) * (high ? -1 : 1) : 0, past = high ? 0.2 : 0.3; L.ask = w && to > (high ? 0.6 : 0.88) ? (L.ask || 0) + dt : 0;
  if (L.ask < past) return false; L.ask = 0; A.showPrompt(null); ladder(A, L, !high, !high ? then : undefined); return true;
}

// Up the tower to the gallery, or down it to the yard, all of it on his own feet: through the door, round the stair, up the
// ladder, out under the lantern. Any key of his own and he has himself back.
export function tower(A, up) {
  const app = A.app, { player, lighthouse: lh } = app, S = lh.spots, P = player.pos, near = (q, r) => Math.hypot(q.x - P.x, q.z - P.z) < r;
  const run = (list, then) => {
    let i = 0, t = 0, best = 1e9, held = 0; player.locked = false;
    const stop = (msg) => { player.auto = null; A.active = null; A.showPrompt(null); if (msg) A.toast(msg, 3.5); };
    A.active = {
      kind: 'tower', label: up ? 'climbing the tower' : 'going down', exitText: 'Stop here',
      update: (dt, input) => {
        t += dt; if (KEYS.some((k) => input.down(k))) return stop('You take it from here.'); if (input.hit('escape') || (input.hit('e') && t > 0.3)) return stop();
        let g = list[i]; while (g && (g.stair ? !!g.end() : near(g, g.r || 0.32))) { i++; g = list[i]; best = 1e9; held = 0; } if (!g) { stop(); return then?.(); }
        const q = g.stair ? lh.stairAhead(P, up) : g, dx = q.x - P.x, dz = q.z - P.z, d = Math.hypot(dx, dz) || 1; player.auto = { dx: dx / d, dz: dz / d, speed: g.stair ? 1.9 : 1.6 };
        if (!g.stair) { if (d < best - 0.05) { best = d; held = 0; } else if ((held += dt) > 1.6) { if (d < 1.1) { i++; best = 1e9; held = 0; } else stop('Something is in the way. You stop.'); } }
      },
    };
  };
  const h = () => lh.towerLocal(P).h, Q = (v, r) => Object.assign(v.clone(), { r }), stair = { stair: true, end: () => (up ? h() > lh.levels.watch - 0.03 : h() < lh.levels.floor + 0.1) }, door = lh.galleryAt(-90, 1.12), out = lh.galleryAt(-90, 2.17);
  const high = lh.onGallery(P) && !lh.inLantern(P), top = high || lh.inLantern(P), shaft = lh.inShaft(P);
  if (up) {
    const list = shaft ? [] : [Q(S.yardOut, 0.5), Q(S.yardIn, 0.35)]; if (h() < lh.levels.floor + 0.5) list.push(Q(S.stairFoot, 0.3)); list.push(stair, Q(S.ladder.foot, 0.12));
    const last = () => run([Q(door, 0.3), Q(out, 0.1), ...[-68, -46, -24, -2, 18].map((u) => Q(lh.galleryAt(u, 2.17), 0.3)), Q(lh.telescope.stand, 0.35)], () => A.toast(app.env.lampFactor > 0.3 ? 'The gallery. The beam goes round over your head; below it, the dark, and the sea breathing.' : 'The gallery, sixteen metres up on the top of the hill. The whole island, and the whole sea. And the telescope.', 5));
    if (top) return last(); run(list, () => ladder(A, S.ladder, true, last));
  } else {
    const at = lh.towerLocal(P).u, back = []; if (high) for (let u = Math.trunc(((at + 270) % 360 - 180) / 22) * 22, s = Math.sign(u); Math.abs(u) > 11; u -= 22 * s) back.push(Q(lh.galleryAt(u - 90, 2.17), 0.3));      // round the gallery to the door, clear of the lantern's corners
    const list = high ? [...back, Q(out, 0.12), Q(door, 0.3), Q(S.ladder.exit, 0.3)] : [], rest = () => run([stair, Q(S.stairFoot, 0.35), Q(S.yardIn, 0.35), Q(S.yardOut, 0.5)], () => A.toast('Out into the yard, and the wind.', 3));
    if (top) run(list, () => ladder(A, S.ladder, false, rest)); else rest();
  }
}
