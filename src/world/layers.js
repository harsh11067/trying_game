// The ground's close detail: four Poly Haven surfaces (sand, trail gravel, rock, forest floor), colour and normals, in two
// texture arrays, so the terrain, the boulders and the mountains share two texture units. The colour is used as detail
// (divided by its own average): the palette stays the game's, season by season. Packed by a script from the CC0 1k sets.
import * as THREE from 'three';

const N = 4, S = 512, AVG = [[0.2276, 0.1743, 0.1103], [0.3011, 0.2247, 0.152], [0.2339, 0.1466, 0.0841], [0.295, 0.2495, 0.1235]];
const flat = (rgb) => { const t = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: N }, (_, i) => [...rgb(i), 255]).flat()), 1, 1, N); t.needsUpdate = true; return t; };
const enc = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
export const layerUniforms = { uLayC: { value: flat((i) => AVG[i].map(enc)) }, uLayN: { value: flat(() => [128, 128, 255]) } };
layerUniforms.uLayC.value.colorSpace = THREE.SRGBColorSpace;

let started = null;
export function loadLayers() {
  const one = async (file, srgb) => {
    const img = await new THREE.ImageLoader().loadAsync(import.meta.env.BASE_URL + 'textures/ground/' + file);
    const c = document.createElement('canvas'); c.width = S; c.height = S * N;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, S, S * N).data.buffer), S, S, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  };
  return started ||= Promise.all([one('layers.webp', true), one('layers_n.webp', false)]).then(([c, n]) => { layerUniforms.uLayC.value = c; layerUniforms.uLayN.value = n; }).catch((e) => console.warn('ground textures did not load', e));
}

// L: 0 sand, 1 trail, 2 rock, 3 forest floor. The normals come out as an offset in world axes, to add to the surface's own.
export const GLSL_LAYERS = /* glsl */`
  uniform highp sampler2DArray uLayC, uLayN;
  const vec3 LAVG[4] = vec3[4](${AVG.map((a) => `vec3(${a.join(', ')})`).join(', ')});
  vec3 layC(int L, vec2 p){ return texture(uLayC, vec3(p, float(L))).rgb / LAVG[L]; }
  vec2 layN(int L, vec2 p){ return texture(uLayN, vec3(p, float(L))).xy * 2.0 - 1.0; }
  // two turned copies at different sizes, swapped by a slow noise k, hide the repeat
  vec3 layGround(int L, vec2 p, float k, out vec3 dn){
    vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p * 0.61 + 0.37; float m = smoothstep(-0.3, 0.3, k);
    vec2 a = layN(L, p), b = layN(L, q); b = vec2(b.x, -b.y) * mat2(0.8, -0.6, 0.6, 0.8); a.y = -a.y;
    vec2 n = mix(a, b, m); dn = vec3(n.x, 0.0, n.y);
    return mix(layC(L, p), layC(L, q), m);
  }
  // a texture laid on from three sides, upright on the faces
  vec3 layTri(int L, vec3 p, vec3 n, out vec3 dn){
    vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
    vec2 ux = vec2(p.z, -p.y), uy = p.xz, uz = vec2(p.x, -p.y);
    vec2 a = layN(L, ux), b = layN(L, uy), c = layN(L, uz);
    dn = vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, -b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
    return layC(L, ux) * w.x + layC(L, uy) * w.y + layC(L, uz) * w.z;
  }`;
