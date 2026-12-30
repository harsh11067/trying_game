// Photo grass clumps (from the user's diorama and pine packs, see work/build_grass_atlas.py)
// layered over the blade grass so the field reads as a thick, lush mat with real species in it:
//  · lawn  — short dense tufts, a few broad-leaf weeds
//  · meadow— tufts, sedge clumps, broad-leaf plants, tall blades, wiry strands
//  · wild  — seed-headed grass, tall blades and strands, straw-dry stems
// Each instance is two crossed cards that wrap around the player like the blades, pick their
// species from the baked zone map, bend in the same travelling gusts and part when walked
// through. The photo detail is kept but re-tinted to the season palette (sprite colour divided
// by its own average), so spring, summer, autumn and winter all still work.
import * as THREE from 'three';
import { COMMON, SHADOW_VERT, SHADOW_FRAG, FOLIAGE_LIGHT } from './grass.js';
import { GRASS_SPRITES } from './grassatlas.js';
import { mulberry32 } from '../core/noise.js';

let _atlas = null;
export function grassAtlas() {
  if (_atlas) return _atlas;
  _atlas = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'textures/grass_atlas.webp');
  _atlas.colorSpace = THREE.SRGBColorSpace;
  _atlas.anisotropy = 4;
  _atlas.minFilter = THREE.LinearMipmapLinearFilter;
  return _atlas;
}

export const spriteUniforms = () => ({
  uAtlas: { value: grassAtlas() },
  uRects: { value: GRASS_SPRITES.map((s) => new THREE.Vector4(...s.rect)) },
  uSpec: { value: GRASS_SPRITES.map((s) => new THREE.Vector4(s.w, s.h, s.sink, 0)) },
  uAvg: { value: GRASS_SPRITES.map((s) => new THREE.Vector3(...s.avg)) },
});

// two crossed cards, three rows of vertices so tall clumps bend in a curve
function crossedCards() {
  const pos = [], uv = [], idx = [];
  for (const a of [0, Math.PI / 2]) {
    const b = pos.length / 3, ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 0; r <= 2; r++) for (let c = 0; c <= 1; c++) {
      const u = c, v = r / 2;
      pos.push((u - 0.5) * ca, v, (u - 0.5) * sa); uv.push(u, v);
    }
    for (let r = 0; r < 2; r++) { const i = b + r * 2; idx.push(i, i + 1, i + 3, i, i + 3, i + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// species picking shared with the shore sedges: returns a sprite index for a zone and a random
export const PICK_GLSL = /* glsl */`
  // 0 lush · 1 seed · 2 clump · 3 broad · 4 fan · 5 blades · 6 wire
  int pickSprite(float zone, float r, float j){
    float z = zone + (j - 0.5) * 0.16;
    if (z < 0.3) {                       // lawn
      if (r < 0.8) return 0; if (r < 0.92) return 3; return 4;
    } else if (z < 0.68) {               // meadow
      if (r < 0.42) return 0; if (r < 0.56) return 2; if (r < 0.7) return 3;
      if (r < 0.84) return 5; if (r < 0.92) return 4; return 6;
    }
    // wild
    if (r < 0.32) return 1; if (r < 0.54) return 5; if (r < 0.7) return 2; if (r < 0.86) return 6; return 0;
  }
`;

const FRAG = /* glsl */`
  #include <common>
  #include <packing>

  ${SHADOW_FRAG}
  ${FOLIAGE_LIGHT}
  uniform sampler2D uAtlas;
  uniform vec3 uBase, uTip, uSunDir, uSunCol, uAmb, fogColor; uniform float fogDensity; uniform float uWet, uSnow;
  varying vec2 vAUv; varying vec3 vAvg; varying float vV; varying vec3 vWP; varying vec3 vN;
  varying float vVar; varying float vPatch; varying float vZone; varying float vDry; varying float vGust; varying float vCanopy;
  void main(){
    vec4 tx = texture2D(uAtlas, vAUv);
    // keep coverage through the mip chain, then sharpen into alpha-to-coverage
    vec2 tsz = vAUv * vec2(2048.0, 1024.0);
    float mip = max(0.0, 0.5 * log2(max(dot(dFdx(tsz), dFdx(tsz)), dot(dFdy(tsz), dFdy(tsz)))));
    float a = tx.a * (1.0 + mip * 0.3);
    a = (a - 0.45) / max(fwidth(a), 1e-4) + 0.5;
    if (a < 0.12) discard;
    vec3 detail = pow(clamp(tx.rgb / vAvg, 0.0, 2.6), vec3(0.9));
    float lawn = 1.0 - smoothstep(0.12, 0.4, vZone);
    float tall = smoothstep(0.6, 0.92, vZone);
    float t = vV;
    // season palette with patches of deeper and paler green, sun-bleached tips and dry straws
    vec3 tipC = mix(uTip, uTip * vec3(1.14, 1.02, 0.76), vVar);
    tipC *= vec3(0.94, 1.0, 0.84);
    tipC *= mix(vec3(0.62, 0.8, 0.66), vec3(1.06, 1.02, 0.84), smoothstep(0.15, 0.85, vPatch));
    tipC = mix(tipC, tipC * vec3(1.08, 1.1, 0.82), lawn * 0.5);
    tipC = mix(tipC, tipC * vec3(1.2, 1.02, 0.62), tall * 0.6 * smoothstep(0.35, 1.0, t));
    vec3 straw = vec3(0.6, 0.5, 0.3) * (0.8 + 0.4 * vVar);
    tipC = mix(tipC, straw, vDry);
    vec3 pal = mix(uBase * vec3(0.3, 0.36, 0.3), tipC, smoothstep(0.0, 0.95, t));
    // every clump a little different: blue-green, deep, fresh or yellowing
    vec3 hue = mix(vec3(0.76, 0.9, 0.84), vec3(1.07, 1.03, 0.8), fract(vVar * 5.31));
    pal *= hue * (0.78 + 0.32 * fract(vVar * 9.7));
    vec3 col = pal * mix(vec3(1.0), detail, 0.85);
    col = mix(col, col * vec3(1.22, 1.12, 0.72), smoothstep(0.65, 1.0, t) * 0.35 * (0.4 + 0.6 * vPatch));
    col = mix(col, vec3(dot(col, vec3(0.33))), 0.1);
    col *= (0.86 + 0.28 * vGust) * 0.8;
    col *= mix(vec3(1.0), vec3(0.5, 0.56, 0.55), smoothstep(0.1, 0.7, vCanopy));
    col = mix(col, vec3(0.40, 0.31, 0.19) * (0.55 + 0.6 * fract(vVar * 9.7)) * detail * (0.55 + 0.5 * t), smoothstep(0.15, 0.7, uSnow)); col = mix(col, vec3(0.60, 0.63, 0.68) * (0.7 + 0.3 * detail), smoothstep(0.3, 0.9, uSnow) * (0.22 + 0.6 * smoothstep(0.05, 0.8, t)));      // hoar frost
    vec3 N = normalize(gl_FrontFacing ? vN : -vN);
    float ao = 0.3 + 0.7 * smoothstep(0.0, 0.7, t);
    vec3 lit = foliageLight(col, N, vWP, t, 0.35, uSunDir, uSunCol, uAmb * 0.95, ao);
    lit *= 1.0 - uWet * 0.2;
    float dist = length(cameraPosition - vWP);
    float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
    gl_FragColor = vec4(mix(lit, fogColor, f), clamp(a, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class GrassCards {
  constructor(scene, grass) {
    this.grass = grass;
    this.layers = [
      // near: a thick mat right around you, fading out 11–17 m from the player
      this.makeLayer(scene, { count: 26000, tile: 34, ring: [-1, -1, 11, 17], scale: 1.0, seed: 17 }),
      // far: fewer, larger clumps out to where the blade grass ends
      this.makeLayer(scene, { count: 22000, tile: 84, ring: [12, 17, 36, 42], scale: 1.3, seed: 19 }),
    ];
  }

  makeLayer(scene, { count, tile, ring, scale, seed }) {
    const geo = new THREE.InstancedBufferGeometry().copy(crossedCards());
    const rnd = mulberry32(seed);
    const offs = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offs[i * 4] = (rnd() - 0.5) * tile; offs[i * 4 + 1] = (rnd() - 0.5) * tile;
      offs[i * 4 + 2] = rnd() * Math.PI * 2; offs[i * 4 + 3] = rnd();
    }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4));
    geo.instanceCount = count; geo.userData.full = count;
    const uniforms = {
      ...this.grass.uniforms, ...spriteUniforms(),
      uTile: { value: tile }, uRing: { value: new THREE.Vector4(...ring) }, uScale: { value: scale },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, lights: true, fog: true,
      vertexShader: /* glsl */`
        ${COMMON}
        ${SHADOW_VERT}
        ${PICK_GLSL}
        attribute vec4 aOff;
        uniform vec4 uRects[${GRASS_SPRITES.length}]; uniform vec4 uSpec[${GRASS_SPRITES.length}]; uniform vec3 uAvg[${GRASS_SPRITES.length}];
        uniform vec4 uRing; uniform vec3 uCamFwd; uniform float uSnow, uScale;
        varying vec2 vAUv; varying vec3 vAvg; varying float vV; varying vec3 vWP; varying vec3 vN;
        varying float vVar; varying float vPatch; varying float vZone; varying float vDry; varying float vGust; varying float vCanopy;
        void main(){
          vec2 base = wrapPos(aOff.xy);
          vec2 toB = base - cameraPosition.xz;
          if (dot(toB, uCamFwd.xz) < -2.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec4 gm = groundM(base);
          float h = groundH(base);
          float d = distance(base, uFocus.xz);
          float rank = fract(aOff.z * 5.13 + aOff.w * 2.9);
          float keep = (1.0 - gm.r * 0.98) * (1.0 - smoothstep(0.12, 0.55, gm.g) * (1.0 - 0.55 * smoothstep(0.25, 0.65, snoise(base * 0.045 + 21.0) * 0.5 + 0.5))) * (1.0 - gm.a) * step(0.25, h) * cedarKeep(base);
          if (uRing.x >= 0.0) keep *= smoothstep(uRing.x, uRing.y, d + rank * 4.0);
          keep *= smoothstep(uRing.w, uRing.z, d + rank * 4.0);
          keep *= smoothstep(uTile * 0.5, uTile * 0.5 - 5.0, d);
          float patchN = snoise(base * 0.06) * 0.5 + 0.5;
          float patch2 = snoise(base * 0.31 + 4.0) * 0.5 + 0.5;
          float zone = gm.b;
          float lawn = 1.0 - smoothstep(0.12, 0.4, zone);
          float tall = smoothstep(0.6, 0.92, zone);
          // fewer cards on the grazed lawn (the blades carry it), tussocks in the wild grass
          keep *= mix(1.0, 0.55, lawn) * mix(1.0, smoothstep(0.15, 0.55, patch2 + aOff.w * 0.3), tall * 0.6);
          keep *= mix(1.0, step(fract(aOff.z * 3.71 + aOff.w * 9.13), 0.035), smoothstep(0.2, 0.85, uSnow)); vec4 tk = trkAt(base); float trod = clamp(max(tk.r, tk.b * 1.15), 0.0, 1.0);
          if (keep < 0.08) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          int sp = pickSprite(zone, fract(aOff.w * 13.7 + aOff.z * 0.31), patch2);
          vec4 rc = uRects[sp]; vec4 spec = uSpec[sp];
          float s = uScale * (0.72 + 0.6 * fract(aOff.w * 7.7)) * (0.7 + 0.55 * patchN) * keep;
          s *= mix(1.0, 0.6, lawn) * mix(1.0, 1.25, tall) * (1.0 - uSnow * 0.55);
          s *= 1.0 - 0.15 * (1.0 - lawn) * (1.0 - tall);
          float W = spec.x * s, H = spec.y * s;
          vec3 p = position;
          float t = p.y;
          // the photo's soil sits below ground
          p.y = (t - spec.z) * H;
          p.xz *= W;
          float a = aOff.z;
          mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
          p.xz = rot * p.xz; float hs = groundH(base + p.xz) - h;      // each side of the clump stands on its own bit of ground
          float above = clamp((t - spec.z) / max(1.0 - spec.z, 0.01), 0.0, 1.0);
          // wind: the same travelling gusts as the blades, plus flutter
          float gust = snoise(base * 0.035 - vec2(uTime * 0.35, uTime * 0.12)) * 0.5 + 0.5;
          float flutter = sin(uTime * 2.9 + aOff.z * 6.0 + base.x * 0.7) * 0.16;
          float bend = (gust * uWind * 1.15 + flutter * (0.3 + uWind) + 0.1) * above * above * H * (1.0 + tall * 0.3);
          vec2 windDir = normalize(vec2(0.8, 0.45));
          p.xz += windDir * bend;
          vec2 away = base - uPush.xy;
          float push = smoothstep(uPush.w + 0.2, 0.0, length(away)) * above * H;
          p.xz += normalize(away + 0.0001) * push * 0.9;
          p.y -= push * 0.35 + bend * bend * 0.3;
          // a bed pressed flat (grass.pushOverride, e.g. lying down): blades lie over, outward
          vec2 pdV = vec2(dot(away, uPushAx.xy) / uPushAx.z, dot(away, vec2(-uPushAx.y, uPushAx.x)));   // the bed is long along the body
          float pdL = length(pdV), pdA = atan(pdV.y, pdV.x + 1e-5);
          float pdR = uPush.w * (0.86 + 0.1 * sin(pdA * 3.0 + 1.3) + 0.07 * sin(pdA * 5.0 + 0.4));   // ragged, not a disc
          float flatK = uPush.z * smoothstep(pdR * 1.25, pdR * 0.3, pdL);
          p.y *= mix(1.0, 0.1, flatK) * (1.0 - 0.75 * trod);
          p.xz += normalize(away + 0.0001) * flatK * above * H * 0.75;
          vec3 wp = vec3(base.x, h - 0.03 + hs, base.y) + p;
          // soft clump normal: outward from the tuft and up
          vec3 nL = normalize(vec3(position.x * 1.6, 0.9 + 0.4 * t, position.z * 1.6));
          nL.xz = rot * nL.xz;
          vN = nL;
          vAUv = vec2(mix(rc.x, rc.z, uv.x), mix(rc.y, rc.w, uv.y));
          vAvg = uAvg[sp];
          vV = above; vWP = wp; vVar = aOff.w; vPatch = clamp(patchN * 0.55 + (snoise(base * 0.017 + 3.1) * 0.5 + 0.5) * 0.7 - 0.12, 0.0, 1.0); vZone = zone; vGust = gust; vCanopy = gm.g;  // vPatch: small tufts + broad field-scale patches
          // straw: a few dead clumps in the wild grass and along its edges
          vDry = smoothstep(0.86, 0.97, fract(aOff.w * 3.31 + aOff.z)) * (0.35 + 0.65 * tall);
          setShadowCoord(wp + vec3(0.0, 0.06, 0.0));
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: FRAG,
    });
    mat.alphaToCoverage = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.name = 'grass-cards';
    scene.add(mesh);
    return mesh;
  }
}

export { FRAG as CARD_FRAG };

// Sedge, iris and rush clumps along the real waterline (static, so they also reflect).
// Same sprites, wind and lighting as the field cards.
export function shoreClumps(scene, terrain, grass, { LAKE, DOCK, WATER_LEVEL }) {
  const rnd = mulberry32(91);
  const data = [];
  for (let i = 0; i < 5200; i++) {
    const th = rnd() * Math.PI * 2;
    const ld = 0.95 + rnd() * 0.16;
    const x = LAKE.x + Math.cos(th) * LAKE.rx * ld, z = LAKE.z + Math.sin(th) * LAKE.rz * ld;
    const h = terrain.height(x, z);
    if (h > WATER_LEVEL + 0.4 || h < WATER_LEVEL - 0.3) continue;
    if (Math.abs(x - DOCK.x) < 7 && z > DOCK.z - DOCK.len - 7 && z < DOCK.z + 7) continue;
    if (terrain.pathDistAt(x, z) < 2.5) continue;
    // stands come and go along the shore
    const dens = 0.5 + 0.5 * Math.sin(th * 9.0 + 0.7) * Math.sin(th * 4.3 + 2.1);
    if (rnd() > dens * 0.85 + 0.08) continue;
    const r = rnd();
    const sp = r < 0.55 ? 2 : r < 0.82 ? 5 : 4;           // sedge clump · tall blades · arching fan
    const wet = WATER_LEVEL - h;                             // standing in water → taller
    const scale = (1.25 + rnd() * 0.75) * (1 + Math.max(0, wet) * 0.8);
    data.push(x, Math.max(h, WATER_LEVEL - 0.3), z, rnd() * Math.PI * 2, scale, rnd(), sp, 0);
  }
  const n = data.length / 8;
  const geo = new THREE.InstancedBufferGeometry().copy(crossedCards());
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { a[i * 4 + k] = data[i * 8 + k]; b[i * 4 + k] = data[i * 8 + 4 + k]; }
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(b, 4));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...grass.uniforms, ...spriteUniforms() }, side: THREE.DoubleSide, lights: true, fog: true,
    vertexShader: /* glsl */`
      ${COMMON}
      ${SHADOW_VERT}
      attribute vec4 aPos; attribute vec4 aSize;
      uniform vec4 uRects[${GRASS_SPRITES.length}]; uniform vec4 uSpec[${GRASS_SPRITES.length}]; uniform vec3 uAvg[${GRASS_SPRITES.length}];
      uniform float uSnow;
      varying vec2 vAUv; varying vec3 vAvg; varying float vV; varying vec3 vWP; varying vec3 vN;
      varying float vVar; varying float vPatch; varying float vZone; varying float vDry; varying float vGust; varying float vCanopy;
      void main(){
        int sp = int(aSize.z + 0.5);
        vec4 rc = uRects[sp]; vec4 spec = uSpec[sp];
        float s = aSize.x * (1.0 - uSnow * 0.35);
        float W = spec.x * s, H = spec.y * s;
        vec3 p = position;
        float t = p.y;
        p.y = (t - spec.z) * H; p.xz *= W;
        float a = aPos.w; mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
        p.xz = rot * p.xz;
        float above = clamp((t - spec.z) / max(1.0 - spec.z, 0.01), 0.0, 1.0);
        float gust = snoise(aPos.xz * 0.03 - vec2(uTime * 0.3, uTime * 0.1)) * 0.5 + 0.5;
        float sway = sin(uTime * 1.8 + aPos.w * 4.0 + aPos.x * 0.3) * 0.12;
        float bend = (gust * uWind * 0.8 + sway * (0.35 + uWind) + 0.06) * above * above * H * 0.7;
        vec2 windDir = normalize(vec2(0.8, 0.45));
        p.xz += windDir * bend; p.y -= bend * bend * 0.3;
        vec2 away = aPos.xz - uPush.xy;
        float push = smoothstep(uPush.w + 0.3, 0.0, length(away)) * above * H;
        p.xz += normalize(away + 0.0001) * push * 0.7;
        // a bed pressed flat (grass.pushOverride, e.g. lying down): blades lie over, outward
        vec2 pdV = vec2(dot(away, uPushAx.xy) / uPushAx.z, dot(away, vec2(-uPushAx.y, uPushAx.x)));   // the bed is long along the body
          float pdL = length(pdV), pdA = atan(pdV.y, pdV.x + 1e-5);
          float pdR = uPush.w * (0.86 + 0.1 * sin(pdA * 3.0 + 1.3) + 0.07 * sin(pdA * 5.0 + 0.4));   // ragged, not a disc
          float flatK = uPush.z * smoothstep(pdR * 1.25, pdR * 0.3, pdL);
        p.y *= mix(1.0, 0.1, flatK);
        p.xz += normalize(away + 0.0001) * flatK * above * H * 0.75;
        vec3 wp = aPos.xyz + p;
        vec3 nL = normalize(vec3(position.x * 1.6, 0.9 + 0.4 * t, position.z * 1.6)); nL.xz = rot * nL.xz;
        vN = nL;
        vAUv = vec2(mix(rc.x, rc.z, uv.x), mix(rc.y, rc.w, uv.y));
        vAvg = uAvg[sp];
        vV = above; vWP = wp; vVar = aSize.y; vPatch = 0.35 + 0.4 * aSize.y; vZone = 0.55; vGust = gust; vCanopy = 0.0;
        vDry = smoothstep(0.88, 0.98, aSize.y) * 0.6;
        setShadowCoord(wp + vec3(0.0, 0.06, 0.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: FRAG,
  });
  mat.alphaToCoverage = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.name = 'shore-sedges';
  scene.add(mesh);
  mesh.userData.count = n;
  return mesh;
}
