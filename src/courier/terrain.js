// Skyline Courier - terrain rendering.
//
// The canyon is drawn as a ring of pooled chunk meshes. Each chunk is a grid
// that follows the canyon centre line (so its columns stay dense where the
// player is) and takes its heights from Track.heightAt(). When the craft moves
// on, the chunk that fell behind is rewritten in place for the stretch ahead:
// no geometry is created or destroyed after start-up.
//
// Colour comes from a small custom shader: rock strata are banded by world
// height, flat ground turns to sand, facets get their normals from screen-space
// derivatives (a crisp low-poly look without storing normals) and each vertex
// carries a baked "is the sun visible from here" value for long canyon shadows.

import * as THREE from "three";
import { CFG } from "./config.js";
import { FOG_GLSL, NOISE_GLSL, sharedUniforms } from "./atmosphere.js";

const ROCK_VERTEX = /* glsl */ `
  attribute float aShade;
  varying vec3 vWorld;
  varying float vShade;
  void main() {
    vec4 wp = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
    #endif
    wp = modelMatrix * wp;
    vWorld = wp.xyz;
    vShade = aShade;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ROCK_FRAGMENT = /* glsl */ `
  uniform vec3 uSunColor;
  uniform vec3 uAmbientSky;
  uniform vec3 uAmbientGround;
  uniform vec3 uTint;
  varying vec3 vWorld;
  varying float vShade;
  ${NOISE_GLSL}
  ${FOG_GLSL}

  // Strata palette (linear RGB).
  const vec3 RUST   = vec3(0.400, 0.110, 0.045);
  const vec3 OCHRE  = vec3(0.620, 0.270, 0.075);
  const vec3 CREAM  = vec3(0.800, 0.540, 0.300);
  const vec3 MAROON = vec3(0.190, 0.050, 0.045);
  const vec3 SAND_A = vec3(0.640, 0.360, 0.160);
  const vec3 SAND_B = vec3(0.740, 0.470, 0.230);
  const vec3 DAMP   = vec3(0.200, 0.120, 0.080);
  const vec3 SAGE   = vec3(0.300, 0.330, 0.150);

  void main() {
    // Face normal from derivatives: every triangle is one flat facet.
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    if (dot(n, cameraPosition - vWorld) < 0.0) n = -n;

    // Rock strata: bands of world height, gently warped so they are not ruler-straight.
    float warp = sin(vWorld.x * 0.031 + vWorld.z * 0.017) * 2.2
               + sin(vWorld.z * 0.043 - vWorld.x * 0.011) * 1.6
               + vnoise(vWorld.xz * 0.06) * 3.5;
    float band = (vWorld.y + warp) / 3.6;
    float id = floor(band);
    float within = fract(band);
    float r1 = hash11(id);
    float r2 = hash11(id + 31.7);
    vec3 rock = mix(RUST, OCHRE, smoothstep(0.25, 0.6, r1));
    rock = mix(rock, CREAM, smoothstep(0.78, 0.92, r1));
    rock = mix(rock, MAROON, step(0.82, r2) * 0.75);
    rock *= 1.0 - 0.22 * smoothstep(0.86, 1.0, within);       // dark seam between bands
    rock *= 0.9 + 0.2 * vnoise(vWorld.xz * 0.35 + vWorld.y * 0.2);

    // Flat ground is sand: damp near the stream, a hint of scrub on the mesas.
    vec3 sand = mix(SAND_A, SAND_B, vnoise(vWorld.xz * 0.045));
    sand = mix(DAMP, sand, smoothstep(0.1, 1.9, vWorld.y));
    sand = mix(sand, SAGE, smoothstep(38.0, 60.0, vWorld.y) * 0.55 * vnoise(vWorld.xz * 0.03));
    float flatness = smoothstep(0.7, 0.9, n.y);
    vec3 albedo = mix(rock, sand, flatness) * uTint;

    // Sun (with baked shadow), sky fill from above and warm bounce from below.
    float sun = max(dot(n, uSunDir), 0.0) * vShade;
    vec3 ambient = mix(uAmbientGround, uAmbientSky, n.y * 0.5 + 0.5);
    // Walls get darker towards their foot: cheap ambient occlusion.
    ambient *= mix(0.72, 1.0, smoothstep(0.0, 26.0, vWorld.y) * (1.0 - flatness) + flatness);
    vec3 color = albedo * (uSunColor * sun + ambient);

    gl_FragColor = vec4(applyFog(color, vWorld), 1.0);
  }
`;

/** Build a rock material. `tint` multiplies the albedo (used to set obstacles apart). */
export function makeRockMaterial(tint = 0xffffff) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms, // shared by reference: one update reaches every material
      uTint: { value: new THREE.Color(tint) },
    },
    vertexShader: ROCK_VERTEX,
    fragmentShader: ROCK_FRAGMENT,
  });
}

export class Terrain {
  constructor(scene, track) {
    this.track = track;
    this.material = makeRockMaterial();

    const cols = CFG.CHUNK_COLS,
      rows = CFG.CHUNK_ROWS;
    this.vertsPerChunk = (cols + 1) * (rows + 1);

    // Column offsets from the centre line: dense in the canyon, coarse on the mesas.
    this.columnU = new Float32Array(cols + 1);
    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1;
      this.columnU[c] = CFG.CHUNK_HALF_WIDTH * (0.42 * s + 0.58 * s * s * s);
    }

    // All chunks share one index buffer.
    const index = new Uint16Array(cols * rows * 6);
    let k = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const d = a + cols + 1;
        const e = d + 1;
        index[k++] = a;
        index[k++] = b;
        index[k++] = d;
        index[k++] = b;
        index[k++] = e;
        index[k++] = d;
      }
    }
    const sharedIndex = new THREE.BufferAttribute(index, 1);

    this.chunks = [];
    for (let i = 0; i < CFG.CHUNKS; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setIndex(sharedIndex);
      const pos = new THREE.BufferAttribute(
        new Float32Array(this.vertsPerChunk * 3),
        3,
      );
      const shade = new THREE.BufferAttribute(
        new Float32Array(this.vertsPerChunk),
        1,
      );
      pos.setUsage(THREE.DynamicDrawUsage);
      shade.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", pos);
      geo.setAttribute("aShade", shade);
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.frustumCulled = false; // vertices are rewritten in world space
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      this.chunks.push({ mesh, pos, shade, index: null });
    }

    this.water = makeWater();
    scene.add(this.water);
  }

  /** Fill one pooled chunk with the stretch of canyon numbered `index`. */
  _build(chunk, index) {
    const t = this.track;
    const cols = CFG.CHUNK_COLS,
      rows = CFG.CHUNK_ROWS;
    const p = chunk.pos.array,
      s = chunk.shade.array;
    const z0 = -index * CFG.CHUNK_LEN;
    const dz = CFG.CHUNK_LEN / rows;
    let v = 0;
    for (let r = 0; r <= rows; r++) {
      const z = z0 - r * dz;
      const cx = t.centerX(z);
      for (let c = 0; c <= cols; c++) {
        const x = cx + this.columnU[c];
        const y = t.heightAt(x, z);
        p[v * 3] = x;
        p[v * 3 + 1] = y;
        p[v * 3 + 2] = z;
        s[v] = t.shadeAt(x, y, z);
        v++;
      }
    }
    chunk.pos.needsUpdate = true;
    chunk.shade.needsUpdate = true;
    chunk.index = index;
  }

  /**
   * Keep the chunk ring centred on the craft.
   * @param {number} z       craft position
   * @param {boolean} all    rebuild every stale chunk now (used after a restart);
   *                         otherwise at most one per call to avoid a frame spike
   */
  update(z, all = false) {
    const n = CFG.CHUNKS;
    const first = Math.floor((-z - 70) / CFG.CHUNK_LEN);
    for (let i = first; i < first + n; i++) {
      const chunk = this.chunks[((i % n) + n) % n];
      if (chunk.index !== i) {
        this._build(chunk, i);
        if (!all) break;
      }
    }
    // The water sheet just slides along under the camera.
    this.water.position.set(this.track.centerX(z), 0, z - 350);
  }
}

/** A single flat sheet at y = 0. The stream bed dips below it, so water shows there. */
function makeWater() {
  const geo = new THREE.PlaneGeometry(700, 1300);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...sharedUniforms },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      ${NOISE_GLSL}
      ${FOG_GLSL}
      void main() {
        vec3 view = normalize(vWorld - cameraPosition);
        // Ripple the normal a little so the reflection shimmers.
        vec2 w = vWorld.xz * 0.35;
        vec3 n = normalize(vec3(
          (vnoise(w + uTime * 0.6) - 0.5) * 0.16, 1.0,
          (vnoise(w.yx - uTime * 0.5) - 0.5) * 0.16));
        vec3 refl = reflect(view, n);
        float fresnel = pow(1.0 - max(dot(-view, n), 0.0), 3.0);
        vec3 deep = vec3(0.012, 0.085, 0.105);
        vec3 sky = mix(hazeColor(refl), vec3(0.10, 0.30, 0.52), smoothstep(0.0, 0.7, refl.y));
        vec3 color = mix(deep, sky, 0.25 + 0.75 * fresnel);
        color += vec3(1.0, 0.75, 0.45) * pow(max(dot(refl, uSunDir), 0.0), 220.0) * 2.0;
        gl_FragColor = vec4(applyFog(color, vWorld), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
