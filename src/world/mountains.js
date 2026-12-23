// The mainland across the sea: a high alpine range to the north, behind the lake, standing out of the water a
// kilometre and more beyond the island's coast; lower ranges and a few separate islands east and west; the south is
// open sea to the horizon. Everything below the water line is the sea floor.
import * as THREE from 'three';
import { ridged, fbm, smoothstep } from '../core/noise.js';
import { PLAY_CENTER } from './layout.js';
import { GLSL_NOISE } from '../core/noise.js';

export function mountainHeight(x, z) {
  const dx = x - PLAY_CENTER.x, dz = z - PLAY_CENTER.z;
  const r = Math.hypot(dx, dz);
  const th = Math.atan2(dx, -dz); // 0 = north
  const north = Math.exp(-Math.pow(th / 0.75, 2));
  const amp = 230 + 800 * north + 170 * Math.exp(-Math.pow((th - 2.2) / 0.6, 2)) + 140 * Math.exp(-Math.pow((th + 1.9) / 0.7, 2));
  const peakR = 2500 + 320 * fbm(th * 1.1, 4.2, 3) - 330 * north;
  const bell = Math.exp(-Math.pow((r - peakR) / (900 + 150 * north), 2)) * smoothstep(1150, 1700, r);
  // where there is land at all: the north, then broken into islands round the flanks, nothing to the south
  const ath = Math.abs(th);
  const land = smoothstep(2.3, 1.5, ath) * Math.max(smoothstep(1.25, 0.7, ath), smoothstep(-0.05, 0.3, fbm(th * 2.6 + 3, r * 0.0012, 2)));
  // broad massif body + sharp crest lines on top
  const massif = 0.5 + 0.5 * fbm(x * 0.00055 + 3, z * 0.00055 - 1, 4);
  const rg = ridged(x * 0.0008 + 5, z * 0.0008 - 2, 6);
  const crest = ridged(x * 0.0026, z * 0.0026, 3);
  let h = amp * bell * (0.42 * massif + 0.75 * Math.pow(rg, 1.25)) + 45 * crest * bell * (0.5 + north);
  // forested foothills rising from the mainland shore
  h += 95 * smoothstep(1200, 1750, r) * (0.55 + 0.45 * fbm(x * 0.0021, z * 0.0021, 4));
  // outside the land mask the range sinks into the sea (cut off at the waterline, it leaves real islands)
  return h - 30 - (1 - land) * 380;
}

export class Mountains {
  static ring(NT, NR) {
    const RA = 640, RB = 3800;
    const positions = new Float32Array((NT + 1) * (NR + 1) * 3);
    let k = 0;
    for (let i = 0; i <= NT; i++) {
      const th = (i / NT) * Math.PI * 2;
      for (let j = 0; j <= NR; j++) {
        const t = j / NR;
        const r = RA + (RB - RA) * Math.pow(t, 1.35);
        const x = PLAY_CENTER.x + Math.sin(th) * r, z = PLAY_CENTER.z - Math.cos(th) * r;
        positions[k++] = x; positions[k++] = mountainHeight(x, z) * smoothstep(RB, RB * 0.86, r); positions[k++] = z;
      }
    }
    const idx = [];
    for (let i = 0; i < NT; i++) for (let j = 0; j < NR; j++) {
      const a = i * (NR + 1) + j, b = (i + 1) * (NR + 1) + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  constructor(scene) {
    const geo = Mountains.ring(900, 200);
    // a coarse copy for the lake's reflection, where the range is small and softened by ripples
    this.geoLo = Mountains.ring(360, 80);
    this.uniforms = { uSnow: { value: 0 }, uGlow: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Color() }, uHazeAmt: { value: 0.35 } };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, flatShading: false });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMP; varying vec3 vMN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMP = (modelMatrix*vec4(transformed,1.0)).xyz; vMN = normalize(mat3(modelMatrix)*objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vMP; varying vec3 vMN; uniform float uSnow; uniform vec3 uGlow; uniform vec3 uSunDir; uniform vec3 uHaze; uniform float uHazeAmt;\n${GLSL_NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float n = fbm2(vMP.xz * 0.004);
          float n2 = snoise(vMP.xz * 0.012);
          float slope = 1.0 - vMN.y;
          // couloir streaks: noise stretched down the slope, projected triplanar on fixed world
          // axes (along-contour × height). Projecting onto the per-pixel fall line instead
          // amplified tiny normal changes ~2 km out into pixel-sized noise.
          vec2 an = abs(vMN.xz) + 1e-3; an /= an.x + an.y;
          float sX = snoise(vec2(vMP.z * 0.016, vMP.y * 0.0032)) * 0.6 + snoise(vec2(vMP.z * 0.04, vMP.y * 0.007)) * 0.15;
          float sZ = snoise(vec2(vMP.x * 0.016, vMP.y * 0.0032)) * 0.6 + snoise(vec2(vMP.x * 0.04, vMP.y * 0.007)) * 0.15;
          float streak = sX * an.x + sZ * an.y + 0.5;
          vec3 forest = mix(vec3(0.035,0.06,0.045), vec3(0.07,0.09,0.06), n2 * 0.5 + 0.5);
          vec3 rock = mix(vec3(0.15,0.15,0.17), vec3(0.36,0.34,0.33), clamp(0.5 + 0.6 * n + 0.3 * n2, 0.0, 1.0));
          rock = mix(rock, rock * vec3(0.8, 0.82, 0.9), streak * 0.5);
          float strata = sin(vMP.y * 0.09 + n * 6.0 + snoise(vMP.xz * 0.008) * 2.0) * 0.5 + 0.5;
          rock *= 0.85 + 0.25 * strata;
          vec3 snowC = vec3(0.92,0.94,0.98);
          float treeLine = 240.0 + 90.0 * n;
          vec3 c = mix(forest, rock, smoothstep(treeLine - 50.0, treeLine + 40.0, vMP.y + slope * 140.0));
          float snowLine = mix(330.0, 110.0, uSnow) + 90.0 * n;
          float hgt = vMP.y + n2 * 40.0 + (streak - 0.5) * 180.0;
          // snow sticks to everything but the sheerest faces, and pools in couloirs below the line
          float steep = slope - (streak - 0.5) * 0.5;
          float snow = smoothstep(snowLine, snowLine + 60.0, hgt) * smoothstep(0.86, 0.62, steep);
          snow = max(snow, smoothstep(snowLine + 80.0, snowLine + 200.0, vMP.y) * smoothstep(0.95, 0.72, slope) * smoothstep(0.3, 0.6, streak));
          snow = max(snow, smoothstep(snowLine - 160.0, snowLine - 30.0, hgt) * smoothstep(0.6, 0.85, streak) * smoothstep(0.85, 0.6, slope) * 0.9);
          c = mix(c, snowC, clamp(snow, 0.0, 1.0));
          diffuseColor.rgb = c;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            // procedural bump: rocky striations and buttresses that read from far away
            float bh = snoise(vMP.xz * 0.0045) * 22.0 + snoise(vMP.xz * 0.01 + 3.1) * 9.0 + streak * 14.0;
            vec3 vp = -vViewPosition;
            vec3 dpdx = dFdx(vp), dpdy = dFdy(vp);
            float dhdx = dFdx(bh), dhdy = dFdy(bh);
            vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
            float det = dot(dpdx, r1);
            vec3 grad = sign(det) * (dhdx * r1 + dhdy * r2);
            normal = normalize(abs(det) * normal - grad * 0.7);
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // alpenglow: high sunlit faces blush pink at golden hour
          float face = max(dot(normalize(vMN), normalize(uSunDir)), 0.0);
          totalEmissiveRadiance += uGlow * diffuseColor.rgb * (0.25 + face) * smoothstep(150.0, 700.0, vMP.y) * 0.75;`)
        .replace('#include <fog_fragment>', `
          // aerial perspective instead of the scene fog: distant ranges sink into the sky colour
          float md = length(vMP.xz - cameraPosition.xz);
          float haze = (1.0 - exp(-md * 0.00045)) * uHazeAmt;
          haze *= 1.0 - smoothstep(250.0, 900.0, vMP.y) * 0.35;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, clamp(haze, 0.0, 0.95));`);
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'mountains';
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.meshLo = new THREE.Mesh(this.geoLo, mat);
    this.meshLo.frustumCulled = false; this.meshLo.visible = false; this.meshLo.name = 'mountains-reflection';
    scene.add(this.meshLo);
  }

  reflect(on) { this.mesh.visible = !on; this.meshLo.visible = on; }

  update(env) {
    this.uniforms.uSnow.value = env.snowCover;
    this.uniforms.uSunDir.value.copy(env.sunDir);
    const goldenness = Math.max(0, 1 - Math.abs(env.sunDir.y - 0.04) / 0.14);
    this.uniforms.uGlow.value.copy(env.pal.glow).multiplyScalar(goldenness * (1 - env.rain));
    this.uniforms.uHaze.value.copy(env.pal.hor).lerp(env.pal.zen, 0.5).lerp(env.fogColor, env.rain);
    this.uniforms.uHazeAmt.value = 0.3 + env.rain * 0.62 + env.nightFactor * 0.1;
  }
}
