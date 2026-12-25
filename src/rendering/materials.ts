import * as THREE from 'three';
import { asset } from '../assets/loader';
import { LANDMARKS } from '../world/plan';

/** Uniforms shared by every patched material. */
export const G = {
  /** Moving ships for the wake: x, z, heading, turn per metre; speed 0…1. */
  uBoats: { value: [new THREE.Vector4(0, 9999), new THREE.Vector4(0, 9999)] }, uBoatV: { value: new THREE.Vector2() },
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, /** Drops falling now; the ground stays wet longer. */ uRain: { value: 0 },
  /** The visible sky as a small panorama, its haze colour, and what turns the colour of the sun half way back to white (leaves would be mustard at sunset). */
  uSky: { value: null as THREE.Texture | null }, uHaze: { value: new THREE.Color() }, uSunFix: { value: new THREE.Color(1, 1, 1) },
  /** Distance from the camera to the player; plants closer than that open up in the middle of the view. */
  uClear: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
};

/** Axis of the suspension bridge for shaders: Asian tower, direction to the European one, distance between them. */
export const BRIDGE_LINE = ((): { x: number; z: number; dx: number; dz: number; span: number } => {
  const at = (id: string): { x: number; z: number } => LANDMARKS.find((l) => l.id === id)!, a = at('kule-asya'), b = at('kule-avrupa'), l = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: a.x, z: a.z, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, span: l };
})();

type Shader = THREE.WebGLProgramParametersWithUniforms;
type Patch = { key: string; fn: (s: Shader) => void };
const patches = new WeakMap<THREE.Material, Patch[]>();

/** Compose several onBeforeCompile patches on one material without them overwriting each other. */
export function patch(m: THREE.Material, key: string, fn: (s: Shader) => void): void {
  let list = patches.get(m);
  if (!list) {
    list = []; patches.set(m, list);
    const l = list;
    m.onBeforeCompile = (s) => { for (const p of l) p.fn(s); };
    m.customProgramCacheKey = () => l.map((p) => p.key).join('+');
  }
  if (!list.some((p) => p.key === key)) { list.push({ key, fn }); m.needsUpdate = true; }
}

/** Tileable value-noise texture: R low, G mid, B high frequency. */
export function makeNoise(size = 256): THREE.DataTexture {
  const d = new Uint8Array(size * size * 4);
  const layer = (period: number, seed: number): Float32Array => {
    const g = new Float32Array(period * period);
    let s = seed; for (let i = 0; i < g.length; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; g[i] = ((s >>> 8) & 0xffff) / 65535; }
    const o = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * period, fy = (y / size) * period, ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (a: number, b: number): number => g[(b % period) * period + (a % period)]!;
      o[y * size + x] = (v(ix, iy) * (1 - sx) + v(ix + 1, iy) * sx) * (1 - sy) + (v(ix, iy + 1) * (1 - sx) + v(ix + 1, iy + 1) * sx) * sy;
    }
    return o;
  };
  const fbm = (p: number, s: number): Float32Array => {
    const a = layer(p, s), b = layer(p * 2, s + 7), c = layer(p * 4, s + 19), d2 = layer(p * 8, s + 31);
    return a.map((v, i) => v * 0.5 + b[i]! * 0.26 + c[i]! * 0.15 + d2[i]! * 0.09);
  };
  const r = fbm(4, 11), g = fbm(8, 97), b = fbm(24, 333);
  for (let i = 0; i < size * size; i++) { d[i * 4] = r[i]! * 255; d[i * 4 + 1] = g[i]! * 255; d[i * 4 + 2] = b[i]! * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const WORLD_VARYING = (s: Shader): void => {
  if (s.vertexShader.includes('vWPos')) return;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec4 wp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvWPos = (modelMatrix * wp).xyz; }');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;');
};

/** Large-scale colour/roughness variation, optional anti-tiling, and rain wetness for ground surfaces. */
export function patchSurface(m: THREE.MeshStandardMaterial, o: { amp: number; antiTile?: boolean; ground?: boolean }): void {
  // Amounts are uniforms, not constants: every material of a kind then shares one compiled program
  patch(m, `surf${o.antiTile ? 'a' : ''}${o.ground ? 'g' : ''}`, (s) => {
    WORLD_VARYING(s); s.uniforms.uAmp = { value: o.amp };
    s.uniforms.uNoise = G.uNoise; s.uniforms.uWet = G.uWet;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; uniform float uWet; uniform float uAmp; float gMacro; float gPuddle;')
      .replace('#include <map_fragment>', `
        vec2 nUv = ${o.ground ? 'vWPos.xz' : 'vec2(vWPos.x + vWPos.z, vWPos.y * 1.7)'};
        gMacro = texture2D(uNoise, nUv * 0.011).r * 0.6 + texture2D(uNoise, nUv * 0.057).g * 0.4;
        ${o.antiTile ? `#ifdef USE_MAP
          vec4 tA = texture2D(map, vMapUv);
          vec4 tB = texture2D(map, vec2(vMapUv.y, -vMapUv.x) * 0.61 + 0.37);
          diffuseColor *= mix(tA, tB, smoothstep(0.42, 0.58, texture2D(uNoise, nUv * 0.03).g));
        #endif` : '#include <map_fragment>'}
        diffuseColor.rgb *= mix(1.0 - uAmp, 1.0 + uAmp * 0.75, smoothstep(0.25, 0.75, gMacro));
        gPuddle = 0.0;
        ${o.ground ? `gPuddle = uWet * smoothstep(0.56, 0.6, texture2D(uNoise, nUv * 0.035).r + (texture2D(uNoise, nUv * 0.21).b - 0.5) * 0.08);
        diffuseColor.rgb *= 1.0 - uWet * (0.38 + 0.15 * gPuddle);` : 'diffuseColor.rgb *= 1.0 - uWet * 0.12;'}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * mix(0.9, 1.08, gMacro), 0.05, 1.0);
        ${o.ground ? 'roughnessFactor = mix(roughnessFactor, mix(0.34, 0.04, gPuddle), uWet * 0.9);' : 'roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.6, uWet);'}`);
    if (o.ground) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(vNormal), gPuddle * 0.92));');
  });
}

/** Wind sway for foliage; amplitude grows with height above the instance origin. */
export function patchWind(m: THREE.Material, amp: number, leaf = 0x7a9a4a): void {
  const tint = new THREE.Color(leaf); tint.multiplyScalar(1 / (tint.r * 0.2126 + tint.g * 0.7152 + tint.b * 0.0722)); // brightness 1: only the hue counts
  patch(m, /^leaves/.test(m.name) ? 'windleaf' : 'wind', (s) => {
    s.uniforms.uTime = G.uTime; s.uniforms.uSway = { value: amp };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
        #endif
        float h = max(position.y - 1.0, 0.0) * uSway;
        transformed.x += sin(uTime * 1.1 + ph + position.y * 0.35) * h + sin(uTime * 3.7 + ph + position.x * 2.1) * h * 0.22;
        transformed.z += cos(uTime * 0.9 + ph * 1.3 + position.y * 0.3) * h * 0.8 + cos(uTime * 4.1 + position.z * 2.3) * h * 0.2; }`);
    // Plants have no camera collision, so they dissolve right at the lens and between the lens and the player
    s.uniforms.uClear = G.uClear;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uClear;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float nd = length(vViewPosition), lim = mix(1.3, max(1.3, uClear), smoothstep(0.75, 0.45, length(vViewPosition.xy) / max(vViewPosition.z, 0.01)));
          if (nd < lim && nd < lim * (0.9 + 0.1 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))))) discard; }`);
    // Leaf cards are lit by the crown normal from both sides; flipping it would blacken every card seen from behind
    if (/^leaves/.test(m.name)) {
      s.uniforms.uLeaf = { value: tint }; s.uniforms.uSunFix = G.uSunFix;
      // Real leaves reflect about a tenth of the light: keep the photo's detail, bound its brightness, pull its hue to the species
      s.fragmentShader = s.fragmentShader.replace('uniform float uClear;', 'uniform float uClear; uniform vec3 uLeaf; uniform vec3 uSunFix;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n// A card facing away has no view angle: it would mirror the bright sky and turn white by day, orange at sunset\nmaterial.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Light goes through leaves and from leaf to leaf: a crown is never black on the shaded side
        reflectedLight.indirectDiffuse *= 1.7;
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.03 + 0.05 * max(0.0, -dot(geometryNormal, directionalLights[0].direction)));
        #endif
        reflectedLight.directDiffuse *= uSunFix; // only sun and lamps: on the light of the blue sky it would turn shaded leaves teal`).replace('#include <map_fragment>', '#include <map_fragment>\n{ float lf = max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-3); diffuseColor.rgb = mix(diffuseColor.rgb / lf, uLeaf, diffuseColor.r > diffuseColor.g ? 0.0 : 0.85) * 0.2 * lf / (lf + 0.12); }');
    }
  });
}

/** Emission driven by the per-vertex `aExtra` value: 0 = never, 0..1 = lights up once night passes the value, 2 = always at dusk. */
export function patchNightGlow(m: THREE.MeshStandardMaterial, strength: number, useMap = true): void {
  patch(m, `glow${useMap}`, (s) => {
    s.uniforms.uNight = G.uNight; s.uniforms.uGlow = { value: strength };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aExtra; varying float vExtra;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvExtra = aExtra;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform float uGlow; varying float vExtra;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float on = vExtra > 1.5 ? smoothstep(0.15, 0.4, uNight) : (vExtra > 0.001 ? smoothstep(vExtra, vExtra + 0.05, uNight * 0.62) : 0.0);
          vec3 tint = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.92, 0.8), fract(vExtra * 37.0));
          totalEmissiveRadiance += ${useMap ? 'pow(diffuseColor.rgb, vec3(0.8))' : 'vec3(1.0)'} * tint * on * uGlow; }`);
  });
}

/** Exporters add physical extensions nobody can see here; the plain standard shader compiles faster and is cheaper per pixel. */
export function plain(m: THREE.Material): THREE.MeshStandardMaterial {
  if (!(m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return m as THREE.MeshStandardMaterial;
  const s = new THREE.MeshStandardMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(s, m as THREE.MeshStandardMaterial); return s;
}

interface TexInfo { metres: number }
const TEX_BASE = 'textures/';

export class MaterialLibrary {
  readonly all: THREE.Material[] = [];
  private info: Record<string, TexInfo> = {};
  anisotropy = 8;
  private readonly cache = new Map<string, THREE.Texture>();

  async init(): Promise<void> {
    this.info = await asset.json<Record<string, TexInfo>>(TEX_BASE + 'textures.json');
    G.uNoise.value = makeNoise();
  }
  has(id: string): boolean { return id in this.info; }

  private async tex(id: string, kind: 'color' | 'normal' | 'arm'): Promise<THREE.Texture> {
    const k = `${id}/${kind}`;
    let t = this.cache.get(k);
    if (!t) {
      t = await asset.texture(`${TEX_BASE}${id}/${kind}.jpg`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.anisotropy;
      t.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      const m = this.info[id]?.metres ?? 2; t.repeat.set(1 / m, 1 / m);
      this.cache.set(k, t);
    }
    return t;
  }

  /** PBR material whose UVs are metric (1 uv = 1 m). */
  async pbr(id: string, o: { color?: number; normal?: number; rough?: number; amp?: number; antiTile?: boolean; ground?: boolean; scale?: number; env?: number; matte?: boolean; slabs?: number } = {}): Promise<THREE.MeshStandardMaterial> {
    const [map, normalMap, arm] = await Promise.all([this.tex(id, 'color'), this.tex(id, 'normal'), this.tex(id, 'arm')]);
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, aoMap: arm, vertexColors: true, color: o.color ?? 0xffffff, roughness: o.rough ?? 1, metalness: 0 });
    // aoMap samples the second UV set by default; reuse the first one.
    arm.channel = 0; m.aoMapIntensity = 0.9;
    m.normalScale.setScalar(o.normal ?? 1);
    m.envMapIntensity = o.env ?? 1;
    if (o.scale) for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap'] as const) { const c = m[k]!.clone(); c.repeat.multiplyScalar(1 / o.scale); m[k] = c; }
    patchSurface(m, { amp: o.amp ?? 0.16, antiTile: o.antiTile, ground: o.ground });
    if (o.matte) patch(m, 'matte', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.12; material.specularColorBlended *= 0.5;'); });
    if (o.slabs) patch(m, 'slabs', (s) => { s.uniforms.uSlab = { value: o.slabs }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSlab;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vWPos.xz / uSlab, c = floor(q), e = abs(fract(q) - 0.5), w = fwidth(q); float j = max(smoothstep(0.494 - w.x, 0.494 + w.x, e.x), smoothstep(0.494 - w.y, 0.494 + w.y, e.y));
        diffuseColor.rgb *= (0.88 + 0.16 * fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453)) * (1.0 - 0.45 * j * clamp(1.0 - max(w.x, w.y) * 2.0, 0.0, 1.0)); }`); });
    this.all.push(m); m.name = id;
    return m;
  }
  add<T extends THREE.Material>(m: T): T { this.all.push(m); return m; }
}
