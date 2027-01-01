// The mainland across the sea is a real place: the Hotaka range above Kamikochi in the Japanese Alps, from public survey
// data (work/alps_pack.py), at a little over half its size. High ground to the north behind the lake, lower ranges and a
// few islands on the flanks, open sea to the south. Everything below the water line is the sea floor.
//
// The stone, the snow and the woods are laid on by height, steepness and how much sky a place sees; the peaks throw
// their own long shadows into the valleys, so the last light climbs them.
import * as THREE from 'three';
import { fbm, smoothstep, GLSL_NOISE } from '../core/noise.js';
import { PLAY_CENTER } from './layout.js';
import { layerUniforms, GLSL_LAYERS } from './layers.js';

const HALF = 3900; let N = 0, data = null, tex = null;
export async function loadAlps() {
  const img = await createImageBitmap(await (await fetch(import.meta.env.BASE_URL + 'textures/land/alps.png')).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  N = img.width; const c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, N, N).data;
  data = new Float32Array(N * N * 2); const half = new Uint16Array(N * N * 2);
  for (let i = 0; i < N * N; i++) { data[i * 2] = ((px[i * 4] << 8 | px[i * 4 + 1]) / 65535) * 1500 - 60; data[i * 2 + 1] = px[i * 4 + 2] / 255; }
  // the shape of the coast is settled once, here, so the mesh, the trees and the shader all stand on the same ground
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N) * 2 * HALF - HALF, z = ((j + 0.5) / N) * 2 * HALF - HALF, k = (j * N + i) * 2; data[k] = coast(x, z, data[k]); }
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  tex = new THREE.DataTexture(half, N, N, THREE.RGFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; layerAlps.uAlps.value = tex;
}
export const layerAlps = { uAlps: { value: null }, uAlpsM: { value: new THREE.Vector3(PLAY_CENTER.x - HALF, PLAY_CENTER.z - HALF, 1 / (2 * HALF)) } };

function coast(dx, dz, h) {
  const r = Math.hypot(dx, dz), th = Math.atan2(dx, -dz), ath = Math.abs(th);      // 0 = north
  const land = smoothstep(2.35, 1.55, ath) * Math.max(smoothstep(1.35, 0.8, ath), smoothstep(-0.05, 0.3, fbm(th * 2.6 + 3, r * 0.0012, 2)));
  const north = Math.exp(-Math.pow(th / 1.0, 2)), rise = smoothstep(1080, 1800, r);
  // out on the flanks the land ends in the sea as broken rock: ribs, clefts and stacks, not domes
  const flank = smoothstep(1.2, 1.75, ath) * smoothstep(HALF * 0.9, HALF * 0.6, r); let crag = 0; if (flank > 0 && land > 0.02) { const a = 1 - Math.abs(fbm(dx * 0.0034 + 7, dz * 0.0034, 3)) * 2.0, b = fbm(dx * 0.0095, dz * 0.0095 + 3, 3); crag = flank * (105 * (a - 0.62) + 34 * b) * smoothstep(0.02, 0.5, land) * rise; }
  return (h * (0.62 + 0.5 * north) + 22) * rise * smoothstep(HALF, HALF * 0.88, r) - 30 - (1 - land) * 420 + crag;
}
export function mountainHeight(x, z) {
  const u = Math.min(N - 1.001, Math.max(0, ((x - PLAY_CENTER.x + HALF) / (2 * HALF)) * N - 0.5)), v = Math.min(N - 1.001, Math.max(0, ((z - PLAY_CENTER.z + HALF) / (2 * HALF)) * N - 0.5)), i = u | 0, j = v | 0, fx = u - i, fy = v - j, a = (j * N + i) * 2, b = a + N * 2;
  return (data[a] * (1 - fx) + data[a + 2] * fx) * (1 - fy) + (data[b] * (1 - fx) + data[b + 2] * fx) * fy;
}

export class Mountains {
  static ring(NT, NR) {
    const RA = 640, RB = 3880, positions = new Float32Array((NT + 1) * (NR + 1) * 3); let k = 0;
    for (let i = 0; i <= NT; i++) { const th = (i / NT) * Math.PI * 2; for (let j = 0; j <= NR; j++) { const r = RA + (RB - RA) * Math.pow(j / NR, 1.2), x = PLAY_CENTER.x + Math.sin(th) * r, z = PLAY_CENTER.z - Math.cos(th) * r; positions[k++] = x; positions[k++] = mountainHeight(x, z); positions[k++] = z; } }
    const idx = [];
    for (let i = 0; i < NT; i++) for (let j = 0; j < NR; j++) {
      const a = i * (NR + 1) + j, b = (i + 1) * (NR + 1) + j; if (Math.max(positions[a * 3 + 1], positions[b * 3 + 1], positions[a * 3 + 4], positions[b * 3 + 4]) < -45) continue;      // deep sea floor nobody can see
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
  }
  constructor(scene) {
    const geo = Mountains.ring(1300, 230); this.geoLo = Mountains.ring(420, 90);      // the coarse copy is for the lake's mirror
    this.uniforms = { uSnow: { value: 0 }, uSunDir: { value: new THREE.Vector3() }, uPine: { value: new THREE.Color() }, uAut: { value: 0 }, ...layerAlps };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }); mat.envMapIntensity = 1;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms, layerUniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vMP; uniform float uSnow, uAut; uniform vec3 uSunDir, uAlpsM, uPine; uniform sampler2D uAlps;
          ${GLSL_NOISE}${GLSL_LAYERS} vec3 mW; float mSky, mSnow;
          vec2 alp(vec2 p){ return textureLod(uAlps, (p - uAlpsM.xy) * uAlpsM.z, 0.0).rg; }
          // does a nearer ridge stand between this place and the sun?
          float ridgeLight(vec3 p, vec3 s){ if (s.y < -0.12) return 0.0; float l = 1.0, t = 26.0; vec2 d = normalize(s.xz + 1e-5); float k = s.y / max(length(s.xz), 1e-3); for (int i = 0; i < 15; i++) { float h = p.y + 6.0 + k * t - alp(p.xz + d * t).x; l = min(l, 0.5 + h / (t * 0.055 + 5.0)); t *= 1.31; } return smoothstep(0.0, 1.0, l); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float e = 9.0; vec2 a0 = alp(vMP.xz); vec3 wn = normalize(vec3(alp(vMP.xz - vec2(e, 0)).x - alp(vMP.xz + vec2(e, 0)).x, 2.0 * e, alp(vMP.xz - vec2(0, e)).x - alp(vMP.xz + vec2(0, e)).x)); mSky = a0.y;
          float dC = distance(vMP, cameraPosition), n = fbm2(vMP.xz * 0.0045), n2 = snoise(vMP.xz * 0.021), n3 = snoise(vMP.xz * 0.075), steep = 1.0 - wn.y;
          vec3 m1, m2; vec3 k1 = layTri(2, vMP * 0.0085, wn, m1), k2 = layTri(2, vMP * 0.0023 + 0.4, wn, m2); float crag = dot(k1 * k2, vec3(0.333));
          // granite: grey, warmer where it is weathered, dark and wet in the gullies
          vec3 rock = mix(vec3(0.105, 0.105, 0.115), vec3(0.27, 0.25, 0.225), clamp(0.45 + 0.5 * n + 0.22 * n2, 0.0, 1.0)); rock *= (0.35 + 0.75 * crag) * mix(0.55, 1.1, mSky);
          // scree and alpine turf below the walls, then the woods: broken crowns, not a green paint
          vec3 turf = mix(vec3(0.115, 0.115, 0.055), vec3(0.17, 0.135, 0.06), clamp(n2 * 0.5 + 0.5, 0.0, 1.0)); turf = mix(turf, vec3(0.20, 0.10, 0.035), uAut * 0.6);
          float line = 330.0 + 110.0 * n + 40.0 * n2, grassy = smoothstep(0.52, 0.30, steep + (crag - 1.0) * 0.12) * smoothstep(line + 330.0, line + 60.0, vMP.y); vec3 c = mix(rock, turf, grassy * 0.8);
          float crowns = snoise(vMP.xz * 0.17 + vec2(0.0, vMP.y * 0.13)) * 0.5 + snoise(vMP.xz * 0.33 + vMP.y * 0.21) * 0.35; vec3 wood = uPine * mix(0.32, 1.05, clamp(crowns + 0.45, 0.0, 1.0)); wood = mix(wood, vec3(0.21, 0.105, 0.03), uAut * smoothstep(0.25, 0.8, n3 * 0.5 + n2 * 0.4 + 0.3) * 0.75);
          float trees = smoothstep(line + 45.0, line - 60.0, vMP.y + steep * 150.0 + n3 * 26.0) * smoothstep(0.78, 0.55, steep + (crag - 1.0) * 0.1); c = mix(c, wood, trees);
          // snow: lies on ledges and bowls, slides off walls, lingers in the gullies the sun hardly sees
          float sl = mix(590.0, -40.0, uSnow) + 120.0 * n + 50.0 * n2, st = steep - (crag - 1.0) * 0.30 - m1.y * 0.22 - n3 * 0.05, hh = vMP.y + (0.7 - mSky) * 260.0;
          mSnow = smoothstep(sl, sl + 130.0, hh) * smoothstep(mix(0.50, 0.66, uSnow), mix(0.33, 0.46, uSnow), st); mSnow = max(mSnow, smoothstep(sl - 190.0, sl - 40.0, hh) * smoothstep(0.62, 0.42, mSky) * smoothstep(0.6, 0.4, st) * 0.9);
          mSnow *= mix(1.0, 0.42 + 0.3 * smoothstep(0.2, 0.7, n3 + crowns * 0.5), trees); c = mix(c, vec3(0.80, 0.83, 0.875) * mix(0.88, 1.0, mSky), clamp(mSnow, 0.0, 1.0));
          mW = normalize(wn + (m1 * 0.75 + m2 * 0.9) * (1.0 - 0.72 * mSnow) * (1.0 - trees * 0.6) + vec3(n3, 0.0, crowns) * trees * 0.5); diffuseColor.rgb = c;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(mW, 0.0)).xyz);')
        .replace('#include <lights_fragment_begin>', (THREE.ShaderChunk.lights_fragment_begin).replace('directLight.color *= sunLit;', 'sunLit = ridgeLight(vMP, normalize(uSunDir)) * mix(1.0, cloudShade(vDirectionalShadowCoord[ 1 ].xy * 0.35, directionalLights[ 1 ].color * vec3(0.35, 0.35, 1.0)), 0.6); directLight.color *= uSunDir.y < -0.05 ? 1.0 : sunLit;'))
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= mix(0.35, 1.0, mSky); reflectedLight.indirectSpecular *= mSky * 0.5;');
    };
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.name = 'mountains'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; scene.add(this.mesh);
    this.meshLo = new THREE.Mesh(this.geoLo, mat); this.meshLo.frustumCulled = false; this.meshLo.visible = false; this.meshLo.receiveShadow = true; this.meshLo.name = 'mountains-reflection'; scene.add(this.meshLo);
  }
  reflect(on) { this.mesh.visible = !on; this.meshLo.visible = on; }
  update(env) { this.uniforms.uSnow.value = env.snowCover; this.uniforms.uSunDir.value.copy(env.sunDir); this.uniforms.uPine.value.copy(env.seasonCols.pine).multiplyScalar(0.85); this.uniforms.uAut.value = env.autumnW; }
}
