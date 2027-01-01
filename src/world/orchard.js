// Peach trees you can shake: blossoms burst, fruit drops, bounces, rolls, and can be gathered.
import * as THREE from 'three';
import { ORCHARD } from './layout.js';
import { makeBlossomTree } from './trees.js';
import { mulberry32 } from '../core/noise.js';

const FRUIT_R = 0.13;
// fruit kinds: colour (the sunny side blushes deeper), shape, and a touch of tint for the crown
export const FRUIT_KINDS = {
  peach: { name: 'peach', plural: 'peaches', col: '#ffc27a', s: [1, 1, 1], tint: [1, 1, 1] },
  apple: { name: 'apple', plural: 'apples', col: '#e0482e', s: [1.05, 0.95, 1.05], tint: [1.05, 1.0, 1.02] },
  persimmon: { name: 'persimmon', plural: 'persimmons', col: '#f58a1f', s: [1.12, 0.8, 1.12], tint: [1.0, 0.94, 0.88] },
  plum: { name: 'plum', plural: 'plums', col: '#7d2c6a', s: [0.74, 0.8, 0.74], tint: [0.98, 0.9, 1.02] },
  yuzu: { name: 'yuzu', plural: 'yuzu', col: '#f6cf3a', s: [0.86, 0.84, 0.86], tint: [0.93, 1.03, 0.93] },
};

export class Orchard {
  constructor(scene, terrain, colliders) {
    this.terrain = terrain;
    this.trees = [];
    this.fruits = [];
    const rnd = mulberry32(31);
    const fruitGeo = new THREE.SphereGeometry(FRUIT_R, 14, 10);
    // blush toward one side via vertex colours (times each fruit's own colour per instance)
    const col = [];
    const pa = fruitGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / FRUIT_R, x = pa.getX(i) / FRUIT_R;
      const blush = Math.max(0, x * 0.6 + y * 0.5);
      const c = new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.9, 0.55, 0.45), blush * 0.8);
      col.push(c.r, c.g, c.b);
    }
    fruitGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const fruitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const MAXF = ORCHARD.length * 14;
    this.fruitMesh = new THREE.InstancedMesh(fruitGeo, fruitMat, MAXF);
    this.fruitMesh.castShadow = true;
    this.fruitMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fruitMesh.frustumCulled = false;
    scene.add(this.fruitMesh);
    // little stem+leaf on hanging fruit is implied by the dark tip; keep it light

    this.kindCol = Object.fromEntries(Object.entries(FRUIT_KINDS).map(([k, v]) => [k, new THREE.Color(v.col)]));
    ORCHARD.forEach((o, i) => {
      const kind = FRUIT_KINDS[o.kind] || FRUIT_KINDS.peach;
      const s = 0.85 + rnd() * 0.25;
      const t = makeBlossomTree(500 + i, {
        trunkLen: 1.6 * s, trunkRad: 0.16 * s, maxDepth: 4, trunkSplits: 3, lenRatio: 0.7, radRatio: 0.6,
        spread: [0.75, 0.8, 0.85, 0.9], cardsPerTip: 11, cardSize: 0.72 * s, cardSpread: 0.78 * s, barkColor: '#5b4535', wobble: 0.4,
      });
      const y = terrain.height(o.x, o.z);
      t.group.position.set(o.x, y, o.z);
      t.group.rotation.y = rnd() * 6.28;
      t.group.scale.setScalar(1.15);
      t.group.traverse((m) => { if (m.isMesh && m.material?.userData?.uTint) m.material.userData.uTint.value.setRGB(...kind.tint); });
      scene.add(t.group);
      t.group.updateMatrixWorld(true);
      colliders.addCircle(o.x, o.z, 0.3, 'fruittree');
      const tree = { obj: t, pos: new THREE.Vector3(o.x, y, o.z), shake: 0, cooldown: 0, fruits: [], kind, kindId: o.kind || 'peach' };
      // hang fruit under outer tips
      const tips = t.tips.filter((p) => !p.small).sort(() => rnd() - 0.5).slice(0, 10);
      for (const tip of tips) {
        const hang = tip.p.clone().add(new THREE.Vector3(0, -0.45 - rnd() * 0.3, 0)).applyMatrix4(t.group.matrixWorld);
        const f = { tree, hang, pos: hang.clone(), vel: new THREE.Vector3(), state: 'hang', regrow: 0, spin: new THREE.Euler(), id: this.fruits.length };
        this.fruits.push(f); tree.fruits.push(f);
      }
      this.trees.push(tree);
    });
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.one = new THREE.Vector3(1, 1, 1);
    this.onLand = null;
  }

  // shake a tree: returns number of fruits dropped
  shake(tree, env) {
    tree.shake = 1;
    const hanging = tree.fruits.filter((f) => f.state === 'hang');
    if (env.snowCover > 0.5) return 0;
    let n = Math.min(hanging.length, 2 + Math.floor(Math.random() * 3));
    for (const f of hanging.sort(() => Math.random() - 0.5).slice(0, n)) {
      f.state = 'fall';
      f.vel.set((Math.random() - 0.5) * 0.8, -0.5, (Math.random() - 0.5) * 0.8);
    }
    return n;
  }

  nearestTree(p, maxD = 2.6) {
    let best = null, bd = maxD;
    for (const t of this.trees) { const d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  nearestGroundFruit(p, maxD = 1.6) {
    let best = null, bd = maxD;
    for (const f of this.fruits) if (f.state === 'ground' || f.state === 'rest') { const d = Math.hypot(f.pos.x - p.x, f.pos.z - p.z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  collect(f) { f.state = 'gone'; f.regrow = 90 + Math.random() * 60; }

  update(dt, env) {
    const visibleSeason = env.snowCover < 0.5;
    let n = 0;
    for (const t of this.trees) {
      t.shake = Math.max(0, t.shake - dt * 0.9);
      const s = t.shake;
      t.obj.setShake(s);
      t.obj.group.rotation.z = Math.sin(env.elapsed * 22) * 0.02 * s;
      t.obj.group.rotation.x = Math.cos(env.elapsed * 19) * 0.015 * s;
    }
    for (const f of this.fruits) {
      if (f.state === 'gone') {
        f.regrow -= dt;
        if (f.regrow <= 0) { f.state = 'hang'; f.pos.copy(f.hang); }
        continue;
      }
      if (f.state === 'hang') {
        const sh = f.tree.shake;
        f.pos.set(f.hang.x + Math.sin(env.elapsed * 21 + f.id) * 0.08 * sh, f.hang.y + Math.sin(env.elapsed * 1.7 + f.id) * 0.02, f.hang.z + Math.cos(env.elapsed * 18 + f.id) * 0.08 * sh);
      } else if (f.state === 'fall' || f.state === 'ground') {
        f.vel.y -= 9.8 * dt;
        f.pos.addScaledVector(f.vel, dt);
        const gy = this.terrain.height(f.pos.x, f.pos.z) + FRUIT_R;
        if (f.pos.y < gy) {
          f.pos.y = gy;
          if (f.state === 'fall') { this.onLand?.(f); f.state = 'ground'; }
          // bounce + roll downhill
          f.vel.y = Math.abs(f.vel.y) * 0.32;
          const e = 0.6;
          const hx = this.terrain.height(f.pos.x + e, f.pos.z) - this.terrain.height(f.pos.x - e, f.pos.z);
          const hz = this.terrain.height(f.pos.x, f.pos.z + e) - this.terrain.height(f.pos.x, f.pos.z - e);
          f.vel.x = (f.vel.x - hx * 0.9 * dt * 9) * 0.88; f.vel.z = (f.vel.z - hz * 0.9 * dt * 9) * 0.88;
          if (f.vel.lengthSq() < 0.01 && Math.abs(f.vel.y) < 0.2) { f.state = 'rest'; f.vel.set(0, 0, 0); }
        }
        f.spin.x += f.vel.z * dt / FRUIT_R; f.spin.z -= f.vel.x * dt / FRUIT_R;
      }
      if (!visibleSeason && f.state === 'hang') continue;
      this.q.setFromEuler(f.spin);
      this.m4.compose(f.pos, this.q, this.one.set(...f.tree.kind.s));
      this.fruitMesh.setColorAt(n, this.kindCol[f.tree.kindId]);
      this.fruitMesh.setMatrixAt(n++, this.m4);
    }
    this.fruitMesh.count = n;
    this.fruitMesh.instanceMatrix.needsUpdate = true;
    if (this.fruitMesh.instanceColor) this.fruitMesh.instanceColor.needsUpdate = true;
  }
}
