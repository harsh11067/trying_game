// The kinds of tree in the woods: old and young firs built from branches of photo-scanned twigs (work/tree_atlas.py), and
// pines, birches, beeches, oaks and poplars from the user's tree pack (work/rally_pack.mjs), whose leaves come, turn and
// fall with the year. Close by each is a real tree; further off it is a lit picture of itself, all kinds in one atlas, so a
// whole block of forest is a single draw.
import * as THREE from 'three';
import { spruceCardGeometry } from './spruce.js';
import { patchCamFade } from './camfade.js';
import { FAR_W, DEPTH } from '../render/shadows.js';

const B = import.meta.env.BASE_URL, V3 = (r, g, b) => new THREE.Vector3(r, g, b);
// leaf colours as the light finds them, for spring, summer, autumn; winter keeps only twigs
export const KINDS = [
  { id: 'fir', fir: { seed: 3, wide: 0.95, whorls: 25 } }, { id: 'firOld', fir: { seed: 23, wide: 0.66, whorls: 27, gaps: 0.2 } },
  { id: 'pine', tex: 'pine', bark: 'pine', barkC: V3(0.23, 0.12, 0.075), s: V3(0.075, 0.105, 0.04), u: V3(0.068, 0.095, 0.037), a: V3(0.078, 0.092, 0.036), ever: 1 },
  { id: 'birch', tex: 'leaf_birch', bark: 'birch', barkC: V3(0.44, 0.415, 0.365), s: V3(0.128, 0.2, 0.06), u: V3(0.1, 0.148, 0.045), a: V3(0.62, 0.36, 0.045) },
  { id: 'beech', tex: 'leaf_beech', bark: 'beech', barkC: V3(0.27, 0.255, 0.23), s: V3(0.1, 0.17, 0.047), u: V3(0.072, 0.115, 0.03), a: V3(0.46, 0.17, 0.035) },
  { id: 'oak', tex: 'leaf_oak', bark: 'oak', barkC: V3(0.17, 0.14, 0.11), s: V3(0.115, 0.158, 0.048), u: V3(0.077, 0.108, 0.03), a: V3(0.33, 0.15, 0.045) },
  { id: 'poplar', tex: 'leaf_poplar', bark: 'beech', barkC: V3(0.28, 0.265, 0.225), s: V3(0.122, 0.18, 0.06), u: V3(0.105, 0.145, 0.043), a: V3(0.66, 0.42, 0.05) },
  { id: 'willow', tex: 'leaf_willow', bark: 'willow', barkC: V3(0.19, 0.16, 0.12), s: V3(0.15, 0.215, 0.072), u: V3(0.13, 0.175, 0.06), a: V3(0.44, 0.35, 0.08) },
  { id: 'hazel', tex: 'leaf_beech', bark: 'beech', barkC: V3(0.2, 0.165, 0.125), s: V3(0.105, 0.165, 0.048), u: V3(0.075, 0.115, 0.032), a: V3(0.5, 0.3, 0.05) },
  { id: 'thicket', tex: 'leaf_birch', bark: 'beech', barkC: V3(0.17, 0.13, 0.1), s: V3(0.09, 0.14, 0.042), u: V3(0.07, 0.1, 0.03), a: V3(0.38, 0.12, 0.05) },
];
export const KIND = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));

export const lodU = { uLodR: { value: 70 }, uLodC: { value: new THREE.Vector3() }, uBump: { value: new THREE.Vector4() } };      // where a tree becomes its picture (metres from the eye); 0 = pictures only
const LOD = /* glsl */`uniform vec3 uLodC; uniform vec4 uBump; float lodOf(vec2 p){ return smoothstep(uLodR - 7.0, uLodR + 7.0, distance(uLodC.z > 0.5 ? uLodC.xy : cameraPosition.xz, p)); }`, DITHER = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
export const leafU = { uSpr: { value: 1 }, uSum: { value: 0 }, uAut: { value: 0 }, uLeaf: { value: 1 } };      // how much of each season, and how many leaves are left
const TINT = /* glsl */`
  // one tree turns before its neighbour, and never to quite the same colour
  vec3 leafTint(vec3 s, vec3 u, vec3 a, float v, float w){ float t = clamp(uAut * 1.5 - 0.5 * fract(v * 7.7) + (w - 0.5) * 0.35 * uAut, 0.0, 1.0); vec3 g = mix(u, s, uSpr); vec3 c = mix(g * mix(vec3(0.82, 0.93, 0.95), vec3(1.2, 1.08, 0.85), v), a * mix(vec3(0.75, 0.62, 0.6), vec3(1.15, 1.2, 1.1), fract(v * 3.3)), t); return c; }`;

const texOf = (() => { const L = new THREE.TextureLoader(), c = {}; return (n, srgb = true) => (c[n] ||= new Promise((ok) => L.load(B + 'textures/trees/' + n + '.webp', (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; ok(t); }, undefined, () => ok(new THREE.Texture())))); })();

// The far trees are flat, so an ordinary shadow falls across them in bars. They ask instead how much light reaches the whole crown:
// a wide soft look at the big map, from a little in front of the tree.
const CROWNLIT = (only) => {
  const c = THREE.ShaderChunk.lights_fragment_begin, a = c.indexOf('float ssN = nearShade'), b = c.indexOf('sunLit = quadShare'); if (a < 0 || b < a) return c;
  const soft = `sunLit = 0.0; for (int i = 0; i < 8; i++) sunLit += SMAP(directionalShadowMap[ 1 ], vec3(sc1.xy + ssDisk(i, 8.0, ssPhi) * ${(3.4 / FAR_W).toFixed(6)}, sc1.z - ${(6 / DEPTH).toFixed(6)})); sunLit = mix(1.0, sunLit / 8.0, ssIn(sc1));\n`;
  return c.slice(0, a) + (only ? `if (${only}) { ${soft} } else { ${c.slice(a, b)} }\n` : soft) + c.slice(b);
};
const SWAY = /* glsl */`
  vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]); float ph = ip.x * 0.11 + ip.z * 0.07; vVar = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float sy = transformed.y * transformed.y, rr = length(transformed.xz);
  { vec2 bd = ip.xz - uBump.xy; float bm = uBump.z * exp(-dot(bd, bd) * 1.5) * (sy + rr * 0.5); transformed.x += sin(uBump.w) * bm; transformed.z += sin(uBump.w * 0.83 + 1.0) * bm * 0.7; transformed.y += sin(uBump.w * 1.9 + rr * 20.0) * bm * 0.25; }
  transformed.x += (sin(uTime * 0.8 + ph) * 0.012 + sin(uTime * 2.1 + ph * 3.0) * 0.004) * sy * (0.5 + uWind); transformed.z += cos(uTime * 0.7 + ph) * 0.008 * sy * (0.5 + uWind);
  transformed.y += sin(uTime * 2.4 + ip.x * 0.37 + ip.z * 0.23 + transformed.y * 23.0 + rr * 31.0) * 0.010 * rr * (0.4 + uWind) * aKind;
  transformed.xz += vec2(sin(uTime * 5.1 + position.x * 90.0 + ph), cos(uTime * 4.3 + position.z * 80.0)) * 0.0011 * aKind * (0.3 + uWind);`;

function woodMaterial(kind, tex, bark, twig, uni) {
  const fir = !!kind.fir, m = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide, map: tex, alphaTest: 0.4 }); m.alphaToCoverage = true; m.envMapIntensity = 1;
  const own = { uBark: { value: bark }, uTwig: { value: twig }, uBarkC: { value: kind.barkC || V3(0.13, 0.09, 0.065) }, uS: { value: kind.s || V3(0, 0, 0) }, uU: { value: kind.u || V3(0, 0, 0) }, uA: { value: kind.a || V3(0, 0, 0) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, leafU, own, lodU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind, aShade; uniform float uTime, uWind, uLodR; varying float vVar, vKind, vShade, vLod; varying vec3 vWN, vWP; uniform float uLeaf;' + LOD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vKind = aKind; vShade = aShade; vLod = lodOf(instanceMatrix[3].xz);' + SWAY + ' if (aKind > 1.1 && vVar * 0.95 > uLeaf) transformed = vec3(0.0);').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal); vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSpr, uSum, uAut, uLeaf, uSnow; uniform sampler2D uBark, uTwig; uniform vec3 uBarkC, uS, uU, uA, uPine; varying float vVar, vKind, vShade, vLod; varying vec3 vWN, vWP;
        float th(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); } ${TINT}`)
      .replace('#include <map_fragment>', `
        if (vLod > ${DITHER}) discard;
        vec2 ts = vMapUv * vec2(${fir ? '1024.0, 1024.0' : kind.ever ? '1024.0, 1024.0' : '1024.0, 512.0'}), tx = dFdx(ts), ty = dFdy(ts); float mip = max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty))));
        if (vKind < 0.5) {
          vec3 bk = ${fir ? 'mix(vec3(0.45), vec3(1.35), texture2D(uBark, vec2(atan(vWN.z, vWN.x) * 0.95, vWP.y * 0.33)).rgb)' : 'texture2D(uBark, vMapUv).rgb * 1.6'}; diffuseColor = vec4(uBarkC * bk * mix(0.7, 1.15, vShade), 1.0);
        } else {
          vec4 t = texture2D(map, vMapUv); t.a *= 1.0 + mip * ${fir ? '0.13' : '0.2'};
          ${fir ? 'vec3 tint = mix(vec3(0.80, 0.92, 0.95), vec3(1.16, 1.08, 0.88), vVar); t.rgb *= 0.35 + 1.75 * t.g; diffuseColor = vec4(t.rgb * uPine * tint * 2.5 * vShade * vShade * 1.15, t.a);'
            : kind.ever ? `// long needles are thinner than a pixel from a few metres off: rather than melt into solid pads they thin out, needle by needle
            { vec2 q = fract(vMapUv * 2.0); float cov = t.a / (1.0 + mip * 0.2), f = exp2(floor(log2(clamp(512.0 / (exp2(mip) * 1.7), 6.0, 40.0)))), n = floor((q.x - abs(q.y - 0.5) * 1.15) * f) + 61.0 * step(0.5, q.y) + dot(floor(vMapUv * 2.0), vec2(131.0, 257.0)), h = fract(sin(n * 12.9898 + vVar * 41.0) * 43758.5453);
              t.a = mix(t.a, step(h, cov * cov * 1.1) * 0.95, smoothstep(0.6, 1.7, mip)); }
            diffuseColor = vec4(leafTint(uS, uU, uA, vVar, 0.5) * (0.35 + 1.5 * t.rgb) * vShade, t.a);`
              : `float w = th(vWP * 1.7); vec4 g = texture2D(uTwig, vMapUv); g.a *= 1.0 + mip * 0.5; float on = step(vVar * 0.45 + w * 0.5 + 0.02, uLeaf);
          diffuseColor = on > 0.5 ? vec4(leafTint(uS, uU, uA, vVar, w) * (0.25 + 1.0 * t.rgb * t.rgb) * mix(vec3(0.74, 0.92, 1.0), vec3(1.07, 1.02, 0.88), vShade) * pow(vShade, 1.5) * 1.5, t.a) : vec4(uBarkC * vec3(0.62, 0.55, 0.5) * (0.6 + 0.4 * vShade), g.a);`}
        }
        // snow lies along the tops of boughs and in the forks, not evenly
        { float n = th(vWP * 2.3) * 0.35 + th(vWP * 7.0) * 0.25, up = vWN.y + (n - 0.3); float k = uSnow * smoothstep(${fir ? '0.42, 0.78' : '0.35, 0.8'}, up) * ${fir ? '(vKind > 0.5 ? smoothstep(0.55, 0.95, vShade + n * 0.5) : 0.6)' : '0.85'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.79, 0.84), k); }`)
      .replace('#include <alphatest_fragment>', 'if (vKind > 0.5) { vec3 gq = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.05, 0.4, abs(dot(gq, normalize(vViewPosition)))); diffuseColor.a = (diffuseColor.a - 0.42) / max(fwidth(diffuseColor.a), 1e-4) + 0.5; if (diffuseColor.a < 0.12) discard; diffuseColor.a = min(diffuseColor.a, 1.0); }')
      .replace('#include <normal_fragment_maps>', `normal = normalize(vNormal); if (vKind > 0.5) { vec3 gq = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))); gq *= dot(gq, normal) < 0.0 ? -1.0 : 1.0; normal = normalize(mix(normal, gq, ${fir ? '0.12' : '0.34'})); }`)      // (whichever side of a leaf is seen, it is lit as the crown is)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 Ld = directionalLights[0].direction; float back = max(dot(-normalize(vViewPosition), Ld), 0.0), leaf = step(0.5, vKind); back = back * back * back;      // light come through the leaves, and round the edge of the crown
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * sunLit * leaf * (back * ${fir ? '0.22' : '0.42'} + 0.10 * (1.0 - abs(dot(normal, Ld)))) * (1.0 - uSnow * 0.5); reflectedLight.indirectDiffuse *= mix(1.0, 0.45 + 0.75 * vShade, leaf); reflectedLight.directSpecular *= 1.0 - 0.8 * leaf; reflectedLight.indirectSpecular *= 1.0 - 0.5 * leaf; }`)      // a leaf is not a mirror to the low sun;
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', CROWNLIT('vKind > 0.5'));
    patchCamFade(sh);
  };
  m.customProgramCacheKey = () => 'wood-' + (fir ? 'fir' : kind.ever ? 'ever' : 'leaf');
  // shadows are cut from the same leaves
  m.userData.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, map: tex, alphaTest: 0.3 });
  m.userData.depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, leafU, own); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; varying float vKind, vVar; uniform float uLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind; vVar = fract(sin(dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(12.9898, 78.233))) * 43758.5453); if (aKind > 1.1 && vVar * 0.95 > uLeaf) transformed = vec3(0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTwig; uniform float uLeaf; varying float vKind, vVar;').replace('#include <map_fragment>', `if (vKind > 0.5) { diffuseColor.a = ${fir || kind.ever ? 'texture2D(map, vMapUv).a' : 'mix(texture2D(uTwig, vMapUv).a, texture2D(map, vMapUv).a, step(vVar * 0.95, uLeaf))'}; }`);
  };
  m.userData.depth.customProgramCacheKey = () => 'wood-depth-' + (fir || kind.ever ? 'n' : 'l');
  return m;
}

// ---- pictures of every tree, four sides each, leaves and bare, for the distance
const FR = 4, FW = 192, FH = 384, Y0 = -0.04, Y1 = 1.14;
const ROWS = KINDS.length, BARE = 1;      // the second column: without leaves
function bake(renderer, kinds) {
  const rt = () => { const t = new THREE.WebGLRenderTarget(FW * FR * 2, FH * ROWS, { depthBuffer: true }); Object.assign(t.texture, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); t.scissorTest = true; return t; };
  const cam = new THREE.OrthographicCamera(-1, 1, Y1, Y0, 0.1, 4); cam.position.z = 2; const scene = new THREE.Scene(), mesh = new THREE.Mesh(); mesh.frustumCulled = false; scene.add(mesh);
  const prev = renderer.getRenderTarget(), clr = new THREE.Color(), al = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(clr); renderer.autoClear = false;
  const out = [0, 1].map((nrm) => {
    const t = rt(); renderer.setRenderTarget(t); t.scissor.set(0, 0, t.width, t.height); t.viewport.set(0, 0, t.width, t.height); renderer.setRenderTarget(t); renderer.setClearColor(new THREE.Color(0, 0, 0), 0); renderer.clear();      // nothing there: the shader divides by the cover, so edges keep their own colour in the small sizes
    kinds.forEach((k, row) => { for (let col = 0; col < 2; col++) for (let i = 0; i < FR; i++) {
      const ever = k.kind.fir || k.kind.ever;
      mesh.geometry = k.geo; cam.left = -k.half; cam.right = k.half; cam.updateProjectionMatrix(); mesh.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: k.tex }, uTwig: { value: k.twig }, uBark: { value: k.bark } },
        vertexShader: 'attribute float aKind, aShade; varying vec2 vU; varying vec3 vN; varying float vK, vS; void main(){ vU = uv; vK = aKind; vS = aShade; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map, uTwig, uBark; varying vec2 vU; varying vec3 vN; varying float vK, vS; void main(){ vec4 t = ${col === BARE && !ever ? 'vec4(vec3(0.6), texture2D(uTwig, vU).a * 1.3)' : 'texture2D(map, vU)'}; float k = vK; ${col === BARE && !ever ? 'if (vK > 1.1) discard;' : ''} if (vK < 0.5) t = vec4(vec3(0.62), 1.0); ${col === BARE && !ever ? 'k = 0.0;' : ''} if (t.a < 0.38) discard; ${nrm ? 'gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0);' : `float l = ${k.kind.fir ? 'dot(t.rgb, vec3(0.33)) * (0.35 + 1.75 * t.g) * 1.8 * vS' : '0.45 + 0.6 * dot(t.rgb, vec3(0.33))'}; if (vK < 0.5) l = 0.6; gl_FragColor = vec4(sqrt(clamp(l * vS, 0.0, 1.0)), k, ${k.kind.fir ? 'sqrt(clamp(t.r / max(t.g, 0.01) * 0.6, 0.0, 1.0))' : '0.5'}, 1.0);`} }` });
      mesh.rotation.y = i * 1.571 + 0.3; const x = (col * FR + i) * FW, y = row * FH; t.viewport.set(x, y, FW, FH); t.scissor.set(x, y, FW, FH); renderer.setRenderTarget(t); renderer.render(scene, cam); mesh.material.dispose();
    } }); return t.texture;
  });
  renderer.setRenderTarget(prev); renderer.setClearColor(clr, al); renderer.autoClear = auto; return out;
}
function cardGeometry() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, Y0, 0, 1, Y0, 0, 1, Y1, 0, -1, Y1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
}
// the shadow of a tree: its picture stood up facing the sun, and a ragged round of leaves lying across it for when the sun is high
function shadowGeometry() {
  const g = cardGeometry(), p = [...g.attributes.position.array], u = [...g.attributes.uv.array], n = [...g.attributes.normal.array], f = [...Array(4).fill(0), ...Array(8).fill(1)], ix = [0, 1, 2, 0, 2, 3];
  for (const [y, k, b] of [[0.42, 0.86, 4], [0.68, 0.55, 8]]) { p.push(-k, y, -k, k, y, -k, k, y, k, -k, y, k); u.push(0, 0.28, 1, 0.28, 1, 0.8, 0, 0.8); for (let i = 0; i < 4; i++) n.push(0, 1, 0); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setAttribute('aFlat', new THREE.Float32BufferAttribute(f, 1)); q.setIndex(ix); return q;
}
function shadowMaterial([col], kinds) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), own = { uImpC: { value: col }, uKf: { value: kinds.map((e) => (e.kind.fir ? 2 : e.kind.ever ? 1 : 0)) }, uKw: { value: kinds.map((e) => e.half) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, own, leafU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aFlat; uniform float uKf[${ROWS}], uKw[${ROWS}], uLeaf; varying vec2 vIU;`).replace('#include <begin_vertex>', `
        vec3 ip = instanceMatrix[3].xyz; float vVar = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453), sp = floor(instanceColor.x + 0.5); int si = int(sp); vec3 to = vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]); to = normalize(to + vec3(0.0, 0.0, 1e-4));
        float bare = uKf[si] < 0.5 && uLeaf < 0.05 + vVar * 0.9 ? 1.0 : 0.0; vIU = vec2((bare * ${FR}.0 + floor(vVar * ${FR}.0) + clamp(uv.x, 0.006, 0.994)) / ${FR * 2}.0, (sp + clamp(uv.y, 0.004, 0.996)) / ${ROWS}.0);
        float sx = length(instanceMatrix[0].xyz); vec3 O = (aFlat > 0.5 ? position.x * vec3(to.z, 0.0, -to.x) + position.z * to : vec3(to.z, 0.0, -to.x) * position.x) * uKw[si] * sx;
        vec3 transformed = vec3(dot(instanceMatrix[0].xyz, O) / (sx * sx), position.y, dot(instanceMatrix[2].xyz, O) / (sx * sx));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uImpC; varying vec2 vIU;').replace('#include <map_fragment>', 'if (texture2D(uImpC, vIU).a < 0.4) discard;');
  };
  m.customProgramCacheKey = () => 'wood-shadow'; return m;
}
function pictureMaterial([col, nrm], kinds, uni, far) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, alphaTest: 0.4 }); m.alphaToCoverage = true; const arr = (k, d) => ({ value: kinds.map((e) => e.kind[k] || d) });
  const own = { uImpC: { value: col }, uImpN: { value: nrm }, uKs: arr('s', V3(0, 0, 0)), uKu: arr('u', V3(0, 0, 0)), uKa: arr('a', V3(0, 0, 0)), uKb: arr('barkC', V3(0.12, 0.085, 0.06)), uKf: { value: kinds.map((e) => (e.kind.fir ? 2 : e.kind.ever ? 1 : 0)) }, uKw: { value: kinds.map((e) => e.half) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni, leafU, own, lodU, far && { uAlps: far.uAlps, uAlpsM: far.uAlpsM, uSunDir: far.uSunDir });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        uniform float uTime, uWind, uLeaf, uLodR; uniform float uKf[${ROWS}], uKw[${ROWS}]; varying float vLod; ${LOD} varying vec2 vIU; varying float vVar, vRidge; varying vec3 vIR, vIF; flat varying int vSp;
        ${far ? 'uniform sampler2D uAlps; uniform vec3 uAlpsM, uSunDir;\n float ridgeAt(vec3 p, vec3 s){ if (s.y < -0.12) return 0.0; float l = 1.0, t = 40.0; vec2 d = normalize(s.xz + 1e-5); float k = s.y / max(length(s.xz), 1e-3); for (int i = 0; i < 12; i++) { float h = p.y + 14.0 + k * t - textureLod(uAlps, (p.xz + d * t - uAlpsM.xy) * uAlpsM.z, 0.0).r; l = min(l, 0.5 + h / (t * 0.055 + 8.0)); t *= 1.4; } return smoothstep(0.0, 1.0, l); }' : ''}`)
      .replace('#include <begin_vertex>', `vec3 ip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; vVar = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453); float aSp = floor(instanceColor.x + 0.5); vSp = int(aSp); vLod = ${far ? '1.0' : 'lodOf(ip.xz)'}; vRidge = ${far ? 'ridgeAt(ip, normalize(uSunDir))' : '1.0'};
        vec2 to = normalize(cameraPosition.xz - ip.xz); vIF = vec3(to.x, 0.0, to.y); vIR = vec3(to.y, 0.0, -to.x); float fl = fract(vVar * 7.31) < 0.5 ? -1.0 : 1.0, bare = uKf[vSp] < 0.5 && uLeaf < 0.05 + vVar * 0.9 ? 1.0 : 0.0;
        vIU = vec2((bare * ${FR}.0 + floor(vVar * ${FR}.0) + clamp(fl * position.x * 0.5 + 0.5, 0.006, 0.994)) / ${FR * 2}.0, (aSp + clamp(uv.y, 0.004, 0.996)) / ${ROWS}.0); vIR *= fl;
        vec3 O = vec3(to.y, 0.0, -to.x) * position.x * uKw[vSp] * length(instanceMatrix[0].xyz); float sy = position.y * position.y, ph = ip.x * 0.11 + ip.z * 0.07;
        vec3 transformed = vec3(dot(instanceMatrix[0].xyz, O) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), position.y, dot(instanceMatrix[2].xyz, O) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
        transformed.x += (sin(uTime * 0.8 + ph) * 0.012 + sin(uTime * 2.1 + ph * 3.0) * 0.004) * sy * (0.5 + uWind); transformed.z += cos(uTime * 0.7 + ph) * 0.008 * sy * (0.5 + uWind);
        if (vLod <= 0.0) transformed = vec3(0.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying float vLod; uniform sampler2D uImpC, uImpN; uniform float uSnow, uSpr, uSum, uAut, uLeaf; uniform vec3 uPine, uKs[${ROWS}], uKu[${ROWS}], uKa[${ROWS}], uKb[${ROWS}]; uniform float uKf[${ROWS}]; varying vec2 vIU; varying float vVar, vRidge; varying vec3 vIR, vIF; flat varying int vSp; vec3 impN; ${TINT}`)
      .replace('#include <color_fragment>', '').replace('#include <map_fragment>', `if (vLod <= ${DITHER}) discard; vec4 ic = texture2D(uImpC, vIU); float ca = max(ic.a, 0.02); ic.rgb = min(ic.rgb / ca, vec3(1.0)); vec2 ts = vIU * vec2(${FW * FR * 2}.0, ${FH * ROWS}.0), dx = dFdx(ts), dy = dFdy(ts); float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        float kf = uKf[vSp], sd = ic.r * ic.r;
        if (kf < 0.5 && ic.g > 0.3) {      // leaves too small to see one by one, but not too small to tell they are leaves: the edge is ragged and the face of it is broken up
          vec2 q = vIU * vec2(${FR * 2}.0, ${ROWS}.0) * vec2(1.0, 2.0) * 26.0; float f = exp2(floor(log2(clamp(3.2 / exp2(mip - 1.0), 0.5, 3.2)))), n1 = ssNoise(q * f + vVar * 37.0), n2 = ssNoise(q * f * 2.3 + 9.0), n = n1 * 0.6 + n2 * 0.4;
          sd = mix(0.13, 1.0, smoothstep(0.42, 0.97, ic.r)) * (0.62 + 0.76 * n); ic.a *= smoothstep(0.1, 0.45, n + (ic.a - 0.45) * 0.9); } vec3 lf = kf > 1.5 ? vec3(ic.b * ic.b / 0.6, 1.0, 0.45) * uPine * mix(vec3(0.80, 0.92, 0.95), vec3(1.16, 1.08, 0.88), vVar) * 1.9 : leafTint(uKs[vSp], uKu[vSp], uKa[vSp], vVar, 0.5) * mix(vec3(0.78, 0.94, 1.0), vec3(1.08, 1.02, 0.9), clamp(sd, 0.0, 1.0)) * ${far ? '0.86' : '1.3'};
        diffuseColor = vec4(mix(uKb[vSp] * 0.85, lf, ic.g) * sd * 1.25, ic.a * (1.0 + mip * 0.1)); vec3 nt = texture2D(uImpN, vIU).xyz / ca * 2.0 - 1.0; impN = normalize(vIR * nt.x + vec3(0.0, nt.y, 0.0) + vIF * max(nt.z, 0.05));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.77, 0.82), uSnow * smoothstep(0.42, 0.82, impN.y + (sd - 0.5) * 0.5) * mix(0.55, 0.8, ic.g));`)
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = (diffuseColor.a - 0.4) / max(fwidth(diffuseColor.a), 1e-4) + 0.5; if (diffuseColor.a < 0.1) discard; diffuseColor.a = min(diffuseColor.a, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(impN, 0.0)).xyz);').replace('#include <lights_fragment_begin>', CROWNLIT())
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float back = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0); back = back * back * back * back; reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * sunLit * back * 0.35; reflectedLight.directDiffuse *= vRidge; reflectedLight.directSpecular *= vRidge * 0.4; reflectedLight.indirectDiffuse *= 0.35 + 0.8 * sd; reflectedLight.indirectSpecular *= 0.3; }`);
  };
  m.customProgramCacheKey = () => 'wood-picture' + (far ? '-far' : ''); return m;
}

// The pack's crowns are a few hundred big flat boughs, and from the meadow they read as plates and lumps. Every bough here is broken
// into a handful of smaller sprays set about it at their own angles, tips outward and drooping a little. Then each spray is lit as
// part of the whole crown: its normal leans the way the crown swells there, and how dark it is comes from how many others stand
// between it and the sky, so there are hollows between the boughs, a dark inside and a bright rim.
function foliate(geo, seed, { per = 5, size = 0.56, droop = 0.16 } = {}) {
  let sd = seed * 7919 + 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, P = geo.attributes.position, U = geo.attributes.uv, K = geo.attributes.aKind, N = geo.attributes.normal, S = geo.attributes.aShade, I = geo.index.array, V = THREE.Vector3;
  const par = new Map(), find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }, wood = [], tri = new Map();
  for (let i = 0; i < I.length; i += 3) { if (K.getX(I[i]) < 0.5) { wood.push(I[i], I[i + 1], I[i + 2]); continue; } for (const q of [I[i], I[i + 1], I[i + 2]]) if (!par.has(q)) par.set(q, q); par.set(find(I[i + 1]), find(I[i])); par.set(find(I[i + 2]), find(I[i])); }
  for (let i = 0; i < I.length; i += 3) if (K.getX(I[i]) >= 0.5) { const k = find(I[i]), A = tri.get(k); if (!A || A.area < 0) tri.set(k, { a: I[i], b: I[i + 1], c: I[i + 2], area: 1 }); else { const ar = (x) => Math.abs((U.getX(x.b) - U.getX(x.a)) * (U.getY(x.c) - U.getY(x.a)) - (U.getX(x.c) - U.getX(x.a)) * (U.getY(x.b) - U.getY(x.a))), t = { a: I[i], b: I[i + 1], c: I[i + 2], area: 1 }; if (ar(t) > ar(A)) tri.set(k, t); } }
  const at = (i) => new V(P.getX(i), P.getY(i), P.getZ(i)), C = [], mid = new V(), e1 = new V(), e2 = new V(); let n = 0, lo = 9, hi = -9;
  for (const t of tri.values()) {      // the picture's own axes in space: along the bough, and across it
    const a = at(t.a), u0 = U.getX(t.a), v0 = U.getY(t.a), u1 = U.getX(t.b) - u0, v1 = U.getY(t.b) - v0, u2 = U.getX(t.c) - u0, v2 = U.getY(t.c) - v0, d = u1 * v2 - u2 * v1; if (Math.abs(d) < 1e-7) continue; e1.copy(at(t.b)).sub(a); e2.copy(at(t.c)).sub(a);
    const du = e1.clone().multiplyScalar(v2 / d).addScaledVector(e2, -v1 / d), dv = e2.clone().multiplyScalar(u1 / d).addScaledVector(e1, -u2 / d), cu = Math.floor(u0 * 4 + 1e-4) / 4, cv = Math.floor(v0 * 2 + 1e-4) / 2, o = a.clone().addScaledVector(du, cu - u0).addScaledVector(dv, cv - v0); C.push({ o, du: du.multiplyScalar(0.25), dv: dv.multiplyScalar(0.5) }); const m = o.clone().addScaledVector(C[C.length - 1].du, 0.5).addScaledVector(C[C.length - 1].dv, 0.5); mid.add(m); n++; lo = Math.min(lo, m.y); hi = Math.max(hi, m.y);
  }
  mid.divideScalar(n); const Q = [], up = new V(0, 1, 0);
  for (const c of C) for (let k = 0; k < per; k++) {
    const a = 0.16 + 0.8 * Math.sqrt(rnd()), b = 0.5 + (rnd() - 0.5) * 0.62 * Math.sin(Math.PI * Math.min(0.9, a)), p = c.o.clone().addScaledVector(c.du, a).addScaledVector(c.dv, b), axis = new V(0, Math.min(p.y, mid.y + (p.y - mid.y) * 0.55), 0), out = p.clone().sub(axis); if (out.lengthSq() < 1e-8) out.set(rnd() - 0.5, 0.3, rnd() - 0.5); out.normalize();
    const L = c.du.length(), dir = c.du.clone().normalize().multiplyScalar(0.55).addScaledVector(out, 0.5).add(new V(rnd() - 0.5, rnd() - 0.5 - droop * 2, rnd() - 0.5).multiplyScalar(1.0)).normalize(), fn = new V().crossVectors(c.du, c.dv).normalize().addScaledVector(new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), 1.5); let side = new V().crossVectors(fn, dir); if (side.lengthSq() < 1e-4) side.crossVectors(up, dir); side.normalize(); const z = size * (0.78 + 0.5 * rnd()); Q.push({ p, dir, side, out, l: L * z, w: c.dv.length() * z, cell: Math.floor(rnd() * 8), sh: 1, kd: k < 2 ? 1 : 1.25 });      // (those marked 1.25 are leaves only: when they fall, no twig is left in their place)
  }
  // how much of the crown hangs over each
  const R = (hi - lo) * 0.3, R2 = R * R, cellOf = (v) => Math.floor(v / R), grid = new Map(); for (const q of Q) { const k = cellOf(q.p.x) + ',' + cellOf(q.p.y) + ',' + cellOf(q.p.z); (grid.get(k) || grid.set(k, []).get(k)).push(q); } const look = new V(), all = [];
  for (const q of Q) { look.copy(q.out).multiplyScalar(0.65).addScaledVector(up, 0.75).normalize(); let m = 0; const X = cellOf(q.p.x), Y = cellOf(q.p.y), Z = cellOf(q.p.z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const o of grid.get((X + i) + ',' + (Y + j) + ',' + (Z + k)) || []) { const dx = o.p.x - q.p.x, dy = o.p.y - q.p.y, dz = o.p.z - q.p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R2 || d2 < 1e-9) continue; const c = (dx * look.x + dy * look.y + dz * look.z) / Math.sqrt(d2); if (c > 0.35) m += (c - 0.35) * (1 - d2 / R2); } q.m = m; all.push(m); }
  all.sort((a, b) => a - b); const a0 = all[Math.floor(all.length * 0.04)], a1 = all[Math.floor(all.length * 0.94)]; for (const q of Q) { const t = Math.min(1, Math.max(0, (q.m - a0) / (a1 - a0))); q.sh = 1.0 - 0.72 * Math.pow(t, 0.72); }
  const pos = [], nor = [], uv = [], kd = [], sh = [], ix = [], map = new Map(), put = (i) => { if (!map.has(i)) { map.set(i, pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); kd.push(0); sh.push(S.getX(i)); } return map.get(i); }; for (const i of wood) ix.push(put(i));
  const v = new V(), m = new V(); for (const q of Q) { const b = pos.length / 3, cu = (q.cell % 4) / 4, cv = Math.floor(q.cell / 4) / 2; for (const [x, y] of [[0.03, 0.14], [0.97, 0.14], [0.97, 0.86], [0.03, 0.86]]) { v.copy(q.p).addScaledVector(q.dir, (x - 0.42) * q.l).addScaledVector(q.side, (y - 0.5) * q.w); v.y -= droop * 0.5 * q.l * Math.max(0, x - 0.3) ** 2; pos.push(v.x, v.y, v.z); m.copy(v).sub(q.p).multiplyScalar(0.55 / Math.max(1e-4, q.l)).add(q.out).addScaledVector(up, 0.16).normalize(); nor.push(m.x, m.y, m.z); uv.push(cu + x / 4, cv + y / 2); kd.push(q.kd); sh.push(Math.min(1, q.sh * (0.86 + 0.2 * x))); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aKind', kd, 1], ['aShade', sh, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, z)); g.setIndex(ix); return g;
}

export async function loadWoods(loader) {
  const [gltf, twig, ...tex] = await Promise.all([loader.loadAsync(B + 'models/trees.glb'), texOf('twigs'), ...KINDS.map((k) => texOf(k.fir ? 'fir' : k.id === 'pine' ? 'leaf_pine' : k.tex)), ...KINDS.map((k) => texOf('bark_' + (k.bark || 'pine')))]);
  gltf.scene.updateMatrixWorld(true);
  const split = (g, c) => { const n = g.attributes.position.count, k = new Float32Array(n), s = new Float32Array(n); for (let i = 0; i < n; i++) { s[i] = c.getX(i); k[i] = c.getY(i); } g.setAttribute('aKind', new THREE.BufferAttribute(k, 1)); g.setAttribute('aShade', new THREE.BufferAttribute(s, 1)); g.deleteAttribute('color'); return g; };
  return KINDS.map((kind, i) => {
    let geo; if (kind.fir) geo = spruceCardGeometry(0.2, kind.fir.seed, kind.fir); else { const o = gltf.scene.getObjectByName(kind.id), g0 = o.geometry, g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) { const s = g0.attributes[a], d = new Float32Array(s.count * s.itemSize); for (let q = 0; q < s.count; q++) for (let e = 0; e < s.itemSize; e++) d[q * s.itemSize + e] = s.getComponent(q, e); g.setAttribute(a, new THREE.BufferAttribute(d, s.itemSize)); } g.setIndex(g0.index); g.applyMatrix4(o.matrixWorld); split(g, g0.attributes.color); geo = kind.ever || kind.id === 'willow' ? g : foliate(g, i + 3, kind.leaves); }
    let half = 0; const ps = geo.attributes.position; for (let q = 0; q < ps.count; q++) half = Math.max(half, Math.hypot(ps.getX(q), ps.getZ(q)));
    return { kind, geo, half: half * 1.01, tex: tex[i], bark: tex[KINDS.length + i], twig };
  });
}
export class Woods {
  constructor(kinds, renderer, uni, alps) { this.kinds = kinds; for (const k of kinds) k.mat = woodMaterial(k.kind, k.tex, k.bark, k.twig, uni); const P = kinds, pic = bake(renderer, P); this.card = cardGeometry(); this.shadowGeo = shadowGeometry(); this.shadowMat = shadowMaterial(pic, P); this.pic = pictureMaterial(pic, P, uni, null); this.picFar = pictureMaterial(pic, P, uni, alps); this.pictures = pic; }
  update(env) { leafU.uSpr.value = env.springW; leafU.uSum.value = env.summerW; leafU.uAut.value = env.autumnW; leafU.uLeaf.value = Math.max(0, 1 - env.snowCover * 1.15) * (1 - 0.25 * env.autumnW); }
}
