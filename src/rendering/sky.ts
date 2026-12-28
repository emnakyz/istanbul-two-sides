import * as THREE from 'three';
import { asset } from '../assets/loader';
import { clamp, lerp, smoothstep, wrapAngle } from '../core/rng';
import { G } from './materials';

export type Slot = 'morning' | 'noon' | 'golden' | 'sunset' | 'night';
interface SkyInfo { sunAzimuth: number; sunElevation: number; avgLuminance: number; }
/** Lighting keyframe. Azimuth 0 = south (+Z), 90 = east, -90 = west. */
interface Key { hour: number; slot: Slot; az: number; el: number; sun: number; color: number; env: number; exposure: number; fog: number; glow: number; density: number; night: number; }

const KEYS: Key[] = [
  { hour: 0, slot: 'night', az: 24, el: 42, sun: 0.22, color: 0xb4c6f0, env: 0.8, exposure: 1.3, fog: 0x1f1d26, glow: 0x2c2a36, density: 1.0, night: 1 },
  { hour: 5.3, slot: 'night', az: 24, el: 42, sun: 0.22, color: 0xb4c6f0, env: 0.8, exposure: 1.3, fog: 0x1f1d26, glow: 0x2c2a36, density: 1.0, night: 1 },
  { hour: 7, slot: 'morning', az: 78, el: 16, sun: 2.6, color: 0xffd2a0, env: 0.85, exposure: 0.86, fog: 0xa9b9c9, glow: 0xffd9ae, density: 1.35, night: 0.1 },
  { hour: 9, slot: 'morning', az: 62, el: 26, sun: 3.4, color: 0xffe3c2, env: 0.95, exposure: 0.88, fog: 0xaebfd0, glow: 0xffe2c0, density: 1.0, night: 0 },
  { hour: 11, slot: 'noon', az: 18, el: 52, sun: 4.2, color: 0xfff3e2, env: 1.0, exposure: 0.88, fog: 0xb4c6d8, glow: 0xdfe8f0, density: 0.8, night: 0 },
  { hour: 14.4, slot: 'noon', az: -14, el: 48, sun: 4.2, color: 0xfff0da, env: 1.0, exposure: 0.88, fog: 0xb4c6d8, glow: 0xe6e8e8, density: 0.8, night: 0 },
  { hour: 16.2, slot: 'golden', az: -40, el: 19, sun: 4.2, color: 0xffdab4, env: 1.0, exposure: 0.96, fog: 0xb0b7c2, glow: 0xffd9ae, density: 1.0, night: 0 },
  { hour: 17.6, slot: 'golden', az: -52, el: 11, sun: 3.7, color: 0xffc897, env: 1.0, exposure: 1.02, fog: 0xa5a9b3, glow: 0xffc48f, density: 1.1, night: 0.12 },
  { hour: 18.7, slot: 'sunset', az: -66, el: 5, sun: 1.7, color: 0xffab6c, env: 0.72, exposure: 1.12, fog: 0x767a88, glow: 0xf5a877, density: 0.95, night: 0.55 },
  { hour: 19.8, slot: 'night', az: 24, el: 42, sun: 0.22, color: 0xb4c6f0, env: 0.8, exposure: 1.3, fog: 0x1f1d26, glow: 0x2c2a36, density: 1.0, night: 1 },
  { hour: 24, slot: 'night', az: 24, el: 42, sun: 0.22, color: 0xb4c6f0, env: 0.8, exposure: 1.3, fog: 0x1f1d26, glow: 0x2c2a36, density: 1.0, night: 1 },
];
const VIEW_GAIN: Record<Slot, number> = { morning: 0.85, noon: 0.85, golden: 0.62, sunset: 0.6, night: 0.35 };
/** At night the leaves near lamps are lit orange instead. */
const LAMP_FIX = new THREE.Color(0.74, 1.05, 1.25);
const D = Math.PI / 180;
export const sunVector = (az: number, el: number, out: THREE.Vector3): THREE.Vector3 =>
  out.set(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));

/** Colour of the haze in a direction; the dome and the fog of the picture share it, so that a far shore never stands lighter than the sky behind it. */
export const HAZE = /* glsl */ `
  vec3 haze(vec3 d, vec3 fog, vec3 glow, vec3 sun, float low) {
    float s = dot(d, sun); return mix(fog * (1.0 - low * 0.4 * (0.5 - 0.5 * s)), glow, pow(max(s, 0.0), 6.0) * 0.8);
  }`;
/** Height above the horizon at which the moon of the night picture stands. */
const MOON = 17.4;
const DOME_FRAG = /* glsl */ `
  uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D uNoise; uniform float uMix; uniform float uRotA; uniform float uRotB; uniform float uGain;
  uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uSun; uniform vec3 uMoon; uniform vec3 uGround; uniform float uCloud; uniform float uIbl; uniform float uLow; uniform float uNightSky;
  varying vec3 vDir;
  ${HAZE}
  vec3 look(sampler2D t, vec3 d, float r) {
    float c = cos(r), s = sin(r); vec3 q = vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
    vec2 uv = vec2(atan(q.z, q.x) * 0.15915494 + 0.5, asin(clamp(q.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    return textureLod(t, uv, 0.0).rgb;
  }
  void main() {
    #ifdef PANORAMA
      float la = (vDir.x) * 3.14159265, el = vDir.y * 1.5707963; vec3 d = vec3(cos(la) * cos(el), sin(el), sin(la) * cos(el));
    #else
      vec3 d = normalize(vDir);
    #endif
    vec3 q = vec3(d.x, max(d.y, 0.004), d.z); q = normalize(q);
    vec3 c = mix(look(tA, q, uRotA), look(tB, q, uRotB), uMix);
    if (uIbl > 0.5) {
      c = min(c, vec3(7.0));                               // the sun disc is the directional light's job
      float l = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(vec3(l), c, 0.62); // streets are also lit by walls and paving: pure sky light would paint every shadow navy blue
      c = mix(c, vec3(0.96, 1.0, 1.05) * mix(0.36, 0.2, uNightSky) / uGain * (0.8 + 0.45 * max(d.y, 0.0)), uCloud * uCloud); // no sun or moon behind the clouds of the picture
      c = mix(uGround, c, smoothstep(-0.12, 0.04, d.y)) * uGain; // light bounced by streets and facades
    } else {
      c = c * c * (c * 0.305 + 0.683) + c * 0.012;         // sRGB → linear
      c = c / max(vec3(0.16), 1.0 - 0.84 * c);             // expand the tone-mapped highlights again
      c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.84) * uGain;
      if (uNightSky > 0.0) {                               // the picture shows an overexposed moon ten times too large: calm sky there, then a disc of half a degree
        float a = acos(clamp(dot(d, uMoon), -1.0, 1.0)) * 57.29578;
        float l = max(dot(c, vec3(0.3, 0.6, 0.1)), 1e-4), o = max(0.0, l - 0.035); vec3 calm = c / l * (min(l, 0.035) + o / (1.0 + o * 30.0)) * mix(0.75, 1.0, smoothstep(0.5, 5.0, a));
        calm += vec3(0.1, 0.105, 0.11) * exp(-a * 1.3) + vec3(1.25, 1.2, 1.08) * smoothstep(0.62, 0.54, a) * (0.72 + 0.4 * textureLod(uNoise, d.xy * 9.0, 0.0).g); c = mix(c, calm, uNightSky);
      }
      vec3 grey = uHorizon * (0.92 + 0.3 * max(d.y, 0.0));
      if (uCloud > 0.0) { vec2 p = q.xz / (q.y + 0.22); grey *= 0.84 + 0.3 * (textureLod(uNoise, p * 0.045, 0.0).r * 0.65 + textureLod(uNoise, p * 0.11, 0.0).g * 0.35); }
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * 0.75, uCloud);
      c = mix(c, min(c, uHorizon * 1.6), uCloud);          // overcast hides stars and bright gaps
      c = mix(c, grey, smoothstep(0.5, 0.92, uCloud));     // closed rain cloud: soft layers instead of the fair-weather heaps of the picture
      c = mix(c, haze(d, uHorizon, uGlow, uSun, uLow), exp(-max(d.y, 0.0) * 9.0) * 0.9);
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

export class Sky {
  readonly dome: THREE.Mesh;
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly state = { /** 1 while the sun is low: the sky opposite to it is darker. */ low: 0, sun: 1, env: 1, exposure: 1, density: 1, night: 0, color: new THREE.Color(), fog: new THREE.Color(), glow: new THREE.Color() };
  private readonly iblScene = new THREE.Scene();
  private readonly view: THREE.ShaderMaterial; private readonly ibl: THREE.ShaderMaterial;
  /** What the dome shows, as a panorama with mipmaps: the sea mirrors it. Not the image-based light, whose brightness is tuned for lighting. */
  private readonly pano = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  private readonly panoScene = new THREE.Scene(); private readonly panoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly drawn = [-99, -1];
  private readonly jpg = new Map<Slot, THREE.Texture>(); private readonly hdr = new Map<Slot, THREE.Texture>();
  private info!: Record<Slot, SkyInfo>;
  private pmrem!: THREE.PMREMGenerator; private target: THREE.WebGLRenderTarget | null = null;
  private bakedHour = -99; private bakedCloud = -1;
  cloud = 0; /** Takes the place of the sky as the light from everywhere (in a tunnel). */ indoors: THREE.Texture | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene) {
    const mk = (ibl: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      uniforms: {
        tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uRotA: { value: 0 }, uRotB: { value: 0 }, uGain: { value: 1 }, uCloud: { value: 0 }, uIbl: { value: ibl },
        uHorizon: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uGround: { value: new THREE.Color() }, uMoon: { value: new THREE.Vector3() }, uLow: { value: 0 }, uNightSky: { value: 0 }, uNoise: G.uNoise,
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: ibl < 0.5, toneMapped: false, fog: false,
    });
    this.view = mk(0); this.ibl = mk(1);
    const g = new THREE.SphereGeometry(50, 48, 32);
    this.dome = new THREE.Mesh(g, this.view); this.dome.frustumCulled = false; this.dome.renderOrder = 1000; this.dome.name = 'sky';
    const d2 = new THREE.Mesh(g, this.ibl); d2.frustumCulled = false; this.iblScene.add(d2);
    const flat = new THREE.ShaderMaterial({ uniforms: this.view.uniforms, defines: { PANORAMA: 1 }, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: DOME_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
    this.panoScene.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat), { frustumCulled: false })); G.uSky.value = this.pano.texture;
  }
  async load(): Promise<void> {
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.info = await asset.json<Record<Slot, SkyInfo>>('environments/skies.json');
    await Promise.all((['morning', 'noon', 'golden', 'sunset', 'night'] as Slot[]).map(async (s) => {
      const [j, h] = await Promise.all([asset.texture(`environments/${s}.jpg`), asset.hdr(`environments/${s}.hdr`)]);
      j.colorSpace = THREE.NoColorSpace; j.generateMipmaps = false; j.minFilter = THREE.LinearFilter; j.wrapS = THREE.RepeatWrapping;
      h.wrapS = THREE.RepeatWrapping; this.jpg.set(s, j); this.hdr.set(s, h);
    }));
    this.scene.add(this.dome);
  }
  /** Recomputes lighting for the given hour; re-bakes image-based light only when it changed noticeably. */
  update(hour: number): void {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1]!.hour <= hour) i++;
    const a = KEYS[i]!, b = KEYS[i + 1]!, t = clamp((hour - a.hour) / (b.hour - a.hour), 0, 1);
    const st = this.state, c = this.cloud;
    // Sun and moon never sweep across the sky into each other: dim, then swap.
    const swap = Math.abs(a.az - b.az) > 60 && (a.slot === 'night') !== (b.slot === 'night');
    const dir = swap ? (t < 0.5 ? a : b) : null;
    const az = dir ? dir.az : lerp(a.az, b.az, t), el = dir ? dir.el : lerp(a.el, b.el, t);
    st.sun = (dir ? dir.sun * Math.abs(t - 0.5) * 2 : lerp(a.sun, b.sun, t)) * (1 - 0.97 * c);
    sunVector(az, el, this.sunDir);
    st.color.set(a.color).lerp(new THREE.Color(b.color), t);
    st.night = lerp(a.night, b.night, t); const grey = c * (1 - st.night); // under a closed cloud the light comes from everywhere, and eyes and cameras open up
    st.env = lerp(a.env, b.env, t) * (1 + 0.3 * grey); st.exposure = lerp(a.exposure, b.exposure, t) * (1 + 0.32 * grey);
    st.density = lerp(a.density, b.density, t) * (1 + 1.1 * c); st.low = (1 - smoothstep(0.08, 0.36, this.sunDir.y)) * (1 - c);
    st.fog.set(a.fog).lerp(new THREE.Color(b.fog), t); st.glow.set(a.glow).lerp(new THREE.Color(b.glow), t);
    // At night low clouds carry the light of the city
    if (c > 0) { const l = st.fog.r * 0.3 + st.fog.g * 0.6 + st.fog.b * 0.1; const n = st.night * 1.6, g = new THREE.Color(l * 0.86 * (1 + n), l * 0.9 * (1 + n * 0.72), l * 0.95 * (1 + n * 0.45)); st.fog.lerp(g, c); st.glow.lerp(g, c); }
    G.uHaze.value.copy(st.fog); { const s = st.color, l = s.r * 0.2126 + s.g * 0.7152 + s.b * 0.0722; G.uSunFix.value.setRGB((l / s.r) ** 0.8, (l / s.g) ** 0.8, (l / s.b) ** 0.8).lerp(LAMP_FIX, smoothstep(0.5, 0.9, st.night)); }
    const mix = a.slot === b.slot ? 0 : smoothstep(0, 1, t);
    for (const [m, set] of [[this.view, this.jpg], [this.ibl, this.hdr]] as const) {
      const u = m.uniforms;
      u.tA!.value = set.get(a.slot)!; u.tB!.value = set.get(b.slot)!; u.uMix!.value = mix;
      u.uRotA!.value = wrapAngle((a.az - this.info[a.slot].sunAzimuth) * D); u.uRotB!.value = wrapAngle((b.az - this.info[b.slot].sunAzimuth) * D);
      // HDRIs come with arbitrary exposure: normalise the image-based light to one average luminance.
      const gain = (s: Slot): number => (m === this.view ? VIEW_GAIN[s] : (s === 'night' ? 0.2 : 0.36) / this.info[s].avgLuminance);
      u.uGain!.value = lerp(gain(a.slot), gain(b.slot), mix);
      (u.uHorizon!.value as THREE.Color).copy(st.fog); (u.uGlow!.value as THREE.Color).copy(st.glow);
      (u.uSun!.value as THREE.Vector3).copy(this.sunDir); u.uCloud!.value = c; u.uLow!.value = st.low;
      u.uNightSky!.value = (a.slot === 'night' ? 1 - mix : 0) + (b.slot === 'night' ? mix : 0); sunVector((a.slot === 'night' ? a : b).az, MOON, u.uMoon!.value as THREE.Vector3);
      (u.uGround!.value as THREE.Color).copy(st.color).multiplyScalar(0.05 * st.sun * Math.max(0.25, this.sunDir.y) + 0.05 * st.env).multiply(new THREE.Color(1, 0.95, 0.88)).add(new THREE.Color(0.11, 0.075, 0.045).multiplyScalar(st.night)); // at night the lit streets shine back
    }
    if (Math.abs(hour - this.drawn[0]!) > 0.01 || Math.abs(c - this.drawn[1]!) > 0.01) { const r = this.renderer, old = r.getRenderTarget(); r.setRenderTarget(this.pano); r.render(this.panoScene, this.panoCam); r.setRenderTarget(old); this.drawn[0] = hour; this.drawn[1] = c; }
    this.scene.environmentIntensity = st.env * 1.14;
    if (Math.abs(hour - this.bakedHour) > 0.16 || Math.abs(c - this.bakedCloud) > 0.08) {
      const rt = this.pmrem.fromScene(this.iblScene, 0, 0.1, 100, { size: 256 });
      this.target?.dispose(); this.target = rt;
      this.bakedHour = hour; this.bakedCloud = c;
    }
    this.scene.environment = this.target!.texture;
  }
}
