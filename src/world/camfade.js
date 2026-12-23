// Trees that crowd the lens dissolve instead of filling the screen: anything within ~3 m of the camera, and
// whatever stands on the line from the camera to the wanderer. On steep wooded paths (the lighthouse hill)
// the follow camera backs into spruce crowns; drawn from inside, a crown turned the whole screen dark.
// An ordered dither (discard), so nothing needs sorting and the shadows (separate depth pass) are untouched.
import * as THREE from 'three';

export const camFade = {
  uFocus: { value: new THREE.Vector3(0, -1e4, 0) },   // his head; main.js keeps it current
  uCamFade: { value: 1 },                              // off while the water draws its reflection
};

// for a MeshStandardMaterial's onBeforeCompile (instanced or not)
export function patchCamFade(sh) {
  Object.assign(sh.uniforms, camFade);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCfW;')
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      {
        vec4 cw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cw = instanceMatrix * cw;
        #endif
        vCfW = (modelMatrix * cw).xyz;
      }`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCfW; uniform vec3 uFocus; uniform float uCamFade;')
    .replace('void main() {', `void main() {
      if (uCamFade > 0.5) {
        float fade = smoothstep(1.2, 3.6, distance(vCfW, cameraPosition));
        vec3 seg = uFocus - cameraPosition;
        float t = dot(vCfW - cameraPosition, seg) / max(dot(seg, seg), 1e-4);
        if (t > 0.0 && t < 0.88) fade = min(fade, smoothstep(0.45, 1.5, distance(vCfW, cameraPosition + seg * t)));
        float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (fade < dither) discard;
      }`);
}
