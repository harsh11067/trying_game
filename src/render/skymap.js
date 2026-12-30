// The whole sky as a picture: scattered light plus clouds with real depth (a march through a 3D noise, lit through
// their own thickness by the sun), painted into a wide map a few tiles a frame. The dome, the lake, the shade and every
// shiny surface read the same map, so the evening in the sky is the evening on the glass.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { GLSL_AIR } from './air.js';

const W = 1408, H = 448, TX = 8, TY = 4, EL0 = 0.075;      // the map reaches a little below the horizon

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const GLSL_SKYMAP = /* glsl */`
  uniform sampler2D uSkyA, uSkyB; uniform float uSkyT;
  vec2 skyUv(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, sqrt(clamp((asin(clamp(d.y, -1.0, 1.0)) + ${EL0}) / ${(Math.PI / 2 + EL0).toFixed(5)}, 0.0, 1.0))); }
  vec4 skyMap(vec3 d){ vec2 u = skyUv(d); return mix(textureLod(uSkyA, u, 0.0), textureLod(uSkyB, u, 0.0), uSkyT); }`;

function noiseVolume(renderer) {
  const N = 64, rt = new THREE.WebGL3DRenderTarget(N, N, N, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, depthBuffer: false });
  const t = rt.texture; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  const q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */`
    varying vec2 vUv; uniform float z;
    vec3 h3(vec3 p, float n){ p = mod(p, n); p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
    float wor(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i; float m = 1.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int k = -1; k <= 1; k++) { vec3 o = vec3(x, y, k); vec3 r = o + h3(i + o, n) - f; m = min(m, dot(r, r)); } return 1.0 - sqrt(m); }
    float per(vec3 p, float n){ p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); float r = 0.0;
      for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2); vec3 w = mix(1.0 - u, u, o); r += dot(h3(i + o, n) * 2.0 - 1.0, f - o) * w.x * w.y * w.z; } return r; }
    void main(){ vec3 p = vec3(vUv, z);
      float pf = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { pf += a * per(p, 4.0 * exp2(float(i))); a *= 0.5; } pf = clamp(pf * 0.9 + 0.5, 0.0, 1.0);
      float w1 = wor(p, 4.0) * 0.625 + wor(p, 8.0) * 0.25 + wor(p, 16.0) * 0.125, w2 = wor(p, 8.0) * 0.625 + wor(p, 16.0) * 0.25 + wor(p, 32.0) * 0.125;
      gl_FragColor = vec4(clamp((pf - (w1 - 1.0) * -1.0 * 0.0 - 0.0) * 0.5 + w1 * 0.5, 0.0, 1.0), w1, w2, pf); }` }));
  const prev = renderer.getRenderTarget();
  for (let i = 0; i < N; i++) { q.material.uniforms.z.value = (i + 0.5) / N; renderer.setRenderTarget(rt, i); q.render(renderer); }
  renderer.setRenderTarget(prev); q.material.dispose(); q.dispose();
  return t;
}

export class SkyMap {
  constructor(renderer) {
    this.renderer = renderer;
    const mk = () => { const t = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.wrapS = THREE.RepeatWrapping; t.scissorTest = true; return t; };
    this.maps = [mk(), mk(), mk()];
    this.shared = { uSkyA: { value: this.maps[0].texture }, uSkyB: { value: this.maps[1].texture }, uSkyT: { value: 1 } };
    this.u = {
      uHaze: { value: 1 }, uSun: { value: new THREE.Vector3() }, uSunT: { value: new THREE.Color() }, uExpo: { value: 1 }, uAmbT: { value: new THREE.Color() }, uAmbB: { value: new THREE.Color() },
      uNightZ: { value: new THREE.Color() }, uNightH: { value: new THREE.Color() }, uCover: { value: 0.4 }, uStorm: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noiseVolume(renderer) }, uMoon: { value: new THREE.Vector3() }, uMoonK: { value: 0 },
    };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */`
      precision highp sampler3D;
      varying vec2 vUv; uniform vec3 uSun, uSunT, uAmbT, uAmbB, uNightZ, uNightH, uMoon; uniform float uExpo, uCover, uStorm, uTime, uMoonK; uniform sampler3D uNoise;
      ${GLSL_AIR}
      const float B0 = 1.15, B1 = 3.0;      // km: the cloud deck
      float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      float cov(vec2 p){ float a = texture(uNoise, vec3(p * 0.021 + vec2(uTime * 0.00035, 0.0), 0.17)).a, b = texture(uNoise, vec3(p * 0.0063 + 0.4, 0.61)).a; return clamp((a * 0.62 + b * 0.62 - 0.62) * 2.3 + (uCover - 0.42) * 1.5 + 0.2, 0.0, 1.0); }
      float dens(vec3 p, float h, bool fine){
        float c = cov(p.xz); if (c < 0.02) return 0.0;
        float prof = smoothstep(0.0, 0.10, h) * smoothstep(1.0, mix(0.22, 0.5, c), h * mix(1.7, 1.0, c));
        vec3 q = p + vec3(uTime * 0.012, 0.0, uTime * 0.004); vec4 n = texture(uNoise, q * vec3(0.19, 0.26, 0.19));
        float d = clamp((n.r * 0.5 + n.g * 0.5) - (1.0 - c * prof) * 0.86, 0.0, 1.0) * 3.2 * prof;
        if (fine && d > 0.0) { float e = texture(uNoise, q * 0.83 + vec3(0.0, -uTime * 0.01, 0.0)).b; d = max(0.0, d - (1.0 - e) * 0.5 * (1.0 - d * 0.6)); }
        return d * mix(9.0, 14.0, uStorm);
      }
      float hg(float m, float g){ return 0.0795775 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * m, 1.5); }
      void main(){
        float az = (vUv.x - 0.5) * 6.2831853, el = vUv.y * vUv.y * ${(Math.PI / 2 + EL0).toFixed(5)} - ${EL0};
        vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az)), s = normalize(uSun);
        float hz = exp(-max(d.y, 0.0) * 7.0);
        vec3 sky = airSky(vec3(d.x, max(d.y, 0.004), d.z), s) * uExpo + mix(uNightZ, uNightH, hz) + vec3(0.05, 0.07, 0.12) * uMoonK * (pow(max(dot(d, uMoon), 0.0), 24.0) * 0.7 + 0.1);
        sky = mix(sky, mix(uAmbT, uAmbB, 0.35) * mix(0.85, 1.25, hz), uStorm * 0.85);
        float T = 1.0; vec3 C = vec3(0.0);
        if (d.y > 0.006) {
          float mu = dot(d, s), Re = 6360.0, b = Re * d.y;
          float t0 = -b + sqrt(b * b + 2.0 * Re * B0 + B0 * B0), t1 = -b + sqrt(b * b + 2.0 * Re * B1 + B1 * B1); t1 = min(t1, t0 + 14.0);
          if (t0 < 95.0) {
            const int S = 44; float ds = (t1 - t0) / float(S), t = t0 + ds * hash(gl_FragCoord.xy); float dist = 0.0;
            float ph = mix(hg(mu, 0.75), hg(mu, -0.15), 0.45) + 0.05;
            vec3 L = normalize(s + vec3(0.0, 0.03, 0.0));
            for (int i = 0; i < S; i++) {
              vec3 p = d * t; float h = (length(p + vec3(0.0, Re, 0.0)) - Re - B0) / (B1 - B0), k = dens(p, h, true);
              if (k > 0.002) {
                float od = 0.0, st = 0.10; vec3 q = p; for (int j = 0; j < 5; j++) { q += L * st; float hh = (length(q + vec3(0.0, Re, 0.0)) - Re - B0) / (B1 - B0); od += dens(q, hh, j < 2) * st; st *= 1.75; }
                // light through the cloud, softened by its many bounces; the edge toward the sun burns, the heart stays dark
                float beer = max(exp(-od), exp(-od * 0.22) * 0.42), pow2 = 1.0 - exp(-k * 0.55);
                vec3 lit = uSunT * beer * mix(0.75, 1.0, pow2) * ph * 11.5 + mix(uAmbB, uAmbT, clamp(h * 0.9 + 0.15, 0.0, 1.0)) * (0.55 + 0.6 * h) + vec3(0.03, 0.04, 0.07) * uMoonK;
                float a = 1.0 - exp(-k * ds); C += T * a * lit; dist += T * a * t; T *= 1.0 - a; if (T < 0.015) { T = 0.0; break; }
              }
              t += ds;
            }
            float cv = 1.0 - T; if (cv > 0.001) { float far = 1.0 - exp(-pow(dist / cv / 42.0, 1.4)); C = mix(C, sky * cv, far); T = mix(T, 1.0 - cv * (1.0 - far * 0.6), 0.0); }
          }
          // ice cloud far above, combed by the high wind, the last to lose the sun
          float tc = (-b + sqrt(b * b + 2.0 * Re * 8.5 + 72.0)); vec2 u = d.xz * tc;
          mat2 r = mat2(0.82, 0.57, -0.57, 0.82); u = r * u; float w = texture(uNoise, vec3(u * 0.011, 0.3)).a;
          float ci = texture(uNoise, vec3(u * vec2(0.012, 0.052) + w * 0.35 + uTime * 0.0002, 0.75)).a * 0.6 + texture(uNoise, vec3(u * vec2(0.035, 0.16) + w * 0.6, 0.2)).a * 0.4;
          ci = smoothstep(0.50, 0.82, ci + (w - 0.5) * 0.5) * 0.5 * smoothstep(0.02, 0.2, d.y) * (1.0 - uStorm);
          sky = mix(sky, sky * 0.55 + uSunT * (hg(mu, 0.6) * 5.0 + 0.28) + uAmbT * 0.35, ci);
        }
        gl_FragColor = vec4(sky * T + C, T);
      }` }));
    // the same sky as a plain round picture for reflections and shade
    this.eq = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false }); this.eq.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.eqU = { ...this.shared, uGround: { value: new THREE.Color() } };
    this.eqQuad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: this.eqU, vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; uniform vec3 uGround; ${GLSL_SKYMAP}
      void main(){ float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); vec3 c = min(skyMap(vec3(d.x, max(d.y, 0.02), d.z)).rgb, vec3(9.0)); gl_FragColor = vec4(mix(c, uGround, smoothstep(0.03, -0.12, d.y)), 1.0); }` }));
    this.pm = new THREE.PMREMGenerator(renderer); this.env = null;
    this.tile = 0; this.k = 0; this.envT = 0; this.key = null; this.fresh = 2;
  }

  // everything at once: a cut in the film, the first frame, a leap of hours
  flush() { this.fresh = 2; }

  update(env, dt) {
    const u = this.u, L = env.light, r = this.renderer;
    u.uSun.value.copy(env.sunDir); u.uSunT.value.copy(L.cloud); u.uExpo.value = L.x; u.uAmbT.value.copy(env.pal.amb).lerp(env.pal.zen, 0.35); u.uAmbB.value.copy(env.pal.hor).multiplyScalar(0.6).lerp(env.pal.amb, 0.4);
    u.uNightZ.value.copy(env.nightZen); u.uNightH.value.copy(env.nightHor); u.uCover.value = env.cloudCover; u.uStorm.value = env.rain * 0.9; u.uTime.value = env.elapsed; u.uHaze.value = env.haze ?? 1;
    u.uMoon.value.copy(env.moonDir); u.uMoonK.value = env.nightFactor * (1 - env.rain * 0.8);
    if (this.last !== undefined && Math.abs(env.sunDir.y - this.last) > 0.05) this.fresh = Math.max(this.fresh, 1);
    this.last = env.sunDir.y;
    const prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    const paint = (map, i) => { const x = (i % TX) * (W / TX), y = Math.floor(i / TX) * (H / TY); map.scissor.set(x, y, W / TX, H / TY); r.setRenderTarget(map); this.quad.render(r); };
    if (this.fresh > 0) {
      for (let i = 0; i < TX * TY; i++) paint(this.maps[1], i);
      this.fresh = 0; this.tile = 0; this.shared.uSkyA.value = this.shared.uSkyB.value = this.maps[1].texture; this.shared.uSkyT.value = 1; this.envT = 0;
    } else {
      paint(this.maps[2], this.tile++);
      this.shared.uSkyT.value = Math.min(1, this.tile / (TX * TY));
      if (this.tile >= TX * TY) { const [a, b, c] = this.maps; this.maps = [b, c, a]; this.shared.uSkyA.value = b.texture; this.shared.uSkyB.value = c.texture; this.shared.uSkyT.value = 0; this.tile = 0; }
    }
    if ((this.envT -= dt) <= 0) {
      this.envT = env.timeScale > 8 ? 0.35 : 1.4; this.eqU.uGround.value.copy(env.seasonCols.ground).multiplyScalar(0.5).lerp(new THREE.Color(0.75, 0.78, 0.84), env.snowCover * 0.8).multiply(new THREE.Color().copy(env.pal.amb).addScaledVector?.(env.pal.sun, 0) || env.pal.amb).add(new THREE.Color().copy(env.pal.sun).multiply(env.seasonCols.ground).multiplyScalar(0.35 * Math.max(0, env.sunDir.y) * (1 - env.rain * 0.8)));
      r.setRenderTarget(this.eq); this.eqQuad.render(r);
      this.env = this.pm.fromEquirectangular(this.eq.texture, this.env);
    }
    r.setRenderTarget(prev); r.autoClear = ac;
    return this.env.texture;
  }
}
