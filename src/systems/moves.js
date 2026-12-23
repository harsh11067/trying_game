// Moves: the user's Mixamo clips as things he can do any time. The number keys do them straight
// away (1 jump, 2 sit … 9, 0, -, =); G or the Moves button opens the list to browse. Space jumps too. Walking cancels a move; after a fall he picks himself
// up. The world plays the rest by itself: the run and the swim (rig.js), petting the horse and
// cows, lying back, dozing off and sitting on the bench (activities.js), and a stretch on waking.
import * as THREE from 'three';
import { WATER_LEVEL } from '../world/layout.js';

const V = THREE.Vector3;

// id, label, number key, clip, flags
export const MOVES = [
  { id: 'jump', label: 'Jump', key: '1', hint: '1', clip: 'jump' },
  { id: 'sit', label: 'Sit in the grass', key: '2', clip: 'sitIdle', ground: true },
  { id: 'kneel', label: 'Kneel', key: '3', clip: 'kneel' },
  { id: 'stretch', label: 'Stretch', key: '4', clip: 'stretch' },
  { id: 'strut', label: 'Strut', key: '5', clip: 'catwalkStop' },
  { id: 'strutTurn', label: 'Strut and turn', key: '6', clip: 'catwalkTurn' },
  { id: 'combo', label: 'Stick combo', key: '7', clip: 'swordCombo', stick: true },
  { id: 'spin', label: 'Spin and sweep', key: '8', clip: 'spinStrike', stick: true },
  { id: 'stand', label: 'Stand your ground', key: '9', clip: 'powerUp', stick: true },
  { id: 'trip', label: 'Trip over', key: '0', clip: 'sweepFall', fall: true, ground: true },
  { id: 'flop', label: 'Flop forward', key: '-', clip: 'fallForward', fall: true, ground: true },
  { id: 'faint', label: 'Play dead', key: '=', clip: 'dying', fall: true, ground: true },
];

export class Moves {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('moves');
    this.list = document.getElementById('moves-list');
    this.btn = document.getElementById('btn-moves');
    this.jumpT = -1; this.idleT = 0;
    if (this.list) {
      this.list.innerHTML = MOVES.map((m) => `<li><button type="button" class="move" data-move="${m.id}"><kbd>${m.hint || m.key}</kbd><span>${m.label}</span></button></li>`).join('');
      this.list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-move]'); if (!b) return;
        this.hide(); this.perform(b.dataset.move);
      });
    }
    document.getElementById('moves-close')?.addEventListener('click', () => this.hide());
    if (this.btn) { this.btn.onclick = () => this.toggle(); if (!app.rig) this.btn.hidden = true; }   // ?norig: the old body has no clips
    // keys pressed while the list has focus: pick a move, or close it; nothing else reaches the game
    this.el?.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'g') { this.hide(); e.stopPropagation(); e.preventDefault(); return; }
      const m = MOVES.find((x) => x.key === k);
      if (m) { this.hide(); this.perform(m.id); e.stopPropagation(); e.preventDefault(); return; }
      if (k !== 'tab') e.stopPropagation();   // Enter and Space press the focused move
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) this.hide(); });
  }

  get rig() { return this.app.rig?.hasClips ? this.app.rig : null; }
  get open() { return !!this.el && !this.el.classList.contains('hidden'); }
  show() {
    if (!this.el) return;
    this.opener = document.activeElement;
    this.el.classList.remove('hidden'); this.btn?.setAttribute('aria-expanded', 'true');
    const first = this.list?.querySelector('button');
    const go = (n) => { if (!this.open) return; first?.focus({ preventScroll: true }); if (document.activeElement !== first && n > 0) requestAnimationFrame(() => go(n - 1)); };
    go(8);
  }
  hide() {
    if (!this.el) return;
    this.el.classList.add('hidden'); this.btn?.setAttribute('aria-expanded', 'false');
    if (this.el.contains(document.activeElement)) document.getElementById('c')?.focus?.({ preventScroll: true });
  }
  toggle() { this.open ? this.hide() : this.show(); }

  toast(m, s = 2.2) { this.app.activities?.toast(m, s); }

  // ---------------------------------------------------------------- per frame
  update(dt, input) {
    const { player, activities } = this.app, rig = this.rig;
    if (input.hit('g')) this.toggle();
    // number keys: straight to the move, list open or not
    for (const m of MOVES) if (input.hit(m.key)) { if (this.open) this.hide(); this.perform(m.id); }
    if (input.hit(' ')) this.perform('jump');
    // a jump on the move: cut the clip once he has landed, so the stride picks up again
    if (this.jumpT >= 0 && rig) {
      this.jumpT += dt;
      if (rig.playing === 'jump') {
        if (!this.landed && rig.time > 1.62) { this.landed = true; player.onStep?.(player.groundType, 3, player.pos); }
        if (this.jumpMoving && rig.time > 1.95) { rig.stop(0.25); this.jumpT = -1; }
      } else this.jumpT = -1;
    }
    // stood still a long while: a stretch
    const busy = activities.active || player.locked || player.swimming || player.w.speed > 0.05 || rig?.playing;
    const touched = input.mdx || input.mdy || input.keys.size;
    this.idleT = busy || touched ? 0 : this.idleT + dt;
    if (this.idleT > 45 && rig) { this.idleT = -60; this.perform('stretch', { quiet: true }); }
  }

  // ---------------------------------------------------------------- doing a move
  perform(id, o = {}) {
    const m = MOVES.find((x) => x.id === id); if (!m) return false;
    const { player, activities } = this.app, rig = this.rig;
    if (!rig || !rig.has(m.clip)) { if (!o.quiet) this.toast('That move needs the cowboy’s motions loaded.'); return false; }
    if (activities.active) { if (!o.quiet && id !== 'jump') this.toast(activities.isLying ? 'Get up first.' : 'Finish what you’re doing first.'); return false; }
    if (player.swimming) { if (!o.quiet && id !== 'jump') this.toast('Not while swimming.'); return false; }
    if (id === 'jump') return this.jump();
    if (rig.lockedByMotion) return false;
    if (m.ground && (player.surface || player.inWater || player.pos.y < WATER_LEVEL + 0.1)) { if (!o.quiet) this.toast(id === 'sit' ? 'Find a patch of grass to sit on.' : 'Better on solid ground.'); return false; }
    if (id === 'sit') return this.sitGrass();
    if (id === 'kneel') return this.kneel();
    return this.oneShot(m);
  }

  _begin(kind, label, update, extra = {}) {
    const { player, activities } = this.app;
    player.locked = true; player.vel.set(0, 0); player.w.speed = 0; player.w.setMode('idle');
    activities.active = { kind, label, update, ...extra };
    activities.showPrompt(null);
  }
  _end() {
    const { player, activities } = this.app;
    this.rig?.showStick(false);
    player.locked = false; player.w.setMode('idle');
    if (activities.active?.kind?.startsWith('move')) activities.active = null;
    activities.showPrompt(null);
  }
  _wantsOut(input) { return ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some((k) => input.down(k)) || input.hit('escape') || input.hit('e'); }

  jump() {
    const { player } = this.app, rig = this.rig;
    if (rig.lockedByMotion || player.locked || player.vy) return false;
    const moving = player.w.speed > 0.5;
    this.jumpMoving = moving; this.jumpT = 0; this.landed = false;
    if (moving) {
      // on the move: skip most of the wind-up, carry the stride through the air
      rig.play('jump', { from: 0.5, speed: 1.35, fade: 0.12 });
    } else {
      this._begin('move-jump', 'jumping', () => {});
      rig.play('jump', { from: 0.12, speed: 1.3, fade: 0.15, onEnd: () => { rig.stop(0.3); this._end(); } });
    }
    return true;
  }

  // one-shots; the falls end on the ground and he gets back up (crouch to standing)
  oneShot(m) {
    const rig = this.rig;
    let t = 0, phase = 'play', downT = 0;
    if (m.stick) rig.showStick(true);
    const up = () => {
      phase = 'up';
      rig.play('crouchToStand', { fade: 0.7, onEnd: () => { rig.stop(0.35); phase = 'done'; t = 0; } });
    };
    this._begin('move', m.label.toLowerCase(), (dt, input) => {
      t += dt;
      if (phase === 'play') {
        // walking off cancels anything but a fall
        if (!m.fall && t > 0.3 && this._wantsOut(input)) { rig.stop(0.3); phase = 'done'; t = 0; }
      } else if (phase === 'down') {
        downT += dt;
        if (downT > 1.4 || (downT > 0.4 && this._wantsOut(input))) up();
      } else if (phase === 'done' && t > 0.3) this._end();
    });
    rig.play(m.clip, {
      fade: m.fall ? 0.15 : 0.3,
      onEnd: () => {
        if (m.fall) { phase = 'down'; downT = 0; }
        else { rig.stop(0.35); phase = 'done'; t = 0; }
      },
    });
    return true;
  }

  kneel() {
    const rig = this.rig;
    let t = 0, phase = 'down';
    this._begin('move', 'kneeling', (dt, input) => {
      t += dt;
      if (phase === 'down' && t > 1.2 && this._wantsOut(input)) {
        phase = 'up';
        rig.play('crouchToStand', { fade: 0.45, onEnd: () => { rig.stop(0.35); phase = 'done'; t = 0; } });
      } else if (phase === 'done' && t > 0.3) this._end();
    }, { exitText: 'Stand up' });
    rig.play('kneel', { fade: 0.35 });
    return true;
  }

  // sit down in the grass and watch the valley: the day drifts by faster, a low camera beside him
  sitGrass() {
    const { player, cam, env, grass } = this.app, rig = this.rig;
    const p = player.pos, yaw = player.yaw;
    const fwd = new V(Math.sin(yaw), 0, Math.cos(yaw)), side = new V(Math.cos(yaw), 0, -Math.sin(yaw));
    const shot = { pos: new V(), look: new V(), fov: 50 };
    let t = 0, phase = 'down';
    this._begin('move-sit', 'sitting in the grass', (dt, input) => {
      t += dt;
      if (phase === 'down' || phase === 'sit') {
        // over his left shoulder, looking where he looks
        const drift = Math.sin(t * 0.04) * 0.4;
        shot.pos.copy(p).addScaledVector(fwd, -2.3).addScaledVector(side, 1.1 + drift); shot.pos.y = p.y + 1.35;
        const gy = this.app.terrain.height(shot.pos.x, shot.pos.z) + 0.6; if (shot.pos.y < gy) shot.pos.y = gy;
        shot.look.copy(p).addScaledVector(fwd, 7); shot.look.y = p.y + 0.9;
        if (t > 1.2) { phase = 'sit'; env.timeScale = 8 * Math.max(1, this.app.panels?.settings.timeSpeed ?? 1); }
        if (grass) grass.pushOverride = { x: p.x + fwd.x * 0.25, z: p.z + fwd.z * 0.25, r: 0.85 * Math.min(1, t / 1.0) };
        if (phase === 'sit' && this._wantsOut(input)) {
          phase = 'up'; t = 0; cam.clearShot(); env.timeScale = this.app.panels?.settings.timeSpeed ?? 1;
          if (grass) grass.pushOverride = null;
          rig.play('crouchToStand', { fade: 0.7, onEnd: () => { rig.stop(0.35); phase = 'done'; t = 0; } });
        }
      } else if (phase === 'done' && t > 0.3) this._end();
    }, { relax: true, resting: true, exitText: 'Stand up' });
    cam.setShot(shot);
    rig.play('sitIdle', { fade: 1.1 });
    this.toast('You sit down in the long grass and watch the valley.', 3);
    return true;
  }
}
