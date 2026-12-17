// Skyline Courier - the hover craft.
//
// The craft is built from a handful of hand-placed triangles and primitives
// (no model files). This module also owns the things that are glued to it:
// the two light ribbons trailing from the engines, the exhaust sparks and the
// soft shadow on the canyon floor that helps the player judge altitude.

import * as THREE from "three";
import { CFG } from "./config.js";
import { PALETTE } from "./atmosphere.js";

const _v = new THREE.Vector3();
const _l = new THREE.Vector3();
const _r = new THREE.Vector3();

/** Non-indexed geometry from a flat list of triangle corner points. */
function triangles(points) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(points.flat()), 3),
  );
  geo.computeVertexNormals(); // per-face normals, since no vertices are shared
  return geo;
}

function buildModel() {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xf2ecdf,
    roughness: 0.5,
    metalness: 0.15,
    flatShading: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1c2a33,
    roughness: 0.6,
    metalness: 0.3,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff5a36,
    roughness: 0.5,
    metalness: 0.1,
    flatShading: true,
    side: THREE.DoubleSide,
    emissive: 0x7a1e08,
    emissiveIntensity: 0.6,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0d2630,
    roughness: 0.15,
    metalness: 0.6,
    flatShading: true,
    emissive: 0x0e4a55,
    emissiveIntensity: 0.9,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: PALETTE.gate.clone().multiplyScalar(2.4),
  });

  // Hull: a faceted dart. x = right, y = up, -z = forward.
  const N = [0, 0.05, -2.7],
    L = [-1.15, 0, 0.5],
    R = [1.15, 0, 0.5];
  const T = [0, 0.55, 0.3],
    TT = [0, 0.36, 1.6];
  const TL = [-0.75, 0.05, 1.7],
    TR = [0.75, 0.05, 1.7];
  const K = [0, -0.4, 0.2],
    KT = [0, -0.2, 1.6];
  group.add(
    new THREE.Mesh(
      triangles([
        N,
        L,
        T,
        N,
        T,
        R, // forward deck
        L,
        TL,
        T,
        T,
        TL,
        TT, // rear deck, left
        R,
        T,
        TR,
        T,
        TT,
        TR, // rear deck, right
        TL,
        KT,
        TT,
        TT,
        KT,
        TR, // transom
        N,
        K,
        L,
        N,
        R,
        K, // forward belly
        L,
        K,
        TL,
        K,
        KT,
        TL, // rear belly, left
        R,
        TR,
        K,
        K,
        TR,
        KT, // rear belly, right
      ]),
      hullMat,
    ),
  );

  // Canopy.
  const cF = [0, 0.26, -1.35],
    cL = [-0.4, 0.32, -0.1],
    cR = [0.4, 0.32, -0.1];
  const cT = [0, 0.74, -0.3],
    cB = [0, 0.5, 0.6];
  group.add(
    new THREE.Mesh(
      triangles([cF, cL, cT, cF, cT, cR, cL, cB, cT, cT, cB, cR]),
      glassMat,
    ),
  );

  // Tail fin and a parcel pod slung under the belly (it is a courier, after all).
  group.add(
    new THREE.Mesh(
      triangles([
        [0, 0.38, 0.55],
        [0, 0.36, 1.7],
        [0, 1.15, 1.85],
      ]),
      accentMat,
    ),
  );
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.34, 1.2), darkMat);
  pod.position.set(0, -0.5, 0.55);
  group.add(pod);
  const strap = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.36, 0.22),
    accentMat,
  );
  strap.position.set(0, -0.5, 0.55);
  group.add(strap);

  // Tail light bar.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.06), glowMat);
  bar.position.set(0, 0.1, 1.71);
  group.add(bar);

  // Outrigger engines on stub wings.
  const nacelle = new THREE.CylinderGeometry(0.3, 0.37, 1.9, 10);
  nacelle.rotateX(Math.PI / 2);
  const cone = new THREE.ConeGeometry(0.3, 0.7, 10);
  cone.rotateX(-Math.PI / 2);
  const nozzle = new THREE.CircleGeometry(0.29, 16);
  const wing = new THREE.BoxGeometry(0.95, 0.07, 0.85);
  for (const side of [-1, 1]) {
    const x = side * 1.6;
    const n = new THREE.Mesh(nacelle, darkMat);
    n.position.set(x, -0.03, 0.95);
    const c = new THREE.Mesh(cone, hullMat);
    c.position.set(x, -0.03, -0.35);
    const g = new THREE.Mesh(nozzle, glowMat);
    g.position.set(x, -0.03, 1.91);
    const w = new THREE.Mesh(wing, accentMat);
    w.position.set(side * 1.05, -0.02, 0.95);
    group.add(n, c, g, w);
  }
  return group;
}

/**
 * A fading ribbon of light. Samples are appended as the emitter moves and the
 * whole strip lives in one preallocated buffer.
 */
class Ribbon {
  constructor(scene, samples) {
    this.n = samples;
    this.positions = new Float32Array(samples * 2 * 3);
    const fade = new Float32Array(samples * 2);
    const index = [];
    for (let i = 0; i < samples; i++) {
      fade[i * 2] = fade[i * 2 + 1] = i / (samples - 1);
      if (i < samples - 1) {
        const a = i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.positions, 3);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", this.attr);
    geo.setAttribute("aFade", new THREE.BufferAttribute(fade, 1));
    geo.setIndex(index);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color() }, uPower: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aFade;
        varying float vFade;
        void main() {
          vFade = aFade;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uPower;
        varying float vFade;
        void main() {
          float a = pow(1.0 - vFade, 2.2) * uPower;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.lastX = 0;
    this.lastY = 0;
    this.lastZ = 0;
  }

  /** Collapse the ribbon onto a point (after a restart or teleport). */
  reset(x, y, z) {
    const p = this.positions;
    for (let i = 0; i < p.length; i += 3) {
      p[i] = x;
      p[i + 1] = y;
      p[i + 2] = z;
    }
    this.lastX = x;
    this.lastY = y;
    this.lastZ = z;
    this.attr.needsUpdate = true;
  }

  /** Move the head of the ribbon to the segment between `a` and `b`. */
  update(a, b) {
    const p = this.positions;
    const mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2,
      mz = (a.z + b.z) / 2;
    const moved = Math.hypot(mx - this.lastX, my - this.lastY, mz - this.lastZ);
    if (moved > 1.3) {
      // Commit the current head as a sample: shift everything one slot down.
      p.copyWithin(6, 0, p.length - 6);
      this.lastX = mx;
      this.lastY = my;
      this.lastZ = mz;
    }
    p[0] = a.x;
    p[1] = a.y;
    p[2] = a.z;
    p[3] = b.x;
    p[4] = b.y;
    p[5] = b.z;
    this.attr.needsUpdate = true;
  }
}

export class Craft {
  constructor(scene, track) {
    this.track = track;
    this.group = buildModel();
    this.group.rotation.order = "YXZ";
    this.group.scale.setScalar(1.3);
    scene.add(this.group);

    this.position = new THREE.Vector3(); // interpolated, read by the camera
    this.bank = 0;
    this.pitch = 0;
    this.exhaustDebt = 0;

    this.ribbons = [new Ribbon(scene, 30), new Ribbon(scene, 30)];
    this.coolColor = PALETTE.gate.clone().multiplyScalar(0.9);
    this.hotColor = new THREE.Color(1.5, 0.75, 0.3);

    // Blob shadow.
    const shadowGeo = new THREE.CircleGeometry(1, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uOpacity: { value: 0.5 } },
        vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
        fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec2 vP;
        void main() { gl_FragColor = vec4(0.03, 0.01, 0.02, smoothstep(1.0, 0.2, length(vP)) * uOpacity); }
      `,
      }),
    );
    this.shadow.renderOrder = 2;
    scene.add(this.shadow);
  }

  /** Snap all trailing effects to the craft (call after the sim is reset). */
  reset(sim) {
    this.position.set(sim.x, sim.y, sim.z);
    this.bank = 0;
    this.pitch = 0;
    for (const r of this.ribbons) r.reset(sim.x, sim.y, sim.z + 1.9);
  }

  /**
   * Pose the craft for this frame.
   * @param {Sim} sim
   * @param {number} alpha       interpolation factor between the last two ticks
   * @param {number} dt          frame time in seconds (0 while paused)
   * @param {number} time        running time for idle motion
   * @param {Particles} sparks   particle system used for exhaust
   */
  update(sim, alpha, dt, time, sparks) {
    const x = sim.px + (sim.x - sim.px) * alpha;
    const y = sim.py + (sim.y - sim.py) * alpha;
    const z = sim.pz + (sim.z - sim.pz) * alpha;
    this.position.set(x, y, z);

    // Bank into turns, pitch with climb; both eased so the craft feels weighty.
    const maxLat = Math.max(CFG.LATERAL_MIN, CFG.LATERAL_RATIO * sim.speed);
    const maxLift = CFG.LIFT_BASE + CFG.LIFT_RATIO * sim.speed;
    const ease = 1 - Math.exp(-9 * dt);
    this.bank += ((-sim.vu / maxLat) * 0.75 - this.bank) * ease;
    this.pitch += ((sim.vy / maxLift) * 0.28 - this.pitch) * ease;

    const g = this.group;
    const bob = sim.alive ? Math.sin(time * 2.6) * 0.1 : 0;
    g.position.set(x, y + bob, z);
    const tumble = sim.alive ? 0 : sim.deadTime * 3;
    g.rotation.set(
      this.pitch - tumble * 0.4,
      -sim.heading,
      this.bank + Math.sin(time * 1.7) * 0.02 + tumble,
    );
    // Blink while the shield recharges after a hit.
    g.visible = sim.alive
      ? !(sim.invuln > 0 && Math.floor(time * 14) % 2 === 0)
      : sim.deadTime < 0.5;
    g.updateMatrixWorld(true);

    // Ribbons from the two engine nozzles.
    const boosting = sim.boostTime > 0;
    const power = sim.alive ? (boosting ? 0.8 : 0.42) : 0;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      _l.set(side * 1.6 - 0.17, -0.03, 1.95).applyMatrix4(g.matrixWorld);
      _r.set(side * 1.6 + 0.17, -0.03, 1.95).applyMatrix4(g.matrixWorld);
      const ribbon = this.ribbons[i];
      ribbon.update(_l, _r);
      ribbon.material.uniforms.uColor.value.lerp(
        boosting ? this.hotColor : this.coolColor,
        ease,
      );
      ribbon.material.uniforms.uPower.value +=
        (power - ribbon.material.uniforms.uPower.value) * ease;
    }

    // Exhaust sparks, spread along this frame's travel so they do not clump.
    if (sim.alive && dt > 0) {
      this.exhaustDebt += dt * (boosting ? 150 : 70);
      while (this.exhaustDebt >= 1) {
        this.exhaustDebt -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        _v.set(
          side * 1.6,
          -0.03,
          1.95 + Math.random() * sim.speed * dt,
        ).applyMatrix4(g.matrixWorld);
        const hot = boosting ? 1 : 0;
        sparks.spawn(
          _v.x,
          _v.y,
          _v.z,
          (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 3 + 1,
          sim.speed * 0.25,
          0.16 + Math.random() * 0.16,
          boosting ? 0.55 : 0.4,
          0.5 + hot * 1.6,
          1.9 - hot * 0.7,
          1.7 - hot * 1.2,
        );
      }
    }

    // Shadow: straight down onto the ground (or the water), smaller when higher.
    const ground = Math.max(this.track.heightAt(x, z), 0) + 0.15;
    const height = Math.max(0, y - ground);
    this.shadow.visible = sim.alive;
    this.shadow.position.set(x, ground, z);
    this.shadow.scale.setScalar(3.6 - height * 0.05);
    this.shadow.material.uniforms.uOpacity.value = 0.55 - height * 0.012;
  }
}
