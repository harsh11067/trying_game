// The dome: the sky map (render/skymap.js) with what is too fine or too bright for it: the sun's disc, the moon, the stars.
import * as THREE from 'three';
import { SkyMap, GLSL_SKYMAP } from '../render/skymap.js';

export class Sky {
  constructor(scene, renderer) {
    this.map = new SkyMap(renderer); this.scene = scene;
    this.uniforms = { ...this.map.shared, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uTime: { value: 0 }, uRot: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
        uniform vec3 uSunDir, uSunCol, uMoonDir; uniform float uNight, uTime, uRot; varying vec3 vDir;
        ${GLSL_SKYMAP}
        vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        float vn(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float r = 0.0; for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1.0 - f, f, o); r += h33(i + o).x * w.x * w.y * w.z; } return r; }
        vec3 stars(vec3 d, float n, float cut){ vec3 p = d * n, i = floor(p), h = h33(i); vec3 q = i + 0.25 + 0.5 * h; float r = length(cross(normalize(q), d)) * n, b = step(cut, h.z); float m = pow(fract(h.x * 91.7), 7.0) * 3.0 + 0.22;
          float tw = 0.75 + 0.25 * sin(uTime * (1.5 + h.y * 4.0) + h.x * 60.0); return mix(vec3(1.0, 0.82, 0.66), vec3(0.72, 0.84, 1.0), h.y) * b * m * tw * smoothstep(0.13, 0.02, r); }
        void main(){
          vec3 d = normalize(vDir); vec4 m = skyMap(d); vec3 c = m.rgb; vec3 s = normalize(uSunDir);
          float sd = dot(d, s), up = smoothstep(-0.01, 0.01, d.y);
          float disc = smoothstep(0.999955, 0.999972, sd); c += uSunCol * disc * 26.0 * m.a * m.a * up;       // half a degree wide, like the real one
          c += uSunCol * (pow(max(sd, 0.0), 1800.0) * 1.1 + pow(max(sd, 0.0), 220.0) * 0.16) * mix(0.25, 1.0, m.a) * up;
          if (uNight > 0.01) {
            float a = uRot, ca = cos(a), sa = sin(a); vec3 q = vec3(ca * d.x - sa * d.y, sa * d.x + ca * d.y, d.z);      // the stars wheel round the pole
            vec3 st = stars(q, 95.0, 0.90) + stars(q.yzx + 3.0 * 0.0, 170.0, 0.86) * 0.45;
            float b = dot(q, normalize(vec3(0.42, 0.55, -0.72))), band = exp(-b * b * 26.0), dust = vn(q * 7.0) * 0.6 + vn(q * 17.0) * 0.4;
            vec3 mw = (vec3(0.20, 0.21, 0.30) * band * smoothstep(0.25, 0.75, dust) + vec3(0.22, 0.17, 0.13) * exp(-b * b * 140.0) * smoothstep(0.35, 0.8, vn(q * 5.0 + 4.0))) * 0.34; st += stars(q.zxy, 260.0, 0.80) * band * 0.4;
            float md = dot(d, normalize(uMoonDir)), moon = smoothstep(0.99990, 0.99992, md);
            vec3 mt = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), mb = cross(mt, normalize(uMoonDir)); vec2 mp = vec2(dot(d, mt), dot(d, mb)) * 72.0;
            float sea = vn(vec3(mp * 2.3, 1.0)) * 0.6 + vn(vec3(mp * 6.0, 4.0)) * 0.4;
            c += (st * 1.5 + mw) * m.a * m.a * uNight * smoothstep(0.0, 0.25, d.y) * (1.0 - moon) + vec3(1.35, 1.3, 1.18) * moon * mix(0.62, 1.0, smoothstep(0.35, 0.65, sea)) * m.a * uNight * 1.7;
            c += vec3(0.42, 0.5, 0.7) * (pow(max(md, 0.0), 900.0) * 0.35 + pow(max(md, 0.0), 60.0) * 0.05) * uNight * mix(0.3, 1.0, m.a);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; this.mesh.name = 'sky';
    scene.add(this.mesh);
  }

  update(env, camera, dt = 0.016) {
    const u = this.uniforms;
    u.uSunDir.value.copy(env.sunDir); u.uSunCol.value.copy(env.pal.sun).multiplyScalar(1 - env.rain * 0.9); u.uMoonDir.value.copy(env.moonDir); u.uNight.value = env.nightFactor; u.uTime.value = env.elapsed; u.uRot.value = (env.hour / 24) * Math.PI * 2;
    this.scene.environment = this.map.update(env, dt);
    this.mesh.position.copy(camera.position);
  }
}
