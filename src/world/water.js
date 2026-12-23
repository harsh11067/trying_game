// All the island's water in one planar mirror: the mirror-still lake in the valley, and the sea round the island,
// which carries a slow swell rolling in toward the shore from every side (it washes up and down the beaches and
// lifts a swimmer), turquoise over sand in the shallows, breaking into surf on the bars and foaming at the feet of
// the cliffs. Wind ripples, rain rings, interactive ripples and a sun glint on both.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { LAKE, WATER_LEVEL, lakeDist, PLAY_CENTER } from './layout.js';

// the swell (metres above WATER_LEVEL), the same in JS and GLSL: two trains of crests travelling in toward the island,
// zero over the lake. seaF is 1 out at sea.
const SWELL = { a: 0.16, k1: 0.15, w1: 0.86, k2: 0.27, w2: 1.21 };
const SWELL_GLSL = /* glsl */`
  float seaFactor(vec2 p, vec4 lake){ return smoothstep(1.3, 1.7, length((p - lake.xy) / lake.zw)); }
  float swellPhase(vec2 p, float t){ vec2 q = p - vec2(${PLAY_CENTER.x.toFixed(1)}, ${PLAY_CENTER.z.toFixed(1)}); return length(q) * ${SWELL.k1} + t * ${SWELL.w1}; }
  float swellAt(vec2 p, float t, float seaF){
    vec2 q = p - vec2(${PLAY_CENTER.x.toFixed(1)}, ${PLAY_CENTER.z.toFixed(1)});
    float r = length(q), th = atan(q.x, -q.y);
    float a = sin(r * ${SWELL.k1} + t * ${SWELL.w1}) * 0.65 + sin((r + 30.0 * sin(th * 3.0)) * ${SWELL.k2} + t * ${SWELL.w2} + th * 2.0) * 0.35;
    return a * ${SWELL.a} * seaF;
  }`;
export function seaFactorJS(x, z) {
  const e = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  const t = Math.min(1, Math.max(0, (e - 1.3) / 0.4)); return t * t * (3 - 2 * t);
}
export function swellJS(x, z, t) {
  const f = seaFactorJS(x, z);
  if (f <= 0) return 0;
  const qx = x - PLAY_CENTER.x, qz = z - PLAY_CENTER.z, r = Math.hypot(qx, qz), th = Math.atan2(qx, -qz);
  return (Math.sin(r * SWELL.k1 + t * SWELL.w1) * 0.65 + Math.sin((r + 30 * Math.sin(th * 3)) * SWELL.k2 + t * SWELL.w2 + th * 2) * 0.35) * SWELL.a * f;
}
import { GLSL_NOISE } from '../core/noise.js';
import { MAP_ORIGIN, MAP_SIZE } from './terrain.js';

const WaterShader = {
  name: 'LakeShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color('#1b2a33') },
    uShallow: { value: new THREE.Color('#38545a') },
    uSunDir: { value: new THREE.Vector3() },
    uSunCol: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() },
    uFogDensity: { value: 0.0005 },
    uRain: { value: 0 },
    uWind: { value: 0.4 },
    uFreeze: { value: 0 },
    uRipples: { value: [] },
    uLakeC: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
    uHeight: { value: null },
    uMap: { value: new THREE.Vector3(0, 0, 1) },   // map origin x, z, size
    uBed: { value: new THREE.Color('#5b5138') },
    uDay: { value: 1 },
    uSeaDeep: { value: new THREE.Color('#0f2a36') },
    uSeaShallow: { value: new THREE.Color('#2f7c80') },
    uSand: { value: new THREE.Color('#b9a988') },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    uniform float uTime; uniform vec4 uLakeC;
    varying vec4 vUv;
    varying vec3 vWPos;
    ${SWELL_GLSL}
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      float sw = swellAt(wp.xz, uTime, seaFactor(wp.xz, uLakeC));
      vec3 lp = position + vec3(0.0, 0.0, sw);          // the mesh lies in its local xy plane, +z is up
      vUv = textureMatrix * vec4(lp, 1.0);
      wp = modelMatrix * vec4(lp, 1.0);
      vWPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uRain, uWind, uFreeze, uFogDensity;
    uniform vec3 uDeep, uShallow, uSunDir, uSunCol, uFogCol;
    uniform vec4 uRipples[8];
    uniform vec4 uLakeC;
    uniform sampler2D uHeight; uniform vec3 uMap; uniform vec3 uBed; uniform float uDay;
    uniform vec3 uSeaDeep, uSeaShallow, uSand;
    varying vec4 vUv;
    varying vec3 vWPos;
    ${GLSL_NOISE}
    ${SWELL_GLSL}
    float ringField(vec2 p, float t){
      // procedural rain rings on a grid of cells
      vec2 cell = floor(p); vec2 f = fract(p) - 0.5;
      float r = hash12(cell);
      float life = fract(t * (0.8 + r) + r * 7.0);
      vec2 o = vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5;
      float d = length(f - o * 0.6);
      float ring = sin((d - life * 0.5) * 60.0) * smoothstep(0.5 * life + 0.04, 0.5 * life, d) * smoothstep(0.5*life-0.12, 0.5*life, d);
      return ring * (1.0 - life);
    }
    void main(){
      vec2 p = vWPos.xz;
      // layered wind ripples (finer when windy)
      float t = uTime;
      vec2 w1 = vec2(snoise(p * 0.08 + vec2(t*0.05, t*0.02)), snoise(p * 0.08 - vec2(t*0.03, -t*0.04)));
      vec2 w2 = vec2(snoise(p * 0.5 + vec2(t*0.25, 0.0)), snoise(p * 0.5 + vec2(0.0, t*0.21)));
      vec2 w3 = vec2(snoise(p * 1.7 + t*0.6), snoise(p * 1.7 - t*0.55));
      float seaF = seaFactor(p, uLakeC);
      vec2 nrm = w1 * 0.25 + w2 * 0.35 * uWind + w3 * 0.12 * uWind;
      // the sea is never still: its swell tilts the surface, and a choppier wind texture rides on it
      float ph = swellPhase(p, t);
      vec2 rq = normalize(p - vec2(${PLAY_CENTER.x.toFixed(1)}, ${PLAY_CENTER.z.toFixed(1)}) + 1e-4);
      nrm += seaF * (rq * cos(ph) * 0.16 + w2 * 0.25 + w3 * 0.16 + vec2(snoise(p * 0.9 + t * 0.4), snoise(p * 0.9 - t * 0.37)) * 0.12);
      // rain rings
      if (uRain > 0.01) {
        float rr = ringField(p * 1.4, t * 1.3) + ringField(p * 2.1 + 13.0, t * 1.7);
        nrm += vec2(rr) * 0.35 * uRain;
      }
      // interactive ripples (bobber, fish, footsteps)
      for (int i = 0; i < 8; i++) {
        vec4 r = uRipples[i];
        if (r.w <= 0.0) continue;
        float d = distance(p, r.xy);
        float age = r.z;
        float wave = sin((d - age * 1.6) * 9.0) * exp(-age * 1.3) * smoothstep(age * 1.6 + 0.6, age * 1.6, d) * r.w;
        nrm += normalize(p - r.xy + 0.0001) * wave * 0.5;
      }
      // fade ripples near shore so edges look calm
      vec3 V = normalize(cameraPosition - vWPos);
      float dist = length(cameraPosition - vWPos);
      float distFade = 1.0 / (1.0 + dist * 0.012);
      vec2 distort = nrm * mix(0.028, 0.06, seaF) * distFade;
      vec4 uv = vUv;
      uv.xy += distort * uv.w;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      // fresnel (Schlick) with a water-ish F0
      float cosT = clamp(dot(V, vec3(0.0,1.0,0.0)), 0.0, 1.0);
      float fres = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
      fres = mix(mix(0.35, 1.0, fres), mix(0.12, 0.85, fres), seaF);
      vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 1.0, 1.0 - cosT));
      // ---- shallows: see the bed through the water near the shore
      vec2 huv = (p - uMap.xy) / uMap.z;
      float inMap = step(0.0, huv.x) * step(huv.x, 1.0) * step(0.0, huv.y) * step(huv.y, 1.0);
      float bedH = mix(-30.0, texture2D(uHeight, huv).r, inMap);
      float depthW = max(0.0, vWPos.y - bedH);
      body = mix(body, mix(uSeaShallow, uSeaDeep, smoothstep(0.0, 1.0, 1.0 - cosT * 0.6)), seaF);
      // light reaching the bed falls off with depth; looking down you see more of it
      float see = exp(-depthW * 1.6) * mix(0.35, 1.0, cosT);
      // dappled caustics on the bed in sunlight
      float ca = snoise(p * 1.3 + vec2(t * 0.35, -t * 0.27)) + snoise(p * 2.1 - vec2(t * 0.3, t * 0.4));
      float caustic = pow(clamp(1.0 - abs(ca) * 0.9, 0.0, 1.0), 6.0) * uDay * exp(-depthW * 1.2);
      vec3 bedC = mix(uBed, uSand * (0.35 + 0.65 * uDay), seaF);
      vec3 bed = bedC * (0.55 + 0.45 * exp(-depthW * 0.8)) + uSunCol * caustic * 0.35;
      // the sea is clearer: the sandy shallows show through further, going turquoise with depth
      see = mix(see, exp(-depthW * 0.55) * mix(0.45, 1.0, cosT), seaF);
      bed = mix(bed, mix(bed, uSeaShallow * 1.4, smoothstep(0.3, 3.0, depthW)), seaF);
      body = mix(body, bed, see * 0.85);
      vec3 col = mix(body, refl * 0.92, fres * mix(1.0, 0.55, see));
      // a soft lapping wet line where water meets land
      float edge = 1.0 - smoothstep(0.0, 0.09, depthW + snoise(p * 0.9 + t * 0.15) * 0.025);
      float lap = 0.5 + 0.5 * sin(t * 1.3 + p.x * 0.35 + p.y * 0.25);
      col = mix(col, mix(col, vec3(0.86, 0.88, 0.85) * (uDay * 0.7 + 0.3), 0.35 * lap), edge * (1.0 - uFreeze));
      // surf: crests rise and break into foam as they run into shallow water, a lacy band of swash where each one
      // spends itself on the sand, and white water round the feet of the rocks; foam drifts and tears apart
      float lace = snoise(p * 0.55 + vec2(t * 0.12, -t * 0.09)) * 0.5 + snoise(p * 1.9 - t * 0.2) * 0.3 + snoise(p * 5.0 + t * 0.5) * 0.2;
      float crest = smoothstep(0.55, 0.98, sin(ph)) * smoothstep(2.2, 0.6, depthW) * smoothstep(0.0, 0.25, depthW);
      float swash = smoothstep(0.32, 0.0, depthW) * (0.55 + 0.45 * sin(ph - 1.2));
      float trail = smoothstep(0.2, 0.9, sin(ph - 0.9)) * smoothstep(1.2, 0.3, depthW) * 0.5;
      float foam = clamp(crest * smoothstep(-0.2, 0.4, lace) + swash * smoothstep(-0.45, 0.25, lace) + trail * smoothstep(0.15, 0.6, lace), 0.0, 1.0);
      foam *= seaF * inMap * (1.0 - uFreeze);
      vec3 foamC = vec3(0.9, 0.92, 0.9) * (0.2 + 0.8 * uDay) + uSunCol * 0.08;
      col = mix(col, foamC, foam * 0.85);
      // sun glint
      vec3 N = normalize(vec3(-nrm.x * 1.2, 1.0, -nrm.y * 1.2));
      vec3 H = normalize(V + normalize(uSunDir));
      float spec = pow(max(dot(N, H), 0.0), 380.0) * 3.0 + pow(max(dot(N, H), 0.0), 40.0) * 0.08;
      col += uSunCol * spec * smoothstep(-0.05, 0.05, uSunDir.y) * (1.0 - uRain * 0.8);
      // winter ice
      vec3 ice = mix(vec3(0.72,0.8,0.86), vec3(0.88,0.92,0.96), snoise(p * 0.3) * 0.5 + 0.5);
      ice = mix(ice, refl, 0.25);
      col = mix(col, ice, uFreeze * smoothstep(0.75, 0.55, length((p - uLakeC.xy) / uLakeC.zw)) );
      // fog
      float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      col = mix(col, uFogCol, fogF);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// One polar sheet of water centred on the island: a few coarse rings over the valley and the lake (no swell there),
// ~4 m rings from the outer forest across the coast and the swimming waters (the swell must move the waterline
// smoothly), then rings widening fast to the horizon. It lies in its own xy plane (y = -world z) like a Reflector's.
function seaGeometry() {
  const rings = [0, 70, 140, 200, 245];
  for (let r = 249; r <= 540; r += 4) rings.push(r);
  let r = 540, dr = 6;
  while (r < 9000) { dr *= 1.22; r = Math.min(9000, r + dr); rings.push(r); }
  const SEG = 720, pos = [], idx = [];
  for (let i = 0; i < rings.length; i++) for (let k = 0; k < SEG; k++) {
    const a = (k / SEG) * Math.PI * 2;
    pos.push(Math.cos(a) * rings[i], Math.sin(a) * rings[i], 0);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < SEG; k++) {
    const a = i * SEG + k, b = i * SEG + (k + 1) % SEG, c = a + SEG, d = b + SEG;
    idx.push(a, d, b, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9000);
  return g;
}

export class Lake {
  constructor(scene, renderer, terrain) {
    const geo = seaGeometry();
    const shader = { ...WaterShader, uniforms: THREE.UniformsUtils.clone(WaterShader.uniforms) };
    const pr = Math.min(renderer.getPixelRatio(), 1);
    this.mirror = new Reflector(geo, {
      textureWidth: Math.floor(window.innerWidth * pr * 0.5),
      textureHeight: Math.floor(window.innerHeight * pr * 0.5),
      clipBias: 0.02,
      shader,
      multisample: 0,
    });
    this.mirror.rotation.x = -Math.PI / 2;
    this.mirror.position.set(PLAY_CENTER.x, WATER_LEVEL, PLAY_CENTER.z);
    this.mirror.name = 'lake';
    this.time = 0;
    this.u = this.mirror.material.uniforms;
    if (terrain) { this.u.uHeight.value = terrain.heightTex; this.u.uMap.value.set(MAP_ORIGIN.x, MAP_ORIGIN.z, MAP_SIZE); }
    this.ripples = [];
    this.u.uRipples.value = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.hiddenDuringReflection = [];
    // The reflection is drawn by main.js just before the frame (renderReflection), not from inside the main render
    // as Reflector does by default: a nested render gets its own lighting state, and its version number never
    // matched the main one, so every lit material went through the whole shader look-up again on every pass.
    const orig = this.mirror.onBeforeRender.bind(this.mirror);
    this.mirror.onBeforeRender = () => {};
    this.renderReflection = (r, s, c) => {
      if (!this.mirror.visible) return;
      const hid = [];
      // entries are objects, or functions giving a list (things that come and go: the animals, the tower's inner parts)
      for (const e of this.hiddenDuringReflection) for (const o of (typeof e === 'function' ? e() : [e])) if (o && o.visible) { o.visible = false; hid.push(o); }
      this.onReflect?.(true);
      orig(r, s, c);
      this.onReflect?.(false);
      for (const o of hid) o.visible = true;
    };
    scene.add(this.mirror);
  }

  addRipple(x, z, strength = 1) {
    this.ripples.push({ x, z, age: 0, s: strength });
    if (this.ripples.length > 8) this.ripples.shift();
  }

  resize(w, h, pr) {
    this.mirror.getRenderTarget().setSize(Math.floor(w * Math.min(pr, 1) * 0.5), Math.floor(h * Math.min(pr, 1) * 0.5));
  }

  // the water surface here and now (the sea's swell; the lake is flat)
  surfaceY(x, z) { return WATER_LEVEL + swellJS(x, z, this.time); }
  isSea(x, z) { return seaFactorJS(x, z) > 0.5; }

  // the ice sheet (winter) covers the middle of the lake: no swimming there
  iceAt(x, z) { return this.u.uFreeze.value > 0.3 && lakeDist(x, z) < 0.8; }

  update(env, dt, fog) {
    const u = this.u;
    u.uTime.value = env.elapsed; this.time = env.elapsed;
    u.uSunDir.value.copy(env.sunDir);
    u.uSunCol.value.copy(env.pal.sun);
    u.uFogCol.value.copy(fog.color);
    u.uFogDensity.value = fog.density;
    u.uRain.value = env.rain;
    u.uWind.value = 0.25 + env.wind * 0.6;
    u.uFreeze.value += ((env.snowCover > 0.6 ? 1 : 0) - u.uFreeze.value) * Math.min(1, dt * 0.15);
    // tint body of water toward the sky colours
    u.uDeep.value.set('#16242c').lerp(env.pal.zen, 0.25).multiplyScalar(0.8 + 0.2 * (1 - env.nightFactor));
    u.uShallow.value.set('#2f4a4c').lerp(env.pal.hor, 0.2);
    u.uDay.value = Math.max(0, Math.min(1, env.sunDir.y * 5 + 0.2));
    u.uBed.value.set('#5b5138').multiplyScalar(0.35 + 0.65 * u.uDay.value);
    // the sea takes the sky's colour too, deeper and bluer than the lake, dark at night
    const lit = 0.25 + 0.75 * u.uDay.value;
    u.uSeaDeep.value.set('#0e2b3a').lerp(env.pal.zen, 0.22).multiplyScalar(0.75 + 0.25 * (1 - env.nightFactor));
    u.uSeaShallow.value.set('#3a8a8a').lerp(env.pal.hor, 0.18).multiplyScalar(lit);
    u.uSand.value.set('#c2b391');
    for (const r of this.ripples) r.age += dt;
    this.ripples = this.ripples.filter((r) => r.age < 4);
    for (let i = 0; i < 8; i++) {
      const r = this.ripples[i];
      if (r) u.uRipples.value[i].set(r.x, r.z, r.age, r.s); else u.uRipples.value[i].set(0, 0, 0, 0);
    }
  }
}
