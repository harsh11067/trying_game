// From the lit scene to the finished frame, as a film camera and a colourist would take it there:
//   half size   contact shade (ambient occlusion), light standing in the air (sun through trees, lamps in mist), sun streaks
//   full size   the shade and the air laid over the scene, distance and valley mist in the colour of the sky behind them
//               focus, motion blur along each pixel's own path (never on him), bloom
//   the print   exposure, a film curve, warm highlights and blue shadows, halation, vignette, grain
// Passes work in plain (not multisampled) targets: only the scene itself pays for smooth edges.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GLSL_SUNSHADE, NEAR_W, FAR_W, DEPTH } from './shadows.js';

const VERT = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (fragmentShader, uniforms, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, defines, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false }));
const target = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const IGN = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
const LAMPS = 6;

const HALF = /* glsl */`
  precision highp float; precision highp sampler2DShadow;
  layout(location = 0) out vec4 oAir; layout(location = 1) out vec4 oShade; in vec2 vUv;
  uniform sampler2D tColor, tDepth; uniform mat4 uProjInv, uViewInv, uProj, uNearM, uFarM; uniform vec3 uCam, uLightDir, uLightCol, uSunCol, uSunUV, uCloud; uniform vec2 uRes; uniform float uAir, uAspect, uRays, uFloor, uFrame;
  uniform sampler2DShadow tNear, tFar; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform int uLamps;
  ${IGN}
  #define USE_SHADOWMAP
  #define SHADOWMAP_TYPE_PCF
  ${GLSL_SUNSHADE}
  // always from the middle of a pixel: this picture is half size, so its own points fall on the seams between them
  vec3 viewAt(vec2 uv){ vec2 S = vec2(textureSize(tDepth, 0)); uv = (floor(uv * S + 0.02) + 0.5) / S; float z = textureLod(tDepth, uv, 0.0).r; vec4 h = uProjInv * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return h.xyz / h.w; }
  void main(){
    float z = textureLod(tDepth, vUv, 0.0).r; bool sky = z >= 0.999999; vec3 P = viewAt(vUv); float dist = length(P); vec2 px = 1.0 / uRes; float n0 = ign(gl_FragCoord.xy);
    // ---- contact shade
    float ao = 1.0;
    if (!sky && dist < 420.0) {
      vec3 l = P - viewAt(vUv - vec2(px.x, 0.0)), r = viewAt(vUv + vec2(px.x, 0.0)) - P, b = P - viewAt(vUv - vec2(0.0, px.y)), t = viewAt(vUv + vec2(0.0, px.y)) - P;
      vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
      float R = 0.75 + dist * 0.028, pr = min(R * uProj[1][1] * 0.5 / -P.z, 0.17); float occ = 0.0;
      for (int d = 0; d < 5; d++) {
        float a = (float(d) + n0) * 1.2566371; vec2 dir = vec2(cos(a) / uAspect, sin(a)) * pr; float hor = 0.0, j = ign(gl_FragCoord.yx + float(d) * 7.3);
        for (int s = 0; s < 4; s++) { float f = (float(s) + 0.3 + 0.7 * j) / 4.0; vec3 v = viewAt(vUv + dir * f * f) - P; float q = length(v); hor = max(hor, (dot(N, v) / max(q, 1e-3) - 0.07 - dist * 0.0004) * clamp(1.0 - q * q / (R * R), 0.0, 1.0)); }
        occ += hor;
      }
      ao = clamp(1.0 - occ / 5.0 * 1.35, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(250.0, 420.0, dist));
    }
    oShade = vec4(ao, min(dist, 9000.0), 0.0, 1.0);
    // ---- light standing in the air
    vec3 rd = normalize(mat3(uViewInv) * P), acc = vec3(0.0); float T = 1.0;
    if (uAir > 0.0) {
      float L = sky ? 260.0 : min(dist, 260.0), t0 = 0.0, od = 0.0, lit = 0.0; const int S = 20;
      for (int i = 0; i < S; i++) {
        float f1 = (float(i) + 1.0) / float(S), t1 = L * f1 * mix(f1, 1.0, 0.25), ds = t1 - t0; vec3 p = uCam + rd * (t0 + ds * n0); t0 = t1;
        vec3 a = (uNearM * vec4(p, 1.0)).xyz, b = (uFarM * vec4(p, 1.0)).xyz; vec2 ea = abs(a.xy - 0.5), eb = abs(b.xy - 0.5); float s = 1.0;
        if (max(ea.x, ea.y) < 0.495 && a.z < 1.0) s = textureLod(tNear, vec3(a.xy, a.z - 0.0008), 0.0); else if (max(eb.x, eb.y) < 0.495 && b.z < 1.0) s = textureLod(tFar, vec3(b.xy, b.z - 0.0014), 0.0);
        s *= cloudShade(b.xy, uCloud);
        float k = uAir * (exp(-max(p.y - uFloor, 0.0) * 0.045) + 0.12) * ds; lit += s * k * exp(-od); od += k;
      }
      float mu = dot(rd, uLightDir), g = 0.62, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5); acc = uLightCol * lit * mix(1.0, hg, 0.72) * 0.25; T = exp(-od * 0.55);
    }
    // the glow of each lamp in the damp air round it (the light it throws along the line of sight, summed exactly)
    float D = sky ? 400.0 : dist;
    for (int i = 0; i < uLamps; i++) { vec3 q = uCam - uLamp[i].xyz; float b = dot(rd, q), h = sqrt(max(dot(q, q) - b * b, 2.5e-3)); acc += uLampC[i] * uLamp[i].w * (atan((D + b) / h) - atan(b / h)) / h; }
    // ---- streaks from the sun through gaps in trees and cloud
    if (uSunUV.z > 0.001 && uRays > 0.0) {
      const int N = 24; vec2 st = (uSunUV.xy - vUv) / float(N), uv = vUv + st * ign(gl_FragCoord.xy + 17.0); float a = 0.0, k = 1.0;
      for (int i = 0; i < N; i++) { uv += st; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break; vec2 dv = (uv - uSunUV.xy) * vec2(uAspect, 1.0); vec3 c = min(textureLod(tColor, uv, 0.0).rgb, vec3(8.0)); a += step(0.999999, textureLod(tDepth, uv, 0.0).r) * smoothstep(0.6, 3.0, dot(c, vec3(0.3, 0.59, 0.11))) * exp(-dot(dv, dv) * 4.0) * k; k *= 0.955; }
      vec2 d0 = (vUv - uSunUV.xy) * vec2(uAspect, 1.0); acc += uSunCol * a / float(N) * uRays * uSunUV.z / (1.0 + dot(d0, d0) * 3.0);
    }
    oAir = vec4(any(isnan(acc)) || any(isinf(acc)) ? vec3(0.0) : min(acc, vec3(60.0)), T);
  }`;

const BLUR = /* glsl */`
  precision highp float; layout(location = 0) out vec4 oAir; layout(location = 1) out vec4 oShade; in vec2 vUv; uniform sampler2D tAir, tShade; uniform vec2 uPx;
  void main(){
    float d = textureLod(tShade, vUv, 0.0).g, wA = 0.0, wS = 0.0; vec4 a = vec4(0.0); float s = 0.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec2 o = vUv + vec2(x, y) * uPx; vec4 q = textureLod(tShade, o, 0.0); float w = exp(-float(x * x + y * y) * 0.16), k = w * max(0.0, 1.0 - abs(q.g - d) / (0.06 * d + 0.12)); s += q.r * k; wS += k;
      float k2 = w * max(0.02, 1.0 - abs(q.g - d) / (0.35 * d + 1.0)); a += textureLod(tAir, o, 0.0) * k2; wA += k2;
    }
    oAir = a / wA; oShade = vec4(wS > 0.0 ? s / wS : 1.0, d, 0.0, 1.0);
  }`;

const MIX = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv; uniform sampler2D tColor, tDepth, tAir, tShade, tSky; uniform mat4 uProjInv, uViewInv; uniform vec3 uCam, uSunDir, uSunCol, uShadeTint, uMist, uFar; uniform vec2 uHalf; uniform float uRain, uAoK, uGlow;
  vec3 safe(vec3 c){ return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : clamp(c, vec3(0.0), vec3(6e4)); }      // one bad pixel must never reach the bloom
  vec3 skyIn(vec3 d){ d.y = max(d.y, 0.035); d = normalize(d); return textureLod(tSky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(d.y) * 0.31830989 + 0.5), 0.0).rgb; }
  void main(){
    vec3 c = safe(textureLod(tColor, vUv, 0.0).rgb); float z = textureLod(tDepth, vUv, 0.0).r; bool sky = z >= 0.999999;
    if (!sky) c = min(c, vec3(40.0));      // nothing solid outshines the sun: a leaf's edge gone wrong must not flash
    vec4 h = uProjInv * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); vec3 v = h.xyz / h.w, rd = normalize(mat3(uViewInv) * v); float dist = sky ? 9000.0 : length(v);
    // the half-size shade and air, taken from the neighbours at this depth
    vec2 g = vUv / uHalf - 0.5, f = fract(g), i0 = (floor(g) + 0.5) * uHalf; vec4 air = vec4(0.0); float sh = 0.0, W = 0.0;
    for (int i = 0; i < 4; i++) { vec2 e = vec2(i & 1, i >> 1), uv = i0 + e * uHalf; vec4 s = textureLod(tShade, uv, 0.0); float w = mix(1.0 - f.x, f.x, e.x) * mix(1.0 - f.y, f.y, e.y) * (0.0005 + max(0.0, 1.0 - abs(s.g - dist) / (0.05 * dist + 0.1))) + 1e-6; air += textureLod(tAir, uv, 0.0) * w; sh += s.r * w; W += w; }
    air /= W; sh /= W;
    if (!sky) {
      // where surfaces meet, light is lost, and what is left is the blue of the sky; full sun still reaches in
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)), k = uAoK * mix(1.0, 0.45, smoothstep(0.35, 1.6, lum)); float a = mix(1.0, sh, k); c *= mix(mix(vec3(a), vec3(1.0), uShadeTint), vec3(1.0), step(0.999, a));
      // the air between: blue is lost first, and the sky's own colour takes its place
      vec3 far = skyIn(rd), T = exp(-uFar * dist); c = c * T + far * (1.0 - T);
      float y0 = uCam.y - uMist.z, ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y, m = uMist.x * exp(-max(y0, -4.0) * uMist.y) * (1.0 - exp(-clamp(min(dist, 1500.0) * ry * uMist.y, -40.0, 40.0))) / (ry * uMist.y); m = 1.0 - exp(-max(m, 0.0));
      float mu = max(dot(rd, uSunDir), 0.0); c = mix(c, far * 0.92 + uSunCol * (0.02 + 0.3 * pow(mu, 11.0)) * smoothstep(-0.08, 0.06, uSunDir.y), m);
    } else c = mix(c, skyIn(vec3(rd.x, 0.03, rd.z)), (1.0 - exp(-uMist.x * 260.0 * exp(-max(uCam.y - uMist.z, 0.0) * uMist.y))) * exp(-max(rd.y, 0.0) * 9.0));
    c = c * mix(1.0, air.a, 0.8) + air.rgb * uGlow;
    o = vec4(safe(c), 1.0);
  }`;

// moving: each pixel is smeared along the path it took since the last frame, except him, who the camera follows
const BLURM = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv; uniform sampler2D tColor, tDepth; uniform mat4 uIVP, uPrev; uniform vec4 uHero; uniform float uShut, uHeroH; ${IGN}
  bool him(vec3 w){ vec2 d = w.xz - uHero.xz; return dot(d, d) < uHero.w && w.y > uHero.y - 0.02 && w.y < uHero.y + uHeroH; }
  vec3 at(vec2 uv, out float z){ z = textureLod(tDepth, uv, 0.0).r; vec4 h = uIVP * vec4(vec3(uv, min(z, 0.99999)) * 2.0 - 1.0, 1.0); return h.xyz / h.w; }
  void main(){
    float z; vec3 w = at(vUv, z), c = textureLod(tColor, vUv, 0.0).rgb; o = vec4(c, 1.0); if (him(w)) return;
    vec4 p = uPrev * vec4(w, 1.0); vec2 v = (vUv - (p.xy / p.w * 0.5 + 0.5)) * uShut; float l = length(v); if (p.w < 0.0 || l < 0.0008) return; v *= min(1.0, 0.032 / l);
    float n = ign(gl_FragCoord.xy), W = 1.0; for (int i = 0; i < 8; i++) { vec2 uv = vUv + v * ((float(i) + n) / 8.0 - 0.5); float q; vec3 a = at(uv, q); if (him(a) || uv != clamp(uv, 0.0, 1.0)) continue; c += textureLod(tColor, uv, 0.0).rgb; W += 1.0; }
    o = vec4(c / W, 1.0);
  }`;

const FOCUS = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 uPx; uniform float uN, uF, uFocus, uMaxR, uSharp, uGain;
  float at(vec2 uv){ float z = textureLod(tDepth, uv, 0.0).r; return uN * uF / max(uF - z * (uF - uN), 1e-4); }
  float coc(float d){ return clamp((abs(1.0 - uFocus / d) - uSharp) * uGain, 0.0, 1.0) * uMaxR; }
  void main(){
    float dC = at(vUv), sC = coc(dC), tot = 1.0, r = 0.6; vec3 c = min(textureLod(tColor, vUv, 0.0).rgb, vec3(24.0));
    for (int i = 0; i < 90; i++) { if (r >= uMaxR) break; float a = float(i) * 2.39996323; vec2 uv = vUv + vec2(cos(a), sin(a)) * uPx * r; vec3 s = min(textureLod(tColor, uv, 0.0).rgb, vec3(24.0)); float dS = at(uv), sS = coc(dS); if (dS > dC) sS = clamp(sS, 0.0, sC * 2.0); float m = smoothstep(r - 0.5, r + 0.5, sS); c += mix(c / tot, s, m); tot += 1.0; r += 1.15 / r; }
    o = vec4(c / tot, 1.0);
  }`;

const PRINT = /* glsl */`
  precision highp float; out vec4 o; in vec2 vUv; uniform sampler2D tColor; uniform float uExp, uTime, uVig, uRain, uFade, uGrain, uCold, uSat; uniform vec3 uHi, uLo; uniform vec2 uRes;
  float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 curve(vec3 x){ vec3 a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; }
  void main(){
    vec2 q = vUv - 0.5; q.x *= min(uRes.x / uRes.y / 1.6, 1.25); float r2 = dot(q, q);
    vec3 c = textureLod(tColor, vUv, 0.0).rgb * uExp; c *= 1.0 - uVig * smoothstep(0.05, 0.62, r2);
    // the film: AgX's gamut and curve (Troy Sobotka), fitted by Benjamin Wrensch
    c = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104) * max(c, vec3(1e-6));
    c = curve(clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = pow(max(c, vec3(0.0)), vec3(1.42)) * 1.13; c = max(c - 0.006, 0.0); l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(l + (c - l) * uSat, vec3(0.0));
    c = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * c;
    // the grade: warmth in the light, blue in the shadow
    l = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0); c *= mix(uLo, uHi, smoothstep(0.12, 0.72, l)); c += vec3(0.004, 0.006, 0.013) * (1.0 - smoothstep(0.0, 0.28, l));
    c = mix(c, vec3(l), uRain * 0.16 + uCold); c = mix(c, c * vec3(0.90, 0.97, 1.10), uCold);
    float n = h1(gl_FragCoord.xy + fract(uTime * 7.13) * 311.0) + h1(gl_FragCoord.xy * 0.5 + fract(uTime * 3.7) * 173.0) * 0.6 - 0.8; c += n * uGrain * (0.35 + 0.65 * smoothstep(1.0, 0.25, l));
    c = clamp(c, 0.0, 1.0) * uFade; c += (h1(gl_FragCoord.xy + 9.0) - 0.5) / 255.0; o = vec4(c, 1.0);
  }`;

export class Film {
  constructor(renderer, scene, camera, rig, params) {
    Object.assign(this, { renderer, scene, camera, rig });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.rt.depthTexture = new THREE.DepthTexture(4, 4);
    this.a = target(); this.b = target(); this.h1 = target({ count: 2 }); this.h2 = target({ count: 2 });
    const lamps = Array.from({ length: LAMPS }, () => new THREE.Vector4()), lampC = Array.from({ length: LAMPS }, () => new THREE.Vector3());
    const sh = this.shared = { tColor: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uRain: { value: 0 }, uTime: { value: 0 } };
    this.half = quad(HALF, { ...sh, uNearM: { value: new THREE.Matrix4() }, uFarM: { value: new THREE.Matrix4() }, uLightDir: { value: new THREE.Vector3() }, uLightCol: { value: new THREE.Color() }, uSunUV: { value: new THREE.Vector3() }, uCloud: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2() }, uAir: { value: 0 }, uAspect: { value: 1.7 }, uRays: { value: 0 }, uFloor: { value: 0 }, uFrame: { value: 0 }, tNear: { value: null }, tFar: { value: null }, uLamp: { value: lamps }, uLampC: { value: lampC }, uLamps: { value: 0 } });
    this.blur = quad(BLUR, { tAir: { value: null }, tShade: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.mix = quad(MIX, { ...sh, tAir: { value: null }, tShade: { value: null }, tSky: { value: null }, uShadeTint: { value: new THREE.Vector3(0.02, 0.05, 0.13) }, uMist: { value: new THREE.Vector3() }, uFar: { value: new THREE.Vector3() }, uHalf: { value: new THREE.Vector2() }, uAoK: { value: 1 }, uGlow: { value: 1 } });
    this.motion = quad(BLURM, { ...sh, uIVP: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uHero: { value: new THREE.Vector4(0, -999, 0, 0.8) }, uHeroH: { value: 2.05 }, uShut: { value: 0.5 } });
    this.focus = quad(FOCUS, { ...sh, uPx: { value: new THREE.Vector2() }, uN: { value: 0.1 }, uF: { value: 9000 }, uFocus: { value: 5 }, uMaxR: { value: 6 }, uSharp: { value: 0.06 }, uGain: { value: 1.4 } });
    this.print = quad(PRINT, { ...sh, uExp: { value: 1 }, uVig: { value: 0.5 }, uFade: { value: 1 }, uGrain: { value: 0.022 }, uCold: { value: 0 }, uSat: { value: 1.16 }, uHi: { value: new THREE.Vector3(1.035, 1.0, 0.945) }, uLo: { value: new THREE.Vector3(0.93, 0.985, 1.09) }, uRes: { value: new THREE.Vector2(1, 1) } });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.75, 1.7);
    this.bloom.bloomTintColors.forEach((c, i) => c.set(1, 1 - i * 0.05, 1 - i * 0.09));      // light that has bounced in the film comes back a little red
    this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.hasPrev = false; this.lastPos = new THREE.Vector3(); this.lastQ = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._f = new THREE.Vector3();
    this.off = { ao: params.has('noao'), air: params.has('noair'), motion: params.has('noblur') || matchMedia?.('(prefers-reduced-motion: reduce)').matches, dof: params.has('nodof') };
    this.dof = { amount: 0, focus: 5, r: 7.5 }; this.exposure = 1; this.pr = renderer.getPixelRatio(); this.setSize(window.innerWidth, window.innerHeight);
  }
  setPixelRatio(pr) { this.pr = pr; this.setSize(this.w, this.h); }
  setSize(w, h) {
    this.w = w; this.h = h; const W = Math.max(4, Math.floor(w * this.pr)), H = Math.max(4, Math.floor(h * this.pr)), hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    this.W = W; this.H = H; this.rt.setSize(W, H); this.a.setSize(W, H); this.b.setSize(W, H); this.h1.setSize(hw, hh); this.h2.setSize(hw, hh); this.bloom.setSize(W, H);
    this.half.material.uniforms.uRes.value.set(hw, hh); this.half.material.uniforms.uAspect.value = W / H; this.blur.material.uniforms.uPx.value.set(1 / hw, 1 / hh); this.mix.material.uniforms.uHalf.value.set(1 / hw, 1 / hh); this.focus.material.uniforms.uPx.value.set(1 / W, 1 / H); this.print.material.uniforms.uRes.value.set(W, H);
  }
  // what the air is like just now
  update(env, sky, lamps, hero) {
    const cam = this.camera, s = this.shared, H = this.half.material.uniforms, M = this.mix.material.uniforms, sunY = env.sunDir.y, low = 1 - Math.min(1, Math.max(0, (sunY - 0.02) / 0.35)), h = env.hour, night = env.nightFactor;
    s.uProj.value.copy(cam.projectionMatrix); s.uProjInv.value.copy(cam.projectionMatrixInverse); s.uViewInv.value.copy(cam.matrixWorld); s.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    s.uSunDir.value.copy(env.sunDir); s.uSunCol.value.copy(env.pal.sun).multiplyScalar(1 - env.rain * 0.9); s.uRain.value = env.rain; s.uTime.value = env.elapsed;
    const dawn = Math.exp(-((h - 6.4) ** 2) / 2.2), dusk = Math.exp(-((h - 19.4) ** 2) / 2.4), cold = env.snowCover;
    const { sun, far } = this.rig; H.uLightDir.value.subVectors(sun.position, sun.target.position).normalize(); H.uLightCol.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    H.tNear.value = sun.shadow.map?.depthTexture ?? null; H.tFar.value = far.shadow.map?.depthTexture ?? null; H.uNearM.value.copy(sun.shadow.matrix); H.uFarM.value.copy(far.shadow.matrix); if (this.rig.cloud) H.uCloud.value.copy(this.rig.cloud);
    H.uAir.value = this.off.air || !H.tNear.value || !H.tFar.value ? 0 : (this.airK ?? 1) * (0.0006 + low * 0.0015 + dawn * 0.0048 + dusk * 0.0010 + (env.rain * 0.004 + night * 0.0012 + cold * 0.0008) * (1 - 0.8 * (this.inside || 0))); H.uFloor.value = Math.max(0, Math.min(s.uCam.value.y - 2.5, (this.floor ?? 0) + 1));
    this._v.copy(env.sunDir).multiplyScalar(1000).add(s.uCam.value).project(cam); cam.getWorldDirection(this._f); const facing = this._f.dot(env.sunDir), on = Math.max(0, 1 - Math.max(Math.abs(this._v.x), Math.abs(this._v.y)) / 1.5);
    H.uSunUV.value.set(this._v.x * 0.5 + 0.5, this._v.y * 0.5 + 0.5, facing > 0 ? on * Math.min(1, facing * 3) * (sunY > -0.04 ? 1 : 0) : 0); H.uRays.value = (0.12 + low * 0.38) * (1 - env.rain * 0.8);
    // under a roof the air is dry, whatever falls outside
    const open = 1 - (this.inside || 0); let n = 0; const damp = 0.0011 + open * (0.0005 + dawn * 0.002 + env.rain * 0.004 + cold * 0.0012 + night * 0.0008); for (const l of lamps || []) if (n < LAMPS && l.intensity > 0.05) { H.uLamp.value[n].set(l.position.x, l.position.y, l.position.z, damp); H.uLampC.value[n++].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); } H.uLamps.value = n;
    M.tSky.value = sky.map.eq.texture; M.uMist.value.set(0.00009 + dawn * 0.0021 + dusk * 0.00016 + env.rain * 0.0017 + night * 0.00025 + cold * 0.00025, 0.085, 0);
    const k = (0.000048 + dawn * 0.00005 + dusk * 0.000004 + env.rain * 0.00065) * (env.haze > 1 ? 1 : 0.9); M.uFar.value.set(k * 0.72, k, k * 1.5); M.uAoK.value = this.off.ao ? 0 : 1;
    if (hero) { this.motion.material.uniforms.uHero.value.set(hero.x, hero.y - 0.05, hero.z, 0.72); }
  }
  pass(q, to) { this.renderer.setRenderTarget(to); q.render(this.renderer); }
  render(dt = 0.016) {
    const r = this.renderer, cam = this.camera, s = this.shared, ac = r.autoClear;
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam); r.autoClear = false;
    s.tColor.value = this.rt.texture; s.tDepth.value = this.rt.depthTexture;
    this.pass(this.half, this.h1); const B = this.blur.material.uniforms; B.tAir.value = this.h1.textures[0]; B.tShade.value = this.h1.textures[1]; this.pass(this.blur, this.h2);
    const M = this.mix.material.uniforms; M.tAir.value = this.h2.textures[0]; M.tShade.value = this.h2.textures[1]; this.pass(this.mix, this.a); let cur = this.a, oth = this.b; const swap = () => { [cur, oth] = [oth, cur]; };
    if (this.dof.amount > 0.02 && !this.off.dof) { const F = this.focus.material.uniforms; F.uN.value = cam.near; F.uF.value = cam.far; F.uFocus.value = Math.max(0.3, this.dof.focus); F.uGain.value = this.dof.gain ?? 1.4; F.uMaxR.value = 1 + this.dof.r * this.dof.amount * (this.H / 1080); s.tColor.value = cur.texture; this.pass(this.focus, oth); swap(); }
    // motion blur, unless the camera has just cut to somewhere else
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const jump = this.lastPos.distanceTo(cam.position) > 6 || Math.abs(this.lastQ.dot(cam.quaternion)) < 0.93, still = this.lastPos.distanceToSquared(cam.position) < 1e-8 && Math.abs(this.lastQ.dot(cam.quaternion)) > 0.9999999;
    if (!this.off.motion && this.hasPrev && !jump && !still) { const U = this.motion.material.uniforms; U.uIVP.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.uPrev.value.copy(this.prevVP); U.uShut.value = 0.5 * (this.blurK ?? 1) * Math.min(1.6, (1 / 60) / Math.max(dt, 0.004)); s.tColor.value = cur.texture; this.pass(this.motion, oth); swap(); }
    this.prevVP.copy(this.vp); this.hasPrev = true; this.lastPos.copy(cam.position); this.lastQ.copy(cam.quaternion);
    this.bloom.render(r, null, cur, dt, false);
    s.tColor.value = cur.texture; this.print.material.uniforms.uExp.value = this.exposure; this.pass(this.print, null); r.autoClear = ac;
  }
}
