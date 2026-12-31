// Small things far away: each is a draw call in the view, again in the water's reflection and again in the
// shadows, for a speck a few pixels wide. Anything whose bounding sphere looks smaller than about 1/K of a
// radian is switched off. It works on camera layer 0, not on .visible, so it never fights the code that hides
// interiors and stairs by distance; meshes that glow (lit windows, lanterns, the lamp) are left alone, they
// matter most from far off at night.
import * as THREE from 'three';

const _s = new THREE.Sphere();

export class FarCull {
  constructor(K = 140) {
    this.K = K;
    this.sources = [];      // objects, or functions returning arrays of objects (things that load later)
    this.items = [];
    this.count = -1; this.t = 0;
  }
  add(...src) { this.sources.push(...src.filter(Boolean)); this.count = -1; }

  roots() {
    const out = [];
    for (const s of this.sources) { const v = typeof s === 'function' ? s() : s; if (Array.isArray(v)) out.push(...v.filter(Boolean)); else if (v) out.push(v); }
    return out;
  }
  static glows(m) {
    if (!m) return false;
    if (Array.isArray(m)) return m.some(FarCull.glows);
    if (m.isMeshBasicMaterial || m.isShaderMaterial || m.blending === THREE.AdditiveBlending) return true;
    return !!(m.emissiveMap || (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01 && m.emissiveIntensity > 0));
  }
  collect(roots) {
    for (const it of this.items) if (!it.on) it.o.layers.enable(0);    // put everything back before re-listing
    const items = [];
    for (const r of roots) r.traverse((o) => {
      if (!(o.isMesh || o.isPoints) || !o.geometry || !o.layers.isEnabled(0) || FarCull.glows(o.material)) return;
      let bs; if (o.isSkinnedMesh) return;      // (living things say for themselves how big they are: render/still.js takesRoom)
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); bs = o.boundingSphere; }
      else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); bs = o.geometry.boundingSphere; }
      if (!bs || !(bs.radius > 0)) return;
      items.push({ o, bs, on: true });
    });
    this.items = items;
  }

  update(camPos, dt) {
    // re-list when models have arrived (the number of meshes under the roots changed); twice a second at most
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.5;
      const roots = this.roots(); let n = 0;
      for (const r of roots) r.traverse((o) => { if (o.isMesh || o.isPoints) n++; });
      if (n !== this.count) { this.count = n; this.collect(roots); }
    }
    const K2 = this.K * this.K;
    for (const it of this.items) {
      _s.copy(it.bs).applyMatrix4(it.o.matrixWorld);    // last frame's matrix: close enough, and free
      const on = _s.center.distanceToSquared(camPos) < _s.radius * _s.radius * K2;
      if (on !== it.on) { it.on = on; if (on) it.o.layers.enable(0); else it.o.layers.disable(0); }
    }
  }
}
