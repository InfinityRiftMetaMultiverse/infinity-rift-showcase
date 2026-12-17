// Skyline Courier - shared look: palette, sun and fog.
//
// Every custom shader in the game (terrain, rocks, water, sky) pulls its sun
// direction and fog colours from the same uniform objects defined here, so the
// whole scene stays in one consistent golden-hour light.

import * as THREE from "three";
import { CFG } from "./config.js";
import { SUN_DIR } from "./track.js";

export const PALETTE = {
  fog: new THREE.Color("#e9a27c"), // warm haze away from the sun
  fogSun: new THREE.Color("#ffd49a"), // haze looking into the sun
  skyMid: new THREE.Color("#c98a93"), // dusty rose band above the horizon
  skyTop: new THREE.Color("#2b5d86"), // deep blue overhead
  sun: new THREE.Color("#ffb46b"), // direct sunlight
  ambientSky: new THREE.Color("#7f78b8"), // cool light from above (fills shadows)
  ambientGround: new THREE.Color("#b0624a"), // warm bounce from below
  gate: new THREE.Color("#62f2df"),
  cell: new THREE.Color("#ffc94d"),
  ember: new THREE.Color("#ff6b3d"),
};

export const sunVector = new THREE.Vector3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);

/** Uniform objects shared by reference between materials. */
export const sharedUniforms = {
  uSunDir: { value: sunVector },
  uSunColor: { value: PALETTE.sun.clone().multiplyScalar(2.6) },
  uAmbientSky: { value: PALETTE.ambientSky.clone().multiplyScalar(1.25) },
  uAmbientGround: { value: PALETTE.ambientGround.clone().multiplyScalar(0.8) },
  uFogColor: { value: PALETTE.fog },
  uFogSun: { value: PALETTE.fogSun },
  uFogDensity: { value: CFG.FOG_DENSITY },
  uTime: { value: 0 },
};

/**
 * GLSL: exponential-squared distance fog whose colour warms up when the view
 * ray points towards the sun. Expects `cameraPosition` (built in) and the
 * shared uniforms above.
 */
export const FOG_GLSL = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform vec3 uFogSun;
  uniform float uFogDensity;

  vec3 hazeColor(vec3 viewDir) {
    float towardSun = max(dot(viewDir, uSunDir), 0.0);
    return mix(uFogColor, uFogSun, pow(towardSun, 5.0));
  }

  vec3 applyFog(vec3 color, vec3 worldPos) {
    vec3 v = worldPos - cameraPosition;
    float dist = length(v);
    float amount = 1.0 - exp(-dist * dist * uFogDensity * uFogDensity);
    return mix(color, hazeColor(v / dist), amount);
  }
`;

/** GLSL: tiny hash / value-noise helpers used for colour variation. */
export const NOISE_GLSL = /* glsl */ `
  float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;
