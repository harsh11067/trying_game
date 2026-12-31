// The ridge trail and its summit (HIKE in layout.js). Along the trail: split chestnut stakes with a band of red earth, stepping stones
// on the steep pitches, mossy boulders off the path, and guide posts at the trailhead and where the lake trail leaves the lane; a
// small Jizo in his shelter watches over whoever sets out, stone lanterns light the trailhead and the top. On the peak stands an
// azumaya, the open thatched resting place of Japanese hill paths, on a terrace of field stones, with benches on three sides and a
// brass scope; beside it a cairn, and a fire ring with a kettle over it and a split log to sit on, on the flattest ground nearby.
// All modelled in Blender for this path (work/blender/wayside.py, the .blend beside it) and dressed like the hamlet (craft.js).
import * as THREE from 'three';
import { HIKE, PATHS, PATH_SAMPLES, WATER_LEVEL, LAKE, TREEHOUSE, ISLE, JIZO } from './layout.js';
import { mulberry32, clamp } from '../core/noise.js';
import { oneShadow } from '../render/still.js';
import { at as put, wayside } from './craft.js';

const V = THREE.Vector3;
const PAV = HIKE.lookout;                                // on the peak
const JUNCTION = { x: 165, z: -33.5 };                   // in the fork where the east lake trail leaves the lane

export class Trail {
  constructor(scene, terrain, colliders) {
    this.terrain = terrain; this.colliders = colliders;
    this.group = new THREE.Group(); this.group.name = 'trail';
    scene.add(this.group);
    const T = terrain;
    // the trail as world points with distances along it (the first point is the trailhead by the lake)
    const s = PATH_SAMPLES[PATHS.indexOf(HIKE.trail)];
    this.path = s.map(([x, z]) => new V(x, T.height(x, z), z));
    this.dist = [0];
    for (let i = 1; i < this.path.length; i++) this.dist.push(this.dist[i - 1] + Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].z - this.path[i - 1].z));
    this.length = this.dist[this.dist.length - 1];
    // the pavilion faces the lake; its terrace floor sits on the highest ground of its footprint
    this.pavYaw = Math.atan2(LAKE.x - PAV.x, LAKE.z - PAV.z);
    const c = Math.cos(this.pavYaw), sn = Math.sin(this.pavYaw);
    this.pavLocal = (lx, lz, y = 0) => new V(PAV.x + lx * c + lz * sn, this.pavY + y, PAV.z - lx * sn + lz * c);
    this.pavY = T.height(PAV.x, PAV.z) + 1.54;           // the terrace floor; five 26 cm steps down to the levelled top
    const P = this.pavLocal;
    // the terrace: walk up the steps (south) onto the boards; its sides stop you from below
    colliders.addSurface(PAV.x, PAV.z, 2.2, 2.2, this.pavYaw, () => this.pavY, 'pavilion');
    const st = P(0, 3.0); st.y = 0;
    colliders.addSurface(st.x, st.z, 1.0, 0.8, this.pavYaw, (lx, lz) => this.pavY + 0.02 - 0.26 * (clamp(Math.floor((lz + 0.8) / 0.32), 0, 4) + 1), 'steps');
    colliders.addBox(PAV.x, PAV.z, 2.22, 2.22, this.pavYaw, 'terrace', -1e9, this.pavY - 0.45);
    for (const sx of [-1.12, 1.12]) for (const [lz, dy] of [[2.52, 0.6], [3.16, 1.12]]) { const q = P(sx, lz); colliders.addBox(q.x, q.z, 0.06, 0.32, this.pavYaw, 'terrace', -1e9, this.pavY - dy); }      // the stones either side of the steps
    for (const [lx, lz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) { const q = P(lx, lz); colliders.addCircle(q.x, q.z, 0.16, 'post', this.pavY - 0.45, 1e9); }
    for (const [lx, lz, hx, hz] of [[0, -1.5, 1.6, 0.25], [1.5, 0, 0.25, 1.6], [-1.5, 0, 0.25, 1.6]]) {
      const q = P(lx, lz); colliders.addBox(q.x, q.z, hx, hz, this.pavYaw, 'bench', this.pavY - 0.45, this.pavY + 1);
    }
    const scope = P(0, 2.0, 1.25);
    colliders.addCircle(scope.x, scope.z, 0.12, 'scope', this.pavY - 0.45, 1e9);
    // campfire: the flattest patch a little east of the terrace, the log bench on its far side facing back to it
    let best = null;
    for (let a = 0; a < 12; a++) for (const r of [6.5, 8, 9.5]) {
      const x = PAV.x + Math.cos(a * Math.PI / 6) * r, z = PAV.z + Math.sin(a * Math.PI / 6) * r;
      const da = Math.atan2(x - PAV.x, z - PAV.z) - this.pavYaw;
      if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) < 0.7) continue;   // keep the view in front clear
      const hs = [0, 1, 2, 3].map((k) => T.height(x + Math.cos(k * 1.57) * 1.6, z + Math.sin(k * 1.57) * 1.6));
      const sc = Math.max(...hs) - Math.min(...hs) + this.pathNear(x, z, 3) * 2;
      if (!best || sc < best.sc) best = { x, z, sc };
    }
    this.fire = { pos: new V(best.x, T.height(best.x, best.z), best.z), lit: false };
    const away = Math.atan2(best.x - PAV.x, best.z - PAV.z);
    this.fireBench = new V(best.x + Math.sin(away) * 2.1, 0, best.z + Math.cos(away) * 2.1);
    this.fireBench.y = T.height(this.fireBench.x, this.fireBench.z);
    this.fireBenchYaw = away + Math.PI;     // facing the fire
    colliders.addCircle(best.x, best.z, 0.84, 'campfire');
    colliders.addBox(this.fireBench.x, this.fireBench.z, 0.95, 0.25, this.fireBenchYaw, 'logbench');
    // where things happen (the fire seat sits 26 cm toward the fire from the log's centre: hips over the log, knees to the fire)
    const out = new V(Math.sin(this.pavYaw), 0, Math.cos(this.pavYaw));
    const seat = P(0, -1.45, 0.47);
    this.spots = {
      trailhead: this.path[Math.min(3, this.path.length - 1)].clone(),     // a few metres up from where it leaves the lake trail
      summit: P(0, 3.9, -1.3),
      view: { seat, facing: this.pavYaw, approach: P(0, -0.7), label: 'taking in the view', relax: true,
        shot: { pos: P(0.55, -2.05, 1.55), look: seat.clone().addScaledVector(out, 60).setY(this.pavY - 12), fov: 50 } },
      scope: { stand: P(0, 1.55), facing: this.pavYaw, shot: { pos: P(0, 2.55, 1.28), look: new V(TREEHOUSE.x, T.height(TREEHOUSE.x, TREEHOUSE.z) + 9, TREEHOUSE.z), fov: 9 } },
      fireSeat: { seat: this.fireBench.clone().setY(this.fireBench.y + 0.5).addScaledVector(new V(-Math.sin(away), 0, -Math.cos(away)), 0.26), facing: this.fireBenchYaw, approach: this.fireBench.clone().addScaledVector(new V(Math.sin(away), 0, Math.cos(away)), 0.8), relax: false, label: 'warming up by the fire',
        shot: { pos: this.fireBench.clone().add(new V(Math.sin(away + 0.9) * 2.6, 1.7, Math.cos(away + 0.9) * 2.6)), look: this.fire.pos.clone().add(new V(0, 0.5, 0)), fov: 46 } },
    };
    // the islet in the lake: a log to sit on, turned to the ridge and grandma's windows across the water
    const iy = 2.2, bx = ISLE.x - 0.5, bz = ISLE.z + 0.75, f = new V(Math.sin(iy), 0, Math.cos(iy)), by = T.height(bx, bz); this.isle = { x: bx, z: bz, yaw: iy, toro: [ISLE.x + 1.75, ISLE.z - 1.35] };
    colliders.addBox(bx, bz, 0.95, 0.25, iy, 'logbench');
    this.spots.isle = { seat: new V(bx, by + 0.5, bz).addScaledVector(f, 0.26), facing: iy, approach: new V(bx, by, bz).addScaledVector(f, -0.8), relax: false, label: 'on the islet',
      shot: { pos: new V(bx - f.x * 3.0 - f.z * 1.5, by + 1.75, bz - f.z * 3.0 + f.x * 1.5), look: new V(bx + f.x * 30, by + 3.5, bz + f.z * 30), fov: 46 } };
    this.lanternSpots = [];
    this.smoke = { pos: this.fire.pos.clone().add(new V(0, 1.1, 0)), smoking: false };
    this.fireSpot = Object.assign(this.fire.pos.clone().add(new V(0, 0.6, 0)), { indoor: 3.2, color: new THREE.Color('#ff8a3a'), fire: true });
    this.crackleT = 0;
  }

  pathNear(x, z, r) {
    for (const p of this.path) if (Math.hypot(p.x - x, p.z - z) < r) return 1;
    return 0;
  }
  // index of the trail point nearest p
  nearestIndex(p) {
    let bi = 0, bd = Infinity;
    this.path.forEach((q, i) => { const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } });
    return bi;
  }
  onTrail(p, r = 4) { const q = this.path[this.nearestIndex(p)]; return Math.hypot(q.x - p.x, q.z - p.z) < r; }

  async load(loader) {
    const { kit, mats } = await wayside(loader), T = this.terrain, rnd = mulberry32(77), I = new THREE.Matrix4(), G = this.group, P = this.pavLocal, H = (x, z) => T.height(x, z);
    this.toroGlow = mats.glow; this.embers = mats.embers;
    // marker posts every 32 m, alternating sides, the blaze turned to the path
    const markers = []; let nStep = 0, nRock = 0;
    // boulders: where they lie and how big (x, ground y, z, radius, turn). Nature puts photo-scanned rocks there
    this.boulders = []; this.steps = []; const boulder = (v, x, y, z, yaw, sc) => { const s = [0.8, 0.45, 1.2][v] * sc; nRock++; this.boulders.push({ x, y, z, s, q: new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw) }); this.colliders.addCircle(x, z, s * 0.95, 'rock', y - 2, y + s * 0.58); };
    let nextMark = 6, side = 1;
    for (let i = 1; i < this.path.length - 1; i++) {
      const p = this.path[i], q = this.path[i + 1];
      const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz) || 1;
      if (this.dist[i] >= nextMark && p.y > WATER_LEVEL + 0.6) {
        nextMark += 32; side = -side;
        let x = p.x - (dz / L) * 1.6 * side, z = p.z + (dx / L) * 1.6 * side; if (this.pathNear(x, z, 1.35)) { side = -side; x = p.x - (dz / L) * 1.6 * side; z = p.z + (dx / L) * 1.6 * side; }
        if (!this.pathNear(x, z, 1.35)) markers.push(['WS_Mark', put(x, H(x, z) - 0.02, z, Math.atan2(p.x - x, p.z - z) + (rnd() - 0.5) * 0.3).multiply(new THREE.Matrix4().makeRotationZ((rnd() - 0.5) * 0.09))]);
        this.colliders.addCircle(x, z, 0.12, 'marker');
      }
      // stepping stones up the steep pitches, set into the ground across the path
      const grade = (q.y - p.y) / L;
      if (Math.abs(grade) > 0.2 && nStep < 70) {
        nStep++; this.steps.push({ x: p.x, z: p.z, y: T.height(p.x, p.z), s: 0.42 + rnd() * 0.12, yaw: Math.atan2(dx, dz) + Math.PI / 2 + (rnd() - 0.5) * 0.5 }); rnd(); rnd();
      }
      // boulders off the path on the hill, a few metres out, never on it
      if (p.y > 8 && rnd() < 0.07 && nRock < 18) {
        const off = 3.5 + rnd() * 4, sd = rnd() < 0.5 ? -1 : 1;
        const x = p.x - (dz / L) * off * sd, z = p.z + (dx / L) * off * sd;
        if (!this.pathNear(x, z, 2.6)) {
          const k = Math.floor(rnd() * 3), sc = 0.7 + rnd() * 0.7;
          boulder(k, x, T.height(x, z), z, rnd() * 6.28, sc);
        }
      }
    }
    // the islet is edged with stones, half in the water, open where the bridge lands
    for (let k = 0; k < 19; k++) {
      const a = k * 0.3307 + 0.12 * Math.sin(k * 5.1), da = Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)); if (Math.abs(da) < 0.34) continue;
      let r = 3; while (T.height(ISLE.x + Math.cos(a) * r, ISLE.z + Math.sin(a) * r) > 0.1 && r < 7) r += 0.1;
      const x = ISLE.x + Math.cos(a) * (r + 0.1), z = ISLE.z + Math.sin(a) * (r + 0.1), v = [0, 1, 0, 2, 1][k % 5], sc = [0.62, 0.85, 0.5][v] * (0.85 + 0.35 * (Math.sin(k * 7.7) * 0.5 + 0.5));
      boulder(v, x, -0.12, z, k * 2.4, sc);
    }
    kit.join(markers, 'marks', G, true); this.markerCount = markers.length;
    // guide posts, their boards pegged on toward where they lead, the words brushed on both faces
    const words = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/signs.webp'); words.colorSpace = THREE.SRGBColorSpace; words.anisotropy = 8;
    const ink = new THREE.MeshStandardMaterial({ map: words, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); ink.userData.noAge = ink.userData.noWeather = true; ink.name = 'ink';
    const sign = (x, z, list) => {
      const y = H(x, z), items = [], aim = (to) => Math.atan2(-(to.z - z), to.x - x); items.push(['WS_SignPost', put(x, y, z, aim(list[0][0]))]);
      for (const [to, h, row] of list) {
        const M = put(x, y + h, z, aim(to)); items.push(['WS_SignBoard', M]);
        for (const f of [1, -1]) { const g = new THREE.PlaneGeometry(0.58, 0.145); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 4); if (f < 0) g.rotateY(Math.PI); g.translate(f > 0 ? 0.36 : 0.31, 0, f > 0 ? 0.0995 : 0.0705).applyMatrix4(M); const m = new THREE.Mesh(g, ink); m.receiveShadow = true; m.name = 'words'; m.userData.noCover = true; G.add(m); }
      }
      this.colliders.addCircle(x, z, 0.14, 'sign'); return items;
    };
    // at the trailhead the props sit off the path's own line: a = along it, b = across (+ to the east side)
    const at = (a, b) => {
      let i = 0; while (i < this.path.length - 2 && this.dist[i + 1] < a) i++;
      const p = this.path[i], q = this.path[i + 1], L = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const ux = (q.x - p.x) / L, uz = (q.z - p.z) / L, f = (a - this.dist[i]);
      return [p.x + ux * f - uz * b, p.z + uz * f + ux * b];
    };
    const [sx, sz] = at(2.5, 3.0), ahead = this.path[Math.min(this.path.length - 1, 14)];
    kit.join(sign(JUNCTION.x, JUNCTION.z, [[new V(200, 0, -90), 1.66, 1], [new V(100, 0, -40), 1.42, 2]]), 'crossing', G, true);
    // the trailhead: a pair of stone lanterns either side of the way, the guide post, and the little Jizo looking across the path
    const lamps = (list, dy = 1.12, perch = 0.63) => { for (const [x, z, r = 0.36] of list) { this.colliders.addCircle(x, z, r, 'toro'); const l = new V(x, H(x, z) + dy, z); l.perch = perch; this.lanternSpots.push(l); } }, turn = this.pavYaw;
    const pair = [at(6, 2.6), at(6, -2.6)], jx = JIZO.x, jz = JIZO.z, [ox, oz] = at(11, 0), jy = Math.atan2(ox - jx, oz - jz), jh = Math.min(H(jx, jz), H(jx + Math.sin(jy) * 0.3, jz + Math.cos(jy) * 0.3)) - 0.03; this.jizo = new V(jx, jh, jz); this.colliders.addBox(jx, jz, 0.42, 0.33, jy, 'shelter', jh - 1, jh + 1.7);
    this.spots.jizo = { stand: new V(jx + Math.sin(jy) * 1.05, 0, jz + Math.cos(jy) * 1.05), facing: jy + Math.PI }; this.spots.jizo.stand.y = H(this.spots.jizo.stand.x, this.spots.jizo.stand.z);
    kit.join([...pair.map(([x, z], i) => ['WS_Toro', put(x, H(x, z) - 0.03, z, turn + i * 0.4)]), ...sign(sx, sz, [[ahead, 1.66, 0], [new V(200, 0, -90), 1.42, 1]]), ['WS_Jizo', put(jx, jh, jz, jy)]], 'trailhead', G, true); lamps(pair);
    // the peak: lanterns at the foot of the steps, a cairn on the west shoulder, the fire ring and its log
    const top = [-1.45, 1.45].map((lx) => { const q = P(lx, 4.3); return [q.x, q.z]; }), cq = P(-3.6, -2.8); this.colliders.addCircle(cq.x, cq.z, 0.55, 'cairn'); lamps(top);
    const F = this.fire.pos, B = this.fireBench;
    kit.join([...top.map(([x, z], i) => ['WS_Toro', put(x, H(x, z) - 0.03, z, turn + 0.2 + i * 0.5)]), ['WS_Cairn', put(cq.x, H(cq.x, cq.z) - 0.03, cq.z, 0.4)], ['WS_Fire', put(F.x, F.y - 0.02, F.z, 0.3)], ['WS_LogBench', put(B.x, B.y - 0.02, B.z, this.fireBenchYaw)]], 'peak', G, true);
    // the islet: a low lantern with a broad cap for the snow to lie on, close by the water, and a log to sit on
    const [tx, tz] = this.isle.toro; lamps([[tx, tz, 0.46]], 0.57, 0.52);
    kit.join([['WS_Yukimi', put(tx, H(tx, tz) - 0.01, tz, 0.5)], ['WS_LogBench', put(this.isle.x, H(this.isle.x, this.isle.z) - 0.02, this.isle.z, this.isle.yaw)]], 'islet', G, true);
    // the resting place itself
    const g = this.pavilion = new THREE.Group(); g.name = 'azumaya'; g.position.set(PAV.x, this.pavY, PAV.z); g.rotation.y = this.pavYaw; G.add(g); kit.join([['WS_PavStone', I], ['WS_PavWood', I], ['WS_PavRoof', I]], 'azumaya', g); oneShadow(g);
    // flames for the campfire: three crossed cards with a licking shader, only while it burns
    const fm = this.flameMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uF: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime, uF; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          vec2 uv = vUv; float y = uv.y;
          float w = n(vec2(uv.x * 4.0, y * 3.0 - uTime * 3.2)) * 0.6 + n(vec2(uv.x * 9.0, y * 6.0 - uTime * 5.0)) * 0.4;
          float shape = 1.0 - smoothstep(0.0, 0.5 - y * 0.42, abs(uv.x - 0.5 + (w - 0.5) * 0.25 * y));
          float a = shape * smoothstep(1.0, 0.25, y + w * 0.35) * smoothstep(0.0, 0.08, y);
          vec3 c = mix(vec3(1.0, 0.75, 0.32), vec3(0.95, 0.22, 0.03), smoothstep(0.1, 0.8, y));
          gl_FragColor = vec4(c * a * 1.8 * uF, a * uF);
        }`,
    });
    const flames = new THREE.Group();
    for (let k = 0; k < 3; k++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.86), fm); q.position.y = 0.46; q.rotation.y = k * Math.PI / 3; flames.add(q); }
    flames.position.copy(this.fire.pos); flames.visible = false;
    this.group.add(flames); this.flames = flames;
  }

  lightFire(on = true) { this.fire.lit = on; this.smoke.smoking = on; }

  update(env, dt, focus, audio) {
    const lamp = env.lampFactor;
    if (this.toroGlow) this.toroGlow.emissiveIntensity = lamp * (1.5 + 0.12 * Math.sin(env.elapsed * 6.7) * Math.sin(env.elapsed * 2.9));
    const lit = this.fire.lit;
    this.flameF = (this.flameF || 0) + ((lit ? 1 : 0) - (this.flameF || 0)) * Math.min(1, dt * (lit ? 0.8 : 1.5));
    if (this.flames) {
      this.flames.visible = this.flameF > 0.01;
      this.flameMat.uniforms.uTime.value = env.elapsed; this.flameMat.uniforms.uF.value = this.flameF * (0.85 + 0.15 * Math.sin(env.elapsed * 9.3));
    }
    if (this.embers) this.embers.emissiveIntensity = this.flameF * 5.5;
    this.fireSpot.indoor = 3.2 * this.flameF;
    this.fireSpot.flick = 0.8 + 0.12 * Math.sin(env.elapsed * 11.3) + 0.08 * Math.sin(env.elapsed * 23.1 + 1.7);
    // the fire burns down if you wander off down the hill
    if (lit && focus && focus.distanceTo(this.fire.pos) > 160) this.lightFire(false);
    if (lit && audio && focus) {
      const d = focus.distanceTo(this.fire.pos);
      this.crackleT -= dt;
      if (this.crackleT <= 0 && d < 22) { this.crackleT = 0.35 + Math.random() * 0.6; audio.fx?.('crackle', { vol: 0.22 * this.flameF * (1 - d / 22), rate: 0.85 + Math.random() * 0.3 }); }
    }
  }
}
