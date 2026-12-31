// Shadows the way they fall: sharp where a thing meets the ground, softer the further they have travelled, out to a
// quarter of a kilometre, with the shade of the clouds drifting over all of it. Every built-in material gets this
// through three's own light chunk; the grass and the leaves call the same functions with fewer taps.
//
// Two depth maps look along the sun: a fine one round the player, drawn every frame, and a wide one redrawn now and
// then. The wide one hangs on a second directional light that shines nothing: its colour carries the cloud shade.
import * as THREE from 'three';

export const NEAR_W = 120, FAR_W = 520, DEPTH = 700;      // metres across, and along the light

// One read of a depth map, at its full size. On Windows the browser hands our GLSL to Direct3D, where textureLod on a depth
// map turns into an instruction that may not stand in a loop: every loop is then unrolled, in every material, and loading
// takes half a minute. textureGrad says the same thing and turns into the plain one.
const SMAP = typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent) ? 'textureGrad(m, c, vec2(0.0), vec2(0.0))' : 'textureLod(m, c, 0.0)';

// Four neighbouring pixels each take their own few samples of a soft shadow and then share them. They can only speak through dFdx and
// dFdy, and drivers differ: some give each row and column its own difference, some (Direct3D, so most Windows machines) give all four
// the same one. Asked once, on a scrap of canvas.
const COARSE = (() => {
  try {
    const g = document.createElement('canvas').getContext('webgl2'), p = g.createProgram(), mk = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(p, o); };
    mk(g.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }');
    mk(g.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 o; void main(){ vec2 f = mod(floor(gl_FragCoord.xy), 2.0); float v = f.x < 0.5 ? (f.y < 0.5 ? 0.1 : 0.2) : (f.y < 0.5 ? 0.4 : 0.9); o = vec4(abs(dFdx(v)), abs(dFdy(v)), 0, 1); }');
    g.linkProgram(p); g.useProgram(p); const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, 8, 8); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, 8, 8); g.drawArrays(g.TRIANGLES, 0, 3);
    const b = new Uint8Array(256), near = (a, v) => Math.abs(a / 255 - v) < 0.02; g.readPixels(0, 0, 8, 8, g.RGBA, g.UNSIGNED_BYTE, b); const at = (x, y) => (y * 8 + x) * 4; g.getExtension('WEBGL_lose_context')?.loseContext();
    return near(b[at(3, 3)], 0.3) && near(b[at(3, 3) + 1], 0.1);
  } catch (e) { return false; }
})();
export const GLSL_SHARE = COARSE ? /* glsl */`
  float quadShare(float v){ vec2 q = mod(floor(gl_FragCoord.xy), 2.0); float o = q.x + q.y < 0.5 ? 1.0 : 0.0, w = v * (1.0 - o); return clamp(mix((dFdx(w) + dFdy(w) - dFdx(v * o)) / 3.0, v, 0.25), 0.0, 1.0); }` : /* glsl */`
  float quadShare(float v){ vec2 q = mod(floor(gl_FragCoord.xy), 2.0) - 0.5; v -= q.x * dFdx(v); v -= q.y * dFdy(v); return clamp(v, 0.0, 1.0); }`;
export const GLSL_SUNSHADE = /* glsl */`
  float ssHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float ssNoise(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(ssHash(i), ssHash(i + vec2(1, 0)), f.x), mix(ssHash(i + vec2(0, 1)), ssHash(i + vec2(1, 1)), f.x), f.y); }
  // where the clouds stand between here and the sun; c.xy: the world's origin in the wide map, c.z: how much
  float cloudShade(vec2 uv, vec3 c){
    if (c.z < 0.01) return 1.0; vec2 p = (uv - c.xy) * ${FAR_W.toFixed(1)} / 210.0; float n = ssNoise(p) * 0.6 + ssNoise(p * 2.3 + 7.0) * 0.28 + ssNoise(p * 5.1) * 0.12;
    return 1.0 - c.z * smoothstep(0.44, 0.66, n);
  }
  #if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
    #define SMAP(m, c) ${SMAP}
    vec2 ssDisk(int i, float n, float phi){ float r = sqrt((float(i) + 0.5) / n), a = float(i) * 2.39996323 + phi; return vec2(cos(a), sin(a)) * r; }
    float ssIn(vec3 c){ vec2 e = abs(c.xy - 0.5); return c.z > 1.0 ? 0.0 : 1.0 - smoothstep(0.44, 0.495, max(e.x, e.y)); }
    float farShade(sampler2DShadow m, vec3 c, float phi){
      float k = ssIn(c); if (k <= 0.0) return 1.0; float s = 0.0; for (int i = 0; i < 6; i++) s += SMAP(m, vec3(c.xy + ssDisk(i, 6.0, phi) * ${(0.42 / FAR_W).toFixed(6)}, c.z - 0.0009)); return mix(1.0, s / 6.0, k);
    }
    float nearShade(sampler2DShadow m, vec3 c, float phi){
      // the receiving plane's own slope in the map, so wide kernels do not shade the ground with itself
      vec3 dx = dFdx(c), dy = dFdy(c); float det = dx.x * dy.y - dx.y * dy.x; vec2 g = vec2(0.0);
      if (abs(det) > 1e-14) { g = vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det; float gl = length(g); g *= min(1.0, 0.34 / max(gl, 1e-6)); }
      float z = c.z - 0.00006;
      // how far away is what stands in the light? Asked at three depths with a wide kernel
      const float RS = ${(0.85 / NEAR_W).toFixed(6)}; float b0 = 0.0, b1 = 0.0, b2 = 0.0;
      for (int i = 0; i < 8; i++) { vec2 o = ssDisk(i, 8.0, phi) * RS; b0 += 1.0 - SMAP(m, vec3(c.xy + o, z + dot(g, o) - 0.0001)); }
      if (b0 < 0.004) return 1.0;
      for (int i = 0; i < 4; i++) { vec2 o = ssDisk(i, 4.0, phi + 1.7) * RS; b1 += 1.0 - SMAP(m, vec3(c.xy + o, z + dot(g, o) - ${(2.0 / DEPTH).toFixed(6)})); b2 += 1.0 - SMAP(m, vec3(c.xy + o, z + dot(g, o) - ${(8.0 / DEPTH).toFixed(6)})); }
      b0 /= 8.0; b1 /= 4.0; b2 /= 4.0;
      float d = (b0 * 0.5 + b1 * 3.4 + b2 * 13.0) / max(b0, 0.15), r = clamp(d * 0.026, 0.03, 0.62) / ${NEAR_W.toFixed(1)};
      float s = 0.0; for (int i = 0; i < 16; i++) { vec2 o = ssDisk(i, 16.0, phi + 0.9) * r; s += SMAP(m, vec3(c.xy + o, z + dot(g, o))); }
      return s * 0.0625;
    }
  #endif
`;

const C = THREE.ShaderChunk;
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment + '\n' + GLSL_SHARE + '\n' + GLSL_SUNSHADE;
{
  const a = C.lights_fragment_begin.indexOf('#pragma unroll_loop_start', C.lights_fragment_begin.indexOf('DirectionalLight directionalLight;')), e = '#pragma unroll_loop_end', b = C.lights_fragment_begin.indexOf(e, a) + e.length;
  if (a < 0 || b < a) console.warn('shadows: three has changed its light chunk');
  else C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + /* glsl */`
	directionalLight = directionalLights[ 0 ];
	getDirectionalLightInfo( directionalLight, directLight );
	float sunLit = 1.0;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( SHADOWMAP_TYPE_PCF )
	if ( receiveShadow ) {
		float ssPhi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		vec3 sc0 = vDirectionalShadowCoord[ 0 ].xyz, sc1 = vDirectionalShadowCoord[ 1 ].xyz; float ssK = ssIn( sc0 );
		float ssN = nearShade( directionalShadowMap[ 0 ], sc0, ssPhi );
		if ( dot( geometryNormal, directLight.direction ) > -0.35 ) {
			sunLit = ssK > 0.0 ? ssN : 1.0;
			if ( ssK < 1.0 ) sunLit = mix( farShade( directionalShadowMap[ 1 ], sc1, ssPhi ), sunLit, ssK );
		}
		sunLit = quadShare( sunLit );      // soft edges without the stipple
		sunLit *= cloudShade( sc1.xy, directionalLights[ 1 ].color );
	}
	#endif
	directLight.color *= sunLit;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
` + C.lights_fragment_begin.slice(b);
}

export class SunRig {
  constructor(scene) {
    const mk = (w, size, nb) => {
      const l = new THREE.DirectionalLight(0xffffff, 3); l.castShadow = true; l.shadow.mapSize.set(size, size); const h = w / 2;
      Object.assign(l.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: 1, far: 1 + DEPTH }); l.shadow.bias = 0; l.shadow.normalBias = nb; l.shadow.camera.layers.enable(1); scene.add(l, l.target); return l;
    };
    this.sun = mk(NEAR_W, 2048, 0.045); this.sun.name = 'sun';
    this.far = mk(FAR_W, 2048, 0.35); this.far.name = 'sun-far'; this.far.shadow.camera.layers.enable(2); this.far.shadow.autoUpdate = false; this.far.shadow.needsUpdate = true;
    this.at = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.age = 0; this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._d = new THREE.Vector3(); this.drift = 0;
  }
  // dir: toward the light; focus: what to keep sharp; cam: where the picture is taken from
  update(dt, env, dir, focus, cam) {
    const { sun, far, _v: v, _d: d } = this;
    // the fine map steps in whole texels of its own view, so its edges do not crawl
    const place = (l, c, w) => {
      const t = w / l.shadow.mapSize.x; this._m.lookAt(dir, v.set(0, 0, 0), l.up); const e = this._m.elements, X = c.x * e[0] + c.y * e[1] + c.z * e[2], Y = c.x * e[4] + c.y * e[5] + c.z * e[6], ax = Math.round(X / t) * t - X, ay = Math.round(Y / t) * t - Y;
      l.target.position.set(c.x + e[0] * ax + e[4] * ay, c.y + e[1] * ax + e[5] * ay, c.z + e[2] * ax + e[6] * ay); l.position.copy(l.target.position).addScaledVector(dir, DEPTH / 2);
    };
    place(sun, focus, NEAR_W);
    cam.getWorldDirection(d); d.y = 0; if (d.lengthSq() > 1e-4) d.normalize(); v.copy(cam.position).addScaledVector(d, 130); v.y = Math.min(v.y, focus.y + 12);
    this.age += dt;
    const turned = this.dir.dot(dir) < 0.99997, moved = v.distanceTo(this.at) > 45;
    if (moved || (turned && this.age > 1.2) || this.dir.dot(dir) < 0.9995 || this.age > 20) {
      this.at.copy(v); this.dir.copy(dir); this.age = 0; const c = v.clone(); place(far, c, FAR_W); far.target.updateMatrixWorld(); far.updateMatrixWorld(); far.shadow.needsUpdate = true;
    }
    // cloud shade
    this.drift += dt * (1.2 + env.wind * 3.5) * Math.min(env.timeScale || 1, 12); const o = v.set(-this.drift, 0, this.drift * 0.35).applyMatrix4(far.shadow.matrix);
    const cover = Math.min(1, Math.max(0, env.cloudCover)), k = Math.min(0.72, 0.25 + cover * 0.75) * (1 - env.rain) * (1 - env.nightFactor * 0.7);
    this.cloud = this.cloud || new THREE.Vector3(); this.cloud.set(o.x, o.y, k); far.intensity = 1; far.color.setRGB(o.x, o.y, k);
  }
}
