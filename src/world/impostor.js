// Trees far off as one card each: the detailed tree is drawn once from four sides into a small atlas (colour, cover and
// normals), and every distant tree is a card that turns to the eye and is lit from those normals. Two triangles in place of
// a cone, and the outline of the real thing.
import * as THREE from 'three';

const FR = 4, FW = 256, FH = 512, HALF = 0.38, Y0 = -0.06, Y1 = 1.16;

export function bakeImpostor(renderer, geometry, map) {
  const rt = () => { const t = new THREE.WebGLRenderTarget(FW * FR, FH, { depthBuffer: true }); Object.assign(t.texture, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); return t; };
  const mat = (normals) => new THREE.ShaderMaterial({
    uniforms: { map: { value: map } }, side: THREE.DoubleSide, vertexColors: true,
    vertexShader: 'varying vec2 vU; varying vec3 vN, vC; void main(){ vU = uv; vC = color; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec3 vN, vC; void main(){ vec4 t = texture2D(map, vU); if (t.a < 0.42) discard; ${normals ? 'gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0);' : 'gl_FragColor = vec4(sqrt(t.rgb * vC), 1.0);'} }`,
  });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geometry, null); scene.add(mesh);
  const cam = new THREE.OrthographicCamera(-HALF, HALF, Y1, Y0, 0.1, 4); cam.position.z = 2;
  const prev = renderer.getRenderTarget(), clr = new THREE.Color(), al = renderer.getClearAlpha(), auto = renderer.autoClear, tone = renderer.toneMapping; renderer.getClearColor(clr);
  renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
  const out = [false, true].map((nrm) => {
    const t = rt(); mesh.material = mat(nrm); renderer.setRenderTarget(t);
    renderer.setClearColor(nrm ? new THREE.Color(0.5, 0.75, 0.93) : new THREE.Color(0.58, 0.62, 0.54), 0);    // what the edges fade to in the small mips
    renderer.clear();
    for (let i = 0; i < FR; i++) { mesh.rotation.y = i * 1.571 + 0.3; t.viewport.set(i * FW, 0, FW, FH); t.scissor.set(i * FW, 0, FW, FH); t.scissorTest = i > 0 || FR > 1; renderer.setRenderTarget(t); renderer.render(scene, cam); }
    mesh.material.dispose(); return t.texture;
  });
  renderer.setRenderTarget(prev); renderer.setClearColor(clr, al); renderer.autoClear = auto; renderer.toneMapping = tone;
  return out;
}

export function impostorGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-HALF, Y0, 0, HALF, Y0, 0, HALF, Y1, 0, -HALF, Y1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// uniforms: the forest's own (wind, snow, pine green)
export function impostorMaterial([col, nrm], uniforms, haze) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, alphaTest: 0.4 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uImpC: { value: col }, uImpN: { value: nrm } }, haze && { uHaze: haze.uHaze, uHazeAmt: haze.uHazeAmt });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying vec2 vIU; varying float vVar; varying vec3 vIR, vIF;')
      .replace('#include <begin_vertex>', `vec3 ip = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        vVar = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 to = normalize(cameraPosition.xz - ip.xz); vIF = vec3(to.x, 0.0, to.y); vIR = vec3(to.y, 0.0, -to.x);
        float fl = fract(vVar * 7.31) < 0.5 ? -1.0 : 1.0;
        vIU = vec2((floor(vVar * ${FR}.0) + clamp(fl * position.x / ${(2 * HALF).toFixed(2)} + 0.5, 0.004, 0.996)) / ${FR}.0, uv.y); vIR *= fl;
        // the card stands in the world; back into the tree's own turned and stretched frame
        vec3 O = vec3(to.y, 0.0, -to.x) * position.x * length(instanceMatrix[0].xyz);
        float sy = position.y * position.y, ph = ip.x * 0.11 + ip.z * 0.07;
        vec3 transformed = vec3(dot(instanceMatrix[0].xyz, O) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), position.y, dot(instanceMatrix[2].xyz, O) / dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
        transformed.x += (sin(uTime * 0.8 + ph) * 0.012 + sin(uTime * 2.1 + ph * 3.0) * 0.004) * sy * (0.5 + uWind);
        transformed.z += cos(uTime * 0.7 + ph) * 0.008 * sy * (0.5 + uWind);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uImpC, uImpN; uniform float uSnow; uniform vec3 uPine; varying vec2 vIU; varying float vVar; varying vec3 vIR, vIF; vec3 impN;')
      .replace('#include <map_fragment>', `
        vec4 ic = texture2D(uImpC, vIU); vec2 ts = vIU * vec2(${FW * FR}.0, ${FH}.0), dx = dFdx(ts), dy = dFdy(ts);
        float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor = vec4(ic.rgb * ic.rgb, ic.a * (1.0 + mip * 0.22));      // keep the cover as it shrinks
        vec3 nt = texture2D(uImpN, vIU).xyz * 2.0 - 1.0; impN = normalize(vIR * nt.x + vec3(0.0, nt.y, 0.0) + vIF * max(nt.z, 0.05));
        vec3 tint = mix(vec3(0.78, 0.9, 0.92), vec3(1.18, 1.1, 0.9), vVar); tint = mix(tint, vec3(1.45, 1.35, 0.85), step(0.93, vVar) * 0.7);
        diffuseColor.rgb *= uPine * tint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.735, 0.79), uSnow * smoothstep(0.5, 0.8, impN.y) * 0.85);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(impN, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= 2.1;
        #if NUM_DIR_LIGHTS > 0
        { float back = max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0); back = back * back * back * back;
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * back * 0.35; }
        #endif`);
    if (haze) {
      sh.vertexShader = sh.vertexShader.replace('varying vec2 vIU;', 'varying float vMd; varying vec2 vIU;').replace('vVar = fract', 'vMd = length(ip.xz - cameraPosition.xz); vVar = fract');
      sh.fragmentShader = sh.fragmentShader.replace('uniform sampler2D uImpC', 'varying float vMd; uniform vec3 uHaze; uniform float uHazeAmt; uniform sampler2D uImpC').replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, clamp((1.0 - exp(-vMd * 0.00045)) * uHazeAmt, 0.0, 0.95));');
    }
  };
  m.customProgramCacheKey = () => 'spruce-impostor' + (haze ? '-far' : '');
  return m;
}
