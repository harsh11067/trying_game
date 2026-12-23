// Cinematic depth of field for the activity shots (fishing, sitting, lying in the grass): the
// wanderer stays sharp, the valley behind and any grass right in front of the lens go soft.
// A single-pass golden-angle bokeh gather (after Dennis Gustafsson) on the scene depth the
// atmosphere pass already reads, so no extra scene render. Disabled entirely when amount is 0.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const shader = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null },
    uNear: { value: 0.1 }, uFar: { value: 1000 },
    uFocus: { value: 5 }, uMaxR: { value: 8 }, uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse, tDepth;
    uniform float uNear, uFar, uFocus, uMaxR;
    uniform vec2 uTexel;
    varying vec2 vUv;
    float viewDist(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
    // circle of confusion in pixels: grows behind the focus toward uMaxR, faster in front of it
    float coc(float d){ return clamp(abs(1.0 - uFocus / d) * 1.4, 0.0, 1.0) * uMaxR; }
    void main(){
      float dC = viewDist(vUv);
      float sC = coc(dC);
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float tot = 1.0;
      float r = 0.6;
      for (int i = 0; i < 96; i++) {
        if (r >= uMaxR) break;
        float a = float(i) * 2.39996323;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * uTexel * r;
        vec3 s = texture2D(tDiffuse, uv).rgb;
        float dS = viewDist(uv);
        float sS = coc(dS);
        // a sharp foreground must not smear into the blurry background behind it
        if (dS > dC) sS = clamp(sS, 0.0, sC * 2.0);
        float m = smoothstep(r - 0.5, r + 0.5, sS);
        col += mix(col / tot, s, m);
        tot += 1.0;
        r += 1.1 / r;
      }
      gl_FragColor = vec4(col / tot, 1.0);
    }`,
};

export class DofPass extends Pass {
  constructor(camera, atmos) {
    super();
    this.camera = camera; this.atmos = atmos;
    this.material = new THREE.ShaderMaterial({ ...shader, uniforms: THREE.UniformsUtils.clone(shader.uniforms), depthTest: false, depthWrite: false });
    this.u = this.material.uniforms;
    this.quad = new FullScreenQuad(this.material);
    this.amount = 0; this.h = 720;
    this.enabled = false;
  }
  // amount 0..1 eases the effect in and out; focus is the distance to keep sharp
  set(amount, focus) {
    this.amount = amount;
    this.enabled = amount > 0.02;
    this.u.uFocus.value = Math.max(0.5, focus);
    this.u.uMaxR.value = 1 + 7.5 * amount * (this.h / 1080);
  }
  setSize(w, h) { this.u.uTexel.value.set(1 / w, 1 / h); this.h = h; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.u;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = (this.atmos?.enabled && this.atmos.lastDepth) || readBuffer.depthTexture;
    u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}
