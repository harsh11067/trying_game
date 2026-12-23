// Screen-space atmosphere, run right after the scene render (before bloom):
//  · height fog — mist that pools low in the valley and over the lake (thicker at dawn and in rain)
//  · in-scattering — distant air glows warm toward the sun (aerial perspective)
//  · volumetric shafts — each pixel marches its view ray through the sun's shadow map, so beams
//    fall between trees from any angle (moon shafts at night in the mist)
//  · crepuscular streaks — a radial occlusion blur toward the sun for long rays from gaps in
//    tree lines, peaks and clouds when the sun is in frame
// It reads the scene's depth buffer to rebuild each pixel's world position.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const shader = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null },
    uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
    uCamPos: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
    uFogCol: { value: new THREE.Color() },
    uSunUV: { value: new THREE.Vector3() },          // xy: sun on screen (uv), z: visibility
    uHeightFog: { value: new THREE.Vector3(0.02, 0.09, 0) }, // density, falloff, base height
    uScatter: { value: 0.35 },
    uRays: { value: 0.5 },
    uAspect: { value: 1 },
    tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() },
    uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uLightCol: { value: new THREE.Color() },
    uVol: { value: 0 }, uVolDen: { value: 0.02 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse, tDepth;
    uniform mat4 uProjInv, uViewInv; uniform vec3 uCamPos;
    uniform vec3 uSunDir, uSunCol, uFogCol, uSunUV, uHeightFog;
    uniform float uScatter, uRays, uAspect;
    varying vec2 vUv;
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    #ifdef VOL
      precision highp sampler2DShadow;
      uniform sampler2DShadow tShadow; uniform mat4 uShadowM;
      uniform vec3 uLightDir, uLightCol; uniform float uVol, uVolDen;
      // single scattering of the key light along the view ray, occluded by the shadow map
      vec3 volLight(vec3 ro, vec3 rd, float dist, out float trans){
        float L = min(dist, 85.0);
        const int S = 28;
        float ds = L / float(S);
        float t = ds * ign(gl_FragCoord.xy);
        float acc = 0.0, od = 0.0;
        for (int i = 0; i < S; i++) {
          vec3 p = ro + rd * t;
          vec4 sc = uShadowM * vec4(p, 1.0);
          vec3 q = sc.xyz / sc.w;
          float lit = 1.0;
          if (q.x > 0.002 && q.x < 0.998 && q.y > 0.002 && q.y < 0.998 && q.z < 1.0) lit = texture(tShadow, vec3(q.xy, q.z - 0.0012));
          float dens = uVolDen * exp(-max(p.y - (ro.y - 2.5), 0.0) * 0.05);   // thicker near the ground
          acc += lit * dens * exp(-od);
          od += dens * ds;
          t += ds;
        }
        trans = exp(-od * 0.6);
        float mu = dot(rd, uLightDir);
        float g = 0.5;
        float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
        float phase = mix(1.0, hg, 0.6) * 0.0796;   // 1/(4π)
        return uLightCol * acc * ds * phase * uVol;
      }
    #endif
    vec3 worldAt(vec2 uv, float d){
      vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      v /= v.w;
      return (uViewInv * v).xyz;
    }
    // One NaN or Inf pixel from any material (a pow() of a hair-negative number is NaN under Direct3D) used to
    // be smeared over the whole screen by the god rays and the bloom: the picture went black. Scrub it here,
    // in the first pass that reads the scene.
    vec3 safe3(vec3 c) { return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : min(max(c, vec3(0.0)), vec3(6e4)); }
    void main(){
      vec4 src = texture2D(tDiffuse, vUv);
      src.rgb = safe3(src.rgb);
      vec3 col = src.rgb;
      float d = texture2D(tDepth, vUv).x;
      bool sky = d >= 0.99999;
      vec3 wp = worldAt(vUv, sky ? 0.9999 : d);
      vec3 rd = wp - uCamPos; float dist = length(rd); rd /= max(dist, 1e-4);
      if (sky) dist = 3000.0;
      float mu = dot(rd, normalize(uSunDir));
      float sunUp = smoothstep(-0.08, 0.06, uSunDir.y);
      // --- height fog: analytic integral of a density that falls off with height
      float a = uHeightFog.x, b = uHeightFog.y;
      float h0 = uCamPos.y - uHeightFog.z;
      float ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y;
      float fogAmt = a * exp(-h0 * b) * (1.0 - exp(-min(dist, 1200.0) * ry * b)) / (ry * b);
      float hf = 1.0 - exp(-max(fogAmt, 0.0));
      if (sky) hf *= 0.35;
      // mist lit by the sun: forward scattering makes it glow on the sun's side
      float phase = 0.55 + 1.0 * pow(max(mu, 0.0), 8.0) + 0.5 * pow(max(mu, 0.0), 1.5);
      vec3 mistCol = uFogCol * 0.9 + uSunCol * phase * 0.28 * sunUp;
      col = mix(col, mistCol, hf);
      // --- aerial in-scattering toward the sun on distant ground
      if (!sky) {
        float aerial = 1.0 - exp(-dist * 0.0007);
        col += uSunCol * (pow(max(mu, 0.0), 5.0) * 0.8 + pow(max(mu, 0.0), 40.0) * 1.5) * aerial * uScatter * sunUp;
      }
      // --- volumetric shafts through the shadow map (trees, cabins, the treehouse)
      #ifdef VOL
        if (uVol > 0.0) {
          float trans;
          vec3 ins = volLight(uCamPos, rd, sky ? 85.0 : dist, trans);
          ins /= 1.0 + dot(ins, vec3(0.3, 0.59, 0.11)) * 0.8;   // soft-limit: shafts glow, never white out the frame
          col = col * mix(1.0, trans, 0.5) + ins;
        }
      #endif
      // --- crepuscular streaks: radial occlusion blur toward the sun over bright, open sky
      if (uSunUV.z > 0.001 && uRays > 0.0) {
        const int N = 40;
        vec2 delta = (uSunUV.xy - vUv) / float(N);
        vec2 uv = vUv + delta * ign(gl_FragCoord.xy + 17.0);
        float acc = 0.0, decay = 1.0;
        for (int i = 0; i < N; i++) {
          uv += delta;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          float sd = texture2D(tDepth, uv).x;
          vec3 s = safe3(texture2D(tDiffuse, uv).rgb);
          float lum = dot(s, vec3(0.3, 0.59, 0.11));
          vec2 dv = (uv - uSunUV.xy) * vec2(uAspect, 1.0);
          float glow = exp(-dot(dv, dv) * 3.0);
          acc += step(0.99999, sd) * (0.2 + smoothstep(0.4, 2.0, lum)) * glow * decay;
          decay *= 0.966;
        }
        vec2 dv0 = (vUv - uSunUV.xy) * vec2(uAspect, 1.0);
        float fall = 1.0 / (1.0 + dot(dv0, dv0) * 2.5);
        col += uSunCol * (acc / float(N)) * uRays * uSunUV.z * fall * 1.6;
      }
      gl_FragColor = vec4(safe3(col), src.a);
    }`,
};

export class AtmospherePass extends Pass {
  constructor(camera, light = null) {
    super();
    this.camera = camera;
    this.light = light;     // the shadow-casting key light (sun/moon) for the volumetric shafts
    this.material = new THREE.ShaderMaterial({ ...shader, uniforms: THREE.UniformsUtils.clone(shader.uniforms), depthTest: false, depthWrite: false });
    this.u = this.material.uniforms;
    this.quad = new FullScreenQuad(this.material);
    this._v = new THREE.Vector3(); this._f = new THREE.Vector3();
  }

  // env-driven settings, once per frame
  update(env, fogColor) {
    const u = this.u, cam = this.camera;
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uViewInv.value.copy(cam.matrixWorld);
    u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    u.uSunDir.value.copy(env.sunDir);
    const sunY = env.sunDir.y;
    // golden light near the horizon, softer by day, none at night
    const low = 1 - Math.min(1, Math.max(0, (sunY - 0.02) / 0.35));
    u.uSunCol.value.copy(env.pal.sun).multiplyScalar((0.55 + low * 0.9) * (1 - env.rain * 0.7) * (sunY > -0.06 ? 1 : 0));
    u.uFogCol.value.copy(fogColor);
    // mist: thick at dawn, lifts by midday, returns at dusk, heavy in rain; pools over the lake (base y ≈ 0)
    const h = env.hour;
    const dawn = Math.exp(-((h - 6.2) ** 2) / 2.2), dusk = Math.exp(-((h - 19) ** 2) / 3);
    // densities are per metre at the water line; a flat view across the lake integrates ~1 km of it
    const dens = 0.00025 + dawn * 0.002 + dusk * 0.0006 + env.rain * 0.0016 + env.nightFactor * 0.0003;
    u.uHeightFog.value.set(dens, 0.12, 0.0);
    u.uScatter.value = 0.1 + low * 0.16;
    // sun on screen
    this._v.copy(env.sunDir).multiplyScalar(1000).add(u.uCamPos.value).project(cam);
    cam.getWorldDirection(this._f);
    const facing = this._f.dot(env.sunDir);
    const onScreen = Math.max(0, 1 - Math.max(Math.abs(this._v.x), Math.abs(this._v.y)) / 1.6);
    u.uSunUV.value.set(this._v.x * 0.5 + 0.5, this._v.y * 0.5 + 0.5, facing > 0 ? onScreen * Math.min(1, facing * 3) * (sunY > -0.04 ? 1 : 0) : 0);
    u.uRays.value = (0.2 + low * 0.6) * (1 - env.rain * 0.8) * (1 - env.cloudCover * 0.4);
    // volumetric shafts follow the key light (sun by day, moon by night)
    const L = this.light;
    const sm = L?.shadow?.map?.depthTexture;
    if (sm && !this.material.defines.VOL) { this.material.defines.VOL = 1; this.material.needsUpdate = true; }
    if (sm) {
      u.tShadow.value = sm;
      u.uShadowM.value.copy(L.shadow.matrix);
      u.uLightDir.value.subVectors(L.position, L.target.position).normalize();
      u.uLightCol.value.copy(L.color).multiplyScalar(L.intensity);
      const night = env.nightFactor;
      // strongest in low golden light and the dawn mist, gentle at noon, faint moon shafts at night
      u.uVol.value = (0.2 + low * 0.5 + dawn * 0.4) * (1 - night * 0.6) * (1 - env.rain * 0.5);
      u.uVolDen.value = 0.012 + dawn * 0.02 + env.rain * 0.01 + night * 0.01;
    }
  }

  setSize(w, h) { this.u.uAspect.value = w / h; }

  render(renderer, writeBuffer, readBuffer) {
    this.u.tDiffuse.value = readBuffer.texture;
    this.u.tDepth.value = readBuffer.depthTexture;
    this.lastDepth = readBuffer.depthTexture;   // for the depth-of-field pass after us
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() { this.material.dispose(); this.quad.dispose(); }
}
