// Endless wind-blown grass around the player, plus wildflowers.
// Instances live in a fixed tile; the vertex shader wraps them around the focus point
// and reads ground height + masks from baked textures, so nothing is touched on the CPU per frame.
import * as THREE from 'three';
import { GLSL_NOISE, mulberry32 } from '../core/noise.js';
import { MAP_SIZE, MAP_ORIGIN } from './terrain.js';
import { CEDAR_WOOD } from './layout.js';

const PETAL_SUMMER = new THREE.Color('#ffd54a'), PETAL_AUTUMN = new THREE.Color('#b48cff');

export const COMMON = /* glsl */`
  uniform sampler2D uHeight; uniform sampler2D uGround;
  uniform vec2 uMapOrigin; uniform float uMapSize;
  uniform vec3 uFocus; uniform float uTile; uniform float uTime; uniform float uWind;
  uniform vec4 uPush; // trample centre xz, flatten strength (0 = just part, 1 = lie flat), radius
  uniform vec3 uPushAx; // flattened bed: long axis (xz, unit) and how much longer it is than wide
  ${GLSL_NOISE}
  // under the old cedars the floor is moss and ferns: only a little grass where the light gets in
  float cedarKeep(vec2 p) { return 1.0 - 0.8 * (1.0 - smoothstep(${(CEDAR_WOOD.r * 0.7).toFixed(1)}, ${CEDAR_WOOD.r.toFixed(1)}, distance(p, vec2(${CEDAR_WOOD.x.toFixed(1)}, ${CEDAR_WOOD.z.toFixed(1)})))); }
  vec2 wrapPos(vec2 p){
    return uFocus.xz + mod(p - uFocus.xz + uTile * 0.5, uTile) - uTile * 0.5;
  }
  float groundH(vec2 xz){ return texture2D(uHeight, (xz - uMapOrigin) / uMapSize).r; }
  vec4 groundM(vec2 xz){ return texture2D(uGround, (xz - uMapOrigin) / uMapSize); }
`;

// Sun shadow for custom shaders (single hardware-PCF tap from the sun's shadow map).
export const SHADOW_VERT = /* glsl */`
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
    varying vec4 vSunShadow;
    void setShadowCoord(vec3 wp){ vSunShadow = directionalShadowMatrix[ 0 ] * vec4(wp, 1.0); }
  #else
    void setShadowCoord(vec3 wp){}
  #endif
`;
export const SHADOW_FRAG = /* glsl */`
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    #if defined( SHADOWMAP_TYPE_PCF )
      uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
    #else
      uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
    #endif
    varying vec4 vSunShadow;
    float sunShadow(){
      vec3 c = vSunShadow.xyz / vSunShadow.w;
      if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
      #if defined( SHADOWMAP_TYPE_PCF )
        return texture(directionalShadowMap[ 0 ], vec3(c.xy, c.z - 0.0015));
      #else
        return step(c.z - 0.0015, unpackRGBAToDepth(texture2D(directionalShadowMap[ 0 ], c.xy)));
      #endif
    }
  #else
    float sunShadow(){ return 1.0; }
  #endif
`;
// Foliage lighting shared by grass, plumes, reeds and ferns: wrapped diffuse on a softened
// normal, light passing through thin leaves when the sun is behind them, and a waxy sheen.
export const FOLIAGE_LIGHT = /* glsl */`
  vec3 foliageLight(vec3 col, vec3 N, vec3 wp, float tip, float thick, vec3 sunDir, vec3 sunCol, vec3 amb, float ao){
    vec3 L = normalize(sunDir);
    vec3 V = normalize(cameraPosition - wp);
    float sunUp = smoothstep(-0.05, 0.12, L.y);
    float sh = sunShadow();
    float diff = max(dot(N, L), 0.0) * 0.65 + 0.35;
    float VL = max(dot(-V, L), 0.0);
    float trans = (pow(VL, 3.0) * 0.9 + pow(VL, 12.0) * 1.2) * (0.3 + 0.7 * tip) * (1.0 - thick);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 36.0) * (0.15 + 0.35 * tip);
    vec3 transCol = col * vec3(1.25, 1.15, 0.7) + vec3(0.015, 0.012, 0.0);
    vec3 direct = sunCol * sunUp * sh;
    return col * amb * ao + col * direct * diff * 0.62 + transCol * direct * trans + direct * spec * 0.3;
  }
`;

function bladeGeometry(segs = 3, width = 0.03) {
  // tapered blade (2·segs+1 vertices), bent later in the shader
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = width * (1 - t * 0.8);
    if (i < segs) { pos.push(-w, t, 0, w, t, 0); uv.push(0, t, 1, t); }
    else { pos.push(0, 1, 0); uv.push(0.5, 1); }
  }
  for (let i = 0; i < segs - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const a = (segs - 1) * 2; idx.push(a, a + 1, a + 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export class Grass {
  constructor(scene, terrain, env, opts = {}) {
    const tile = opts.tile ?? 90;
    this.uniforms = {
      uHeight: { value: terrain.heightTex },
      uGround: { value: terrain.groundTex },
      uMapOrigin: { value: new THREE.Vector2(MAP_ORIGIN.x, MAP_ORIGIN.z) },
      uMapSize: { value: MAP_SIZE },
      uFocus: { value: new THREE.Vector3() },
      uTile: { value: tile },
      uTime: { value: 0 },
      uWind: { value: 0.5 },
      uPush: { value: new THREE.Vector4(0, 0, 0, 0) },
      uPushAx: { value: new THREE.Vector3(1, 0, 1) },
      uBase: { value: new THREE.Color() },
      uTip: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() },
      uSunCol: { value: new THREE.Color() },
      uAmb: { value: new THREE.Color() },
      uSnow: { value: 0 },
      uWet: { value: 0 },
      uCamFwd: { value: new THREE.Vector3(0, 0, -1) },
      fogColor: { value: new THREE.Color() },
      fogDensity: { value: 0.0005 },
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    };
    // near layer: dense, fine blades right around you; far layer: fewer, broader blades out to the horizon of the tile
    this.layers = [
      this.makeLayer(scene, { count: opts.near ?? 150000, tile: 38, segs: 3, width: 0.034, ring: [-1, -1, 12, 21], seed: 7 }),
      this.makeLayer(scene, { count: opts.far ?? 110000, tile, segs: 2, width: 0.06, ring: [5, 15, tile * 0.5 - 8, tile * 0.5], seed: 8 }),
    ];
    this.mesh = this.layers[0];
    this.meshFar = this.layers[1];
    this.density = 1;

    // ---- wildflowers: little crossed quads with a dot of colour
    this.flowers = this.makeFlowers(scene, opts.flowers ?? 9000, 98);
  }

  makeLayer(scene, { count, tile, segs, width, ring, seed }) {
    const uniforms = { ...this.uniforms, uTile: { value: tile }, uRing: { value: new THREE.Vector4(...ring) } };
    const geo = new THREE.InstancedBufferGeometry();
    const blade = bladeGeometry(segs, width);
    geo.index = blade.index;
    geo.attributes.position = blade.attributes.position;
    geo.attributes.uv = blade.attributes.uv;
    const rnd = mulberry32(seed);
    const offs = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      offs[i * 4] = (rnd() - 0.5) * tile;
      offs[i * 4 + 1] = (rnd() - 0.5) * tile;
      offs[i * 4 + 2] = rnd() * Math.PI * 2;
      offs[i * 4 + 3] = rnd();
    }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4));
    geo.instanceCount = count;
    geo.userData.full = count;
    const mat = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      fog: true,
      lights: true,
      vertexShader: /* glsl */`
        ${COMMON}
        ${SHADOW_VERT}
        attribute vec4 aOff;
        varying float vT; varying float vShade; varying vec3 vWP; varying float vVar; varying float vSnow; varying float vPatch; varying float vCanopy;
        varying float vZone; varying vec3 vN;
        uniform float uSnow; uniform vec4 uRing; uniform vec3 uCamFwd;
        void main(){
          vec2 base = wrapPos(aOff.xy);
          // skip blades behind the camera before any texture or noise work
          vec2 toB = base - cameraPosition.xz;
          if (dot(toB, uCamFwd.xz) < -2.5) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec4 gm = groundM(base);
          float h = groundH(base);
          float d = distance(base, uFocus.xz);
          // density: thin on paths, forest floor and near water, fade out at tile edge
          // under the trees grass only grows in light gaps, as tufts — never as speckles on the litter
          float keep = (1.0 - gm.r * 0.97) * (1.0 - smoothstep(0.12, 0.55, gm.g) * (1.0 - 0.55 * smoothstep(0.25, 0.65, snoise(base * 0.045 + 21.0) * 0.5 + 0.5))) * (1.0 - gm.a);
          // each layer covers a band of distance; blades fade by their own rank so density changes gradually
          float rank = fract(aOff.z * 7.31 + aOff.w * 3.7);
          if (uRing.x >= 0.0) keep *= smoothstep(uRing.x, uRing.y, d + rank * 5.0);
          keep *= smoothstep(uRing.w, uRing.z, d + rank * 5.0);
          keep *= smoothstep(uTile * 0.5, uTile * 0.5 - 6.0, d);
          keep *= step(0.25, h) * cedarKeep(base);
          float patchN = snoise(base * 0.06) * 0.5 + 0.5;
          // species by zone (baked blue channel): grazed lawn · meadow · tall wild grass
          float zone = gm.b;
          float lawn = 1.0 - smoothstep(0.12, 0.4, zone);
          float tall = smoothstep(0.6, 0.92, zone);
          float height = (0.24 + 0.42 * aOff.w * aOff.w) * (0.55 + 0.75 * patchN) * keep;
          height *= mix(1.0, 0.38 + 0.12 * patchN, lawn) * mix(1.0, 1.35 + 0.9 * aOff.w * aOff.w, tall);
          // the open meadow is kept a little shorter so its flowers and broad-leaf plants show
          height *= 1.0 - 0.2 * (1.0 - lawn) * (1.0 - tall);
          height *= 1.0 - uSnow * 0.65;
          vec3 p = position;
          float t = p.y;
          p.y *= height;
          p.x *= (0.8 + aOff.w * 0.6) * mix(1.0, 0.75, lawn) * mix(1.0, 1.25, tall);
          // orient blade; a slightly curved cross-section gives each blade a rounded normal
          float a = aOff.z;
          mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
          p.xz = rot * p.xz;
          vec3 nL = normalize(vec3((uv.x - 0.5) * 1.2, 0.25 + t * 0.3, 1.0));
          nL.xz = rot * nL.xz;
          vN = nL;
          // wind: big gusts rolling over the meadow + flutter
          float gust = snoise(base * 0.035 - vec2(uTime * 0.35, uTime * 0.12)) * 0.5 + 0.5;
          float flutter = sin(uTime * 3.2 + aOff.z * 6.0 + base.x * 0.7) * 0.18;
          float bend = (gust * uWind * 1.2 + flutter * (0.3 + uWind) + 0.15) * t * t * height * (1.0 + tall * 0.35);
          vec2 windDir = normalize(vec2(0.8, 0.45));
          p.xz += windDir * bend;
          // walking through grass parts it
          vec2 away = base - uPush.xy;
          float pd = length(away);
          float push = smoothstep(uPush.w, 0.0, pd) * t * height;
          p.xz += normalize(away + 0.0001) * push * 0.9;
          p.y -= push * 0.4 + bend * bend * 0.25;
          // a bed pressed flat (grass.pushOverride, e.g. lying down): blades lie over, outward
          vec2 pdV = vec2(dot(away, uPushAx.xy) / uPushAx.z, dot(away, vec2(-uPushAx.y, uPushAx.x)));   // the bed is long along the body
          float pdL = length(pdV), pdA = atan(pdV.y, pdV.x + 1e-5);
          float pdR = uPush.w * (0.86 + 0.1 * sin(pdA * 3.0 + 1.3) + 0.07 * sin(pdA * 5.0 + 0.4));   // ragged, not a disc
          float flatK = uPush.z * smoothstep(pdR * 1.25, pdR * 0.3, pdL);
          p.y *= mix(1.0, 0.1, flatK);
          p.xz += normalize(away + 0.0001) * flatK * t * height * 0.75;
          vec3 wp = vec3(base.x, h - 0.04, base.y) + p;
          vT = t; vWP = wp; vVar = aOff.w; vSnow = uSnow; vPatch = clamp(patchN * 0.55 + (snoise(base * 0.017 + 3.1) * 0.5 + 0.5) * 0.7 - 0.12, 0.0, 1.0); vZone = zone;  // vPatch: small tufts + broad field-scale patches
          vShade = gust;
          vCanopy = gm.g;
          setShadowCoord(wp + vec3(0.0, 0.06, 0.0));
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <packing>
        #include <lights_pars_begin>
        ${SHADOW_FRAG}
        ${FOLIAGE_LIGHT}
        uniform vec3 uBase, uTip, uSunDir, uSunCol, uAmb; uniform float uWet;
        uniform vec3 fogColor; uniform float fogDensity;
        varying float vT; varying float vShade; varying vec3 vWP; varying float vVar; varying float vSnow; varying float vPatch; varying float vCanopy;
        varying float vZone; varying vec3 vN;
        void main(){
          float lawn = 1.0 - smoothstep(0.12, 0.4, vZone);
          float tall = smoothstep(0.6, 0.92, vZone);
          vec3 tipC = mix(uTip, uTip * vec3(1.12,1.0,0.78), vVar);
          // a few dry, straw-coloured blades and broad patches of deeper and lighter green
          float dry = smoothstep(0.8, 0.95, fract(vVar * 7.13));
          tipC = mix(tipC, vec3(0.62, 0.53, 0.32), dry * (0.55 + tall * 0.3));
          tipC *= vec3(0.84, 1.0, 0.8);   // deeper, cooler green than the raw season tip colour
          tipC *= mix(vec3(0.6, 0.78, 0.64), vec3(1.04, 1.0, 0.82), smoothstep(0.15, 0.85, vPatch));
          // blade-to-blade variety so the field never reads as one flat green
          tipC *= mix(vec3(0.84, 0.95, 0.9), vec3(1.06, 1.02, 0.84), fract(vVar * 4.7)) * (0.84 + 0.26 * fract(vVar * 11.3));
          // grazed lawn is fresher and more yellow; tall wild grass goes olive-gold toward the tips
          tipC = mix(tipC, tipC * vec3(1.08, 1.1, 0.82), lawn * 0.6);
          tipC = mix(tipC, tipC * vec3(1.18, 1.02, 0.66), tall * 0.55 * smoothstep(0.4, 1.0, vT));
          vec3 col = mix(uBase * vec3(0.28, 0.34, 0.28), tipC, smoothstep(0.0, 1.0, vT));
          col = mix(col, vec3(dot(col, vec3(0.33))), 0.2);
          col *= (0.85 + 0.3 * vShade) * 0.8;
          // under the canopy: little sky light reaches the tufts
          col *= mix(vec3(1.0), vec3(0.5, 0.56, 0.55), smoothstep(0.1, 0.7, vCanopy));
          col = mix(col, vec3(0.86,0.9,0.95), vSnow * smoothstep(0.3, 0.9, vT) * 0.7);
          vec3 N = normalize(gl_FrontFacing ? vN : -vN);
          N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.35));
          float ao = 0.36 + 0.64 * smoothstep(0.0, 0.75, vT);
          vec3 lit = foliageLight(col, N, vWP, vT, 0.0, uSunDir, uSunCol, uAmb * 0.95, ao);
          lit *= 1.0 - uWet * 0.2;
          float dist = length(cameraPosition - vWP);
          float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
          gl_FragColor = vec4(mix(lit, fogColor, f), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.name = 'grass';
    scene.add(mesh);
    return mesh;
  }

  // quality knob: draw a fraction of the blades (instances are in random order, so any prefix is uniform)
  setDensity(f) {
    this.density = f;
    for (const m of this.layers) m.geometry.instanceCount = Math.round(m.geometry.userData.full * f);
    this.flora?.setDensity(f);
  }

  makeFlowers(scene, count, tile) {
    const uniforms = { ...this.uniforms, uTile: { value: tile }, uPetalA: { value: new THREE.Color('#f7f2ff') }, uPetalB: { value: new THREE.Color('#ffb3cf') }, uShow: { value: 1 } };
    const geo = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(0.16, 0.16);
    q.translate(0, 0.08, 0);
    const q2 = q.clone().rotateY(Math.PI / 2);
    const merged = new THREE.BufferGeometry();
    const pos = new Float32Array([...q.attributes.position.array, ...q2.attributes.position.array]);
    const uv = new Float32Array([...q.attributes.uv.array, ...q2.attributes.uv.array]);
    const idx = [...q.index.array, ...Array.from(q2.index.array, (i) => i + 4)];
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const rnd = mulberry32(99);
    const offs = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { offs[i * 4] = (rnd() - 0.5) * tile; offs[i * 4 + 1] = (rnd() - 0.5) * tile; offs[i * 4 + 2] = rnd() * 6.28; offs[i * 4 + 3] = rnd(); }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4));
    geo.instanceCount = count;
    const mat = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, transparent: false,
      vertexShader: /* glsl */`
        ${COMMON}
        attribute vec4 aOff; varying vec2 vUv; varying float vVar; varying vec3 vWP; uniform float uShow;
        void main(){
          vec2 base = wrapPos(aOff.xy);
          vec4 gm = groundM(base);
          float h = groundH(base);
          float patchN = smoothstep(0.1, 0.55, snoise(base * 0.045 + 7.0));
          float meadow = smoothstep(0.12, 0.4, gm.b) * (1.0 - smoothstep(0.62, 0.95, gm.b));
          float keep = max(patchN, meadow * step(0.45, aOff.w)) * (1.0 - gm.r) * (1.0 - gm.g) * (1.0 - gm.a) * step(0.4, h) * uShow;
          keep *= smoothstep(uTile * 0.5, uTile * 0.5 - 8.0, distance(base, uFocus.xz));
          vec3 p = position * keep * (0.7 + aOff.w * 0.7);
          float a = aOff.z; p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
          p.y += (0.18 + aOff.w * 0.22 + meadow * (0.16 + 0.22 * aOff.w)) * keep;
          float sway = sin(uTime * 2.0 + aOff.z * 5.0) * 0.04 * uWind * keep;
          p.x += sway;
          vec3 wp = vec3(base.x, h, base.y) + p;
          vUv = uv; vVar = aOff.w; vWP = wp;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uPetalA, uPetalB, uSunCol, uAmb, fogColor; uniform float fogDensity;
        varying vec2 vUv; varying float vVar; varying vec3 vWP;
        void main(){
          vec2 c = vUv - 0.5;
          float ang = atan(c.y, c.x);
          float r = length(c) * 2.0;
          float petals = 0.55 + 0.35 * cos(ang * 5.0);
          if (r > petals) discard;
          // ox-eye white, buttercup yellow, pink, cornflower violet
          float b = dot(uPetalA, vec3(0.33));
          vec3 col = vVar < 0.4 ? uPetalA : vVar < 0.62 ? vec3(1.0, 0.82, 0.22) * b : vVar < 0.82 ? uPetalB : vec3(0.58, 0.5, 0.95) * b;
          col = mix(vec3(1.0, 0.85, 0.35), col, smoothstep(0.12, 0.25, r));
          vec3 lit = col * (uAmb * 0.9 + uSunCol * 0.6);
          float dist = length(cameraPosition - vWP);
          float f = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
          gl_FragColor = vec4(mix(lit, fogColor, f), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.name = 'flowers';
    scene.add(mesh);
    return mesh;
  }

  update(env, focus, playerPos, fog, terrain) {
    const u = this.uniforms;
    u.uFocus.value.copy(focus);
    if (this.camera) this.camera.getWorldDirection(u.uCamFwd.value);
    u.uTime.value = env.elapsed;
    u.uWind.value = env.wind;
    // trample: normally around the player; an activity can set grass.pushOverride = { x, z, r }
    // (or null) to press a bed flat instead, e.g. while lying in the grass
    const po = this.pushOverride;
    if (po) u.uPush.value.set(po.x, po.z, po.flat ?? 1, Math.max(0.05, po.r ?? 1.6));
    else if (playerPos) u.uPush.value.set(playerPos.x, playerPos.z, 0, 1.1);
    // an oval bed when the override gives a long axis { dx, dz, stretch }
    u.uPushAx.value.set(po?.dx ?? 1, po?.dz ?? 0, Math.max(0.2, po?.stretch ?? 1));
    u.uBase.value.copy(env.seasonCols.grassA);
    u.uTip.value.copy(env.seasonCols.grassB);
    u.uSunDir.value.copy(env.sunDir);
    u.uSunCol.value.copy(env.pal.sun).multiplyScalar(Math.max(0, Math.min(1, env.sunDir.y * 6 + 0.3)) * (1 - env.rain * 0.6));
    u.uAmb.value.copy(env.pal.amb).lerp(env.pal.hor, 0.35).multiplyScalar(1.05);
    u.uSnow.value = env.snowCover;
    u.uWet.value = terrain.uniforms.uWet.value;
    u.fogColor.value.copy(fog.color);
    u.fogDensity.value = fog.density;
    const fu = this.flowers.material.uniforms;
    fu.uShow.value = 1 - env.snowCover;
    // spring: white & pink, summer: white & yellow, autumn: few purple
    fu.uPetalB.value.set('#ffb3cf').lerp(PETAL_SUMMER, env.summerW).lerp(PETAL_AUTUMN, env.autumnW);
    this.flora?.update(env);
  }
}
