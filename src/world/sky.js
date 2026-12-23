// Painted sky dome: gradient keyed to the sun, drifting fbm clouds lit from the sun side,
// stars and a moon at night.
import * as THREE from 'three';
import { GLSL_NOISE } from '../core/noise.js';

export class Sky {
  constructor(scene) {
    this.uniforms = {
      uZen: { value: new THREE.Color() },
      uHor: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      uCloud: { value: 0.4 },
      uNight: { value: 0 },
      uRain: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uZen, uHor, uSunCol, uGlow, uSunDir, uMoonDir;
        uniform float uTime, uCloud, uNight, uRain;
        varying vec3 vDir;
        ${GLSL_NOISE}
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          // base gradient: horizon band is wide and soft
          float t = pow(clamp(h,0.0,1.0), 0.42);
          vec3 col = mix(uHor, uZen, t);
          // below horizon fade toward darker haze
          col = mix(col, uHor*0.82, smoothstep(0.0,-0.25,h));
          float sd = max(dot(d, normalize(uSunDir)), 0.0);
          // broad warm glow around the sun near the horizon
          float horizonBoost = 1.0 - smoothstep(-0.1, 0.45, uSunDir.y);
          col += uGlow * pow(sd, 6.0) * 0.55 * (0.4 + horizonBoost);
          col += uGlow * pow(sd, 1.6) * 0.18 * horizonBoost * (1.0 - smoothstep(0.0, 0.5, h));
          // sun disc
          col += uSunCol * smoothstep(0.9993, 0.99965, sd) * 6.0 * (1.0 - uRain);
          // stars
          if (uNight > 0.01) {
            vec3 sp = d * 180.0;
            vec2 cell = floor(sp.xz / (abs(sp.y) + 40.0) * 60.0);
            float r = hash12(cell);
            float tw = 0.6 + 0.4 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
            vec2 f = fract(sp.xz / (abs(sp.y) + 40.0) * 60.0) - 0.5;
            float star = step(0.985, r) * smoothstep(0.12, 0.0, length(f)) * tw;
            col += vec3(0.9, 0.93, 1.0) * star * uNight * smoothstep(0.05, 0.3, h) * (1.0 - uCloud);
            // milky band
            float bd = dot(d, normalize(vec3(0.3, 0.2, 1.0))) * 3.2;   // squared by hand: pow() of a negative is NaN under Direct3D
            float band = exp(-bd * bd);
            col += vec3(0.25,0.27,0.4) * band * fbm2(d.xz * 4.0) * 0.25 * uNight * (1.0 - uCloud);
          }
          // moon
          float md = dot(d, normalize(uMoonDir));
          float moon = smoothstep(0.99955, 0.9997, md);
          col = mix(col, vec3(0.95, 0.94, 0.88), moon * uNight * (1.0 - uRain * 0.8));
          col += vec3(0.35,0.4,0.6) * pow(max(md,0.0), 60.0) * 0.25 * uNight;

          // clouds on a virtual plane
          if (h > -0.02) {
            vec2 uv = d.xz / (h + 0.12) * 1.15;
            vec2 drift = vec2(uTime * 0.0035, uTime * 0.0012);
            float n = fbm2(uv * 0.9 + drift) * 0.6 + fbm2(uv * 2.6 - drift * 1.7) * 0.4;
            float streak = fbm2(vec2(uv.x * 0.35, uv.y * 2.2) + drift * 0.6);
            n = mix(n, streak, 0.35);
            float cover = mix(0.32, -0.25, uCloud);
            float c = smoothstep(cover, cover + 0.38, n);
            c *= smoothstep(-0.02, 0.12, h);
            // lighting: lit edges toward sun, darker bellies
            float lit = pow(sd, 3.0);
            vec3 cloudBase = mix(uHor * 0.9, uZen * 0.7 + uHor * 0.25, 0.4);
            vec3 cloudLit = mix(cloudBase, uSunCol * 1.15 + uGlow * 0.35, 0.55 + 0.45 * lit);
            float thick = smoothstep(cover + 0.1, cover + 0.6, n);
            vec3 cloudCol = mix(cloudLit, cloudBase * 0.78, thick * 0.6);
            cloudCol = mix(cloudCol, vec3(0.42,0.45,0.5) * (0.4 + 0.6*max(uSunDir.y+0.2,0.0)), uRain * 0.7);
            cloudCol *= mix(1.0, 0.35, uNight);
            col = mix(col, cloudCol, c * 0.92);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const geo = new THREE.SphereGeometry(5000, 48, 24);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);
  }

  update(env, camera) {
    const u = this.uniforms;
    u.uZen.value.copy(env.pal.zen);
    u.uHor.value.copy(env.pal.hor);
    u.uSunCol.value.copy(env.pal.sun);
    u.uGlow.value.copy(env.pal.glow);
    u.uSunDir.value.copy(env.sunDir);
    u.uMoonDir.value.copy(env.moonDir);
    u.uTime.value = env.elapsed;
    u.uCloud.value = env.cloudCover;
    u.uNight.value = env.nightFactor;
    u.uRain.value = env.rain;
    this.mesh.position.copy(camera.position);
  }
}
