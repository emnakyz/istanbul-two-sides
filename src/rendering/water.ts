import * as THREE from 'three';
import { BRIDGE_LINE, BRIDGE_LINE2, G, patch } from './materials';

const v2 = (a: number, b: number): string => `vec2(${a.toFixed(2)}, ${b.toFixed(2)})`;
/** What the waves mirror: the sky as it is drawn, the shore in front of it, at night its lamps and windows as long streaks, and the bridge in that direction. The far shore is found by walking through the distance field, so no second picture of the city is needed. */
const MIRROR = (o: string, size: string): string => /* glsl */ `
  vec3 seaMirror(vec3 V, vec3 N) {
    vec3 R = inverseTransformDirection(reflect(-V, N), viewMatrix); R.y = abs(R.y) + 0.06 * smoothstep(20.0, 500.0, gDist); R = normalize(R); // far away one sees the wave sides that face the viewer
    float hl = max(length(R.xz), 1e-3), up = R.y / hl; vec2 dir = R.xz / hl;
    vec3 c = textureLod(uSky, vec2(atan(R.z, R.x) * 0.15915494 + 0.5, asin(clamp(R.y, 0.0, 1.0)) * 0.31830989 + 0.5), mix(1.0, 3.5, smoothstep(10.0, 700.0, gDist))).rgb; c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.7);
    if (up > 1.5) return c;
    float t = 6.0, d = 9.0; vec2 q = vW.xz + dir * t; // not the quay the water touches
    for (int i = 0; i < 10; i++) { d = textureLod(uShore, (q - ${o}) / ${size}, 0.0).g * 510.0; if (d < 3.0) break; t += d; q = vW.xz + dir * t; }
    if (d < 3.0) {
      float h = t * up, n = textureLod(uNoise, q * 0.004, 0.0).r, soft = 2.0 + t * 0.05, top = 5.0 + 15.0 * n;
      c = mix(c, uHaze * mix(0.4, 0.9, smoothstep(100.0, 1600.0, t)), 0.85 * smoothstep(top + soft, top - soft, h));
      if (uNight > 0.05) { float L = textureLod(uNoise, q * 0.0071, 0.0).b, w = 5.0 + t * 0.09, e = (h - 7.0) / w;
        c += mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.82, 0.58), fract(L * 23.0)) * smoothstep(0.5, 0.72, L) * exp(-e * e) * (14.0 / (w + 6.0)) * 0.5 * smoothstep(20.0, 70.0, t) * uNight; }
    }
    bool north = vW.z < ${BRIDGE_LINE2.z.toFixed(1)} || (dir.y < 0.0 && dot(vW.xz - ${v2(BRIDGE_LINE.x, BRIDGE_LINE.z)}, ${v2(-BRIDGE_LINE.dz, BRIDGE_LINE.dx)}) > 0.0);
    vec2 ab = north ? ${v2(BRIDGE_LINE2.dx, BRIDGE_LINE2.dz)} : ${v2(BRIDGE_LINE.dx, BRIDGE_LINE.dz)}, nn = vec2(-ab.y, ab.x), a = (north ? ${v2(BRIDGE_LINE2.x, BRIDGE_LINE2.z)} : ${v2(BRIDGE_LINE.x, BRIDGE_LINE.z)}) - vW.xz; float k = dot(dir, nn), tb = dot(a, nn) / (abs(k) < 0.02 ? 0.02 : k), s = dot(dir * tb - a, ab);
    if (tb > 0.0 && tb < 900.0 && s > 0.0 && s < (north ? ${BRIDGE_LINE2.span.toFixed(1)} : ${BRIDGE_LINE.span.toFixed(1)})) { float w = 2.5 + tb * 0.045, e = (tb * up - (north ? 49.0 : 29.0)) / w, g = exp(-e * e) * min(1.0, 5.0 / w); c = mix(c, uHaze * 0.3, g * 0.8); c += (north ? vec3(1.0, 0.8, 0.55) : mix(vec3(0.3, 0.42, 1.0), vec3(1.0, 0.3, 0.55), 0.5 + 0.5 * sin(s * 0.012 + uTime * 0.12))) * g * 0.22 * uNight; }
    return c;
  }`;

/** Tileable ocean normal map built from random sine waves whose wave vectors are integer (hence seamless). */
function waveNormals(size: number, waves: number, seed: number): THREE.DataTexture {
  const w: number[][] = []; let s = seed; const rnd = (): number => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < waves; i++) { const k = 2 + Math.pow(rnd(), 1.7) * 26, a = (rnd() - 0.5) * 2.4 + 0.5; w.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), rnd() * 6.283, 1 / Math.pow(k, 1.12)]); }
  // Integer wave vectors make every phase a multiple of 2π/size, so one table per wave replaces millions of sines (size is a power of two)
  const d = new Uint8Array(size * size * 4), T = 6.283185 / size, mask = size - 1, table = w.map(([, , p, a]) => { const o = new Float32Array(size * 2); for (let i = 0; i < size; i++) { o[i] = Math.cos(i * T + p!) * a!; o[i + size] = Math.sin(i * T + p!) * a!; } return o; });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0, h = 0;
    for (let i = 0; i < w.length; i++) { const kx = w[i]![0]!, ky = w[i]![1]!, t = (kx * x + ky * y) & mask, tb = table[i]!, c = tb[t]!; dx += c * kx; dy += c * ky; h += tb[t + size]!; }
    const nx = -dx * 0.085, ny = -dy * 0.085, l = 1 / Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = l * 255; d[i + 3] = Math.max(0, Math.min(255, h * 60 + 128));
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Marmara Sea and Bosphorus: multi-scale animated normals, Fresnel environment reflection, depth/distance colour, foam at the quay. `gaps`: strips (from, to) that stay dry although they lie below the level of the sea; the second mesh leaves them out, for the places from which one can see them. */
export function createWater(depthField: (x: number, z: number) => number, gaps: readonly (readonly [number, number, number, number])[], half: number): [sea: THREE.Mesh, withGaps: THREE.Mesh] {
  // Fine cells around the camera, growing towards the horizon
  const line = [0]; for (let x = 0, d = 6; x < 6400; d = x < 480 ? 6 : d * 1.35) line.push((x += d)); const xs = [...line.slice(1).reverse().map((v) => -v), ...line], n = xs.length, pos: number[] = [], idx: number[] = [];
  for (const z of xs) for (const x of xs) pos.push(x, 0, z);
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const q = j * n + i; idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  // Red: distance to the nearest shore, 0…40 m, one texel per 6 m. Green: the same without the limit, up to 510 m, for the mirror image of the far shore
  const X0 = -3500, Z0 = -3402, W = 750, H = 697, C = 6, sd = new Uint8Array(W * H * 2), far = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, d = depthField(X0 + (i + 0.5) * C, Z0 + (j + 0.5) * C); sd[k * 2] = Math.round(Math.min(40, Math.max(0, d + 3)) * 6.375); far[k] = d <= 0 ? 0 : d < 39 ? d : 1e4; }
  const pass = (k: number, i: number, j: number, s: number): void => { let d = far[k]!; if (d === 0) return; for (const [a, b, w] of [[s, 0, 1], [0, s, 1], [s, s, 1.414], [-s, s, 1.414]] as const) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < W && y < H) d = Math.min(d, far[y * W + x]! + w * C); } far[k] = d; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) pass(j * W + i, i, j, -1); for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) pass(j * W + i, i, j, 1);
  for (let k = 0; k < far.length; k++) sd[k * 2 + 1] = Math.min(255, Math.floor(far[k]! / 2));
  const shore = new THREE.DataTexture(sd, W, H, THREE.RGFormat); shore.magFilter = shore.minFilter = THREE.LinearFilter; shore.unpackAlignment = 1; shore.needsUpdate = true;
  const tex = waveNormals(512, 70, 4242);
  const make = (cut: boolean): THREE.Mesh => { const m = new THREE.MeshStandardMaterial({ color: 0x0b3340, roughness: 0.1, metalness: 0 });
  if (cut) patch(m, 'gaps', (s) => { s.uniforms.uGap = { value: gaps.map((g) => new THREE.Vector4(...g)) }; s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uGap[${gaps.length}];`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    for (int i = 0; i < ${gaps.length}; i++) { vec2 d = uGap[i].zw - uGap[i].xy, w = vW.xz - uGap[i].xy; float l = length(d); d /= l; float a = dot(w, d); if (a > 0.0 && a < l && abs(w.x * d.y - w.y * d.x) < ${half.toFixed(2)}) discard; }`); });
  patch(m, 'water', (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uBoats: G.uBoats, uBoatV: G.uBoatV, uWave: { value: tex }, uNoise: G.uNoise, uShore: { value: shore }, uSky: G.uSky, uHaze: G.uHaze, uNight: G.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime; uniform sampler2D uShore;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vW = (modelMatrix * vec4(transformed, 1.0)).xyz; float sh = texture2D(uShore, (vW.xz - vec2(${X0}.0, ${Z0}.0)) / vec2(${W * C}.0, ${H * C}.0)).r * 40.0 - 3.0; float amp = smoothstep(0.0, 12.0, sh) * 0.14;
        float rise = (sin(vW.x * 0.11 + uTime * 0.8) + sin(vW.z * 0.17 - uTime * 0.95 + vW.x * 0.05) * 0.8) * amp; transformed.y += rise; vW.y += rise;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime; uniform sampler2D uWave; uniform sampler2D uNoise; uniform sampler2D uShore; uniform vec4 uBoats[2]; uniform vec2 uBoatV; uniform sampler2D uSky; uniform vec3 uHaze; uniform float uNight; float gDist; float gFoam;')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${MIRROR(`vec2(${X0}.0, ${Z0}.0)`, `vec2(${W * C}.0, ${H * C}.0)`)}`)
      .replace('#include <lights_fragment_maps>', `#ifdef USE_ENVMAP\niblIrradiance += getIBLIrradiance(geometryNormal);\n#endif\nradiance += seaMirror(geometryViewDir, geometryNormal); reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.1)); // a glitter path, not a second sun`)
      .replace('#include <map_fragment>', `
        gDist = length(vViewPosition); float vShore = texture2D(uShore, (vW.xz - vec2(${X0}.0, ${Z0}.0)) / vec2(${W * C}.0, ${H * C}.0)).r * 40.0 - 3.0;
        vec3 toDeep = mix(vec3(0.03, 0.062, 0.056), vec3(0.012, 0.042, 0.052), smoothstep(0.0, 22.0, vShore));
        diffuseColor.rgb = mix(toDeep, vec3(0.012, 0.045, 0.062), smoothstep(150.0, 900.0, gDist));
        float fn = texture2D(uNoise, vW.xz * 0.21 + vec2(uTime * 0.03, 0.0)).b, lace = fn * 0.55 + texture2D(uNoise, vW.zx * 0.83 - vec2(uTime * 0.05, uTime * 0.02)).b * 0.45;
        gFoam = smoothstep(1.7, 0.0, vShore + (fn - 0.5) * 2.6 + sin(uTime * 0.9 + vW.x * 0.2) * 0.25) * 0.55;
        for (int i = 0; i < 2; i++) { // ferry wake: churned water behind the stern, two bow arms, wash along the hull
          vec4 b = uBoats[i]; float v = i == 0 ? uBoatV.x : uBoatV.y; vec2 r = vW.xz - b.xy; if (v < 0.02 || dot(r, r) > 48000.0) continue;
          float c = cos(b.z), s = sin(b.z), al = r.x * s + r.y * c, d = max(0.0, -al), side = abs(r.x * c - r.y * s - clamp(b.w * d * d * 0.5, -60.0, 60.0)), back = -29.0 - al, n = 0.3 + 1.1 * fn, w = 4.6 + max(0.0, back) * 0.055, arm = 5.6 + (27.0 - al) * 0.3;
          float age = 1.0 - exp(-max(0.0, back) / 38.0), f = smoothstep(w, w * 0.3, side) * smoothstep(-1.5, 1.0, back) * exp(-max(0.0, back) / 60.0) * smoothstep(0.36 + 0.24 * age, 0.62 + 0.2 * age, lace + 0.07 * smoothstep(w, 0.0, side)) * (0.55 + 0.6 * fn); // foam tears into lace as it ages
          f = max(f, smoothstep(1.2 + (27.0 - al) * 0.02, 0.0, abs(side - arm)) * step(al, 27.0) * exp(-(27.0 - al) / 55.0) * 0.7 * n);
          f = max(f, smoothstep(7.4, 5.6, side) * smoothstep(29.5, 25.0, al) * smoothstep(-46.0, -26.0, al) * smoothstep(0.34, 0.6, lace) * 0.6); gFoam = max(gFoam, f * v);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.76, 0.76), clamp(gFoam, 0.0, 0.8));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.11, 0.3, smoothstep(10.0, 700.0, gDist)); roughnessFactor = mix(roughnessFactor, 0.9, clamp(gFoam, 0.0, 1.0));')
      .replace('#include <normal_fragment_maps>', `
        { vec2 p = vW.xz; float t = uTime;
          vec3 a = texture2D(uWave, p * 0.052 + vec2(t * 0.012, t * 0.017)).xyz * 2.0 - 1.0;
          vec3 b = texture2D(uWave, vec2(p.y, -p.x) * 0.021 + vec2(-t * 0.008, t * 0.007)).xyz * 2.0 - 1.0;
          vec3 c = texture2D(uWave, p * 0.17 + vec2(-t * 0.03, t * 0.021)).xyz * 2.0 - 1.0;
          vec3 d = texture2D(uWave, p * 0.0052 + vec2(t * 0.0016, -t * 0.002)).xyz * 2.0 - 1.0;
          float near = smoothstep(260.0, 8.0, gDist);
          vec3 e = texture2D(uWave, vec2(-p.y, p.x) * 0.41 + vec2(t * 0.05, t * 0.04)).xyz * 2.0 - 1.0;
          vec2 n = (a.xy * 0.42 + b.xy * 0.3) * mix(0.55, 1.0, near) + c.xy * 0.36 * near + e.xy * 0.2 * smoothstep(70.0, 5.0, gDist) + d.xy * 0.2;
          n *= 0.62 * mix(0.45, 1.0, smoothstep(0.0, 22.0, vShore + 6.0)); // calmer in the lee of the quay
          normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1.0, n.y)), 0.0)).xyz); }`);
  });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'sea'; mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.onBeforeRender = (_r, _s, cam) => { const p = cam.matrixWorld.elements; mesh.position.set(Math.round(p[12]! / 24) * 24, 0, Math.round(p[14]! / 24) * 24); mesh.updateMatrixWorld(); mesh.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld); };
  return mesh; };
  return [make(false), make(gaps.length > 0)];
}
