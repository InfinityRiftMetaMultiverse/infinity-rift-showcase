// Skyline Courier - sky dome.
//
// One inside-out sphere that follows the camera. The fragment shader paints a
// golden-hour gradient, the sun with its glow, a few streaks of cloud and two
// layers of hazy mesa silhouettes on the horizon (the "skyline").

import * as THREE from "three";
import { FOG_GLSL, NOISE_GLSL, PALETTE, sharedUniforms } from "./atmosphere.js";

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      ...sharedUniforms,
      uSkyMid: { value: PALETTE.skyMid },
      uSkyTop: { value: PALETTE.skyTop },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyMid;
      uniform vec3 uSkyTop;
      uniform float uTime;
      varying vec3 vDir;
      ${NOISE_GLSL}
      ${FOG_GLSL}

      // Blocky 1D noise with soft shoulders: reads as a row of distant mesas.
      float mesas(float a) {
        float i = floor(a), f = fract(a);
        float h0 = hash11(i), h1 = hash11(i + 1.0);
        return mix(h0, h1, smoothstep(0.35, 0.65, f));
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float az = atan(d.x, -d.z);
        float sunDot = max(dot(d, uSunDir), 0.0);

        // Gradient: haze at the horizon, rose above it, deep blue overhead.
        vec3 haze = hazeColor(d);
        vec3 color = mix(haze, uSkyMid, smoothstep(0.0, 0.2, h));
        color = mix(color, uSkyTop, smoothstep(0.1, 0.62, h));

        // Sun: wide glow, tight halo and a hot core for the bloom pass to catch.
        color += vec3(1.0, 0.62, 0.30) * (pow(sunDot, 7.0) * 0.4 + pow(sunDot, 60.0) * 0.8);
        color += vec3(1.0, 0.86, 0.62) * smoothstep(0.9990, 0.9996, sunDot) * 9.0;

        // Streaky clouds, lit from below by the low sun.
        vec2 cp = vec2(az * 2.6 + uTime * 0.004, h * 15.0);
        float c = vnoise(cp) * 0.6 + vnoise(cp * 2.3 + 7.0) * 0.4;
        float cloud = smoothstep(0.52, 0.78, c) * smoothstep(0.04, 0.14, h) * (1.0 - smoothstep(0.3, 0.55, h));
        vec3 cloudColor = mix(vec3(0.75, 0.42, 0.42), vec3(1.25, 0.82, 0.5), pow(sunDot, 2.0));
        color = mix(color, cloudColor, cloud * 0.65);

        // Two layers of far-off mesas, fading into the haze.
        float far = 0.018 + 0.045 * mesas(az * 9.0 + 3.0);
        float near = 0.008 + 0.05 * mesas(az * 5.0 + 11.0) * mesas(az * 13.0);
        if (h < far) color = mix(haze, vec3(0.42, 0.22, 0.24), 0.28);
        if (h < near) color = mix(haze, vec3(0.30, 0.13, 0.14), 0.42);
        if (h < 0.0) color = haze;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}
