// The ridge trail and its summit (HIKE in layout.js). Along the trail: weathered cedar marker posts with the red
// band of the valley's lanterns, stepping stones on the steep pitches, mossy granite boulders off the path, and
// signposts with arrow boards at the trailhead and where the lake trail leaves the lane; stone lanterns (toro) light
// the trailhead and the top. On the peak stands an azumaya, the open pavilion of Japanese hill paths, on a raised
// stone terrace, with benches facing the lake and a brass scope; beside it a cairn, and a campfire ring with a log
// bench on the flattest ground nearby. Props from Blender (props_trail.glb); the pavilion from Unreal (summit.glb,
// its occlusion baked there).
import * as THREE from 'three';
import { HIKE, PATHS, PATH_SAMPLES, WATER_LEVEL, LAKE, TREEHOUSE, ISLE } from './layout.js';
import { mulberry32, clamp } from '../core/noise.js';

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
    colliders.addCircle(best.x, best.z, 0.75, 'campfire');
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
    const [props, summit] = await Promise.all([loader.loadAsync(import.meta.env.BASE_URL + 'models/props_trail.glb'), loader.loadAsync(import.meta.env.BASE_URL + 'models/summit.glb').catch(() => null)]);
    const T = this.terrain, rnd = mulberry32(77);
    const src = {};
    props.scene.traverse((o) => { if (o.parent === props.scene) src[o.name] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // instance a prop (a mesh, or a group of meshes) at many matrices: one draw per material
    const inst = (node, mats) => {
      if (!node || !mats.length) return;
      node.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
      node.traverse((o) => {
        if (!o.isMesh) return;
        const rel = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
        mats.forEach((m, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, rel)));
        im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
        this.group.add(im);
      });
    };
    const place = (node, x, z, yaw, s = 1, dy = 0) => {
      const o = node.clone(); o.position.set(x, T.height(x, z) + dy, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(s);
      this.group.add(o); return o;
    };
    const mtx = (x, y, z, yaw, s = 1) => new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw), new V(s, s, s));
    // marker posts every 32 m, alternating sides, the blaze turned to the path
    const markers = [], steps = [[], [], []], rocks = [[], [], []];
    // boulders: where they lie and how big (x, ground y, z, radius, turn). Nature puts photo-scanned rocks there; without them the plain ones stand
    this.boulders = []; this.steps = []; const boulder = (v, x, y, z, yaw, sc) => { const s = [0.8, 0.45, 1.2][v] * sc; rocks[v].push(mtx(x, y, z, yaw, sc)); this.boulders.push({ x, y, z, s, q: new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw) }); this.colliders.addCircle(x, z, s * 0.95, 'rock', y - 2, y + s * 0.58); };
    let nextMark = 6, side = 1;
    for (let i = 1; i < this.path.length - 1; i++) {
      const p = this.path[i], q = this.path[i + 1];
      const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz) || 1;
      if (this.dist[i] >= nextMark && p.y > WATER_LEVEL + 0.6) {
        nextMark += 32; side = -side;
        let x = p.x - (dz / L) * 1.6 * side, z = p.z + (dx / L) * 1.6 * side; if (this.pathNear(x, z, 1.35)) { side = -side; x = p.x - (dz / L) * 1.6 * side; z = p.z + (dx / L) * 1.6 * side; }
        if (!this.pathNear(x, z, 1.35)) markers.push(mtx(x, T.height(x, z), z, Math.atan2(p.x - x, p.z - z)));
        this.colliders.addCircle(x, z, 0.12, 'marker');
      }
      // stepping stones up the steep pitches, set into the ground across the path
      const grade = (q.y - p.y) / L;
      if (Math.abs(grade) > 0.2 && steps.flat().length < 70) {
        const k = steps.flat().length % 3; this.steps.push({ x: p.x, z: p.z, y: T.height(p.x, p.z), s: 0.42 + rnd() * 0.12, yaw: Math.atan2(dx, dz) + Math.PI / 2 + (rnd() - 0.5) * 0.5 });
        steps[k].push(mtx(p.x, T.height(p.x, p.z) - 0.07, p.z, Math.atan2(dx, dz) + Math.PI / 2 + (rnd() - 0.5) * 0.3, 0.9 + rnd() * 0.2));
      }
      // boulders off the path on the hill, a few metres out, never on it
      if (p.y > 8 && rnd() < 0.07 && rocks.flat().length < 18) {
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
    inst(src.trail_post, markers);
    const n0 = this.group.children.length; steps.forEach((m, k) => inst(src[`step_${k}`], m)); rocks.forEach((m, k) => inst(src[`boulder_${k}`], m)); this.plainBoulders = this.group.children.slice(n0);
    this.markerCount = markers.length;
    // signposts: at the trailhead (up the ridge / back to the lake) and at the lane (to the lake trail / the village)
    const sign = (x, z, upTo, downTo) => {
      const o = place(src.sign_post, x, z, 0);
      const aim = (b, to) => { if (b) b.rotation.y = Math.atan2(-(to.z - z), to.x - x); };
      aim(o.getObjectByName('sign_board_up'), upTo); aim(o.getObjectByName('sign_board_down'), downTo);
      this.colliders.addCircle(x, z, 0.14, 'sign');
    };
    // at the trailhead the props sit off the path's own line: a = along it, b = across (+ to the east side)
    const at = (a, b) => {
      let i = 0; while (i < this.path.length - 2 && this.dist[i + 1] < a) i++;
      const p = this.path[i], q = this.path[i + 1], L = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const ux = (q.x - p.x) / L, uz = (q.z - p.z) / L, f = (a - this.dist[i]);
      return [p.x + ux * f - uz * b, p.z + uz * f + ux * b];
    };
    const [sx, sz] = at(2.5, 3.0), ahead = this.path[Math.min(this.path.length - 1, 14)];
    sign(sx, sz, ahead, new V(200, 0, -90));
    sign(JUNCTION.x, JUNCTION.z, new V(200, 0, -90), new V(100, 0, -40));
    // stone lanterns: a pair either side of the trail just past its start, and flanking the terrace steps on the peak
    const toros = [at(6, 2.6), at(6, -2.6)];
    for (const lx of [-1.45, 1.45]) { const q = this.pavLocal(lx, 4.3); toros.push([q.x, q.z]); }
    toros.push(this.isle.toro);
    for (const [x, z] of toros) {
      place(src.stone_toro, x, z, this.pavYaw, 1.15, -0.04);
      this.colliders.addCircle(x, z, 0.36, 'toro');
      this.lanternSpots.push(new V(x, T.height(x, z) + 0.46, z));
    }
    props.scene.traverse((o) => { if (o.isMesh && o.material.name === 'ToroGlow') this.toroGlow = o.material; if (o.isMesh && o.material.name === 'Embers') this.embers = o.material; });
    // the peak: cairn on the west shoulder, the campfire ring and its log bench
    const cq = this.pavLocal(-3.6, -2.8); place(src.cairn, cq.x, cq.z, 0.4, 1.1, -0.05); this.colliders.addCircle(cq.x, cq.z, 0.55, 'cairn');
    place(src.campfire, this.fire.pos.x, this.fire.pos.z, 0.3, 1, -0.03);
    { // the split logs get real bark and grain, laid along their length
      const tl = new THREE.TextureLoader(), get = (f, srgb) => { const t = tl.load(import.meta.env.BASE_URL + 'textures/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, wood = get('khata/beam.webp', 1), woodN = get('khata/beam_n.webp'), bark = get('trees/bark_oak.webp', 1);
      src.log_bench.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(src.log_bench.matrixWorld).invert(), v = new V(), n = new V(), rel = new THREE.Matrix4();
      src.log_bench.traverse((o) => { if (!o.isMesh || !/Bark|SplitWood/.test(o.material.name)) return; const g = o.geometry = o.geometry.toNonIndexed(), p = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(p.count * 2), split = /Split/.test(o.material.name); rel.multiplyMatrices(inv, o.matrixWorld);
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(rel); n.fromBufferAttribute(N, i).transformDirection(rel); const end = Math.abs(n.x) > 0.7; uv[i * 2] = end ? v.z / 0.7 : split ? v.z / 0.9 + 0.3 : Math.atan2(v.y - 0.3, v.z) * 0.35; uv[i * 2 + 1] = end ? v.y / 0.7 : v.x / (split ? 1.5 : 0.9); }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.material = new THREE.MeshStandardMaterial(split ? { name: 'log-split', map: wood, normalMap: woodN, roughness: 0.85, color: '#a88a68' } : { name: 'log-bark', map: bark, bumpMap: bark, bumpScale: 2.5, roughness: 0.97, color: '#5b4738' }); });
    }
    place(src.log_bench, this.isle.x, this.isle.z, this.isle.yaw, 1, -0.04);
    place(src.log_bench, this.fireBench.x, this.fireBench.z, this.fireBenchYaw, 1, -0.04);
    // the pavilion
    if (summit) {
      const tl = new THREE.TextureLoader();
      const ao = await tl.loadAsync(import.meta.env.BASE_URL + 'textures/ao/SM_YS_Pavilion.jpg').catch(() => null);
      if (ao) { ao.flipY = false; ao.channel = 1; }
      const grain = await tl.loadAsync(import.meta.env.BASE_URL + 'textures/room/grain.jpg').catch(() => null);
      if (grain) { grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(1.2, 1.2); }
      summit.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (const k of Object.keys(o.geometry.attributes)) {
          const a = o.geometry.attributes[k];
          if (a.normalized || !(a.array instanceof Float32Array)) {
            const f = new Float32Array(a.count * a.itemSize);
            for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
            o.geometry.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
          }
        }
        const m = o.material.clone(), key = (m.name || '').replace(/^MI_YG_/, '');
        if (/^(Timber|DarkWood)$/.test(key) && grain) m.map = grain;
        if (key === 'Kawara') { m.metalness = 0.15; m.roughness = 0.45; }
        if (key === 'Brass') { m.metalness = 0.6; m.roughness = 0.35; }
        if (ao && o.geometry.attributes.uv1) { m.aoMap = ao; m.aoMapIntensity = 1; }
        o.material = m; o.castShadow = true; o.receiveShadow = true;
      });
      const g = summit.scene;
      g.position.set(PAV.x, this.pavY, PAV.z); g.rotation.y = this.pavYaw;
      this.group.add(g);
      this.pavilion = g;
    }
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
    for (let k = 0; k < 3; k++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0), fm); q.position.y = 0.48; q.rotation.y = k * Math.PI / 3; flames.add(q); }
    flames.position.copy(this.fire.pos); flames.visible = false;
    this.group.add(flames); this.flames = flames;
  }

  lightFire(on = true) { this.fire.lit = on; this.smoke.smoking = on; }

  update(env, dt, focus, audio) {
    const lamp = env.lampFactor;
    if (this.toroGlow) this.toroGlow.emissiveIntensity = 0.2 + lamp * 3.2;
    const lit = this.fire.lit;
    this.flameF = (this.flameF || 0) + ((lit ? 1 : 0) - (this.flameF || 0)) * Math.min(1, dt * (lit ? 0.8 : 1.5));
    if (this.flames) {
      this.flames.visible = this.flameF > 0.01;
      this.flameMat.uniforms.uTime.value = env.elapsed; this.flameMat.uniforms.uF.value = this.flameF * (0.85 + 0.15 * Math.sin(env.elapsed * 9.3));
    }
    if (this.embers) this.embers.emissiveIntensity = 0.4 + this.flameF * 5.5;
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
