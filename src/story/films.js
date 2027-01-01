// The two films, shot by shot. The words are the author's own.
import * as THREE from 'three';
import { PATH_SAMPLES } from '../world/layout.js';

const V = THREE.Vector3, mix = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;
const lane = PATH_SAMPLES[1];
const between = (x0, x1) => { const l = lane.filter(([x]) => x >= Math.min(x0, x1) && x <= Math.max(x0, x1)); return x0 < x1 ? l : [...l].reverse(); };
// a camera move between two framings; heights are above the ground or the water
const shot = (app) => {
  const g = (x, z) => Math.max(0, app.terrain.height(x, z));
  return (p0, l0, p1 = p0, l1 = l0, f0 = 40, f1 = f0, how = (u) => u) => (u, t, C) => {
    const k = how(u); C.pos.set(mix(p0[0], p1[0], k), 0, mix(p0[2], p1[2], k)); C.pos.y = p0[3] === 'abs' ? mix(p0[1], p1[1], k) : g(C.pos.x, C.pos.z) + mix(p0[1], p1[1], k);
    C.look.set(mix(l0[0], l1[0], k), mix(l0[1], l1[1], k), mix(l0[2], l1[2], k)); C.fov = mix(f0, f1, k);
  };
};
const hand = (C, t, k = 1) => { C.pos.x += Math.sin(t * 0.7) * 0.012 * k; C.pos.y += Math.sin(t * 0.93 + 1) * 0.01 * k; C.look.y += Math.sin(t * 0.61 + 2) * 0.02 * k; C.look.x += Math.sin(t * 0.47) * 0.02 * k; };   // breath in the camera

export function opening(app) {
  const S = shot(app), g = (x, z) => Math.max(0, app.terrain.height(x, z)), P = app.player, K = app.khata, F = app.factory, st = app.story, dock = app.village.dockEnd, B = st.beacon, KW = (x, y, z) => K.toWorld(x, y, z), FW = (x, y, z) => F.toWorld(x, z, y), a3 = (v) => [v.x, v.y, v.z];
  const room = (p0, l0, p1, l1, f0, f1) => { const A = a3(KW(...p0)), L = a3(KW(...l0)), A1 = a3(KW(...p1)), L1 = a3(KW(...l1)); return (u, t, C) => { C.pos.set(mix(A[0], A1[0], u), mix(A[1], A1[1], u), mix(A[2], A1[2], u)); C.look.set(mix(L[0], L1[0], u), mix(L[1], L1[1], u), mix(L[2], L1[2], u)); C.fov = mix(f0, f1, u); hand(C, t, 0.4); }; };
  const hall = (p0, l0, p1, l1, f0, f1) => { const A = FW(...p0), L = FW(...l0), A1 = FW(...p1), L1 = FW(...l1); return (u, t, C) => { C.pos.lerpVectors(A, A1, u); C.look.lerpVectors(L, L1, u); C.fov = mix(f0, f1, u); hand(C, t, 0.5); }; };
  const dusk = { hour: 18.42, season: 0, cloud: 0.4 }, night = { hour: 22.6, season: 3, rain: 0.2, cloud: 0.5 }, bp = st.beaconAt;
  const cow = () => app.animals.list.filter((c) => c.sp === 'cow').sort((x, y) => Math.hypot(x.pos.x + 118, x.pos.z - 40) - Math.hypot(y.pos.x + 118, y.pos.z - 40))[0];
  return { id: 'opening', shots: [
    { env: dusk, dark: true, cam: S([-70, 2, -14], [-100, 8, 0]), lines: [{ t: 'There are places in the world that do not ask where you have been.', voice: 'epigraph', hold: 5 }], lead: 1.4, tail: 0.6, music: 'hush' },
    // the old meadow road, into the sun
    { cut: 'black', fadeIn: 2.2, ren: { path: between(-93, -60), speed: 1.12 }, music: 'road', min: 8,
      cam: (u, t, C) => { const p = P.pos; C.pos.set(-72.2 + u * 1.2, g(-72, -15.8) + 0.62 + u * 0.35, -15.2); C.look.set(mix(-92, p.x, 0.75), g(-88, -8) + 1.9 - u * 0.4, mix(-6.4, p.z, 0.75)); C.fov = 31 - u * 2; hand(C, t); },
      dof: (u, C) => ({ focus: Math.max(4, C.pos.distanceTo(P.pos)), r: 9 }), lines: ['The road had become narrower.'] },
    { cut: 'soft', ren: { path: between(-99, -58), speed: 1.12 },
      cam: (u, t, C) => { const p = P.pos, k = 3.4 + u * 1.1; C.pos.set(p.x - 0.89 * k - 0.5, 0, p.z + 0.44 * k + 0.35); C.pos.y = g(C.pos.x, C.pos.z) + 0.42 + u * 1.7; C.look.set(p.x + 7, p.y + 1.25 + u * 0.7, p.z - 3.3); C.fov = 44; hand(C, t, 1.4); },
      dof: (u, C) => ({ focus: C.pos.distanceTo(P.pos), r: 5 }), lines: ['Ren remembered it differently. Once, two horses could walk beside one another along the old meadow road.', 'Now grass had grown between the stones, and the branches of the peach trees leaned over it.'] },
    { cut: 'soft', ren: { path: between(-66, -8), speed: 1.12 }, lines: [{ t: 'He arrived at 18:30.', hold: 3.4 }], lead: 1.5, tail: 1.6,
      cam: (u, t, C) => { const k = ss(u, 0, 1); C.pos.set(-86 - k * 5, 15.5 + k * 9, 4 + k * 8); C.look.set(-10, 6 + k * 9, -86); C.fov = 47; }, grade: { exp: 1.14 } },
    { cut: 'soft', cam: S([10, 3, -60], [-60, 300, -900], [10, 3, -60], [30, 312, -900], 21, 20), lines: ['The mountains were catching the last of the sunlight.'], music: 'valley' },
    { cut: 'soft', cam: S([42, 1.3, -119], [97.5, 9.6, -216], [47, 1.3, -121], [98.5, 11, -216], 15, 13), lines: ['Smoke rose from a chimney beside the lake.'] },
    { cut: 'soft', enter: (a, C) => { const c = C.cow = cow(); if (c) { c.state = 'graze'; c.t = 0; c.wait = 60; const q = c.pos, y = c.yaw; C.cs = [q.x + Math.sin(y) * 4.6 + Math.cos(y) * 3.4, q.z + Math.cos(y) * 4.6 - Math.sin(y) * 3.4]; } setTimeout(() => a.audio.moo?.(0.2, 0.1), 900); },
      cam: (u, t, C, a) => { const F2 = a.cinema, c = F2.cow; if (!c) return S([-110, 1.4, 36], [-120, 6, 30])(u, t, C); const [x, z] = F2.cs; C.pos.set(x, g(x, z) + 0.85 + u * 0.15, z); C.look.set(c.pos.x, c.pos.y + 1.05, c.pos.z); C.fov = 30; hand(C, t); },
      dof: (u, C, a) => ({ focus: a.cinema.cow ? C.pos.distanceTo(a.cinema.cow.pos) - 0.6 : 8, r: 8 }), lines: ['Somewhere, a cow was calling.'] },
    { cut: 'soft', cam: S([-10, 0.62, -110], [-26, 34, -300], [0, 0.5, -112], [-14, 32, -300], 60, 57), lines: ['The water was so still that the mountains seemed to continue beneath it.'], tail: 0.8 },
    // fifteen years
    { cut: 'soft', ren: { at: [dock.x, dock.z + 0.9], on: 3, yaw: Math.PI + 0.12, gaze: (t) => ({ gazePitch: -0.1 + 0.2 * ss(t, 7, 11), gazeYaw: 0.1 * Math.sin(t * 0.3) }) }, music: 'stay',
      cam: (u, t, C) => { const p = P.pos, a = 0.35 + u * 1.15, r = 3.3 - u * 0.5; C.pos.set(p.x + Math.sin(a) * r, p.y + 1.75 - u * 0.1, p.z + Math.cos(a) * r); C.look.set(p.x - 0.75 + u * 0.4, p.y + 1.55, p.z - 1.5 + u * 0.9); C.fov = 38; hand(C, t); },
      dof: (u, C) => ({ focus: C.pos.distanceTo(P.pos) - 0.1, r: 7 }), lines: [{ t: 'Fifteen years.', hold: 3 }, 'He had been gone for fifteen years.', 'He had left as a boy with a borrowed coat, a hungry stomach, and a promise to return before the peach trees flowered.', 'He returned as a man who no longer knew what he had been looking for.'], tail: 0.8 },
    // the old house
    { cut: 'soft', cam: S([81, 1.5, -193.5], [97, 5.6, -216], [83.5, 1.55, -195.5], [97.4, 5.5, -216], 40, 38), lines: ['The old house was still there.'], music: 'house' },
    { cut: 'soft', cam: room([-0.35, 1.3, -0.55], [1.22, 1.02, 2.6], [-0.1, 1.27, -0.3], [1.2, 1.02, 2.6], 38, 36), dof: (u, C) => ({ at: KW(0.75, 0.75, 2.05), r: 6 }), grade: { exp: 1.12, sat: 1.1 }, lines: ['His grandmother’s spinning wheel stood beside the window.'] },
    { cut: 'soft', cam: room([2.52, 1.36, 0.5], [3.12, 1.0, 1.18], [2.62, 1.3, 0.48], [3.12, 1.0, 1.18], 32, 29), dof: () => ({ at: st.cups.position, r: 10 }), grade: { exp: 1.12, sat: 1.1 }, lines: ['Two cups remained on the table.'] },
    { cut: 'soft', cam: room([2.95, 1.5, -0.95], [4.13, 1.0, 0.12], [3.15, 1.42, -1.05], [4.13, 1.0, 0.12], 38, 35), dof: (u, C) => ({ focus: C.pos.distanceTo(st.blanket.position), r: 8 }), grade: { exp: 1.12, sat: 1.1 }, lines: ['A woollen blanket had been folded over the chair.'] },
    { cut: 'soft', cam: room([5.45, 1.75, -1.55], [1.2, 0.95, 1.2], [4.9, 1.7, -1.75], [1.0, 1.0, 1.05], 52, 50), grade: { exp: 1.12, sat: 1.1 }, lines: ['She had kept the house much as he remembered it.', 'Perhaps she had expected him to return.', { t: 'Perhaps she had simply never stopped expecting it.', gap: 0.9 }], tail: 0.6 },
    // the lantern works
    { cut: 'soft', cam: S([132, 1.7, -46], [147, 9.8, -72], [134.5, 1.7, -47], [147, 10.6, -72], 44, 42), lines: ['Beyond the lake stood the old lantern works. Its brick chimney was weathered, but the machinery remained.'], music: null },
    { cut: 'black', enter: (a) => { a.factory.running = true; a.factory.spin = 1; }, music: 'works', grade: { exp: 1.42, sat: 1.0, vig: 0.85 }, cam: hall([5.0, 1.55, 0.35], [7.6, 1.35, -1.5], [4.4, 1.75, 0.15], [7.5, 1.5, -1.5], 44, 46), dof: () => ({ at: FW(7.4, 1.3, -1.5), r: 5 }), lines: ['He remembered the sound of its flywheel turning, the belts moving overhead,'] },
    { cut: 'soft', enter: (a) => { a.factory.running = true; a.factory.spin = 1; }, grade: { exp: 1.42, sat: 1.0, vig: 0.85 }, cam: hall([-0.2, 1.5, 3.0], [-1.1, 1.05, 0.5], [0.35, 1.45, 2.8], [-1.0, 1.05, 0.5], 42, 40), dof: () => ({ at: FW(-1, 1, 0.7), r: 6 }), lines: ['and Nao standing beside the paper press, trying to make a lantern that wouldn’t collapse in the rain.'] },
    { cut: 'soft', enter: (a) => { a.factory.running = true; a.factory.spin = 1; }, grade: { exp: 1.42, sat: 1.0, vig: 0.85 }, cam: hall([-5.2, 1.6, 2.4], [0.4, 2.55, 3.5], [-4.3, 1.62, 2.4], [1.4, 2.5, 3.5], 40, 38), dof: (u) => ({ at: FW(-1.5 + u, 2.5, 3.5), r: 9 }), lines: ['He remembered laughing at him.', { t: 'Who would need so many lanterns?', voice: 'said' }, 'Nao had answered that there would always be someone travelling in the dark.'], tail: 0.9 },
    // the ridge
    { cut: 'black', env: { hour: 18.62, season: 0, cloud: 0.4 }, enter: (a) => { a.factory.running = true; a.factory.spin = 1; }, ren: { at: [31, -103.5], yaw: Math.PI - 0.06, gaze: () => ({ gazePitch: 0.12 }) }, music: 'ridge', lead: 1.4, tail: 1,
      cam: (u, t, C) => { const p = P.pos; C.pos.set(p.x + 0.95 - u * 0.1, p.y + 1.62, p.z + 2.5 - u * 0.25); C.look.set(37, 34, -318); C.fov = 27; hand(C, t); }, dof: (u) => ({ focus: mix(2.7, 200, ss(u, 0.3, 0.62)), r: 6 }), lines: ['Ren looked towards the ridge.'] },
    // his face across the fire, and then no fire
    { cut: 'black', env: night, settle: 14, fadeIn: 1.4, ren: { at: [bp.x + 0.95, bp.z + 1.3], yaw: Math.atan2(-0.95, -1.3), gaze: (t) => ({ gazePitch: -0.02 - 0.22 * ss(t, 5.5, 8) }) }, grade: { cold: 0.08, sat: 1.12, vig: 0.85, exp: 1.12 }, enter: () => { B.set(1, true); }, tick: (dt, t, u) => { if (u > 0.5) B.set(0); }, lead: 1.6, tail: 2.8,
      cam: (u, t, C) => { C.pos.set(bp.x + 1.15 - u * 0.12, bp.y + 1.55 - u * 0.05, bp.z - 2.75 + u * 0.3); C.look.set(bp.x + 0.42, bp.y + 1.6, bp.z + 0.6); C.fov = 38; hand(C, t); }, dof: (u, C) => ({ focus: C.pos.distanceTo(P.pos) - 0.15, r: 5 }), lines: [{ t: 'It was there that he had extinguished the beacon.', hold: 5 }] },
    { cut: 'soft', ren: { at: [bp.x + 0.25, bp.z + 2.0], yaw: 0.05, gaze: (t) => ({ gazePitch: -0.06, gazeYaw: 0.12 * Math.sin(t * 0.5) }) }, grade: { cold: 0.1, sat: 1.06, vig: 0.9, exp: 2.15 }, enter: () => B.set(0, true), music: 'snow',
      cam: (u, t, C) => { const p = P.pos; C.pos.set(p.x - 1.05 + u * 0.22, p.y + 1.5, p.z + 2.25 - u * 0.15); C.look.set(p.x - 0.12, p.y + 1.52, p.z); C.fov = 33; hand(C, t); }, dof: (u, C) => ({ focus: C.pos.distanceTo(P.pos), r: 6 }), lines: ['He had followed an order. He had saved his regiment. He had received a medal.'] },
    // a light going the wrong way in the snow
    { cut: 'soft', grade: { cold: 0.08, sat: 1.12, vig: 0.95, exp: 2.0 }, tail: 3.2, lead: 1.2, enter: () => st.wisp(true),
      tick: (dt, t) => { const k = t * 0.95, x = 58 - k * 1.5, z = -196 + Math.sin(k * 0.3) * 3 + k * 0.7, f = ss(t, 8.2, 9.6); st.wispAt(x, 1.0 + Math.abs(Math.sin(k * 3.1)) * 0.05, z, (0.85 + 0.15 * Math.sin(t * 11)) * (1 - f) * (t > 6.4 && t < 6.7 ? 0.3 : 1)); }, exit: () => st.wisp(false),
      cam: (u, t, C) => { C.pos.set(61, 9.5, -238); C.look.set(51 - t * 0.5, 4.4, -194); C.fov = 30; hand(C, t); }, lines: [{ t: 'But some nights, even now, he could still see a little light moving through the snow.', hold: 6 }] },
    // the frame in his hand
    { cut: 'black', env: { hour: 18.72, season: 0, cloud: 0.42 }, settle: 8, ren: { at: [30.5, -101.5], yaw: Math.PI * 0.5 + 0.5, gaze: (t) => ({ gazePitch: -0.34, gazeYaw: -0.16 }) }, music: 'stay', enter: () => st.hold('broken', { r: -0.05, f: 0.46, d: -0.06 }), lead: 1.3, grade: { exp: 1.12 },
      cam: (u, t, C) => { const p = P.pos, y = P.yaw, fx = Math.sin(y), fz = Math.cos(y), k = ss(u, 0.24, 0.5), o = ss(u, 0.66, 0.92), h = st.heldAt, q = k - o, d = mix(2.05, 1.3, q), sd = mix(-1.0, 0.62, k); C.pos.set(p.x + fx * d - fz * sd, p.y + mix(1.5, 1.42, q), p.z + fz * d + fx * sd); C.look.set(mix(p.x + fx * 0.2, h.x, q), mix(p.y + 1.33, h.y - 0.03, q), mix(p.z + fz * 0.2, h.z, q)); C.fov = mix(40, 34, q); hand(C, t); },
      dof: (u, C) => ({ focus: C.pos.distanceTo(st.heldAt), r: mix(7, 5, u) }), lines: ['He reached into his bag and took out the broken lantern frame.', 'One of its wooden ribs was missing. The paper had long since disappeared.', 'He had carried it across fifteen years and several countries.', 'He had never known what to do with it.'], tail: 0.7 },
    { cut: 'soft', ren: { at: [-7, -60], yaw: -Math.PI * 0.5 - 0.35, gaze: () => ({ gazePitch: 0.04 }) }, enter: () => st.hold('broken', { r: 0.2, f: 0.06, d: 0.64 }), grade: { exp: 1.1 }, cam: (u, t, C) => { const p = P.pos; C.pos.set(p.x + 6.4 + u * 1.5, 0, p.z - 1.9 - u * 0.5); C.pos.y = g(C.pos.x, C.pos.z) + 0.82 + u * 0.3; C.look.set(p.x - 4, p.y + 1.75 + u * 0.3, p.z + 0.4); C.fov = 38; hand(C, t); },
      dof: (u) => ({ focus: mix(1.9, 7.2, ss(u, 0.1, 0.34)), r: 6.5 }), lines: ['The evening wind moved through the grass.', 'For the first time in a long while, Ren had nowhere else to go.', { t: 'So he stayed.', hold: 3.2, gap: 0.8 }], tail: 0.8 },
    // dusk runs down to the stars
    { cut: 'black', env: { hour: 18.95, season: 0, cloud: 0.34, drift: 0.19 }, settle: 8, music: 'stay', cam: (u, t, C) => { const k = ss(u, 0, 1); C.pos.set(6 - k * 5, 15 + k * 5, 30 + k * 8); C.look.set(-8, 24 + k * 26, -300); C.fov = 50; },
      lines: [{ t: 'And the valley, as it had always done, waited for the stars.', hold: 6 }, { t: 'Yūgure', html: '<span class="film-title">Y<span class="mac">u</span>gure</span><span class="film-sub">A light left burning</span>', voice: 'card', hold: 4.6 }], lead: 1.6, tail: 1.4 },
  ] };
}

export function lastPage(app) {
  const S = shot(app), g = (x, z) => Math.max(0, app.terrain.height(x, z)), P = app.player, F = app.factory, st = app.story, B = st.beacon, bp = st.beaconAt, FW = (x, y, z) => F.toWorld(x, z, y), dock = app.village.dockEnd;
  const pg = (t, o = {}) => ({ t, voice: 'page', ...o }), season = app.env.season;
  return { id: 'last', shots: [
    { cut: 'black', env: { hour: 19.05, season, cloud: 0.38 }, settle: 8, fadeIn: 1.6, music: 'page', ren: { at: [bp.x + 0.35, bp.z + 1.22], yaw: Math.atan2(-0.35, -1.22) - 0.1, gaze: () => ({ gazePitch: 0.02 }) }, enter: () => { B.set(0, true); st.hold('mended', { r: 0.1, f: 0.5, d: -0.06 }); }, tick: (dt, t) => { if (t > 2.6) B.set(1); }, lead: 4.6,
      cam: (u, t, C) => { C.pos.set(bp.x + 3.0 - u * 0.5, bp.y + 1.45, bp.z + 2.9 + u * 0.6); C.look.set(bp.x + 0.1, bp.y + 1.45, bp.z + 0.3); C.fov = 40; hand(C, t); }, lines: [pg('I used to think coming home meant being forgiven.')] },
    { cut: 'soft', ren: { at: [bp.x + 0.6, bp.z + 1.9], yaw: 0.25, gaze: () => ({ gazePitch: -0.08 }) }, enter: () => st.hold('mended', { r: 0.2, f: 0.34, d: 0.02 }), cam: (u, t, C) => { const p = P.pos; C.pos.set(p.x - 1.5 + u * 0.7, p.y + 1.5, p.z + 2.0); C.look.set(p.x + 0.1, p.y + 1.45, p.z - 0.3); C.fov = 38; hand(C, t); }, dof: (u, C) => ({ focus: C.pos.distanceTo(P.pos), r: 7 }),
      lines: [pg('I thought that if I travelled far enough, worked hard enough, or suffered long enough, perhaps the things I had done would become smaller.'), pg('They didn’t.', { hold: 3 })] },
    { cut: 'black', env: { hour: 22.6, season: 3, rain: 0.2, cloud: 0.5 }, settle: 14, music: 'snow', grade: { cold: 0.08, sat: 1.1, vig: 0.95, exp: 2.0 }, enter: () => { st.hold(null); B.set(1, true); }, tick: (dt, t, u) => { if (u > 0.62) B.set(0); }, lead: 1, tail: 1.8, cam: S([19, 3.4, -112], [bp.x - 3, 25, bp.z], [20, 3.8, -114], [bp.x - 2, 26, bp.z], 23, 20), lines: [pg('I still remember that winter. I still remember the light disappearing from the ridge.')] },
    { cut: 'black', env: { hour: 19.2, season, cloud: 0.38 }, settle: 10, music: 'dawn', enter: () => { B.set(1, true); st.hang(true); }, lead: 1.2, cam: (u, t, C) => { const h = st.hungAt; C.pos.set(h.x + 0.72 - u * 0.1, h.y + 0.04, h.z + 1.05 - u * 0.12); C.look.set(h.x - 0.1, h.y - 0.02, h.z); C.fov = 34; hand(C, t); }, dof: (u, C) => ({ focus: C.pos.distanceTo(st.hungAt) - 0.05, r: 10 }), lines: [pg('But today I made another lantern.')] },
    { cut: 'soft', enter: (a) => { a.factory.running = true; a.factory.spin = 1; }, grade: { exp: 1.05 }, cam: (u, t, C) => { C.pos.lerpVectors(FW(5.0, 1.6, 0.35), FW(4.5, 1.8, 0.2), u); C.look.copy(FW(7.5, 1.45, -1.5)); C.fov = 45; hand(C, t); }, dof: () => ({ at: FW(7.4, 1.3, -1.5), r: 5 }), exit: (a) => { a.factory.running = true; a.factory.spin = 1; }, lines: [pg('The old machine still turns.')] },
    { cut: 'black', env: { hour: 17.35, season: 3, cloud: 0.4 }, settle: 14, grade: { exp: 0.92 }, cam: S([-14, 1.5, -122], [2, 6, -300], [-7, 1.3, -124], [8, 6, -300], 44, 42), lines: [pg('The lake still freezes.')], lead: 0.9, tail: 0.8 },
    { cut: 'black', env: { hour: 18.1, season: 0, cloud: 0.35 }, settle: 14, cam: (u, t, C) => { C.pos.set(-57 - u * 3.2, g(-58, -22) + 1.5 + u * 0.7, -22 + u * 1.6); C.look.set(-92, g(-88, -8) + 5.2 + u * 0.8, -6.2); C.fov = 34; hand(C, t); }, lines: [pg('The peach trees will bloom again.')], lead: 0.9, tail: 0.8 },
    // someone on the ridge path, after dark, going up toward the light
    { cut: 'black', env: { hour: 21.2, season, cloud: 0.3 }, settle: 10, grade: { exp: 1.7, vig: 0.8 }, enter: () => { B.set(1, true); st.wisp(true); }, tick: (dt, t) => { const L = PATH_SAMPLES[8], i = 232 + t * 1.15, k = Math.floor(i), q = i - k, x = mix(L[k][0], L[k + 1][0], q), z = mix(L[k][1], L[k + 1][1], q); st.wispAt(x, g(x, z) + 1.05 + Math.abs(Math.sin(t * 3.0)) * 0.05, z, 0.9 + 0.1 * Math.sin(t * 12)); }, exit: () => st.wisp(false), lead: 1.8, tail: 3.2,
      cam: (u, t, C) => { C.pos.set(17 + u * 1.5, 7, -142); C.look.set(18 + u * 6, 24, -300); C.fov = 25 - u * 2; hand(C, t); }, lines: [pg('I don’t know whether Nao ever found his way home.', { hold: 5 })] },
    { cut: 'black', env: { hour: 7.6, season, cloud: 0.4 }, settle: 10, cam: S([26, 1.5, -99], [dock.x, 1.4, dock.z], [24, 1.6, -101], [dock.x - 1, 1.5, dock.z - 3], 40, 38), lines: [pg('Perhaps tomorrow I’ll go fishing again. Perhaps I’ll shake the peach trees when spring comes.')], lead: 0.9 },
    { cut: 'black', env: { hour: 20.6, season, cloud: 0.3, drift: 0.03 }, settle: 10, enter: () => { B.set(1, true); st.hang(true); }, grade: { exp: 1.2 }, lead: 1.4, tail: 1.2, cam: (u, t, C) => { const k = ss(u, 0, 1); C.pos.set(24 + k * 3, 3.2 + k * 1.2, -96 + k * 6); C.look.set(bp.x - 4, 22, bp.z); C.fov = mix(27, 32, k); }, lines: [pg('For now, I’ll leave the lantern burning.'), pg('Someone might need it.', { hold: 4.6 }), { t: 'The last page', html: '<span class="film-title small">Yūgure</span><span class="film-sub">The last page</span>', voice: 'card', hold: 4.4, gap: 0.8 }] },
  ] };
}
