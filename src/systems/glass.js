// The big brass telescope on the lighthouse gallery. He swings it where he likes, all the way round: the eye goes round the rail
// with it, so nothing of the tower is ever in the way. Whatever comes into the middle of the glass is named, with how far off it is.
import * as THREE from 'three';
import { clamp, damp } from '../core/noise.js';
import * as L from '../world/layout.js';

const V = THREE.Vector3, TAU = Math.PI * 2, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const css = 'position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .7s ease;';
function glassEl() {
  const d = document.createElement('div'); d.id = 'glass'; d.style.cssText = css + 'background:radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 0, rgba(0,0,0,0) 37vmin, rgba(24,14,6,.28) 40vmin, rgba(8,6,4,.86) 41.6vmin, #050403 43vmin)';
  d.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:84vmin;height:84vmin;transform:translate(-50%,-50%);border-radius:50%;box-shadow:inset 0 0 3vmin .4vmin rgba(150,190,255,.07),inset 0 0 9vmin rgba(0,0,0,.35)"></div><p style="position:absolute;left:50%;bottom:calc(50% - 33vmin);transform:translateX(-50%);margin:0;max-width:54vmin;text-align:center;color:#f2e9d8;font-size:15px;line-height:1.35;text-shadow:0 1px 6px #000,0 0 2px #000;transition:opacity .35s"></p><p style="position:absolute;right:28px;bottom:26px;margin:0;color:#cdbfa8;font-size:14px;line-height:1.6;text-align:right">Mouse or WASD to look round<br>Wheel to draw it nearer<br>Space for the next ship<br>E to step back</p>';
  document.body.appendChild(d); return { d, name: d.children[1], help: d.children[2] };
}

export function telescope(A) {
  const app = A.app, { player, cam, lighthouse: lh, ships, env, terrain, audio, input } = app, T = lh.telescope, canvas = document.querySelector('canvas'), S = lh.spots;
  const el = A.glass ||= glassEl(), eyeY = T.eye.y + 0.12, axis = lh.axis, eye = new V(), dir = new V(), look = new V(), tmp = new V(), at = new V();
  const at2 = (x, z, up = 4) => new V(x, Math.max(0, terrain.height(x, z)) + up, z);
  const places = [['The treehouse', at2(L.TREEHOUSE.x, L.TREEHOUSE.z, 9)], ['Mirror Lake', at2(10, -168, 0)], ['The lantern works', at2(L.FACTORY.x, L.FACTORY.z, 7)], ['Grandma’s house', at2(L.KHATA.x, L.KHATA.z, 3)], ['The ridge lookout', at2(L.HIKE.lookout.x, L.HIKE.lookout.z, 3)], ['The cattle barn', at2(L.BARN.x, L.BARN.z, 4)], ['The great cedar', at2(L.CEDAR_WOOD.x, L.CEDAR_WOOD.z, 26)], ['The islet', at2(L.ISLE.x, L.ISLE.z, 2)], ['The dock', at2(L.DOCK.x, L.DOCK.z - 8, 1)], ['The orchard', at2(-88, 82, 3)], ['The south cove', at2(L.COVE.x, L.COVE.z, 1)], ...L.CABINS.map((c) => [c.kind === 'farm' ? 'A farmhouse' : 'A hut', at2(c.x, c.z, 3)])];
  const list = ships?.inView(T.pivot) || []; let idx = -1, chase = null, t = 0, fov = 7, f = 9, blur = 0.6, hold = 0, said = null, dist = 400, closed = false, airWas = app.film?.airK;
  let yaw = T.yaw + lh.yaw, pitch = -0.02, vy = 0, vp = 0; const view = { yaw: cam.yaw, pitch: cam.pitch };
  let leave = false; const shot = { pos: new V(), look: new V(), fov: 9 }, bearing = (p) => { tmp.subVectors(p, eye); return [Math.atan2(tmp.x, tmp.z), Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z))]; };
  const place = () => { eye.set(axis.x + Math.sin(yaw) * 2.98, eyeY, axis.z + Math.cos(yaw) * 2.98); }; place();
  const next = () => { if (!list.length) { A.toast('Only the sea, all the way to the haze. No sails today.', 4); return; } idx = (idx + 1) % list.length; chase = list[idx]; hold = 0; audio?.fx?.('pawl', { vol: 0.12, rate: 1.3 }); A.toast(ships.describe(chase, T.pivot, env.lampFactor > 0.35), 6); };
  player.locked = true; player.vel.set(0, 0); player.w.speed = 0; player.w.setMode('idle'); if (list.length) next();
  setTimeout(() => { if (!closed) el.d.style.opacity = '1'; }, 420); try { canvas?.requestPointerLock?.()?.catch?.(() => {}); } catch { /* it can be dragged instead */ }
  const end = () => { if (closed) return; closed = true; el.d.style.opacity = '0'; el.name.style.opacity = '0'; if (document.pointerLockElement) document.exitPointerLock(); cam.clearShot(); cam.shotW = 0; cam.yaw = view.yaw; cam.pitch = view.pitch; app.lodAt = null; app.lensHeld = false; if (app.film) app.film.airK = airWas; player.locked = false; A.active = null; A.showPrompt(null); if (T.obj) { T.obj.rotation.set(0, T.yaw0, 0); T.obj.visible = true; } };
  A.active = {
    kind: 'telescope', resting: true, label: 'at the telescope', holdShot: true, end, get aim() { return { yaw, pitch, fov: f, name: said, dist }; }, set aim(o) { if (o.yaw != null) yaw = o.yaw; if (o.pitch != null) pitch = o.pitch; if (o.fov) fov = o.fov; chase = null; }, places,
    update: (dt) => {
      t += dt; if (t > 0.12 && (input.hit('e') || input.hit('escape'))) leave = true; if (leave && t > 0.5) return end();      // (a press while he is still bending to the eyepiece is kept)
      if (t < 0.42) { player.pos.lerp(T.stand, Math.min(1, dt * 8)); player.yaw += wrap(T.facing - player.yaw) * Math.min(1, dt * 8); return; } player.pos.copy(T.stand); player.yaw = T.facing;
      const key = (a, b) => (input.down(a) || input.down(b) ? 1 : 0), kx = key('a', 'arrowleft') - key('d', 'arrowright'), ky = key('w', 'arrowup') - key('s', 'arrowdown'), mx = input.mdx, my = input.mdy, fine = f / 50;
      if (input.hit(' ')) next(); if (kx || ky || Math.abs(mx) + Math.abs(my) > 1) chase = null;
      const wh = (input.wheel || 0) + (key('+', '=') ? -dt * 5 : 0) + (key('-', '_') ? dt * 5 : 0); if (wh) { fov = clamp(fov * Math.exp(wh * 0.13), 1.5, 16); blur = Math.min(1, blur + Math.abs(wh) * 0.16); }
      vy = damp(vy, kx * fine * 0.85, 6, dt); vp = damp(vp, ky * fine * 0.7, 6, dt); yaw += vy * dt - mx * 0.0032 * fine * 2; pitch += vp * dt - my * 0.0032 * fine * 2;
      if (chase) { ships.aim(chase, at); const [a, b] = bearing(at), k = 1 - Math.exp(-dt * Math.min(3.4, 0.6 + hold * 2.4)); hold += dt; yaw += wrap(a - yaw) * k; pitch += (b - pitch) * k; }
      yaw = wrap(yaw); pitch = clamp(pitch, -0.75, 0.6); place(); f = damp(f, fov, 7, dt); blur = damp(blur, 0, 2.2, dt);
      // held in two hands in the wind: it is never quite still, and less so drawn out long
      const e = env.elapsed, sway = 0.00022 * (1 + env.wind) , ya = yaw + (Math.sin(e * 0.9) + 0.6 * Math.sin(e * 2.3 + 1)) * sway, pa = pitch + (Math.sin(e * 1.1 + 2) + 0.5 * Math.sin(e * 2.9)) * sway * 0.8, c = Math.cos(pa);
      dir.set(Math.sin(ya) * c, Math.sin(pa), Math.cos(ya) * c); shot.pos.copy(eye); shot.look.copy(eye).addScaledVector(dir, 60); shot.fov = f; cam.setShot(shot); cam.shotW = 1;
      if (T.obj) T.obj.visible = false;
      // what it is pointed at: the ground, the water or the sky. The country there is drawn as finely as if he stood in it
      let d = 12, hit = false; for (; d < 1400; d *= 1.045) { look.copy(eye).addScaledVector(dir, d); if (look.y < Math.max(0, terrain.height(look.x, look.z))) { hit = true; break; } } dist = hit ? d : 1400;
      app.lodAt = hit && d > 70 ? (app.lodAt || new V()).copy(look) : hit ? null : app.lodAt; app.lensHeld = true;
      if (app.film) { app.film.airK = 0.38; app.film.dof.amount = blur * 0.9; app.film.dof.focus = Math.max(4, dist * 0.06); }
      // its name, once it has been in the middle of the glass a moment
      let best = null, bk = 0.24; const see = (n, p, r) => { const [a, b] = bearing(p), off = Math.hypot(wrap(a - yaw) * Math.cos(pitch), b - pitch), far = tmp.length(), k = off / (f * Math.PI / 180), size = Math.atan2(r, far) / (f * Math.PI / 180); if (k - size * 0.7 < bk) { bk = k - size * 0.7; best = [n, far]; } };
      for (const s of list) { ships.aim(s, at); see(s, at, 9); } for (const [n, p] of places) see(n, p, 9);
      const label = best && (typeof best[0] === 'string' ? best[0] : best[0].kind === 'Steamer' ? 'The coastal steamer' : best[0].kind === 'Lugger' ? 'A fishing lugger' : best[0].name[0].toUpperCase() + best[0].name.slice(1)); said = label;
      if (label) el.name.textContent = `${label}, ${best[1] < 950 ? Math.round(best[1] / 10) * 10 + ' m' : (best[1] / 1000).toFixed(1) + ' km'}`; el.name.style.opacity = label ? '1' : '0'; el.help.style.opacity = t > 14 ? '0' : '1'; el.help.style.transition = 'opacity 2s';
    },
  };
}
