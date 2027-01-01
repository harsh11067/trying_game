// Endless wind-blown grass around the player, plus wildflowers.
// Instances live in a fixed tile; the vertex shader wraps them around the focus point
// and reads ground height + masks from baked textures, so nothing is touched on the CPU per frame.
import * as THREE from 'three';
import { GLSL_SUNSHADE } from '../render/shadows.js';
import { GLSL_NOISE, mulberry32 } from '../core/noise.js';
import { trackU, GLSL_TRACKS } from '../render/ground.js';
import { MAP_SIZE, MAP_ORIGIN } from './terrain.js';
import { CEDAR_WOOD } from './layout.js';


export const COMMON = /* glsl */`
  uniform sampler2D uHeight; uniform sampler2D uGround;
  uniform vec2 uMapOrigin; uniform float uMapSize;
  uniform vec3 uFocus; uniform float uTile; uniform float uTime; uniform float uWind;
  uniform vec4 uPush; // trample centre xz, flatten strength (0 = just part, 1 = lie flat), radius
  uniform vec3 uPushAx; // flattened bed: long axis (xz, unit) and how much longer it is than wide
  ${GLSL_NOISE}${GLSL_TRACKS}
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
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
    varying vec3 vSunShadow, vSunFar;
    void setShadowCoord(vec3 wp){ vSunShadow = (directionalShadowMatrix[ 0 ] * vec4(wp, 1.0)).xyz; vSunFar = (directionalShadowMatrix[ 1 ] * vec4(wp, 1.0)).xyz; }
  #else
    void setShadowCoord(vec3 wp){}
  #endif
`;
export const SHADOW_FRAG = /* glsl */`
  struct DirectionalLight { vec3 direction; vec3 color; };
  #if NUM_DIR_LIGHTS > 0
    uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
  #endif
  ${GLSL_SUNSHADE}
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( SHADOWMAP_TYPE_PCF )
    uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
    varying vec3 vSunShadow, vSunFar;
    // leaves and blades take two taps, turned from pixel to pixel: soft enough for such thin things
    float sunShadow(){
      float phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, k = ssIn(vSunShadow), s = 1.0; vec2 o = vec2(cos(phi), sin(phi)) * 0.0011;
      if (k > 0.0) s = 0.5 * (textureLod(directionalShadowMap[ 0 ], vec3(vSunShadow.xy + o, vSunShadow.z - 0.0005), 0.0) + textureLod(directionalShadowMap[ 0 ], vec3(vSunShadow.xy - o * 0.5, vSunShadow.z - 0.0005), 0.0));
      if (k < 1.0) { float f = ssIn(vSunFar) > 0.0 ? textureLod(directionalShadowMap[ 1 ], vec3(vSunFar.xy + o * 0.9, vSunFar.z - 0.0012), 0.0) : 1.0; s = mix(f, s, k); }
      return s * cloudShade(vSunFar.xy, directionalLights[ 1 ].color);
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
      uSnow: { value: 0 }, ...trackU,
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
    this.flowers = this.makeFlowers(scene, opts.flowers ?? 30000, 76);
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
          // deep winter: what still stands is last year's straw, in thin tufts here and there, a score of fine stalks leaning out from one root
          float straw = step(0.8, uSnow), tuftH = 0.0; vec2 lean = vec2(0.0);
          if (straw > 0.5) {
            if (fract(aOff.z * 3.71 + aOff.w * 9.13) > 0.085) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
            vec2 cell = floor(base / 1.9), hh = fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
            float q = sqrt(aOff.w); lean = vec2(cos(aOff.z * 5.0), sin(aOff.z * 5.0)) * q;
            base = (cell + 0.15 + 0.7 * hh) * 1.9 + lean * 0.045;
            tuftH = (0.2 + 0.34 * fract(aOff.z * 5.3)) * (0.55 + 0.75 * hh.x) * step(fract(hh.x * 7.3 + hh.y * 3.1), 0.5 + 0.3 * snoise(cell * 0.11)) * smoothstep(0.8, 0.97, uSnow);
          }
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
          height *= mix(1.0, step(fract(aOff.z * 3.71 + aOff.w * 9.13), 0.045 * smoothstep(0.35, 0.75, patchN)) * (0.55 + 0.6 * fract(aOff.z * 5.3)), smoothstep(0.2, 0.85, uSnow));
          if (straw > 0.5) height = tuftH * keep;      // under deep snow only a few dry stalks stand out
          vec4 tk = trkAt(base); float trod = clamp(max(tk.r, tk.b * 1.15), 0.0, 1.0);
          vec3 p = position;
          float t = p.y;
          p.y *= height;
          p.x *= (1.0 - 0.55 * uSnow) * (1.0 - 0.62 * straw) * (0.8 + aOff.w * 0.6) * mix(1.0, 0.75, lawn) * mix(1.0, 1.25, tall);
          // orient blade; a slightly curved cross-section gives each blade a rounded normal
          float a = aOff.z;
          mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
          p.xz = rot * p.xz;
          vec3 nL = normalize(vec3((uv.x - 0.5) * 1.2, 0.25 + t * 0.3, 1.0));
          nL.xz = rot * nL.xz;
          vN = nL;
          p.xz += lean * t * t * height * 0.75;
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
          p.y *= mix(1.0, 0.1, flatK) * (1.0 - 0.8 * trod); p.xz += vec2(sin(aOff.z * 2.0), cos(aOff.z * 2.0)) * trod * t * height * 0.7;       // and where someone has walked it stays down
          p.xz += normalize(away + 0.0001) * flatK * t * height * 0.75;
          vec3 wp = vec3(base.x, h - 0.07, base.y) + p;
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
          tipC *= vec3(0.94, 1.0, 0.84);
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
          col = mix(col, vec3(0.56, 0.39, 0.20) * (0.6 + 0.7 * fract(vVar * 11.3)) * (0.5 + 0.6 * vT), smoothstep(0.15, 0.7, vSnow)); col = mix(col, vec3(0.60, 0.63, 0.68), smoothstep(0.3, 0.9, vSnow) * (0.15 + 0.6 * vT) * (1.0 - 0.6 * smoothstep(0.78, 0.95, vSnow)));     // winter: last year's straw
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

  // Wildflowers as they grow: thin stems with small heads, each kind keeping to its own patches. Seen from standing height a
  // meadow in flower is specks of colour; the petals are there when you kneel down to them.
  makeFlowers(scene, count, tile) {
    const uniforms = { ...this.uniforms, uTile: { value: tile }, uShow: { value: 1 }, uSeason: { value: new THREE.Vector4(1, 0, 0, 0) } };
    const geo = new THREE.InstancedBufferGeometry(), pos = [], uv = [], idx = [], part = [];
    const quad = (v, p) => { const b = pos.length / 3; v.forEach((c, i) => { pos.push(...c); uv.push(i & 1, i >> 1); part.push(p); }); idx.push(b, b + 1, b + 3, b, b + 3, b + 2); };
    quad([[-0.0028, 0, 0], [0.0028, 0, 0], [-0.0022, 1, 0], [0.0022, 1, 0]], 0); quad([[0, 0, -0.0028], [0, 0, 0.0028], [0, 1, -0.0022], [0, 1, 0.0022]], 0);   // the stem, seen from two sides
    quad([[-1, 0, -1], [1, 0, -1], [-1, 0, 1], [1, 0, 1]], 1);                                                                                  // the open face of the flower
    quad([[-1, -0.45, 0], [1, -0.45, 0], [-1, 0.45, 0], [1, 0.45, 0]], 2);                                                                      // and its side: cup, bell or ball
    quad([[-0.014, 0.16, 0.004], [0.004, 0.2, 0], [-0.05, 0.34, 0.02], [-0.036, 0.36, 0.012]], 0);                                                    // a leaf on the stem
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1)); geo.setIndex(idx);
    const rnd = mulberry32(99), offs = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { offs[i * 4] = (rnd() - 0.5) * tile; offs[i * 4 + 1] = (rnd() - 0.5) * tile; offs[i * 4 + 2] = rnd() * 6.28; offs[i * 4 + 3] = rnd(); }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4)); geo.instanceCount = count;
    const mat = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, lights: true,
      vertexShader: /* glsl */`
        ${COMMON} ${SHADOW_VERT}
        attribute vec4 aOff; attribute float aPart; varying vec2 vUv; varying float vVar, vKind, vPart; varying vec3 vWP, vN; uniform float uShow; uniform vec4 uSeason; uniform vec3 uCamFwd, uSunDir;
        void main(){
          vec2 base = wrapPos(aOff.xy), toB = base - cameraPosition.xz; float d = length(toB); if (dot(toB, uCamFwd.xz) < -1.5 || uShow < 0.02) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          vec4 gm = groundM(base); float h = groundH(base), r = aOff.w;
          // five kinds, each strongest where its own slow noise is: ox-eye daisy, buttercup, red clover, bellflower, wild carrot
          float k0 = snoise(base * 0.031 + 7.0), k1 = snoise(base * 0.027 + 31.0), k2 = snoise(base * 0.045 + 53.0), k3 = snoise(base * 0.038 + 71.0), k4 = snoise(base * 0.024 + 97.0);
          vec4 a = vec4(k0 + 0.10, k1 + 0.25 * uSeason.x, k2, k3 + 0.15 * uSeason.y); float best = a.x; vKind = 0.0; if (a.y > best) { best = a.y; vKind = 1.0; } if (a.z > best) { best = a.z; vKind = 2.0; } if (a.w > best) { best = a.w; vKind = 3.0; } if (k4 + 0.2 * (uSeason.y + uSeason.z) > best) { best = k4; vKind = 4.0; }
          float j = fract(r * 57.3); if (j < 0.18) vKind = floor(fract(r * 131.7) * 5.0);                                     // strays
          float dense = smoothstep(0.12, 0.62, best) * 0.92 + 0.06, wild = smoothstep(0.1, 0.35, gm.b) * (1.0 - 0.5 * smoothstep(0.7, 0.95, gm.b));
          float keep = step(fract(r * 17.9), dense * wild * uShow * (1.0 - gm.r) * (1.0 - smoothstep(0.1, 0.5, gm.g)) * (1.0 - gm.a)) * step(0.4, h) * smoothstep(uTile * 0.5, uTile * 0.5 - 8.0, distance(base, uFocus.xz));
          if (keep < 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          float tallK = vKind < 0.5 ? 0.46 : vKind < 1.5 ? 0.40 : vKind < 2.5 ? 0.27 : vKind < 3.5 ? 0.42 : 0.62, H = tallK * (0.72 + 0.5 * fract(r * 7.7)) * (0.8 + 0.35 * gm.b);
          float R = (vKind < 0.5 ? 0.021 : vKind < 1.5 ? 0.012 : vKind < 2.5 ? 0.013 : vKind < 3.5 ? 0.015 : 0.040) * (0.8 + 0.45 * fract(r * 23.1)); R *= 1.0 + smoothstep(6.0, 34.0, d) * 0.9;      // never thinner than a pixel can show
          float ca = cos(aOff.z), sa = sin(aOff.z); mat2 rot = mat2(ca, -sa, sa, ca);
          float gust = snoise(base * 0.035 - vec2(uTime * 0.35, uTime * 0.12)) * 0.5 + 0.5; vec2 lean = vec2(0.8, 0.45) * (gust * uWind * 0.22 + sin(uTime * 2.6 + aOff.z * 5.0) * 0.03 * (0.3 + uWind)) + vec2(ca, sa) * 0.10;
          vec2 away = base - uPush.xy; float pd = length(away); lean += normalize(away + 1e-4) * smoothstep(uPush.w, 0.0, pd) * 0.8;
          vec3 p; float t = aPart < 0.5 ? position.y : 1.0; vec3 stem = vec3(lean.x * t * t * H, H * t * (1.0 - 0.25 * dot(lean, lean)), lean.y * t * t * H);
          if (aPart < 0.5) { p = vec3(position.x, 0.0, position.z); p.xz = rot * p.xz * (1.0 + smoothstep(5.0, 20.0, d) * 1.4); p += stem; vN = normalize(vec3(rot * vec2(0.2, 1.0), 0.4).xzy); }
          else {
            // the face looks up and a little to the sun; bells hang; the side card turns to you
            vec3 up = vKind > 2.5 && vKind < 3.5 ? normalize(vec3(ca * 0.8, -0.35, sa * 0.8)) : normalize(vec3(ca * 0.35 + uSunDir.x * 0.3, 1.0, sa * 0.35 + uSunDir.z * 0.3)), X = normalize(cross(vec3(0.02, 0.1, 1.0), up)), Z = cross(X, up);
            if (aPart < 1.5) { p = X * position.x * R + Z * position.z * R; vN = up; float rr = length(position.xz); p += up * R * (vKind > 0.5 && vKind < 1.5 ? 0.35 : 0.08) * rr; }
            else { vec3 e = normalize(vec3(cameraPosition.x - base.x, 0.0, cameraPosition.z - base.y)), S = vec3(e.z, 0.0, -e.x); float side = vKind < 0.5 ? 0.30 : vKind < 1.5 ? 0.9 : vKind < 2.5 ? 2.1 : vKind < 3.5 ? 2.3 : 0.35; p = S * position.x * R + vec3(0.0, position.y * R * side + (vKind > 2.5 && vKind < 3.5 ? -R * 0.7 : vKind > 1.5 && vKind < 2.5 ? R * 0.3 : 0.0), 0.0) + e * R * 0.1; vN = normalize(e + vec3(0.0, 0.7, 0.0)); }
            p += stem;
          }
          vec3 wp = vec3(base.x, h, base.y) + p; vUv = uv; vVar = r; vPart = aPart; vWP = wp; setShadowCoord(wp + vec3(0.0, 0.05, 0.0)); gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <packing>
        ${SHADOW_FRAG}
        uniform vec3 uSunDir, uSunCol, uAmb, uBase, uTip; varying vec2 vUv; varying float vVar, vKind, vPart; varying vec3 vWP, vN;
        void main(){
          vec3 col = mix(uBase * 0.8, uTip * 0.8, vUv.y); float thin = 0.0;
          if (vPart > 0.5) {
            vec2 c = vUv * 2.0 - 1.0; float r = length(c), a = atan(c.y, c.x), n = fract(sin(dot(floor(vUv * 14.0), vec2(12.9, 78.2)) + vVar * 40.0) * 4375.5); thin = 0.6; float fw = fwidth(r);
            if (vPart < 1.5) {
              if (vKind < 0.5) { float k = a * 2.387 + vVar * 9.0, pt = abs(fract(k) - 0.5) * 2.0, e = 0.97 - 0.10 * fract(sin(floor(k) * 12.7) * 43.7); if (r > e || (r > 0.36 && pt > 1.02 - 0.5 * smoothstep(1.0, 0.4, r) * 0.35 + fw)) discard; col = mix(vec3(0.72, 0.42, 0.03) * (0.7 + 0.5 * n), vec3(0.80, 0.80, 0.76) * (0.86 + 0.14 * (1.0 - pt)), smoothstep(0.27, 0.33, r)); }
              else if (vKind < 1.5) { float pt = 0.80 + 0.2 * abs(cos(a * 2.5 + vVar * 6.0)); if (r > pt) discard; col = mix(vec3(0.46, 0.34, 0.02), vec3(0.80, 0.56, 0.02), smoothstep(0.15, 0.5, r)); }
              else if (vKind < 2.5) { if (r > 0.92 + 0.12 * n) discard; col = mix(vec3(0.42, 0.10, 0.20), vec3(0.58, 0.24, 0.34), n); }
              else if (vKind < 3.5) { float pt = 0.70 + 0.3 * abs(cos(a * 2.5)); if (r > pt) discard; col = mix(vec3(0.15, 0.09, 0.30), vec3(0.30, 0.22, 0.56), smoothstep(0.1, 0.8, r)); }
              else { vec2 q = c * 4.2, f = fract(q) - 0.5; float o = length(f + (fract(sin(dot(floor(q), vec2(27.1, 61.7))) * vec2(431.3, 917.7)) - 0.5) * 0.4); if (r > 0.98 || o > 0.38) discard; col = vec3(0.70, 0.71, 0.62) * (0.8 + 0.3 * n); }
            } else {
              float y = vUv.y, x = abs(c.x), w = vKind < 0.5 ? (y > 0.4 ? 0.95 : 0.35) : vKind < 1.5 ? 0.45 + 0.5 * y : vKind < 2.5 ? sqrt(max(0.0, 1.0 - pow(abs(y * 2.0 - 1.0), 2.4))) * 0.95 : vKind < 3.5 ? 0.62 + 0.42 * pow(1.0 - y, 3.0) - 0.35 * smoothstep(0.7, 1.0, y) : y; if (x > w || (vKind > 3.5 && n > 0.62)) discard;
              col = vKind < 0.5 ? vec3(0.70, 0.70, 0.62) : vKind < 1.5 ? vec3(0.72, 0.50, 0.03) : vKind < 2.5 ? mix(vec3(0.36, 0.09, 0.17), vec3(0.62, 0.28, 0.38), n * 0.6 + 0.4 * y) : vKind < 3.5 ? vec3(0.27, 0.19, 0.52) * (0.75 + 0.35 * abs(cos(c.x * 5.0))) : vec3(0.42, 0.46, 0.30);
            }
          }
          float sh = sunShadow(); vec3 L = normalize(uSunDir), V = normalize(cameraPosition - vWP); float nl = dot(normalize(vN), L); vec3 lit = col * uAmb * 0.95 + col * uSunCol * sh * (max(nl, 0.0) * 0.7 + 0.25 + thin * 0.8 * pow(max(dot(-V, L), 0.0), 3.0));
          gl_FragColor = vec4(lit, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.name = 'flowers'; mesh.receiveShadow = true; scene.add(mesh); return mesh;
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
    // by night the moon is their light, as it is for everything else (main.js), and the snow throws some of it back up
    if (env.sunDir.y < -0.05 && env.moonLight) { const k = Math.max(0, Math.min(1, (-env.sunDir.y - 0.05) / 0.11)) * (1 - env.rain * 0.6); u.uSunDir.value.copy(env.moonDir); u.uSunCol.value.copy(env.moonLight).multiplyScalar(k); const m = env.moonLight, b = k * (0.16 + 0.34 * env.snowCover), A = u.uAmb.value; A.r += m.r * b; A.g += m.g * b; A.b += m.b * b; }
    u.uSnow.value = env.snowCover;
    u.uWet.value = terrain.uniforms.uWet.value;
    u.fogColor.value.copy(fog.color);
    u.fogDensity.value = fog.density;
    const fu = this.flowers.material.uniforms;
    fu.uShow.value = (0.85 * env.springW + env.summerW + 0.3 * env.autumnW) * (1 - env.snowCover);
    fu.uSeason.value.set(env.springW, env.summerW, env.autumnW, env.winterW);
    this.flora?.update(env);
  }
}
