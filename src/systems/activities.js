// Things to do: sit on branches and watch birds, fish, shake trees and gather peaches,
// rest on the porch bench, and sleep in the treehouse.
import * as THREE from 'three';
import { damp, dampAngle, clamp } from '../core/noise.js';
import { WATER_LEVEL, BLOSSOM_TREES } from '../world/layout.js';
import { FRUIT_KINDS } from '../world/orchard.js';
import { sit, ladder, tower, stepOn } from './settle.js';
import { ride } from './ride.js';
import { swing } from './swing.js';
import { telescope } from './glass.js';

const V = THREE.Vector3;

// ---------------------------------------------------------------- fish
const FISH = [
  { name: 'Rainbow trout', min: 24, max: 58, w: (e) => 3 + (e.hour < 10 || e.hour > 16 ? 2 : 0), col: '#9aa68a', belly: '#e9b9a8' },
  { name: 'Brook char', min: 18, max: 40, w: (e) => 1 + e.autumnW * 3 + e.snowCover * 3, col: '#5c6b4a', belly: '#e07a4a' },
  { name: 'Yellow perch', min: 14, max: 32, w: (e) => 2 + e.summerW * 3, col: '#a39a4a', belly: '#e8dcb0' },
  { name: 'Mirror carp', min: 35, max: 80, w: (e) => 1 + e.summerW * 2 + e.rain * 2, col: '#8a7444', belly: '#d8c08a' },
  { name: 'Channel catfish', min: 30, max: 70, w: (e) => e.nightFactor * 4, col: '#4a4a44', belly: '#c8c4b4' },
  { name: 'Northern pike', min: 50, max: 105, w: (e) => 0.4 + e.rain * 0.6, col: '#56603e', belly: '#e6e2c4' },
  { name: 'Golden koi', min: 30, max: 62, w: (e) => 0.12 + e.springW * Math.max(0, 1 - Math.abs(e.hour - 18.5) / 2) * 0.6, col: '#e88a2a', belly: '#ffd8a0' },
];
// cast into the sea and other fish come up
const SEA_FISH = [
  { name: 'Horse mackerel', min: 15, max: 35, w: (e) => 3 + (e.hour < 9 || e.hour > 17 ? 2 : 0), col: '#7f9aa4', belly: '#e4e8e6' },
  { name: 'Black sea bream', min: 22, max: 50, w: (e) => 1.5 + e.summerW * 2, col: '#3e4448', belly: '#b8bcbc' },
  { name: 'Flounder', min: 20, max: 45, w: (e) => 1 + e.autumnW * 2, col: '#7a6a4e', belly: '#f2ece0' },
  { name: 'Rockfish', min: 15, max: 38, w: (e) => 1 + e.nightFactor * 3, col: '#8a4a36', belly: '#e8c0a8' },
  { name: 'Sea bass', min: 35, max: 85, w: (e) => 0.5 + e.rain * 1.5 + e.wind * 0.6, col: '#8c9692', belly: '#eef0ee' },
];
function pickFish(env, sea = false) {
  const L = sea ? SEA_FISH : FISH;
  const ws = L.map((f) => Math.max(0, f.w(env)));
  let r = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < L.length; i++) { r -= ws[i]; if (r <= 0) return L[i]; }
  return L[0];
}
function fishMesh(f) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshStandardMaterial({ color: f.col, roughness: 0.35, metalness: 0.2 }));
  body.scale.set(0.32, 0.42, 1);
  const p = body.geometry.attributes.position, col = [];
  const top = new THREE.Color(f.col).multiplyScalar(0.7), bel = new THREE.Color(f.belly);
  for (let i = 0; i < p.count; i++) { const c = top.clone().lerp(bel, THREE.MathUtils.smoothstep(-p.getY(i), -0.1, 0.3)); col.push(c.r, c.g, c.b); }
  body.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.material.vertexColors = true; body.material.color.set('#ffffff');
  g.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.35, 3), new THREE.MeshStandardMaterial({ color: f.col, roughness: 0.5 }));
  tail.rotation.x = Math.PI / 2; tail.position.z = -0.58; tail.scale.set(0.25, 1, 1); g.add(tail);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshStandardMaterial({ color: '#111' }));
  eye.position.set(0.13, 0.06, 0.32); g.add(eye); const e2 = eye.clone(); e2.position.x = -0.13; g.add(e2);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class Activities {
  constructor(app) {
    this.app = app;
    this.active = null;       // current activity object
    this.prompt = null;       // current interaction candidate
    this.journal = { fish: [], peaches: 0, birds: 0, days: 1, best: null, sunsets: 0, lanterns: 0, summits: 0 };
    this.ui = {
      prompt: document.getElementById('prompt'), promptText: document.getElementById('prompt-text'), promptAlt: document.getElementById('prompt-alt'), promptAltText: document.getElementById('prompt-alt-text'),
      toast: document.getElementById('toast'), journal: document.getElementById('journal'), fade: document.getElementById('fade'),
    };
    this.toastT = 0;
    // fishing gear (shared)
    this.bobber = new THREE.Group();
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: '#d8342a', roughness: 0.4 }));
    const bt = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.4 }));
    bt.position.y = 0.005; this.bobber.add(bb, bt);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 4), new THREE.MeshStandardMaterial({ color: '#222' })); stick.position.y = 0.08; this.bobber.add(stick);
    this.bobber.visible = false;
    app.scene.add(this.bobber);
    const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#e8e4da', transparent: true, opacity: 0.55 }));
    this.line.frustumCulled = false; this.line.visible = false;
    app.scene.add(this.line);
    this.heldFish = null;
    this.tension = document.createElement('div');
    this.tension.id = 'tension';
    this.tension.innerHTML = '<div class="tn-track"><div class="tn-fill"></div><div class="tn-fish"></div></div><div class="tn-label">hold <kbd>E</kbd> to reel · ease off when the line strains</div>';
    document.getElementById('hud').appendChild(this.tension);
    this.renderJournal();
  }

  // ---------------------------------------------------------------- ui
  toast(msg, sec = 3.5) {
    const t = this.ui.toast; t.textContent = msg; t.classList.add('show'); this.toastT = sec;
  }
  showPrompt(text, alt) {
    if (this.ui.promptAlt) { const a = text && alt ? alt : ''; if (this.altShown !== a) { this.altShown = a; this.ui.promptAlt.hidden = !a; if (a) this.ui.promptAltText.textContent = a; } }
    if (!text) { this.ui.prompt.classList.remove('show'); return; }
    this.ui.promptText.textContent = text; this.ui.prompt.classList.add('show');
  }
  renderJournal() {
    const j = this.journal;
    const parts = [];
    if (j.fish.length) parts.push(`<b>${j.fish.length}</b> fish${j.best ? ` · best ${j.best.name.toLowerCase()} ${j.best.size} cm` : ''}`);
    const fr = j.fruit || (j.peaches ? { peach: j.peaches } : {});
    const fruits = Object.entries(fr).filter(([, n]) => n > 0).map(([k, n]) => `<b>${n}</b> ${n > 1 ? (FRUIT_KINDS[k]?.plural || k) : (FRUIT_KINDS[k]?.name || k)}`);
    if (fruits.length) parts.push(`${fruits.join(', ')} gathered`);
    if (j.birds) parts.push(`<b>${j.birds}</b> robin${j.birds > 1 ? 's' : ''} came to sit with you`);
    if (j.lanterns) parts.push(`<b>${j.lanterns}</b> paper lantern${j.lanterns > 1 ? 's' : ''} made at the works`);
    if (j.summits) parts.push(`climbed the ridge <b>${j.summits}</b> time${j.summits > 1 ? 's' : ''}`);
    this.ui.journal.innerHTML = parts.join('<br>');
  }

  // ---------------------------------------------------------------- candidates
  candidates() {
    const { player, treehouse, shoreTree, village, orchard, env } = this.app;
    const p = player.pos;
    const out = [];
    const near = (q, r, dy = 1.6) => Math.hypot(q.x - p.x, q.z - p.z) < r && Math.abs(q.y - p.y) < dy;
    // treehouse limb (from the deck)
    if (near(treehouse.branchApproach, 1.8)) out.push({ text: 'Sit on the branch', d: 0, go: () => this.sit({ seat: treehouse.branchSeat, facing: treehouse.branchFacing, from: treehouse.branchApproach, perches: treehouse.perches, mode: 'dangle', shot: treehouse.branchShot }) });
    { const Q = treehouse.spots, O = treehouse.outside;
      if (O && near(Q.nestLadder.foot, 0.9, 0.8)) out.push({ text: 'Climb to the lookout', d: 0, go: () => ladder(this, Q.nestLadder, true, () => this.toast('Up among the branches, with a rail of woven withies round you.', 3.5)) });
      if (O && near(Q.nest.from, 1.3, 0.7)) { out.push({ text: 'Climb down', d: this.satUp ? -0.1 : 0.2, go: () => ladder(this, Q.nestLadder, false) }); out.push({ text: 'Sit in the lookout', d: 0, go: () => { this.satUp = true; this.sit({ seat: Q.nest.seat, facing: Q.nest.facing, from: Q.nest.from, mode: 'sit', relax: true, recline: 0.2, shot: Q.nest.shot, label: 'high in the branches' }); } }); } else if (this.satUp && near(Q.nestLadder.foot, 3, 1)) this.satUp = false;
      if (O && !O.sw.ridden && near(Q.swing.at, 1.5, 1.4)) out.push({ text: 'Sit on the swing', d: 0, go: () => swing(this) });
      if (O && (near(Q.hoist, 1.1, 0.8) || near(Q.basketLow, 1.7, 2))) { const down = O.dropTo > 3; out.push({ text: down ? 'Haul the basket up' : 'Let the basket down', d: 0.1, go: () => this.hoist(down) }); }
    }
    if (near(treehouse.benchSeat, 1.6)) out.push({ text: 'Rest on the bench', d: 0.1, go: () => this.sit({ seat: treehouse.benchSeat, back: 0.25, facing: treehouse.yaw, from: p.clone(), mode: 'sit', relax: true, shot: treehouse.benchShot }) });
    // at the treehouse door from the deck: step inside
    if (near(treehouse.doorPos, 1.4) && !treehouse.isInside(p)) out.push({ text: 'Go inside', d: 0.05, go: () => this.goHome() });
    { const M = this.app.treehouse.musicBox, Q = this.app.finds?.spots, F = this.app.finds, au = this.app.audio;
      if (M && treehouse.isInside(p) && near(M.stand, 0.62, 0.6)) out.push({ text: au?.boxOn ? 'Shut the music box' : 'Wind the music box', d: 0.16, go: () => { const on = au?.musicBox(!au.boxOn); if (on) { for (let i = 0; i < 5; i++) setTimeout(() => au.fx('tick', { vol: 0.12, rate: 1.7 }), i * 90); this.toast('A small tune, a little worn, out of a box on the nightstand.', 4); } } });
      if (Q?.sluice && near(Q.sluice.at, 1.3, 1.6)) out.push({ text: F.open ? 'Shut the sluice' : 'Open the sluice', d: 0.05, go: () => { const on = F.sluice(); this.app.player.yaw = Q.sluice.yaw; au?.fx('creak', { vol: 0.16, rate: 0.8 }); this.toast(on ? 'Water runs down the bamboo again; the wheel thinks about it, and turns.' : 'The flume runs dry. The wheel goes round once more, and stops.', 4); } });
      if (Q?.well && near(Q.well.at, 1.1, 1.2)) out.push({ text: 'Draw water', d: 0.05, go: () => this.draw(Q.well, F) }); }
    // inside the little house: the bed, the chair at the table, the armchair (nearest one wins)
    const S = treehouse.spots;
    if (S) {
      const dist = (q) => Math.hypot(q.x - p.x, q.z - p.z);
      if (near(S.bedSide, 0.95, 1)) out.push({ text: env.hour > 19.5 || env.hour < 5 ? 'Go to bed' : 'Nap until morning', d: 0.1 + dist(S.bedSide) * 0.1, go: () => this.sleep() });
      if (near(S.chair.approach, 0.8, 1)) out.push({ text: 'Sit at the table', d: 0.1 + dist(S.chair.approach) * 0.1, go: () => this.sit({ ...S.chair, from: S.chair.approach, mode: 'sit', label: 'a quiet moment at the table', toast: 'The oil lamp hisses softly. The tea is still warm.' }) });
      if (near(S.armchair.approach, 0.8, 1)) out.push({ text: 'Sink into the armchair', d: 0.1 + dist(S.armchair.approach) * 0.1, go: () => this.sit({ ...S.armchair, from: S.armchair.approach, mode: 'sit', relax: true, label: 'curled up in the armchair', toast: 'You sink into the old armchair. Time slows down.' }) });
    }
    // shore limb
    if (near(shoreTree.approach, 2.4, 3)) out.push({ text: 'Climb onto the branch', d: 0.3, go: () => this.sit({ seat: shoreTree.seat, facing: shoreTree.facing, from: shoreTree.approach, perches: shoreTree.perches, mode: 'dangle', shot: shoreTree.shot }) });
    // fishing: dock end or any bank with deep water ahead
    if (!player.inWater) {
      const onDock = player.surface === 'dock' && Math.hypot(village.dockEnd.x - p.x, village.dockEnd.z - p.z) < 4.5;
      const fx = p.x + Math.sin(player.yaw) * 5, fz = p.z + Math.cos(player.yaw) * 5;
      const bank = !player.surface && this.app.terrain.height(fx, fz) < WATER_LEVEL - 0.6 && p.y < 2.5;
      if ((onDock || bank) && !(this.app.lake.u.uFreeze.value > 0.6)) out.push({ text: 'Fish', d: 0.4, go: () => this.fish(onDock) });
      // the end of the dock: dive in and swim (not onto the winter ice)
      const atEnd = player.surface === 'dock' && Math.hypot(village.dockEnd.x - p.x, village.dockEnd.z - p.z) < 2.2;
      if (atEnd && player.canSwim && !this.app.lake?.iceAt?.(village.dockEnd.x, village.dockEnd.z - 4)) out.push({ text: 'Dive in', d: 0.35, go: () => this.dive() });
    }
    // the horse and the cows: walk up beside one standing still and give it a pat
    if (this.app.rig?.has('pet') && !player.inWater) {
      let best = null, bd = 3.1;
      for (const a of this.app.animals?.list || []) {
        if ((a.sp !== 'cow' && a.sp !== 'horse') || a.state !== 'idle' || !a.model) continue;
        const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
        if (d < bd) { bd = d; best = a; }
      }
      if (best) { out.push({ text: `Pet the ${best.sp}`, d: 0.05, go: () => this.pet(best) }); if (best.sp === 'horse') out.push({ text: 'Ride the horse', d: 0.04, go: () => ride(this, best) }); }
    }
    // the basin in the horses' meadow; an arm held out for the blue macaw
    const bs = this.app.finds?.spots.basin; if (bs && near(bs.at, 0.95, 1)) out.push({ text: 'Wash your face', d: 0.03, go: () => this.wash(bs) });
    const mc = this.app.parrots?.blue; if (mc?.state === 'perch' && !mc.at.live && near(mc.at.pos, 2.1, 1.7)) out.push({ text: 'Hold out an arm', d: 0.35, go: () => this.falconer(mc) });
    // the lantern works: the engine's lever, the lantern-makers' benches
    const fa = this.app.factory;
    if (fa?.model) {
      const F = fa.spots;
      if (near(F.lever, 1.3, 1)) out.push({ text: fa.running ? 'Stop the machines' : 'Start the machines', d: 0, go: () => this.machines() });
      for (const b of F.benches) if (near(b.approach, 0.9, 1)) out.push({ text: 'Make a paper lantern', d: 0.05, go: () => this.makeLantern(b) });
    }
    // the ridge trail: set off from the trailhead, head down from the top; the lookout, the scope, the campfire
    const tr = this.app.trail;
    if (tr) {
      const S = tr.spots;
      if (near(S.trailhead, 6, 3)) out.push({ text: 'Hike up to the ridge', d: 0.2, go: () => this.hike(true) });
      if (near(S.summit, 3.5, 2.5)) out.push({ text: 'Hike back down to the lake', d: 0.45, go: () => this.hike(false) });
      if (near(S.view.approach, 1.1, 1)) out.push({ text: 'Sit and take in the view', d: 0, go: () => this.sit({ ...S.view, from: S.view.approach, mode: 'sit', toast: 'The whole valley below: the lake, the meadow, the smoke from the cabins.' }) });
      if (S.isle && near(S.isle.approach, 1.1, 1)) out.push({ text: 'Sit by the water', d: 0.05, go: () => this.sit({ ...S.isle, from: S.isle.approach, mode: 'sit', toast: 'Water on every side. Somebody hung a light on that ridge once.' }) });
      if (near(S.scope.stand, 0.9, 1)) out.push({ text: 'Look through the scope', d: 0.02, go: () => this.lookout(S.scope) });
      if (near(tr.fire.pos, 2.3, 1.5)) out.push({ text: tr.fire.lit ? 'Put out the fire' : 'Light the campfire', d: 0.1, go: () => this.campfire() });
      if (tr.fire.lit && near(S.fireSeat.approach, 1.2, 1.2)) out.push({ text: 'Sit by the fire', d: 0.05, go: () => this.sit({ ...S.fireSeat, from: S.fireSeat.approach, mode: 'sit', toast: 'The fire pops and hisses. Sparks drift up into the dark.' }) });
      if (env.nightFactor > 0.5 && !player.surface && Math.hypot(p.x - S.summit.x, p.z - S.summit.z) < 18) out.push({ text: 'Lie back and watch the stars', d: 0.6, go: () => this.lieDown({ stars: true }) });
    }
    // the lighthouse: the hill path, the keeper's house, the tower and its gallery, the fog bell
    const lh = this.app.lighthouse;
    if (lh?.model) {
      const L = lh.spots, R = lh.route;
      if (near(R.spots.trailhead, 6, 3)) out.push({ text: 'Hike up to the lighthouse', d: 0.2, go: () => this.hike(true, R) });
      if (near(R.spots.summit, 3.2, 1.2) && !lh.isInside(p)) out.push({ text: 'Hike back down the hill', d: 0.5, go: () => this.hike(false, R) });
      // the tower: walk in from the passage and up the stair; the ladder from the watch room into the lantern
      const inShaft = lh.inShaft(p);
      if (inShaft && !this.towerHinted) {
        this.towerHinted = true;
        this.toast('Inside the tower. Seventy-one iron steps wind up to the watch room, and a ladder goes on into the lantern.', 5);
      }
      if (!inShaft && !lh.inLantern(p) && !lh.onGallery(p)) this.towerHinted = false;
      // all the way up, or all the way down, by himself
      if (near(L.yardOut, 2.4, 1) || near(L.yardIn, 0.8, 0.6) || near(L.stairFoot, 0.75, 0.9)) out.push({ text: 'Climb to the gallery', d: 0.25, go: () => tower(this, true) });
      if (lh.onGallery(p) || lh.inLantern(p) || near(L.landing, 0.7, 0.4)) out.push({ text: 'Go down to the yard', d: 0.3, go: () => tower(this, false) });
      if (near(L.ladderFoot, 1.1, 0.5)) out.push({ text: 'Climb the ladder to the lantern', d: 0, go: () => this.ladder(true) });
      if (lh.inLantern(p) && near(L.hatchTop, 1.15, 0.6)) out.push({ text: 'Climb down the ladder', d: 0.05, go: () => this.ladder(false) });
      if (near(L.watchDesk.approach, 1.3, 0.5)) out.push({ text: 'Write up the watch', d: 0.2, go: () => this.sit({ ...L.watchDesk, from: L.watchDesk.approach, mode: 'sit', label: 'keeping the watch', toast: this.logEntry() }) });
      if (lh.onGallery(p)) {
        if (lh.telescope?.obj && near(lh.telescope.stand, 1.0, 0.8)) out.push({ text: 'Look through the telescope', d: 0, go: () => this.telescope() });
        if (near(L.island.stand, 1.4, 1)) out.push({ text: 'Look out over the island', d: 0.04, go: () => this.lookout({ ...L.island, label: 'looking out over the island', exitText: 'Step back from the rail',
          // the house chimney stands right under this view: its smoke would cross the lens, so it rests meanwhile
          onStart: () => { lh.chimney.smoking = false; lh.chimney.amt = 0; }, onEnd: () => { lh.chimney.smoking = true; },
          toast: env.lampFactor > 0.3 ? 'The whole island lies dark below you: the cedars, a glint of the lake, a lantern or two in the valley. The beam passes over your head, out to sea.' : 'The whole island below you: the old cedars, Mirror Lake in its bowl, the ridge and the mountains beyond. The keepers saw this every day.' }) });
        if (near(L.sea.stand, 1.4, 1)) out.push({ text: 'Watch the sea', d: 0.05, go: () => this.lookout({ ...L.sea, label: 'watching the sea', exitText: 'Step back from the rail',
          toast: env.lampFactor > 0.3 ? 'The beam sweeps out over the black water, round and round. Far off, the mainland’s hills are a darker line against the stars.' : 'Sea on every side. The swell rolls in from the west and breaks white on the rocks far below.' }) });
      }
      if (near(L.rocker.approach, 0.9, 1)) out.push({ text: 'Sit by the stove', d: 0.1, go: () => this.sit({ ...L.rocker, from: L.rocker.approach, mode: 'sit', relax: true, label: 'rocking by the stove', toast: 'The stove ticks and glows. The rocker creaks. Outside, the sea.' }) });
      if (near(L.desk.approach, 0.9, 1)) out.push({ text: 'Write in the logbook', d: 0.1, go: () => this.sit({ ...L.desk, from: L.desk.approach, mode: 'sit', label: 'writing up the log', toast: this.logEntry() }) });
      if (near(L.bench.approach, 1.0, 1)) out.push({ text: 'Sit on the bench', d: 0.1, go: () => this.sit({ ...L.bench, from: L.bench.approach, mode: 'sit', relax: true, label: 'looking out over the island', toast: 'The whole island below you: the woods, the lake, the smoke from the cabins.' }) });
      if (near(L.bell, 1.3, 1.2)) out.push({ text: 'Ring the fog bell', d: 0.15, go: () => { this.app.audio?.bellToll?.(); this.toast('The bell’s note rolls out over the water and comes back off the cliffs.', 3.5); } });
    }
    { const b = this.app.boats?.near(p); if (b && !player.air) out.push({ text: 'Take the boat out', d: 0.02, go: () => this.app.boats.board(b) }); }
    // a farmhouse veranda, the plank under a hut's window, the bench where the tea is
    for (const s of this.app.village.seats) if (near(s.approach, 1.0, 1)) {
      const E = env, kaki = E.autumnW > 0.5, cold = E.snowCover > 0.3, eve = E.lampFactor > 0.3;
      out.push({ text: s.tea ? 'Sit down to tea' : s.veranda !== undefined ? 'Sit on the veranda' : 'Rest on the bench', d: 0.12, go: () => this.sit({ ...s, from: s.approach, mode: 'sit', relax: false, label: s.tea ? 'tea on the bench outside' : s.veranda !== undefined ? 'on the edge of the veranda' : 'under the hut’s window',
        toast: s.tea ? 'The pot is still warm. Two cups: whoever lives here was expecting somebody.' : s.veranda === undefined ? 'A plank on two rounds of log, worn to the shape of whoever sits here every evening.' : cold ? 'White radishes hang drying in the cold. Smoke creeps out through the thatch and lies along the snow.' : kaki ? 'Persimmons on their strings behind you, a little darker and sweeter every day.' : eve ? 'Lamplight through paper. Somebody is moving about inside, and a pot lid rattles.' : 'Old boards, silver and warm. The eaves keep the sun off and let the breeze through.' }) });
    }
    const nt = this.app.nature?.spots.table;
    if (nt && near(nt.approach, 1.1, 1.2)) out.push({ text: 'Sit down to tea by the lake', d: 0.1, go: () => this.sit({ ...nt, from: nt.approach, mode: 'sit', relax: false, label: 'tea by the lake', toast: this.app.env.snowCover > 0.3 ? 'Steam from the spout, snow on the paper overhead. Someone still sets this out every morning.' : 'Red felt, tea still warm, the light coming down through oiled paper. Someone sets this out every morning and never says who.' }) });
    // grandma's house on the north shore
    const kh = this.app.khata, K = kh?.model ? kh.spots : null;
    if (K) {
      if (near(K.table.approach, 0.8, 1)) out.push({ text: 'Sit down to supper', d: 0.1, go: () => this.sit({ ...K.table, from: K.table.approach, mode: 'sit', label: 'at grandma’s table',
        toast: 'Bread, apples, a jug of something cold from the cellar. The embroidered cloth is older than you are.' }) });
      if (near(K.settle.approach, 0.9, 1)) out.push({ text: 'Rest on the settle', d: 0.12, go: () => this.sit({ ...K.settle, from: K.settle.approach, mode: 'sit', relax: true, label: 'warm by the clay stove', toast: 'The clay stove gives back the day’s heat. Embers tick. The wheel by the window waits for its wool.' }) });
      if (near(K.bench.approach, 1.0, 1)) out.push({ text: 'Sit on the terrace', d: 0.12, go: () => this.sit({ ...K.bench, from: K.bench.approach, mode: 'sit', relax: false, label: 'on grandma’s terrace', toast: 'The table is laid outside. Thatch rustles overhead, the willow trails its hair in the lake.' }) });
      if (near(K.wheel, 0.9, 1)) out.push({ text: 'Turn the spinning wheel', d: 0.2, go: () => { kh.spin(); this.toast('The wheel hums round and the treadle knocks, the way it did when she sat here all winter.', 4); } });
      if (near(K.stove, 0.95, 1)) out.push({ text: 'Feed the stove', d: 0.2, go: () => { kh.stoke(); this.toast('A split of birch goes in. The bark curls, catches, and the whitewash turns gold.', 4); } });
      if (near(K.bed.side, 0.95, 1)) out.push({ text: env.hour > 19.5 || env.hour < 5 ? 'Go to bed' : 'Nap until morning', d: 0.1, go: () => this.sleep({ bedRoot: K.bed.root, bedSide: K.bed.side, bedShot: K.bed.shot, bedYaw: K.bed.yaw }) });
    }
    // the cove: the old boat drawn up on the sand
    const cb = this.app.shore?.spots?.boat;
    if (cb && near(cb.approach, 1.4, 1.5)) out.push({ text: 'Sit on the boat', d: 0.1, go: () => this.sit({ ...cb, mode: 'sit', relax: true, plain: true, label: 'watching the sea',
      toast: 'The swell comes in long and slow, folds over, and runs hissing up the sand. Gulls hang on the wind above the point.' }) });
    // the cattle barn: straw to sleep in, for whoever is caught out by the rain or the dark
    const bn = this.app.barn; if (bn && near(bn.bed.bedSide, 1.15, 1)) out.push({ text: env.hour > 19.5 || env.hour < 5 ? 'Sleep in the straw' : 'Nap in the straw until morning', d: 0.1, go: () => this.sleep(bn.bed) });
    // the Jizo at the foot of the ridge: a guest of the road, like everyone on it
    const jz = this.app.trail?.spots.jizo; if (jz && near(jz.stand, 0.95, 1.2)) out.push({ text: 'Kneel before the Jizō', d: 0.15, go: () => { this.app.player.yaw = jz.facing; if (this.app.moves?.perform('kneel')) this.toast(env.snowCover > 0.3 ? 'Snow on his roof, none on him. Somebody has been here this morning.' : 'He looks after travellers, and children. Somebody sewed him a new bib in spring, and left him tea.', 6); } });
    // the great cedar in the old wood
    const cw = this.app.cedar?.spots;
    if (cw) {
      if (near(cw.stand, 3.2, 2.5)) out.push({ text: 'Look up at the great cedar', d: 0.1, go: () => this.lookout({ stand: cw.stand, facing: Math.atan2(cw.lookUp.look.x - cw.stand.x, cw.lookUp.look.z - cw.stand.z), shot: cw.lookUp,
        label: 'looking up', exitText: 'Walk on', toast: 'Up and up: the trunk goes on past the rope and the streamers, past the dead limbs, into a roof of green fifty metres overhead. It was old before the lighthouse was built.' }) });
      if (near(cw.rest.approach, 1.6, 1.5)) out.push({ text: 'Rest against the old cedar', d: 0.15, go: () => this.sit({ ...cw.rest, mode: 'sit', relax: true, plain: true, label: 'resting among the roots',
        toast: 'Moss under your hands, the bark warm where the sun reaches it. High up, the wind moves through the crowns; down here it is still.' }) });
    }
    // orchard & blossom trees
    const tree = orchard.nearestTree(p, 2.8);
    const fruit = orchard.nearestGroundFruit(p, 2.6);
    if (fruit && env.snowCover < 0.5) out.push({ text: `Pick up the ${fruit.tree.kind?.name || 'peach'}`, d: -0.1, go: () => this.pick(fruit) });
    if (tree) out.push({ text: env.snowCover > 0.5 ? 'Shake the bare branches' : 'Shake the tree', d: 0.5, go: () => this.shake(tree.obj, tree) });
    else {
      for (const b of this.app.blossoms) {
        const c = b.group.position;
        if (Math.hypot(c.x - p.x, c.z - p.z) < 2.6 * b.group.scale.x) { out.push({ text: 'Shake the blossoms', d: 0.6, go: () => this.shake(b, null) }); break; }
      }
    }
    this.app.story?.candidates(near, out);
    return out.sort((a, b) => a.d - b.d);
  }

  // ---------------------------------------------------------------- activities
  sit(o) { sit(this, o); }

  shake(treeObj, orchardTree) {
    const { player, orchard, particles, audio, env } = this.app;
    const w = player.w;
    player.locked = true;
    const c = treeObj.group.position;
    const face = Math.atan2(c.x - player.pos.x, c.z - player.pos.z);
    let t = 0, done = false;
    this.active = {
      update: (dt) => {
        t += dt;
        player.yaw = dampAngle(player.yaw, face, 10, dt);
        w.setMode('shake');
        if (t > 0.35 && !done) {
          done = true;
          audio?.rustle(1.2);
          treeObj.setShake(1);
          if (orchardTree) {
            const n = orchard.shake(orchardTree, env);
            if (n === 0 && env.snowCover < 0.5) this.toast('Nothing left to fall… come back later.', 2.5);
          } else {
            treeObj.shakeT = 1;
            (this.app.shakingTrees ||= new Set()).add(treeObj);
          }
          // petals or leaves burst out of the canopy
          const s = treeObj.group.scale.x;
          const center = treeObj.center.clone().multiplyScalar(s).applyAxisAngle(new V(0, 1, 0), treeObj.group.rotation.y).add(c);
          if (env.snowCover < 0.5) particles.burst(center, 2.4 * s, env.autumnW > 0.5 ? 70 : 140, { spread: 1.8 });
          else particles.burst(center, 2.4 * s, 60, { snow: true, spread: 0.6, vy: -0.6, size: 0.6 });
        }
        if (t > 1.5) { w.setMode('idle'); player.locked = false; this.active = null; }
      },
    };
  }

  pick(fruit) {
    const { player, orchard } = this.app;
    const w = player.w;
    player.locked = true;
    let t = 0, got = false, phase = 'walk';
    this.active = {
      update: (dt) => {
        const d = new V(fruit.pos.x - player.pos.x, 0, fruit.pos.z - player.pos.z);
        const face = Math.atan2(d.x, d.z);
        player.yaw = dampAngle(player.yaw, face, 10, dt);
        if (phase === 'walk') {
          // a couple of steps over to the fruit
          if (d.length() > 0.6) {
            player.pos.addScaledVector(d.normalize(), Math.min(d.length() - 0.55, dt * 1.6));
            player.pos.y = this.app.terrain.height(player.pos.x, player.pos.z);
            w.setMode('move'); w.speed = 1.4;
            return;
          }
          phase = 'pick'; w.speed = 0;
        }
        t += dt;
        w.setMode('pick');
        if (t > 0.55 && !got) {
          got = true; orchard.collect(fruit);
          const kind = fruit.tree.kindId || 'peach', K = fruit.tree.kind || { name: 'peach' };
          if (kind === 'peach') this.journal.peaches++;
          const fr = this.journal.fruit || (this.journal.fruit = {});
          fr[kind] = (fr[kind] || 0) + 1;
          this.renderJournal();
          this.app.audio?.plop();
          const first = {
            peach: 'A ripe peach. It smells of summer.', apple: 'A crisp red apple. It squeaks when you rub it.',
            persimmon: 'A persimmon, soft and sweet as honey.', plum: 'A dusky plum, still cool from the shade.',
            yuzu: 'A yuzu. The whole hand smells of citrus now.',
          };
          const more = [`Another ${K.name} for the basket.`, 'Soft and warm from the sun.', 'Still cool from the shade.'];
          this.toast(fr[kind] === 1 ? first[kind] || first.peach : more[fr[kind] % 3], 2.4);
        }
        if (t > 1.4) { w.setMode('idle'); player.locked = false; this.active = null; }
      },
    };
  }

  fish(onDock) {
    const { player, village, lake, audio, cam, env } = this.app;
    const w = player.w;
    player.locked = true;
    // walk to a seat: the dock's edge (legs over the water) or the bank at the waterline
    if (onDock) {
      const end = village.dockEnd;
      this.walkTo = { to: new V(end.x, end.y, end.z - 1.03), yaw: Math.PI };
      w.fishSeat = 'edge';
    } else {
      // face the nearest water: sweep a fan of headings (straight ahead first, then ±15° steps
      // all the way round) and keep the one that reaches the waterline soonest
      const wet = (dist, a) => this.app.terrain.height(player.pos.x + Math.sin(a) * dist, player.pos.z + Math.cos(a) * dist) < WATER_LEVEL + 0.12;
      let yaw = player.yaw, best = Infinity;
      for (let k = 0; k <= 12; k++) for (const sgn of k ? [1, -1] : [1]) {
        const a = player.yaw + sgn * k * (Math.PI / 12);
        for (let dd = 0; dd < Math.min(best, 8); dd += 0.1) if (wet(dd, a)) { if (dd < best - 0.25) { best = dd; yaw = a; } break; }
      }
      const sx = Math.sin(yaw), sz = Math.cos(yaw);
      const d = Number.isFinite(best) ? Math.max(0, best - 0.75) : 0;
      const to = new V(player.pos.x + sx * d, 0, player.pos.z + sz * d);
      to.y = this.app.terrain.height(to.x, to.z);
      this.walkTo = { to, yaw };
      w.fishSeat = 'ground';
    }
    let state = 'walk', t = 0, wait = 0, nibble = 0, biteT = 0, fishDist = 0, tension = 0, fish = null, surge = 0;
    const target = new V();
    const castFrom = new V();
    this.bobber.visible = false; this.line.visible = false;
    w.setMode('fish'); w.fishState = 'idle';
    const tn = this.tension;
    const setState = (s) => { state = s; t = 0; w.fishState = s === 'wait' || s === 'ready' || s === 'settle' ? 'idle' : s; w.modeT = 0; };
    setState('walk');
    this.active = {
      resting: true,
      update: (dt, input) => {
        t += dt;
        if (state === 'walk') {
          if (this.walkTo) {
            const d = this.walkTo.to.clone().sub(player.pos); d.y = 0;
            if (d.length() > 0.08) {
              player.pos.addScaledVector(d.normalize(), Math.min(d.length(), dt * 1.5)); w.setMode('move'); w.speed = 1.5;
              player.pos.y = w.fishSeat === 'edge' ? Math.max(this.app.terrain.height(player.pos.x, player.pos.z), this.walkTo.to.y) : this.app.terrain.height(player.pos.x, player.pos.z);
              player.yaw = dampAngle(player.yaw, Math.atan2(d.x, d.z), 8, dt); return;
            }
            player.yaw = dampAngle(player.yaw, this.walkTo.yaw, 6, dt);
            if (Math.abs(Math.sin((player.yaw - this.walkTo.yaw) / 2)) > 0.02) return;
          }
          w.setMode('fish'); w.speed = 0; setState('settle');
          cam.setShot(this.fishShot());
        }
        if (state === 'settle') {
          // lower down and get comfortable before the first cast
          w.setMode('fish');
          if (t > 1.1) { setState('ready'); this.showPrompt('Cast the line'); }
          return;
        }
        w.setMode('fish');
        const leave = input.hit('escape') || (['w', 'a', 's', 'd'].some((k) => input.down(k)) && (state === 'ready' || state === 'wait'));
        if (leave) return this.endFishing();
        const tip = new V(); w.rodTip.getWorldPosition(tip);
        if (state === 'ready') {
          this.bobber.visible = false; this.line.visible = false;
          if (input.hit('e') || input.clicked) { setState('cast'); audio?.whoosh(); this.showPrompt(null); }
        } else if (state === 'cast') {
          if (t > 0.5 && !this.bobber.visible) {
            const dist = 9 + Math.random() * 6;
            castFrom.copy(tip);
            target.set(player.pos.x + Math.sin(player.yaw) * dist + (Math.random() - 0.5) * 3, WATER_LEVEL, player.pos.z + Math.cos(player.yaw) * dist + (Math.random() - 0.5) * 3);
            // stay on water
            if (this.app.terrain.height(target.x, target.z) > WATER_LEVEL - 0.3) target.lerp(player.pos, 0.4).setY(WATER_LEVEL);
            this.bobber.visible = true; this.line.visible = true;
          }
          if (this.bobber.visible) {
            const k = Math.min(1, (t - 0.5) / 0.75);
            this.bobber.position.lerpVectors(castFrom, target, k);
            this.bobber.position.y = THREE.MathUtils.lerp(castFrom.y, target.y, k) + Math.sin(k * Math.PI) * 2.5;
            if (k >= 1) {
              lake.addRipple(target.x, target.z, 0.9); audio?.plop();
              fish = pickFish(env, !!lake.isSea?.(target.x, target.z));
              const rate = 1 + (Math.abs(env.hour - 6.5) < 2 || Math.abs(env.hour - 19) < 2 ? 0.8 : 0) + env.rain * 0.6;
              wait = (4 + Math.random() * 12) / rate; nibble = 1 + Math.random() * 2;
              setState('wait');
              this.showPrompt('Wait for a bite…');
            }
          }
        } else if (state === 'wait') {
          // the float rides the sea's swell (flat on the lake)
          this.bobber.position.set(target.x, (lake.surfaceY?.(target.x, target.z) ?? WATER_LEVEL) + Math.sin(env.elapsed * 2.2) * 0.012, target.z);
          nibble -= dt;
          if (nibble <= 0 && t < wait - 0.8) {
            nibble = 1.2 + Math.random() * 2.5;
            this.bobber.position.y -= 0.03; lake.addRipple(target.x, target.z, 0.25); audio?.plop();
          }
          if (input.hit('e')) { this.toast('Too early — the fish swims off.', 2); setState('ready'); this.showPrompt('Cast the line'); }
          else if (t > wait) { setState('bite'); lake.addRipple(target.x, target.z, 1.0); audio?.splash(0.6); this.showPrompt('Hook it!'); }
        } else if (state === 'bite') {
          this.bobber.position.set(target.x + Math.sin(t * 30) * 0.03, (lake.surfaceY?.(target.x, target.z) ?? WATER_LEVEL) - 0.08 - Math.sin(t * 9) * 0.04, target.z);
          if (input.hit('e')) {
            setState('reel'); fishDist = player.pos.distanceTo(target); tension = 0.3; surge = 0;
            this.fishSize = Math.round(fish.min + (fish.max - fish.min) * Math.pow(Math.random(), 1.6));
            this.fishStrength = 0.35 + (this.fishSize - fish.min) / (fish.max - fish.min) * 0.5 + (fish.name === 'Northern pike' ? 0.3 : 0);
            tn.classList.add('show');
            this.showPrompt(null);
          } else if (t > 1.3) { this.toast('It slipped the hook.', 2); setState('ready'); this.showPrompt('Cast the line'); }
        } else if (state === 'reel') {
          const reeling = input.down('e') || input.mouseDown;
          surge -= dt;
          if (surge <= 0) surge = 0.6 + Math.random() * 1.4;
          const pulling = surge < 0.45;
          tension += (reeling ? 0.55 : -0.7) * dt + (pulling ? this.fishStrength * 0.9 * dt : 0) - (reeling ? 0 : 0.1 * dt);
          tension = clamp(tension, 0, 1.2);
          w.reelTension = Math.min(1, tension);
          fishDist -= (reeling ? 1.6 * (1.1 - tension * 0.5) : 0) * dt - (pulling ? this.fishStrength * 1.2 * dt : 0);
          audio?.reel(reeling);
          // bobber / fish follows the line in
          const dir = target.clone().sub(player.pos).setY(0).normalize();
          const fp = player.pos.clone().addScaledVector(dir, Math.max(1, fishDist)); fp.y = WATER_LEVEL - 0.05;
          fp.x += Math.sin(env.elapsed * 6) * 0.3 * (pulling ? 1 : 0.3);
          this.bobber.position.lerp(fp, 1 - Math.exp(-6 * dt));
          if (Math.random() < dt * 4) lake.addRipple(this.bobber.position.x, this.bobber.position.z, pulling ? 0.6 : 0.25);
          tn.querySelector('.tn-fill').style.width = `${Math.min(100, tension * 100)}%`;
          tn.querySelector('.tn-fill').style.background = tension > 0.85 ? '#ff7a62' : tension > 0.6 ? '#ffc08a' : '#f4e6d4';
          tn.querySelector('.tn-fish').style.left = `${clamp(100 - (fishDist / 14) * 100, 0, 100)}%`;
          if (tension >= 1.15) { audio?.reel(false); tn.classList.remove('show'); this.toast('Snap — the line broke.', 2.5); setState('ready'); this.showPrompt('Cast the line'); }
          else if (fishDist < 1.3) {
            audio?.reel(false); audio?.splash(1); lake.addRipple(this.bobber.position.x, this.bobber.position.z, 1);
            tn.classList.remove('show');
            setState('catch');
            this.heldFish = fishMesh(fish);
            const sc = this.fishSize / 100;
            this.heldFish.scale.setScalar(sc);
            w.arms.find((a) => a.s < 0).hand.add(this.heldFish);
            this.heldFish.position.set(0, -0.08 - sc * 0.2, 0.05); this.heldFish.rotation.set(Math.PI / 2, 0, 0);
            const entry = { name: fish.name, size: this.fishSize };
            this.journal.fish.push(entry);
            if (!this.journal.best || entry.size > this.journal.best.size) this.journal.best = entry;
            this.renderJournal();
            this.toast(`${fish.name} — ${this.fishSize} cm`, 4);
            audio?.chime();
            this.bobber.visible = false; this.line.visible = false;
          }
        } else if (state === 'catch') {
          w.fishState = 'idle';
          if (this.heldFish) this.heldFish.rotation.z = Math.sin(t * 14) * 0.25 * Math.max(0, 1 - t / 2);
          if (t > 3) {
            this.heldFish?.parent?.remove(this.heldFish); this.heldFish = null;
            setState('ready'); this.showPrompt('Cast again'); this.toast('You let it go back into the lake.', 2.5);
            lake.addRipple(target.x, target.z, 0.4);
          }
        }
        // line from rod tip to bobber with a soft sag
        if (this.line.visible) {
          const pos = this.line.geometry.attributes.position;
          const a = tip, b = this.bobber.position;
          const slack = state === 'reel' ? 0.15 * (1 - tension) : state === 'cast' ? 0.2 : 0.8;
          for (let i = 0; i < 32; i++) {
            const k = i / 31;
            pos.setXYZ(i, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(k * Math.PI) * slack * a.distanceTo(b) * 0.12, a.z + (b.z - a.z) * k);
          }
          pos.needsUpdate = true;
        }
      },
    };
  }

  fishShot() {
    const p = this.app.player.pos, yaw = this.app.player.yaw;
    const side = new V(Math.cos(yaw), 0, -Math.sin(yaw));
    const fwd = new V(Math.sin(yaw), 0, Math.cos(yaw));
    const seated = !!this.app.player.w.fishSeat;
    // seated: a lower, closer over-the-shoulder shot so the float and his hands share the frame
    return { pos: p.clone().addScaledVector(side, -2.1).addScaledVector(fwd, seated ? -3.6 : -4.6).add(new V(0, seated ? 1.55 : 2.3, 0)), look: p.clone().addScaledVector(fwd, 10).addScaledVector(side, 1.0).add(new V(0, seated ? -0.1 : 0.4, 0)), fov: 50 };
  }

  endFishing() {
    const { player, cam, audio } = this.app;
    audio?.reel(false);
    this.bobber.visible = false; this.line.visible = false; this.tension.classList.remove('show');
    if (this.heldFish) { this.heldFish.parent?.remove(this.heldFish); this.heldFish = null; }
    cam.clearShot();
    const w = player.w;
    if (w.fishSeat === 'edge') player.pos.z += 0.45;   // stand up back onto the planks
    w.fishSeat = null; w.reelTension = 0;
    w.setMode('idle'); player.locked = false; this.active = null; this.showPrompt(null);
  }

  // ---------------------------------------------------------------- pet the horse or a cow
  // He steps up beside its shoulder and strokes its neck (the user's "Petting Animal" clip: the right
  // hand reaches ~0.6 m ahead, 0.5 m to his right, at ~1.5 m); the animal stands still and watches him.
  // two fingers in the mouth; the nearest horse lifts its head and comes
  whistle() {
    const { player, audio, animals } = this.app; if (this.active || player.inWater) return; audio?.fx?.('whistle', { vol: 0.2, rev: 0.5, rate: 0.97 + Math.random() * 0.06 }); const a = animals?.call(player.pos);
    if (a) setTimeout(() => { this.app.onBlow?.(a); this.toast('Somewhere behind you, hooves.', 2.5); }, 900); else this.toast('Nothing comes. The horses are down by the cove way.', 3);
  }
  // both hands in the cold water, and up
  wash(q) {
    const { player, rig, audio, finds, kick, env } = this.app, w = player.w, f = q.yaw, fx = Math.sin(f), fz = Math.cos(f), ice = env.snowCover > 0.85; let t = 0, n = 0, wet = false, leave = false; player.locked = true; player.auto = null; player.vel.set(0, 0); const top = finds.basinG.position.y + finds.basinTop;
    const done = () => { player.locked = false; w.bend = 0; if (rig) rig.hands = null; this.active = null; };
    this.active = { kind: 'wash', label: 'at the basin', exitText: 'Step back', update: (dt, input) => {
      t += dt; if (t > 0.12 && (input.hit('e') || input.hit('escape'))) leave = true; w.speed = 0; w.setMode('idle'); player.yaw = dampAngle(player.yaw, f, 7, dt); player.pos.x = damp(player.pos.x, q.at.x, 5, dt); player.pos.z = damp(player.pos.z, q.at.z, 5, dt);
      const c = 2.3, u = (t - 0.5) % c / c, k = t < 0.5 ? 0 : u < 0.32 ? 0 : u < 0.58 ? (u - 0.32) / 0.26 : u < 0.84 ? 1 : 1 - (u - 0.84) / 0.16, e = k * k * (3 - 2 * k), y = (top - 0.03) * (1 - e) + (player.pos.y + 1.5) * e, z = 0.66 - 0.44 * e, rub = k === 1 ? 0.018 * Math.sin(t * 21) : 0, H = (s) => ({ p: new THREE.Vector3(player.pos.x + fx * z + fz * 0.06 * s, y + rub * s, player.pos.z + fz * z - fx * 0.06 * s), pole: new THREE.Vector3(fz * s, -0.9, -fx * s), w: Math.min(1, t * 2.5), curl: 0.5 });
      if (rig?.ok) rig.hands = { L: H(1), R: H(-1) }; w.bend = 0.62 * (1 - e) * Math.min(1, t * 2);
      if (u < 0.3 && t > 0.5 && !wet) { wet = true; n++; audio?.fx?.('splash', { vol: 0.16, rate: 1.25 }); kick?.burst?.('water', player.pos.x + fx * 0.62, top + 0.02, player.pos.z + fz * 0.62, -fx, -fz, 0.5, 0.25); } if (u > 0.6 && wet) { wet = false; audio?.fx?.('water', { vol: 0.14, rate: 1.1 }); kick?.burst?.('water', player.pos.x + fx * 0.24, player.pos.y + 1.45, player.pos.z + fz * 0.24, fx, fz, 0.4, 0.15); if (n === 1) this.toast(ice ? 'You break the ice with your knuckles. It wakes you to the bone.' : 'Cold as the hill it came out of.', 3); }
      if ((n >= 2 && u > 0.97) || (t > 0.6 && leave)) done();
    } };
  }
  // the macaw: an arm held out, and by and by a pound of blue and gold on it
  falconer(b) {
    const { player, rig, parrots: P } = this.app, w = player.w; let t = 0, k = 0, phase = 'wait'; player.locked = true; player.auto = null; player.vel.set(0, 0); const yaw = player.yaw, home = b.at, at = P.arm(), deck = this.app.treehouse, out = deck.yaw; b.go(at, { rounds: 0 }); w.busy = true;
    const done = () => { player.locked = false; w.busy = false; if (rig) rig.hands = null; this.active = null; };
    this.active = { kind: 'parrot', resting: true, label: 'with an arm held out', exitText: 'Let it go', get phase() { return phase; }, update: (dt, input) => {
      t += dt; w.speed = 0; w.setMode('idle'); player.yaw = dampAngle(player.yaw, out, 2.5, dt); k = damp(k, phase === 'go' ? 0 : 1, phase === 'go' ? 3 : 4, dt); const f = player.yaw, fx = Math.sin(f), fz = Math.cos(f), dip = phase === 'on' ? 0.05 * Math.exp(-t * 3) * Math.cos(t * 13) + 0.03 : 0; if (rig?.ok) rig.hands = { R: { p: new THREE.Vector3(player.pos.x + fx * 0.36 - fz * 0.42, player.pos.y + 1.24 - dip + 0.01 * Math.sin(this.app.env.elapsed * 1.4), player.pos.z + fz * 0.36 + fx * 0.42), pole: new THREE.Vector3(-fz, -0.55, fx), w: k, curl: 1.3 } };
      if (phase === 'wait' && b.state === 'perch' && b.at === at) { phase = 'on'; t = 0; this.toast('Heavier than it looks. It turns its head and considers you.', 3.5); }
      if (phase === 'on' && (t > 26 || (t > 1 && this.active.leave)) || (phase === 'wait' && t > 1 && this.active.leave)) { if (b.at === at) b.go(home, { rounds: 1 }); else b.to = home; phase = 'go'; t = 0; }
      if (phase === 'wait' && t > 34) { phase = 'go'; t = 0; } if (phase === 'go' && t > 0.9 && b.state !== 'off') done();
    } };
  }
  pet(a) {
    const { player, cam, rig } = this.app;
    const w = player.w, p = player.pos;
    const fwd = new V(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    let side = new V(fwd.z, 0, -fwd.x);                                // the animal's left
    if (side.dot(new V(p.x - a.pos.x, 0, p.z - a.pos.z)) < 0) side.negate();   // the flank he is on
    const shoulder = a.pos.clone().addScaledVector(fwd, a.S.length * (a.sp === 'horse' ? 0.27 : 0.2)).addScaledVector(side, 0.3);
    const yaw = Math.atan2(-side.x, -side.z);                          // facing the flank
    // hand offset in his frame: +x is his left, +z ahead
    const lx = -0.52, lz = 0.62;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const spot = shoulder.clone().sub(new V(lx * c + lz * sn, 0, -lx * sn + lz * c));
    spot.y = this.app.terrain.height(spot.x, spot.z);
    if (!player.walkable(spot.x, spot.z)) { this.toast('Can’t reach it from here.', 2); return; }
    player.locked = true; w.speed = 0; w.setMode('idle');
    const start = p.clone();
    const hold = () => { a.state = 'idle'; a.t = 0; a.wait = 30; a.target = null; a.petted = true; };
    hold();
    let t = 0, phase = 'in';
    const shot = { pos: new V(), look: new V(), fov: 44 };
    this.active = {
      kind: 'pet', resting: false, label: `petting the ${a.sp}`,
      update: (dt, input) => {
        t += dt; hold();
        if (phase === 'in') {
          const k = Math.min(1, t / 0.8), e = k * k * (3 - 2 * k);
          p.lerpVectors(start, spot, e);
          player.yaw = dampAngle(player.yaw, yaw, 8, dt);
          w.setMode(k < 1 ? 'move' : 'idle'); w.speed = k < 1 ? 1.2 : 0;
          if (k >= 1) {
            phase = 'pet'; t = 0; player.yaw = yaw; w.speed = 0;
            rig.play('pet', { loop: true, fade: 0.6 });
            this.toast(a.sp === 'horse' ? 'The horse leans into your hand and huffs softly.' : 'The cow stops chewing and lets you scratch her neck.', 3.5);
          }
        } else if (phase === 'pet') {
          // from ahead of the animal: his profile, his hand on its neck, its head turned to him
          shot.pos.copy(spot).addScaledVector(side, 0.35).addScaledVector(fwd, 3.0); shot.pos.y = spot.y + 1.6;
          shot.look.copy(spot).addScaledVector(side, -0.45); shot.look.y = spot.y + 1.3;
          if (t > 0.5 && !cam.shot) cam.setShot(shot);
          const leave = this.active.leave || ['w', 'a', 's', 'd'].some((k) => input.down(k));
          if (leave && t > 1.0) { phase = 'out'; t = 0; rig.stop(0.6); cam.clearShot(); }
        } else if (phase === 'out' && t > 0.6) {
          a.wait = 4 + Math.random() * 8; a.petted = false;
          player.locked = false; this.active = null; this.showPrompt(null);
        }
      },
      exitText: 'Stop',
    };
  }

  // ---------------------------------------------------------------- dive off the dock
  // a run-up of two steps, the jump clip, an arc out over the water and a splash; then he swims
  dive() {
    const { player, rig, audio, cam } = this.app;
    const lake = this.app.lake, w = player.w, p = player.pos;
    const dockEnd = this.app.village.dockEnd;
    const yaw = Math.PI;                                   // the dock runs out north (-z)
    const from = new V(dockEnd.x, dockEnd.y, dockEnd.z + 0.6), to = new V(dockEnd.x, WATER_LEVEL - player.swimY, dockEnd.z - 3.6);
    player.locked = true; w.speed = 0; w.setMode('idle'); player.vel.set(0, 0);
    let t = 0, phase = 'in', up = false, hit = false;
    const start = p.clone();
    this.showPrompt(null);
    this.active = {
      kind: 'dive', label: 'diving in',
      update: (dt) => {
        t += dt;
        player.yaw = dampAngle(player.yaw, yaw, 10, dt);
        if (phase === 'in') {
          const k = Math.min(1, t / 0.45);
          p.lerpVectors(start, from, k); w.setMode('move'); w.speed = 1.6;
          if (k >= 1) { phase = 'air'; t = 0; w.speed = 0; w.setMode('idle'); rig?.play('jump', { from: 0.35, speed: 1.5, fade: 0.1 }); audio?.whoosh?.(); }
        } else if (phase === 'air') {
          const k = Math.min(1, t / 0.95), arc = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.9;
          p.lerpVectors(from, to, k * k * (3 - 2 * k)); p.y = from.y + (to.y - from.y) * k * k + arc;
          if (!hit && k > 0.4 && p.y < WATER_LEVEL - 0.12) { hit = true; const at = { x: p.x, z: p.z - 0.1 }; lake.addRipple(at.x, at.z, 2.8); for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.45 + (i % 3) * 0.16; lake.addRipple(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, 0.7); } player.onSplash?.(at, 6.6); }
          if (k >= 1) {
            phase = 'splash'; t = 0; player.under = true;
            rig?.stop(0.35);
          }
        } else if (phase === 'splash') {
          // under, a glide through the green, and up again already swimming
          const q = Math.min(1, t / 1.25), deep = Math.min(1.25, Math.max(0, lake.depthAt(to.x, to.z) - player.swimY - 0.5));
          p.set(to.x, to.y - deep * Math.sin(Math.PI * Math.pow(q, 0.62)), to.z - 2.1 * (1 - (1 - q) ** 2)); player.swimW = Math.min(1, t / 0.45);
          if (q > 0.86 && !up) { up = true; audio?.fx?.('splash', { vol: 0.16, rate: 1.3 }); lake.addRipple(p.x, p.z, 1.1); this.app.splash?.at(p.x, WATER_LEVEL, p.z - 0.2, 0.22); }
          if (q >= 1) {
            player.swimming = true; player.under = false; player.swimW = 1; player.locked = false; this.active = null; this.app.toldSwim = true;
            cam.clearShot?.();
            this.toast('Splash! The water is cool and clear. Swim with WASD, Shift to go faster; head for the shore to climb out.', 5);
          }
        }
      },
    };
  }

  // ---------------------------------------------------------------- lie back in the grass
  // Button or call again / any move key to get up. A slow crane shot looks down at him in the
  // grass while the clouds and the day drift by.
  get isLying() { return this.active?.kind === 'lie'; }
  lieDown(opts = {}) {
    if (this.isLying) { this.active.getUp = true; return true; }
    const stars = !!opts.stars;
    if (this.active) return false;
    const { player, cam, env, terrain } = this.app;
    const w = player.w;
    if (player.surface || player.inWater || player.pos.y < WATER_LEVEL + 0.15) { this.toast('Find a patch of grass to lie down on.', 2.5); return false; }
    // lie along the slope's contour if the ground falls away under him
    const p = player.pos, h = (a, d) => terrain.height(p.x - Math.sin(a) * d, p.z - Math.cos(a) * d);
    let yaw = player.yaw;
    const drop = (a) => Math.abs(h(a, 1.8) - terrain.height(p.x, p.z));
    if (drop(yaw) > 0.3) { let best = yaw, bd = drop(yaw); for (let k = 1; k < 12; k++) { const a = yaw + (k * Math.PI) / 6; if (drop(a) < bd) { bd = drop(a); best = a; } } yaw = best; }
    if (drop(yaw) > 0.45) { this.toast('Too steep here — find a flatter spot.', 2.5); return false; }
    player.locked = true; w.speed = 0; w.setMode('idle');
    const chest = new V(), shot = { pos: new V(), look: new V(), fov: 46 };
    let t = 0, phase = 'turn';
    const rig = this.app.rig?.hasClips && this.app.rig.has('lieIdle') ? this.app.rig : null;
    let lieT = 0, clip = null, stretched = 0, slept = false;
    const head = () => chest.set(p.x - Math.sin(yaw) * 0.75, p.y + 0.25, p.z - Math.cos(yaw) * 0.75);
    this.active = {
      kind: 'lie', resting: true, relax: true, label: 'lying in the grass', getUp: false,
      update: (dt, input) => {
        t += dt;
        if (phase === 'turn') {
          player.yaw = dampAngle(player.yaw, yaw, 7, dt);
          if (Math.abs(Math.sin((player.yaw - yaw) / 2)) < 0.03 || t > 1) { player.yaw = yaw; phase = 'down'; t = 0; w.setMode('lie'); cam.setShot(shot); this.toast(stars ? 'You lie back on the ridge. The stars wheel slowly overhead.' : 'You lie back in the grass and watch the clouds drift.', 3.5); }
        }
        if (phase === 'down' || phase === 'lie') {
          // crane shot: above and to his side, drifting slowly round and down toward his face
          head();
          const side = Math.sin(t * 0.03) * 0.5 + 0.9;
          const a = yaw + Math.PI / 2 * side;
          const dist = Math.max(2.3, 3.6 - t * 0.02), hgt = Math.max(2.4, 3.6 - t * 0.015);
          shot.pos.set(chest.x + Math.sin(a) * dist * 0.55, chest.y + hgt, chest.z + Math.cos(a) * dist * 0.55);
          const gy = terrain.height(shot.pos.x, shot.pos.z) + 0.8; if (shot.pos.y < gy) shot.pos.y = gy;
          shot.look.copy(chest).addScaledVector(new V(Math.sin(yaw), 0, Math.cos(yaw)), 0.35);
          if (stars) {   // on the ridge at night: lie beside him and look up past his head at the sky
            shot.pos.set(chest.x + Math.sin(yaw + 2.6) * 0.9, chest.y + 0.55, chest.z + Math.cos(yaw + 2.6) * 0.9);
            shot.look.set(chest.x - Math.sin(yaw) * 14, chest.y + 26, chest.z - Math.cos(yaw) * 14);
            shot.fov = 70;
          }
          env.timeScale = (stars ? 16 : 8) * Math.max(1, this.app.panels?.settings.timeSpeed ?? 1);
          // flatten a bed in the grass under his whole body (grass.js honours pushOverride)
          if (this.app.grass) this.app.grass.pushOverride = { x: p.x - Math.sin(yaw) * 0.85, z: p.z - Math.cos(yaw) * 0.85, r: 1.05 * Math.min(1, t / 1.2 + (phase === 'lie' ? 1 : 0)), dx: Math.sin(yaw), dz: Math.cos(yaw), stretch: 1.6 };
          if (phase === 'down' && t > 1.6) phase = 'lie';
          // the user's motion clips take over once he is down: lying back, a long stretch with his
          // arms over his head, then dozing off on his side
          if (rig) {
            lieT += dt;
            if (!clip && lieT > 1.0) { rig.play('lieIdle', { fade: 1.0 }); clip = 'lieIdle'; }
            else if (clip === 'lieIdle' && lieT > 16 && !stretched) { rig.play('liePose', { fade: 1.6 }); clip = 'liePose'; stretched = lieT; }
            else if (clip === 'liePose' && lieT > stretched + 7) { rig.play('lieIdle', { fade: 1.6 }); clip = 'lieIdle'; }
            else if (clip === 'lieIdle' && lieT > 34) { rig.play('sleep', { fade: 2.4 }); clip = 'sleep'; this.toast('He dozes off in the warm grass…', 3.5); }
          }
          const leave = this.active.getUp || this.active.leave || ['w', 'a', 's', 'd'].some((k) => input.down(k));
          if (leave && t > 1.2) {
            phase = 'up'; t = 0; w.setMode('idle'); cam.clearShot(); env.timeScale = this.app.panels?.settings.timeSpeed ?? 1; if (this.app.grass) this.app.grass.pushOverride = null;
            slept = clip === 'sleep'; rig?.stop(0.7);
          }
        } else if (phase === 'up') {
          if (t > 1.4) {
            player.locked = false; this.active = null; this.showPrompt(null);
            // woken from a doze: a long stretch
            if (slept) this.app.moves?.perform('stretch', { quiet: true });
          }
        }
      },
      exitText: 'Get up',
    };
    return true;
  }

  // into the treehouse bed: he climbs in, lies back, dozes off; the night passes in a fade and he wakes in
  // the morning light from the round window, stretches, and gets up beside the bed
  sleep(at) {
    const { player, env, treehouse, cam } = this.app;
    const S = at || treehouse.spots, w = player.w;
    const rig = this.app.rig?.hasClips && this.app.rig.has('lieIdle') ? this.app.rig : null;
    player.locked = true; w.speed = 0;
    const start = player.pos.clone(), bed = S.bedRoot.clone(), side = S.bedSide.clone();
    let t = 0, phase = 'in', clip = null, slept = false;
    const night = env.hour > 19.5 || env.hour < 5;
    cam.setShot(S.bedShot);
    const getUp = () => { phase = 'up'; t = 0; w.setMode('idle'); rig?.stop(0.8); };
    this.active = {
      kind: 'bed', resting: true, relax: true, label: S.straw ? 'asleep in the straw' : 'tucked in under the quilt', exitText: 'Get up',
      update: (dt, input) => {
        t += dt;
        if (phase === 'in') {
          const k = Math.min(1, t / 1.3), e = k * k * (3 - 2 * k);
          player.pos.lerpVectors(start, bed, e);
          player.pos.y += Math.sin(e * Math.PI) * 0.3;
          player.yaw = dampAngle(player.yaw, S.bedYaw, 7, dt);
          if (k >= 1) { phase = 'lie'; t = 0; player.yaw = S.bedYaw; w.setMode('lie'); if (rig) rig.surfaceY = bed.y; this.toast(S.straw ? 'You sink into the straw. It smells of last summer.' : night ? 'You climb under the patchwork quilt.' : 'A nap sounds just right.', 3); }
        } else if (phase === 'lie') {
          player.pos.copy(bed); player.yaw = S.bedYaw;
          if (rig && !clip && t > 0.8) { rig.play('lieIdle', { fade: 1.0 }); clip = 'lieIdle'; }
          else if (rig && clip === 'lieIdle' && t > 3.2) { rig.play('sleep', { fade: 2.0 }); clip = 'sleep'; }
          if (t > 5.4) { phase = 'night'; t = 0; this.ui.fade.classList.add('on'); }
          const leave = this.active.leave || ['w', 'a', 's', 'd'].some((k) => input.down(k));
          if (leave && t > 1.0 && phase === 'lie') getUp();
        } else if (phase === 'night') {
          player.pos.copy(bed);
          if (t > 2.4 && !slept) {
            slept = true;
            const wasDay = env.day;
            env.skipTo(6.4);
            if (env.day === wasDay) env.newDay();
            this.journal.days = env.day + 1;
          }
          if (t > 3.6) {
            phase = 'wake'; t = 0; this.ui.fade.classList.remove('on');
            const lines = [S.straw ? 'Morning comes in under the thatch. There is straw in your hair.' : at ? 'Morning light comes in over the embroidered cloths.' : 'Morning light spills through the round window.', 'You wake to birdsong.', 'A new day in the valley.'];
            this.toast(`${env.seasonName}, day ${env.day + 1}. ${lines[env.day % lines.length]}`, 5);
          }
        } else if (phase === 'wake') {
          player.pos.copy(bed);
          if (rig && clip === 'sleep' && t > 1.4 && rig.has('liePose')) { rig.play('liePose', { fade: 1.4 }); clip = 'liePose'; }
          if (t > (rig ? 4.4 : 1.6) || (t > 1 && (this.active.leave || ['w', 'a', 's', 'd'].some((k) => input.down(k))))) getUp();
        } else if (phase === 'up') {
          // swing his legs out and stand up beside the bed
          const k = clamp((t - 0.5) / 0.9, 0, 1), e = k * k * (3 - 2 * k);
          player.pos.lerpVectors(bed, side, e);
          player.pos.y = THREE.MathUtils.lerp(bed.y, side.y, e) + Math.sin(e * Math.PI) * 0.15;
          if (k > 0.2 && rig) rig.surfaceY = null;
          if (k >= 1) {
            player.locked = false; this.active = null; this.showPrompt(null); cam.clearShot();
            if (rig) rig.surfaceY = null;
            if (slept) this.app.moves?.perform('stretch', { quiet: true });
          }
        }
      },
    };
  }

  // ---------------------------------------------------------------- the lantern works
  machines() {
    const fa = this.app.factory, on = fa.toggle();
    this.app.audio?.door?.();
    this.toast(on ? 'You haul the lever down. Steam hisses, the flywheel creaks round, and the whole hall wakes up.' : 'The lever comes up. The engine sighs and the shafts slowly run down.', 4);
  }
  makeLantern(b) {
    const fa = this.app.factory;
    this.sit({ ...b, from: b.approach, mode: 'sit', label: 'making a paper lantern',
      toast: fa.running ? 'Bamboo ribs on the mould, a brush of paste, then the washi, panel by panel…' : 'Bamboo ribs on the mould, a brush of paste, then the washi, panel by panel. (The machines are quiet.)',
      after: { t: 9, fn: () => { this.journal.lanterns = (this.journal.lanterns || 0) + 1; this.renderJournal(); this.toast(this.journal.lanterns === 1 ? 'Your first lantern! It goes up on the drying racks with the others.' : `Another lantern for the racks (${this.journal.lanterns} so far).`, 4); } } });
  }

  // ---------------------------------------------------------------- the ridge trail
  // He walks the trail himself (player.auto) at a steady pace (the climb takes a few hours of valley time); any move key
  // hands the walk back to you. Up from the trailhead to the lookout, or back down.
  hike(up, route = null) {
    const { player } = this.app, trail = route || this.app.trail;
    const M = trail.msgs || {};
    const pts = up ? trail.path : [...trail.path].reverse();
    let i = up ? trail.nearestIndex(player.pos) : pts.length - 1 - trail.nearestIndex(player.pos);
    if (!up) i = Math.max(0, i);
    const goal = up ? trail.spots.summit : trail.spots.trailhead;
    let stuckT = 0, lastP = player.pos.clone(), t = 0;
    const stop = (msg) => { player.auto = null; this.active = null; this.showPrompt(null); if (msg) this.toast(msg, 4); };
    this.toast(up ? (M.up || 'You set off up the ridge trail. (Any move key to walk it yourself.)') : (M.down || 'Down the switchbacks toward the lake. (Any move key to walk yourself.)'), 4);
    this.active = {
      kind: 'hike', label: up ? (M.labelUp || 'hiking up the ridge') : (M.labelDown || 'heading back down'), exitText: 'Stop here',
      update: (dt, input) => {
        t += dt;
        if (['w', 'a', 's', 'd'].some((k) => input.down(k))) { stop('You take it from here.'); return; }
        if (input.hit('e') || input.hit('escape')) { stop('You stop for a breather.'); return; }
        const p = player.pos;
        while (i < pts.length - 1 && Math.hypot(pts[i].x - p.x, pts[i].z - p.z) < 2.4) i++;
        const tgt = i >= pts.length - 1 ? goal : pts[i];
        const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz) || 1;
        const slope = Math.abs((pts[Math.min(i + 1, pts.length - 1)].y - pts[Math.max(0, i - 1)].y) / 3);
        player.auto = { dx: dx / d, dz: dz / d, speed: slope > 0.25 ? 2.1 : 2.8 };
        // if something blocks the way, hop on to the next point of the trail
        if (t > 1) { stuckT = p.distanceTo(lastP) < 0.6 * dt * 3 ? stuckT + dt : 0; lastP.copy(p); }
        if (stuckT > 2) { const q = pts[Math.min(i + 1, pts.length - 1)]; p.set(q.x, this.app.terrain.height(q.x, q.z), q.z); stuckT = 0; }
        if (i >= pts.length - 1 && d < 1.6) {
          if (up && !route) { this.journal.summits = (this.journal.summits || 0) + 1; this.renderJournal(); }
          stop(up ? (M.top || 'The top of the ridge. The lookout, the lake far below, the peaks beyond. Sit in the pavilion, try the scope, or light the campfire.') : (M.bottom || 'Back down by the lake.'));
        }
      },
    };
  }
  // the iron ladder between the watch room and the lantern: a quick fade, and he comes up through the hatch (or
  // down it onto the landing)
  ladder(up) {
    const L = this.app.lighthouse.spots, night = this.app.env.lampFactor > 0.3;
    ladder(this, L.ladder, up, () => this.toast(up ? (night ? 'Up through the hatch into the lantern. The great lens turns round the lamp, throwing its beams out to sea. The door to the gallery is on the landward side.'
      : 'Up through the hatch into the lantern: the brass and glass of the great lens, and the sea all round. The door out to the gallery is on the landward side.') : 'Down the ladder into the watch room.', 5));
  }
  // the brass glass on the gallery: the view narrows to the eyepiece and swings onto the nearest ship, following
  // her as she goes; A and D (or the arrow keys) look for another, the wheel zooms, E steps back
  telescope() { telescope(this); }
  logEntry() {
    const env = this.app.env, h = env.hour;
    const hh = String(Math.floor(h)).padStart(2, '0'), mm = String(Math.floor((h % 1) * 60)).padStart(2, '0');
    const wind = env.wind > 0.7 ? 'fresh breeze' : env.wind > 0.35 ? 'light airs' : 'calm';
    const sky = env.snowCover > 0.5 ? 'snow lying' : env.rain > 0.3 ? 'rain' : env.nightFactor > 0.5 ? 'clear, stars' : 'fair';
    const lamp = env.lampFactor > 0.3 ? 'Light burning well.' : 'Lens cleaned, wicks trimmed.';
    return `“${hh}:${mm}. Wind ${wind}, ${sky}, a long swell from the west. ${lamp} All quiet.” You blot the ink.`;
  }

  // the brass scope on the lookout: a long lens on the treehouse across the valley
  // the bucket goes down on its rope, strikes the water, fills, and is wound up again; and he drinks
  draw(Q, F) {
    const { player, audio, rig, env } = this.app, w = player.w, f = Q.yaw, fx = Math.sin(f), fz = Math.cos(f); player.locked = true; player.auto = null; player.vel.set(0, 0); let t = 0, phase = 'down', k = 0, tick = 0; const from = player.pos.clone(), B = new THREE.Vector3(); F.dropTo = 2.35; F.wellWater.visible = false; if (env.snowCover > 0.75) this.toast('A skin of ice down there. The bucket breaks it.', 3);
    const done = () => { player.locked = false; w.bend = 0; if (rig) rig.hands = null; this.active = null; F.dropTo = 0.5; };
    // both hands on the rope, one over the other
    const hold = (pull) => { if (!rig?.ok) return; k = Math.min(1, k + 0.05); const c = t * 3.4, y = (s) => 1.24 + (pull ? 0.17 * Math.sin(c + s * 1.57) : 0.06 * Math.sin(c + s * 1.57)), H = (s) => ({ p: B.copy(F.wellAt).setY(player.pos.y + y(s)).addScaledVector(new THREE.Vector3(fx, 0, fz), -0.5).clone().add(new THREE.Vector3(fz * 0.05 * s, 0, -fx * 0.05 * s)), pole: new THREE.Vector3(fz * s - fx * 0.3, -0.7, -fx * s - fz * 0.3), w: k, curl: 1.25 }); rig.hands = { L: H(1), R: H(-1) }; };
    this.active = { kind: 'well', label: 'at the well', exitText: 'Leave it', get phase() { return phase; }, update: (dt, input) => {
      t += dt; w.speed = 0; w.setMode('idle'); player.yaw = dampAngle(player.yaw, f, 7, dt); player.pos.x = damp(player.pos.x, Q.at.x + fx * 0.12, 5, dt); player.pos.z = damp(player.pos.z, Q.at.z + fz * 0.12, 5, dt);
      if ((tick -= dt) < 0 && phase !== 'drink' && phase !== 'fill') { tick = phase === 'up' ? 0.62 : 0.5; audio?.fx('creak', { vol: 0.07, rate: 1.3 + Math.random() * 0.2, rev: 0.15 }); }
      if (phase === 'down') { hold(false); if (F.drop > 2.3) { phase = 'fill'; t = 0; audio?.fx('splash', { vol: 0.3, rate: 0.8, rev: 0.8 }); audio?.fx('plop', { vol: 0.3, rate: 0.7, rev: 0.8 }); } }
      else if (phase === 'fill') { hold(false); if (t > 0.9) { phase = 'up'; t = 0; F.dropTo = 0.5; F.wellWater.visible = true; } }
      else if (phase === 'up') { hold(true); if (F.drop < 0.58) { phase = 'drink'; t = 0; audio?.fx('plop', { vol: 0.12, rate: 1.4 }); } }
      else if (t < 2.7) {      // two cupped hands into the bucket, and to his mouth
        const u = t < 0.7 ? 0 : t < 1.2 ? (t - 0.7) / 0.5 : t < 2.1 ? 1 : 1 - (t - 2.1) / 0.6, e = u * u * (3 - 2 * u), z = 0.52 - 0.32 * e, y = 0.86 + 0.66 * e, H = (s) => ({ p: new THREE.Vector3(player.pos.x + fx * z + fz * 0.055 * s, player.pos.y + y, player.pos.z + fz * z - fx * 0.055 * s), pole: new THREE.Vector3(fz * s, -0.8, -fx * s), w: Math.min(1, t * 3, (2.7 - t) * 3), curl: 0.55 }); if (rig?.ok) rig.hands = { L: H(1), R: H(-1) }; w.bend = 0.18 * (1 - e);
      } else { this.toast(env.snowCover > 0.5 ? 'So cold it hurts his teeth.' : env.summerW > 0.5 ? 'Cold as stone, in the middle of summer.' : 'Cold, and sweet, and it tastes a little of iron.', 3.5); done(); }
      if (input.hit('escape') || (input.hit('e') && t > 0.4)) done();
    } };
  }

  // hand over hand on the rope of the hoist, for as long as the basket is on its way
  hoist(up) {
    const { player, treehouse, audio } = this.app, O = treehouse.outside; O.dropTo = up ? 1.1 : 6.35; O.onCreak = () => audio?.fx?.('creak', { vol: 0.09, rate: 1.25 + Math.random() * 0.25 }); this.toast(up ? 'The pulley squeaks; the basket comes up, turning.' : 'You pay out the rope and the basket goes down past the deck.', 3.5); player.w.setMode('idle');
  }

  lookout(sp) {
    const { player, cam } = this.app;
    player.locked = true; player.w.speed = 0; player.w.setMode('idle');
    const from = player.pos.clone(); let t = 0;
    // sp.pan {amp, period}: the view swings slowly left and right about its centre
    const shot = sp.pan ? { pos: sp.shot.pos.clone(), look: sp.shot.look.clone(), fov: sp.shot.fov } : sp.shot;
    const aim = sp.pan ? sp.shot.look.clone().sub(sp.shot.pos) : null;
    cam.setShot(shot); sp.onStart?.();
    this.toast(sp.toast || 'Through the brass scope: the treehouse on its knoll, the dock, a curl of smoke from a cabin chimney.', 5);
    this.active = {
      kind: 'scope', resting: true, label: sp.label || 'looking through the scope', exitText: sp.exitText || 'Step back',
      update: (dt, input) => {
        t += dt;
        player.pos.lerp(sp.stand, Math.min(1, dt * 4)); player.yaw = dampAngle(player.yaw, sp.facing, 6, dt);
        if (aim) {
          const ph = (t / sp.pan.period) * Math.PI * 2;      // swing: out to one side and back; otherwise side to side
          const a = sp.pan.amp * (sp.pan.swing ? 0.5 - 0.5 * Math.cos(ph) : Math.sin(ph) * Math.min(1, t / 3)), c = Math.cos(a), s = Math.sin(a);
          shot.look.set(sp.shot.pos.x + aim.x * c + aim.z * s, sp.shot.pos.y + aim.y, sp.shot.pos.z - aim.x * s + aim.z * c);
        }
        if (t > 1 && (this.active.leave || ['w', 'a', 's', 'd'].some((k) => input.down(k)))) {
          cam.clearShot(); player.locked = false; this.active = null; this.showPrompt(null); sp.onEnd?.();
        }
      },
    };
  }
  campfire() {
    const tr = this.app.trail, on = !tr.fire.lit;
    tr.lightFire(on);
    if (on) { this.app.audio?.whoosh?.(); this.toast(this.app.env.nightFactor > 0.4 ? 'Kindling catches; the fire climbs into the logs and throws its light over the ridge.' : 'The fire catches. Sit by it a while (E on the log bench).', 4); }
    else this.toast('You scatter the embers and douse them.', 3);
  }

  // the Home button / I key / the door prompt: a quick fade and he's standing in the treehouse room
  goHome() {
    const { player, treehouse: th, cam } = this.app;
    if (this.isLying) { this.toast('Get up first.', 2); return false; }
    if (this.active) { this.toast('Finish what you’re doing first.', 2); return false; }
    if (th.isInside(player.pos)) { this.toast('You’re already home.', 2); return false; }
    const fade = this.ui.fade;
    player.locked = true; player.w.speed = 0;
    fade.style.transitionDuration = '0.55s'; fade.classList.add('on');
    this.active = { kind: 'travel', resting: true, update: () => {} };
    setTimeout(() => {
      player.pos.copy(th.spots.home); player.yaw = th.yaw + Math.PI; player.vel.set(0, 0); player.vy = 0;
      player.w.setMode('idle');
      cam.target.set(player.pos.x, player.pos.y + 1.55, player.pos.z); cam.yaw = player.yaw + Math.PI; cam.occl = 6;
      cam.roomW = 1; th.insideW = 1;       // straight into the room view, lamps already lit
      setTimeout(() => {
        fade.classList.remove('on');
        setTimeout(() => { fade.style.transitionDuration = ''; }, 700);
        player.locked = false; this.active = null;
        this.toast('Home. The lantern’s lit. E by the bed, the table or the armchair.', 4.5);
      }, 350);
    }, 600);
    return true;
  }

  // ---------------------------------------------------------------- per-frame
  update(dt, input) {
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.ui.toast.classList.remove('show'); }
    // free-shaking blossom trees settle back
    if (this.app.shakingTrees) for (const t of this.app.shakingTrees) { t.shakeT = Math.max(0, t.shakeT - dt * 0.9); t.setShake(t.shakeT); if (t.shakeT <= 0) this.app.shakingTrees.delete(t); }
    if (this.active) {
      // a press to leave is kept from the moment he begins, so it is never lost while he is still sitting down or climbing in
      const now = this.active; now.age = (now.age || 0) + dt; if (now.age > 0.12 && (input.hit('e') || input.hit('escape'))) now.leave = true;
      now.update(dt, input);
      if (this.active && this.active.exitText && !this.ui.prompt.classList.contains('show')) this.showPrompt(this.active.exitText);
      return;
    }
    const c = this.candidates();
    this.prompt = c[0] || null;
    const other = c[1] && c[1].text !== c[0].text ? c[1] : null; this.showPrompt(this.prompt?.text, other?.text);
    if (this.ladders(dt, input)) return;
    if (other && input.hit('q')) { this.showPrompt(null); other.go(); return; }
    if (this.prompt && input.hit('e')) { const p = this.prompt; this.showPrompt(null); p.go(); }
  }
  // ladders he walks on to without being asked (settle.js stepOn)
  ladders(dt, input) {
    const a = this.app, N = a.treehouse?.outside && a.treehouse.spots.nestLadder, L = a.lighthouse?.model && a.lighthouse.spots.ladder;
    return !!((N && stepOn(this, N, dt, input)) || (L && stepOn(this, L, dt, input)));
  }
  get resting() { return !!this.active?.resting; }
}
