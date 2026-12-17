// Skyline Courier - particles and screen effects.
//
// Everything here is pooled: one Points cloud serves every spark in the game,
// a few ring meshes are recycled for gate flashes, the dust motes are wrapped
// around the camera in the vertex shader, and the speed lines / vignette /
// hit flash are a single full-screen pass.

import * as THREE from "three";
import { CFG } from "./config.js";
import { PALETTE } from "./atmosphere.js";

/** Additive point sprites with per-particle velocity, life, size and colour. */
export class Particles {
  constructor(scene, capacity = 720) {
    this.capacity = capacity;
    this.cursor = 0;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.color = new Float32Array(capacity * 3);
    this.look = new Float32Array(capacity * 2); // size, alpha
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity).fill(1);
    this.baseSize = new Float32Array(capacity);

    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.aColor = new THREE.BufferAttribute(this.color, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.aLook = new THREE.BufferAttribute(this.look, 2).setUsage(
      THREE.DynamicDrawUsage,
    );
    geo.setAttribute("position", this.aPos);
    geo.setAttribute("aColor", this.aColor);
    geo.setAttribute("aLook", this.aLook);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec2 aLook;
        uniform float uScale;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aLook.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aLook.x * uScale / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, d) * vAlpha;
          gl_FragColor = vec4(vColor * a, a);
        }
      `,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, life, size, r, g, b) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.capacity;
    const j = i * 3;
    this.pos[j] = x;
    this.pos[j + 1] = y;
    this.pos[j + 2] = z;
    this.vel[j] = vx;
    this.vel[j + 1] = vy;
    this.vel[j + 2] = vz;
    this.color[j] = r;
    this.color[j + 1] = g;
    this.color[j + 2] = b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.baseSize[i] = size;
  }

  /** A puff of `count` sparks flying outwards from a point. */
  burst(x, y, z, count, speed, life, size, r, g, b, forward = 0) {
    for (let k = 0; k < count; k++) {
      // Random direction on a sphere.
      const cos = Math.random() * 2 - 1;
      const sin = Math.sqrt(1 - cos * cos);
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.spawn(
        x,
        y,
        z,
        Math.cos(a) * sin * v,
        cos * v,
        Math.sin(a) * sin * v + forward,
        life * (0.5 + Math.random() * 0.5),
        size * (0.6 + Math.random() * 0.8),
        r,
        g,
        b,
      );
    }
  }

  /** Sparks thrown outwards in the plane of a gate. */
  ring(x, y, z, radius, count, r, g, b, forward) {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + Math.random() * 0.3;
      const v = 10 + Math.random() * 16;
      this.spawn(
        x + Math.cos(a) * radius,
        y + Math.sin(a) * radius,
        z,
        Math.cos(a) * v,
        Math.sin(a) * v,
        forward,
        0.2 + Math.random() * 0.25,
        0.22 + Math.random() * 0.25,
        r,
        g,
        b,
      );
    }
  }

  update(dt) {
    const drag = Math.exp(-2.2 * dt);
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      const life = (this.life[i] -= dt);
      const j = i * 3;
      if (life <= 0) {
        this.look[i * 2] = 0;
        this.look[i * 2 + 1] = 0;
        continue;
      }
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.vel[j] *= drag;
      this.vel[j + 1] *= drag;
      this.vel[j + 2] *= drag;
      const k = life / this.maxLife[i];
      this.look[i * 2] = this.baseSize[i] * (0.4 + 0.6 * k);
      this.look[i * 2 + 1] = k;
    }
    this.aPos.needsUpdate = true;
    this.aColor.needsUpdate = true;
    this.aLook.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.look.fill(0);
    this.aLook.needsUpdate = true;
  }
}

/** Short expanding ring pulses fired when a gate is threaded. */
export class RingFlashes {
  constructor(scene, count = 5) {
    const geo = new THREE.TorusGeometry(CFG.GATE_RADIUS, 0.22, 6, 56);
    this.items = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: PALETTE.gate.clone().multiplyScalar(2.5),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, t: 1 });
    }
    this.cursor = 0;
  }

  spawn(x, y, z, yaw) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.t = 0;
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.set(0, -yaw, 0);
    it.mesh.visible = true;
  }

  /**
   * @param {number} dt
   * @param {number} carry  forward speed to drift with, so a flash expands
   *                        around the craft instead of being left behind
   */
  update(dt, carry) {
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.mesh.position.z -= carry * dt;
      it.t += dt / 0.32;
      if (it.t >= 1) {
        it.mesh.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - it.t, 3);
      it.mesh.scale.setScalar(1 + e * 0.38);
      it.mesh.material.opacity = (1 - it.t) * 0.7;
    }
  }
}

/**
 * Dust motes hanging in the canyon air. The points never move on the CPU: the
 * vertex shader wraps them into a box around the camera, so flying forwards
 * streams them past and sells the speed.
 */
export function makeDust(count = 320) {
  const box = new THREE.Vector3(150, 46, 320);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random() * box.x;
    pos[i * 3 + 1] = Math.random() * box.y;
    pos[i * 3 + 2] = Math.random() * box.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uBox: { value: box }, uScale: { value: 600 } },
    vertexShader: /* glsl */ `
      uniform vec3 uBox;
      uniform float uScale;
      varying float vAlpha;
      void main() {
        // Wrap each mote into a box centred a little ahead of the camera.
        vec3 centre = cameraPosition + vec3(0.0, 4.0, -uBox.z * 0.42);
        vec3 p = mod(position - centre, uBox) - uBox * 0.5 + centre;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        vAlpha = smoothstep(3.0, 14.0, dist) * (1.0 - smoothstep(110.0, 190.0, dist));
        gl_PointSize = clamp(0.22 * uScale / max(dist, 0.1), 1.0, 5.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vAlpha * 0.55;
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.6) * a, a);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/**
 * Final full-screen pass (runs in linear HDR, before tone mapping):
 * radial speed lines and a slight zoom blur while fast, a vignette, and the
 * coloured flash when the craft is hit.
 */
export const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSpeed: { value: 0 }, // 0..1 strength of speed lines / zoom blur
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uVignette: { value: 0.55 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1.6, 0.35, 0.15) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSpeed;
    uniform float uTime;
    uniform float uAspect;
    uniform float uVignette;
    uniform float uFlash;
    uniform vec3 uFlashColor;
    varying vec2 vUv;

    float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }

    void main() {
      vec2 fromCentre = vUv - 0.5;
      vec2 p = vec2(fromCentre.x * uAspect, fromCentre.y);
      float r = length(p);
      vec3 color = texture2D(tDiffuse, vUv).rgb;

      if (uSpeed > 0.01) {
        // Zoom blur: two extra taps pulled towards the centre, edges only.
        float k = uSpeed * 0.012 * smoothstep(0.2, 0.75, r);
        color = (color
          + texture2D(tDiffuse, vUv - fromCentre * k).rgb
          + texture2D(tDiffuse, vUv - fromCentre * k * 2.0).rgb) / 3.0;

        // Speed lines: thin radial dashes that slide outwards.
        float slices = 84.0;
        float a = atan(p.y, p.x) * slices;
        float id = floor(a);
        float rnd = hash11(id);
        float across = fract(a);
        float thin = smoothstep(0.25, 0.5, across) * smoothstep(0.75, 0.5, across);
        float phase = fract(r * 1.3 - uTime * (1.6 + rnd * 1.8) + rnd * 7.0);
        float dash = smoothstep(0.0, 0.06, phase) * smoothstep(0.34, 0.08, phase);
        float edge = smoothstep(0.42, 0.9, r);
        color += vec3(1.0, 0.93, 0.8) * step(0.78, rnd) * thin * dash * edge * uSpeed * 0.42;
      }

      color *= mix(1.0, smoothstep(1.1, 0.3, r), uVignette);
      color = mix(color, uFlashColor, uFlash * (0.18 + 0.82 * smoothstep(0.15, 0.85, r)));
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};
