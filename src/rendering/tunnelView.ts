/**
 * Light and air of a road tunnel. Its walls have a material of their own that knows the two rows of lamps, the daylight at the portals and the headlights of the player, so it looks
 * the same whatever the sun outside does. This class also turns the light of everything else down behind a portal, lets the eye adapt, and says when the city above need not be drawn.
 * Works for any road with a `tube` (world/roads.ts); names, signs and places come from the plan.
 */
import * as THREE from 'three';
import { TUNNEL_SIGNS, coastField } from '../world/plan';
import { along, offsetPose, roadY, type Edge, type InTunnel, type RoadNetwork } from '../world/roads';
import { KIND, LAMPS, TUBE, TUBE_SIGNS, tubeMesh } from '../world/tunnel';
import { LAYER_TEXTURES, METRES } from '../world/layers';
import { cityTextures } from './cityMaterial';
import { clamp, damp, lerp, smoothstep } from '../core/rng';
import { G } from './materials';
import type { Sky } from './sky';

/** Metres behind a portal: the daylight outside turns into glare, and from here on the city is not drawn. */
const VEIL = [5, 34] as const, DARK = 36;
/** Total exposure inside, brightness of the lamps, of the tunnel in mirrors and on paint. */
const EXPOSURE = 1.02, LAMP = 1, ENV = 0.95;
/** Colour of the lamps. */
const TINT = new THREE.Color(1, 0.93, 0.83);
/** A thing that stands on the road and needs a shadow under it. */
export interface Standing { pos: THREE.Vector3; quat: THREE.Quaternion; width: number; length: number }

const SHADER = {
  vertexShader: /* glsl */ `
    attribute float aKind; attribute vec3 aAt; attribute vec3 aDir;
    varying vec3 vP; varying vec3 vN; varying vec3 vAt; varying vec3 vDir; varying vec2 vUv; flat varying float vKind;
    void main() { vP = position; vN = normal; vAt = aAt; vDir = aDir; vUv = uv; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp sampler2DArray;
    uniform sampler2DArray uColors; uniform sampler2DArray uNormals; uniform sampler2D uSigns; uniform sampler2D uNoise; uniform vec2 uEnds; uniform vec2 uSea; uniform vec3 uTint; uniform vec3 uDay; uniform float uSun; uniform float uWet;
    uniform vec3 uHeadP; uniform vec3 uHeadD; uniform float uHead;
    varying vec3 vP; varying vec3 vN; varying vec3 vAt; varying vec3 vDir; varying vec2 vUv; flat varying float vKind;
    float line(float x, float w, float px) { return clamp((w * 0.5 - abs(x)) / px + 0.5, 0.0, 1.0) * min(1.0, w / px); }
    float joint(float x, float step, float w, float px) { return line((fract(x / step + 0.5) - 0.5) * step, w, px); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      int k = int(vKind + 0.5); float s = vAt.x, h = vAt.z, side = vDir.z, x = ${TUBE.mid.toFixed(3)} + vAt.y * side; vec2 p = vAt.yz;
      vec3 A = normalize(vec3(vDir.x, 0.0, vDir.y)), R = vec3(-A.z, 0.0, A.x), N = normalize(vN), E = cameraPosition - vP; float far = length(E); vec3 V = E / far;
      vec2 fs = vec2(fwidth(s), fwidth(h)); float fx = fwidth(x), fu = max(fwidth(vUv.y), 1e-4), ins = min(s - uEnds.x, uEnds.y - s);
      float sea = smoothstep(uSea.x - 6.0, uSea.x + 30.0, s) * smoothstep(uSea.y + 6.0, uSea.y - 30.0, s), night = 1.0 - uSun;
      vec3 a = vec3(0.4), glow = vec3(0.0); float gloss = 0.0, sharp = 24.0, retro = 0.0; vec3 bump = vec3(0.0); float grain = texture2D(uNoise, vec2(s, vUv.y + x) * 0.047).g;
      if (k == ${KIND.road}) {
        vec2 q = vP.xz / ${METRES.asphalt.toFixed(1)}; a = texture(uColors, vec3(q, ${LAYER_TEXTURES.indexOf('asphalt')}.0)).rgb * 0.62; bump = texture(uNormals, vec3(q, ${LAYER_TEXTURES.indexOf('asphalt')}.0)).rgb * 2.0 - 1.0;
        float lane = min(abs(x - 3.2), abs(x - 6.6)), worn = exp(-pow((lane - 0.78) * 2.6, 2.0)); a *= (1.0 - 0.2 * worn) * (0.88 + 0.24 * grain); gloss = 0.05 + 0.05 * worn; sharp = 9.0;
        float gutter = line(x - 8.72, 0.16, fx); a = mix(a, vec3(0.055), gutter); a = mix(a, vec3(0.008), line(x - 8.72, 0.045, fx)); a *= 1.0 - 0.45 * smoothstep(1.0, 0.7, x);
        float paint = max(line(x - 1.25, 0.14, fx), line(x - 8.3, 0.14, fx)); float d = fract((s - uEnds.x) / 8.0) * 8.0; paint = max(paint, line(x - 4.9, 0.12, fx) * clamp((3.0 - d) / max(fs.x, 1e-3), 0.0, 1.0));
        a = mix(a, vec3(0.62, 0.61, 0.57) * (0.8 + 0.3 * grain), paint * 0.93); retro = paint * 0.25;
        float wet = uWet * smoothstep(34.0, 4.0, ins + 9.0 * (texture2D(uNoise, vP.xz * 0.06).r - 0.5)); a *= 1.0 - 0.45 * wet; gloss = mix(gloss, 0.5, wet); sharp = mix(sharp, 90.0, wet); bump *= 1.0 - wet * 0.8;
      } else if (k == ${KIND.kerb}) { float b = step(0.5, fract(s / 2.0)); a = mix(vec3(0.05), vec3(0.7), b); retro = 0.9 * b; }
      else if (k == ${KIND.walk}) { a = mix(vec3(0.45), texture(uColors, vec3(vP.xz / 2.5, ${LAYER_TEXTURES.indexOf('concrete')}.0)).rgb, 0.4) * 0.7 * (1.0 - 0.5 * joint(s, 2.5, 0.02, fs.x)); a = mix(a, vec3(0.75, 0.5, 0.06), line(x - 8.98, 0.1, fx)); }
      else if (k == ${KIND.base}) { a = vec3(0.16, 0.2, 0.22) * (0.85 + 0.3 * grain) * (1.0 - 0.5 * joint(s, 5.0, 0.02, fs.x)); a = mix(a, vec3(0.6, 0.6, 0.57), line(h - 0.86, 0.09, fs.y)); a *= 1.0 - 0.4 * smoothstep(0.35, 0.0, h); gloss = 0.03; }
      else if (k == ${KIND.panel}) { // enamelled panels, 1.5 m wide in two rows
        float t = hash(vec2(floor(s / 1.5 + 0.5), step(2.0, h) + side * 3.0)); a = vec3(0.66, 0.67, 0.64) * (0.94 + 0.09 * t); vec3 deep = mix(vec3(0.05, 0.27, 0.36), vec3(0.5, 0.66, 0.68), smoothstep(1.0, 2.9, h + 0.22 * sin(s * 0.13)));
        a = mix(a, deep, sea * 0.92); a *= 1.0 - 0.7 * max(joint(s, 1.5, 0.018, fs.x), line(h - 2.0, 0.018, fs.y)); gloss = 0.22; sharp = 70.0; a *= 0.9 + 0.14 * grain;
        // Three light lines rise and fall like the sea above
        for (int i = 0; i < 3; i++) { float f = float(i), y = 1.55 + 0.42 * f + (0.24 - 0.05 * f) * sin(s * (0.16 + 0.05 * f) + f * 1.9) + 0.07 * sin(s * 0.47 + f); glow += vec3(0.2, 0.75, 1.0) * line(h - y, 0.035 + 0.02 * f, fs.y * 1.3 + 0.008) * sea * (1.15 - 0.25 * f); }
      } else if (k == ${KIND.band}) { a = vec3(0.34, 0.36, 0.37); glow = mix(vec3(0.0), vec3(0.04, 0.36, 1.0) * 1.5, sea) * smoothstep(3.06, 3.1, h); gloss = 0.1; }
      else if (k == ${KIND.vault}) { // rings of concrete segments
        float ring = floor(s / 2.0), off = mod(ring, 2.0) * 0.9; a = mix(vec3(0.42), texture(uColors, vec3(vec2(s, vUv.y) / 2.5, ${LAYER_TEXTURES.indexOf('concrete')}.0)).rgb, 0.3) * vec3(0.47, 0.48, 0.5) * (0.82 + 0.16 * hash(vec2(ring, floor((vUv.y + off) / 1.8)))) * (0.8 + 0.4 * grain);
        float b = max(joint(s, 2.0, 0.03, fs.x), joint(vUv.y + off, 1.8, 0.03, fu)); vec2 hole = vec2((fract(s / 1.0) - 0.5), (fract((vUv.y + off) / 0.9) - 0.5) * 0.9); b = max(b, 0.7 * smoothstep(0.075, 0.05, length(hole)) * smoothstep(0.05, 0.015, fs.x)); a *= 1.0 - 0.62 * b; a = mix(a, a * vec3(0.72, 0.86, 1.05), sea);
      } else if (k == ${KIND.metal}) { a = vec3(0.28, 0.3, 0.31); gloss = 0.12; if (vUv.x > 8.0) { a = vec3(0.05); } }
      else if (k == ${KIND.niche}) { a = vec3(0.55, 0.62, 0.56); glow = vec3(0.42, 0.62, 0.48) * (0.5 + 0.35 * smoothstep(0.1, 2.4, h)); }
      else if (k == ${KIND.sign}) { vec4 t = texture2D(uSigns, vUv); a = t.rgb * 0.6; glow = pow(t.rgb, vec3(1.15)) * 1.35; }
      else if (k == ${KIND.lamp}) { a = vec3(0.8); glow = uTint * 7.5; }
      else if (k == ${KIND.retro}) { a = vUv.x > 0.5 ? vec3(0.9, 0.5, 0.05) : vec3(0.85, 0.87, 0.9); retro = 5.0; if (!gl_FrontFacing) N = -N; }
      if (dot(bump, bump) > 0.0) N = normalize(N + vec3(bump.x, 0.0, bump.y) * 0.5 * smoothstep(60.0, 5.0, far));

      // Two rows of lamps, each of them endless: the light of a row falls with the distance, not with its square; close to it single lamps show
      vec2 n = vec2(dot(N, R), N.y); vec3 Rv = reflect(-V, N); vec2 r = vec2(dot(Rv, R), Rv.y); float along = dot(Rv, A), lit = 0.0, shine = 0.0, zone = 1.0 + 1.7 * uSun * exp(-ins / 48.0), rl = length(r) + 1e-3;
      for (int i = 0; i < 2; i++) {
        vec2 l = vec2(i == 0 ? -${LAMPS.x.toFixed(2)} : ${LAMPS.x.toFixed(2)}, ${LAMPS.h.toFixed(2)}) - p; float d = length(l) + 0.12; vec2 u = l / d; float down = clamp(u.y * 1.15 + 0.16, 0.0, 1.0);
        float ph = (s - uEnds.x - ${(1.2 + LAMPS.len / 2).toFixed(2)}) * ${((2 * Math.PI) / LAMPS.step).toFixed(5)}, beat = 1.0 + 0.85 * exp(-d * 0.75) * cos(ph);
        lit += max(dot(n, u), 0.0) * down * beat / d;
        float t = d / rl, at = (s + along * t - uEnds.x - ${(1.2 + LAMPS.len / 2).toFixed(2)}) / ${LAMPS.step.toFixed(1)}, soft = 0.06 + 6.0 / sharp + fs.x * 0.2, on = smoothstep(${(LAMPS.len / 2 / LAMPS.step).toFixed(3)} + soft, ${(LAMPS.len / 2 / LAMPS.step).toFixed(3)} - soft, abs(fract(at + 0.5) - 0.5)); on = mix(on, ${(LAMPS.len / LAMPS.step).toFixed(2)}, smoothstep(0.35, 0.9, soft));
        shine += pow(max(dot(r / rl, u), 0.0), sharp) * on * step(0.0, u.y + 0.3);
      }
      float corner = (1.0 - 0.45 * exp(-max(h, 0.0) * 2.2) * step(0.5, abs(n.x))) * (1.0 - 0.3 * exp(-max(${TUBE.wide.toFixed(2)} - abs(p.x), 0.0) * 1.6) * step(0.5, n.y)), up = clamp(0.5 - 0.5 * N.y, 0.0, 1.0);
      vec3 light = uTint * zone * (lit * 1.95 + mix(0.24, 0.3, up) * corner);
      light += uTint * vec3(0.5, 0.75, 1.0) * sea * 0.12 * smoothstep(5.0, 0.0, abs(h - 3.0));
      // Daylight comes in through the portal, along the floor first
      vec3 out0 = s - uEnds.x < uEnds.y - s ? -A : A; light += uDay * (exp(-max(ins, 0.0) / 7.0) * 0.75 + 0.25 * exp(-max(ins, 0.0) / 26.0)) * (0.45 + 0.55 * max(dot(N, out0), 0.0) + 0.35 * max(N.y, 0.0));
      float fres = 0.35 + 0.65 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0); vec3 c = a * light * 0.9 + glow + uTint * zone * shine * gloss * fres * 5.0 * ${LAMP.toFixed(2)};
      if (uHead > 0.0) { vec3 l = uHeadP - vP; float d = length(l); l /= d; float cone = smoothstep(0.8, 0.985, dot(-l, uHeadD)); c += a * vec3(1.0, 0.95, 0.85) * uHead * cone * max(dot(N, l), 0.0) * 26.0 / (d * d + 30.0); c += (k == ${KIND.retro} ? a : vec3(0.8, 0.78, 0.7)) * retro * uHead * smoothstep(0.7, 0.96, dot(-l, uHeadD)) * 2.2 / (1.0 + d * d * 0.0011); }
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Everything written inside, on one picture: escape signs, phone and door of the recesses, lane signals, boards. The places are those of TUBE_SIGNS. */
function signs(half: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!, FONT = '"Segoe UI", "Trebuchet MS", Arial, sans-serif';
  const at = (n: keyof typeof TUBE_SIGNS): [number, number, number, number] => { const [a, b, d, e] = TUBE_SIGNS[n]; return [a * 1024 - 2, (1 - e) * 1024 - 2, (d - a) * 1024 + 4, (e - b) * 1024 + 4]; };
  const field = (n: keyof typeof TUBE_SIGNS, col: string, art: (w: number, h: number) => void): void => { const [x, y, w, h] = at(n); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = col; g.fillRect(0, 0, w, h); art(w, h); g.restore(); };
  const text = (s: string, x: number, y: number, px: number, max: number, col = '#fff'): void => { let k = px; do { g.font = `700 ${k}px ${FONT}`; k -= 2; } while (g.measureText(s).width > max && k > 10); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const runner = (x: number, y: number, k: number, dir: number): void => { g.save(); g.translate(x, y); g.scale(k * dir, k); g.fillStyle = g.strokeStyle = '#f4fff6'; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(12, -36, 9, 0, 7); g.fill(); const limb = (w: number, ...p: number[]): void => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); }; limb(15, 6, -20, -4, 6); limb(8, 4, -20, 22, -12, 34, -20); limb(8, 4, -20, -16, -20, -26, -6); limb(9, -4, 8, 16, 18, 14, 40); limb(9, -4, 8, -14, 24, -36, 28); g.restore(); };
  const arrow = (x: number, y: number, k: number, turn: number, col: string): void => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); g.fillStyle = col; g.beginPath(); for (const [a, b] of [[0, -44], [36, -4], [14, -4], [14, 44], [-14, 44], [-14, -4], [-36, -4]] as const) g.lineTo(a, b); g.fill(); g.restore(); };
  field('exitL', '#0b7a3f', () => { runner(186, 70, 1.1, -1); arrow(66, 64, 0.95, -Math.PI / 2, '#f4fff6'); }); field('exitR', '#0b7a3f', () => { runner(70, 70, 1.1, 1); arrow(190, 64, 0.95, Math.PI / 2, '#f4fff6'); });
  field('sos', '#e8661a', () => { text('SOS', 64, 46, 54, 116); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(34, 82, 60, 14, 7); g.fill(); g.fillRect(34, 88, 16, 18); g.fillRect(78, 88, 16, 18); }); field('man', '#0b7a3f', () => runner(58, 70, 1.25, 1));
  field('go', '#07090a', () => arrow(64, 64, 1.15, 0, '#2bff7a')); field('limit', '#0a0c0d', () => { g.lineWidth = 13; g.strokeStyle = '#ff2a20'; g.fillStyle = '#f6f6f2'; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.fill(); g.stroke(); text('70', 64, 68, 58, 80, '#111'); });
  field('fire', '#c2161a', () => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(44, 40, 34, 66, 10); g.fill(); g.fillRect(54, 26, 14, 14); g.lineWidth = 7; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(66, 30); g.quadraticCurveTo(98, 30, 96, 66); g.stroke(); });
  field('phone', '#cfd6d0', (w, h) => { g.fillStyle = '#aab4ae'; g.fillRect(0, h - 26, w, 26); g.fillStyle = '#e8661a'; g.beginPath(); g.roundRect(24, 26, 104, 190, 8); g.fill(); g.fillStyle = '#23292b'; g.fillRect(40, 72, 72, 84); g.fillStyle = '#eef2ef'; g.beginPath(); g.roundRect(52, 82, 16, 62, 7); g.fill(); g.fillRect(78, 92, 24, 26); text('SOS', 76, 50, 34, 92); g.fillStyle = '#ffe28a'; g.beginPath(); g.arc(90, 136, 6, 0, 7); g.fill(); text('ACİL TELEFON', 76, 184, 18, 94); g.fillStyle = '#b3151a'; g.beginPath(); g.roundRect(154, 26, 94, 190, 8); g.fill(); g.fillStyle = '#e9efee'; g.fillRect(166, 58, 70, 146); g.fillStyle = '#c2161a'; for (const x of [184, 218]) { g.beginPath(); g.roundRect(x - 12, 104, 24, 84, 9); g.fill(); g.fillRect(x - 5, 88, 10, 18); } text('YANGIN', 201, 42, 20, 86); });
  field('door', '#c9d2cc', (w, h) => { g.fillStyle = '#aab4ae'; g.fillRect(0, h - 14, w, 14); g.fillStyle = '#075c30'; g.fillRect(58, 34, 156, h - 44); g.fillStyle = '#0d8f4c'; g.fillRect(68, 44, 136, h - 60); g.fillStyle = '#dfe7e3'; g.fillRect(76, 150, 120, 9); runner(134, 104, 1.05, 1); g.fillStyle = '#0b7a3f'; g.fillRect(58, 4, 156, 26); text('KAÇIŞ YOLU', 136, 18, 20, 146); });
  const board = (n: keyof typeof TUBE_SIGNS, s: string, col = '#0b5c33', way = true): void => field(n, col, (w, h) => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 14); g.stroke(); if (way) arrow(58, h / 2, 0.78, 0, '#fff'); text(s, way ? w / 2 + 32 : w / 2, h / 2 + 2, 54, way ? w - 150 : w - 50); });
  TUNNEL_SIGNS.half.forEach((s, i) => board(i ? 'half1' : 'half0', `${s}   ${Math.round(half / 50) * 50} m`)); TUNNEL_SIGNS.exits.forEach((s, i) => board(i ? 'out1' : 'out0', s)); board('radio', 'FARLARI YAK  ·  MESAFEYİ KORU', '#0d4a94', false);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class TunnelView {
  readonly group = new THREE.Group(); private readonly edge: Edge | undefined; private readonly parts: { mesh: THREE.Mesh; side: number; from: number; to: number }[] = []; private readonly veils: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; side: number; s: number }[] = [];
  private readonly mat: THREE.ShaderMaterial; private readonly roofs: THREE.Mesh[] = []; private readonly shades: THREE.InstancedMesh; private env: THREE.Texture | null = null; private readonly mouths: { x: number; z: number }[] = [];
  /** Metres the camera is behind the nearer portal, 0 outside; 0…1 how much of the tunnel's own light and air it is in; and whether the city above is left out. */
  inside = 0; mix = 0; dark = false; /** 0…1, follows `mix` like an eye. */ private eye = 0; /** 0…1: how far walls and roof close off the sounds of the city. */ closed = 0; /** Lamps closest to the camera, for the lights that shine on cars. */ readonly lamps = Array.from({ length: 8 }, () => new THREE.Vector3());

  constructor(private readonly net: RoadNetwork) {
    const e = (this.edge = net.edges.find((q) => q.road.tube)); this.group.name = 'tunnel'; this.group.matrixAutoUpdate = false;
    const [p0, p1] = e?.road.tube ?? [0, 0]; let w0 = 1e6, w1 = -1e6; if (e) for (let s = p0; s < p1; s += 5) { const p = along(e, s); if (coastField(p.x, p.z) > 0) { w0 = Math.min(w0, s); w1 = Math.max(w1, s); } }
    this.mat = new THREE.ShaderMaterial({ ...SHADER, uniforms: { ...cityTextures(), uNoise: G.uNoise, uWet: G.uWet, uSigns: { value: null }, uEnds: { value: new THREE.Vector2(p0, p1) }, uSea: { value: new THREE.Vector2(w0, w1) }, uTint: { value: TINT.clone() }, uDay: { value: new THREE.Color() }, uSun: { value: 0 }, uHeadP: { value: new THREE.Vector3() }, uHeadD: { value: new THREE.Vector3(0, 0, 1) }, uHead: { value: 0 } } }); this.mat.name = 'tunnel';
    this.shades = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vQ; varying vec2 vB; void main() { vec2 z = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vQ = position.xz * z; vB = z * 0.5 - 0.8; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vQ; varying vec2 vB; void main() { vec2 d = abs(vQ) - vB; float e = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0), f = 1.0 - smoothstep(-0.55, 0.8, e); gl_FragColor = vec4(vec3(1.0 - 0.72 * f * f), 1.0); }' }), 64); Object.assign(this.shades, { frustumCulled: false, count: 0, renderOrder: 1, name: 'tunnel shades' }); this.group.add(this.shades);
    if (!e) return;
    this.mat.uniforms.uSigns!.value = signs((p1 - p0) / 2 + 60);
    for (const q of tubeMesh(net)) {
      const g = new THREE.BufferGeometry(), nk = new THREE.InterleavedBuffer(q.nor, 4); g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nk, 3, 0, true)); g.setAttribute('aKind', new THREE.InterleavedBufferAttribute(nk, 1, 3, false)); g.setAttribute('aAt', new THREE.BufferAttribute(q.at, 3)); g.setAttribute('uv', new THREE.BufferAttribute(q.uv, 2)); g.setAttribute('aDir', new THREE.BufferAttribute(q.dir, 4, true)); g.setIndex(new THREE.BufferAttribute(q.idx, 1));
      const [x, y, z, r] = q.sphere; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); const mesh = new THREE.Mesh(g, this.mat); mesh.matrixAutoUpdate = false; mesh.name = 'tube'; this.group.add(mesh); this.parts.push({ mesh, side: q.side, from: q.from, to: q.to });
    }
    // The bright opening as it looks from far inside, and a lid that keeps the sun off cars behind the portal while the camera is still outside
    const P = (s: number, off: number, h: number): readonly [number, number, number] => { const q = offsetPose(along(e, s), off); return [q[0], roadY(e, s, 0, 0) + h, q[1]]; };
    for (const [i, s] of [p0, p1].entries()) {
      for (const side of [1, -1]) { const v: number[] = [], z = s + (i ? -0.06 : 0.06), q = [P(z, 0, -0.3), P(z, side * (2 * TUBE.mid + 0.3), -0.3), P(z, side * (2 * TUBE.mid + 0.3), TUBE.crown + 0.3), P(z, 0, TUBE.crown + 0.3)]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k]!); // reaches into the walls on every side
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeBoundingSphere(); const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }), mesh = new THREE.Mesh(g, mat); mesh.name = 'daylight'; mesh.visible = false; mesh.renderOrder = 900; this.group.add(mesh); this.veils.push({ mesh, mat, side, s }); }
      const v: number[] = [], f = i ? -1 : 1; for (let d = 0; d < Math.min(130, (p1 - p0) / 2); d += 10) { const q = [P(s + f * d, -10.6, 7), P(s + f * d, 10.6, 7), P(s + f * (d + 10), 10.6, 7), P(s + f * (d + 10), -10.6, 7)]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(...q[k]!); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); const lid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false })); lid.castShadow = true; lid.name = 'tunnel lid'; this.group.add(lid); this.roofs.push(lid);
      const m = along(e, s); this.mouths.push({ x: m.x, z: m.z });
    }
  }
  /** Light of the lamps as a mirror sees it; made once, before the first picture. */
  bake(renderer: THREE.WebGLRenderer): void {
    const s = new THREE.Scene(), box = (w: number, h: number, d: number, x: number, y: number, c: number, k = 1): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, 0); s.add(m); };
    box(10, 0.1, 90, 0, -1.2, 0x2a2b2c); for (const x of [-4.9, 4.9]) { box(0.1, 3, 90, x, 0.4, 0x9a9c97); box(0.1, 3.2, 90, x, 3.4, 0x3c3e40); } box(10, 0.1, 90, 0, 5.4, 0x2c2e30); for (const x of [-LAMPS.x, LAMPS.x]) box(0.5, 0.05, 90, x, 4.8, 0xffeed6, 13);
    const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0, 0.1, 100, { size: 256 }); this.env = t.texture; p.dispose(); s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
  /** Metres to the nearer portal in the open. */
  portal(x: number, z: number): number { return Math.min(Infinity, ...this.mouths.map((m) => Math.hypot(m.x - x, m.z - z))); }

  /** After the sky has been worked out for this hour: blends its light with that of the tunnel for a camera at this place. */
  update(cam: THREE.PerspectiveCamera, dt: number, sky: Sky, scene: THREE.Scene, standing: readonly Standing[]): void {
    const p = cam.position, q = this.net.tunnelAt(p.x, p.z, p.y), st = sky.state, e = this.edge; if (!e) return;
    this.inside = Math.max(0, q?.deep ?? 0); const v = smoothstep(VEIL[0], VEIL[1], this.inside); this.mix = v; this.dark = this.inside > DARK;
    // The eye needs about two seconds; under the slats it has already begun
    const goal = q ? smoothstep(-14, 16, q.deep) : 0; this.eye = dt > 0.25 ? goal : damp(this.eye, goal, 1.9, dt);
    this.closed = q ? smoothstep(-22, 18, q.deep) : 0; const u = this.mat.uniforms, sun = clamp(st.sun / 3.4, 0, 1), day = clamp(st.env * (1 - 0.86 * st.night), 0, 2); (u.uDay!.value as THREE.Color).copy(st.fog).multiplyScalar(1.5 * day); u.uSun!.value = clamp(0.25 * day + 0.75 * sun, 0, 1) * (1 - st.night);
    const near = this.inside > 0 ? 0 : this.portal(p.x, p.z), show = this.inside > 0 || near < 420, sideOf = q && this.inside > 0 ? (q.off < 0 ? -1 : 1) : 0; this.group.visible = show; if (!show) { this.boost = 1 + (this.eye > 0.01 ? this.eye * (EXPOSURE / st.exposure - 1) : 0); sky.dome.visible = true; sky.indoors = null; scene.environmentRotation.y = 0; return; }
    for (const m of this.parts) m.mesh.visible = sideOf ? m.side === sideOf && m.from < q!.s + 760 && m.to > q!.s - 760 : Math.min(m.from - e.road.tube![0], e.road.tube![1] - m.to) < 470 && Math.hypot(m.mesh.geometry.boundingSphere!.center.x - p.x, m.mesh.geometry.boundingSphere!.center.z - p.z) < (near < 200 ? 640 : 300);
    for (const m of this.veils) { const mine = q && this.inside > 0 && m.side === sideOf, other = mine && Math.abs(q.s - m.s) > this.inside + 1; m.mesh.visible = !!mine && (v > 0.01 || !!other); if (m.mesh.visible) { m.mat.opacity = other ? 1 : v; m.mat.color.copy(st.fog).lerp(st.glow, 0.3).multiplyScalar(lerp(3.2, 1.1, st.night)); } }
    for (const l of this.roofs) l.visible = !this.dark;
    if (this.inside > 0) {
      const t = along(e, q!.s); scene.environmentRotation.y = this.dark ? Math.atan2(t.tx, t.tz) : 0; sky.indoors = this.dark ? this.env : null; const beat = 0.94 + 0.12 * Math.cos(((q!.s - e.road.tube![0] - 2) * 2 * Math.PI) / LAMPS.step);
      scene.environmentIntensity = lerp(scene.environmentIntensity, ENV * beat, smoothstep(0, DARK, this.inside)); st.sun *= 1 - smoothstep(4, VEIL[1], this.inside); st.low *= 1 - v;
      st.fog.lerp(AIR, v); st.glow.lerp(AIR, v); st.density = lerp(st.density, 2.3, v); this.light(e, q!);
    } else { scene.environmentRotation.y = 0; sky.indoors = null; }
    sky.dome.visible = !this.dark; this.boost = lerp(1, EXPOSURE / st.exposure, this.eye);
    // Soft shadows below everything that stands in the tube: the lamps hang above it in two rows
    let n = 0; for (const o of standing) { if (n >= 64) break; const w = this.net.tunnelAt(o.pos.x, o.pos.z, o.pos.y + 0.3); if (!w || w.deep < 0) continue; M.compose(S.set(0, 0.035, 0).applyQuaternion(o.quat).add(o.pos), o.quat, F.set(o.width + 1.1, 1, o.length + 1.1)); this.shades.setMatrixAt(n++, M); } this.shades.count = n; this.shades.visible = n > 0; this.shades.instanceMatrix.needsUpdate = true;
  }
  boost = 1;
  /** The eight lamps closest to the camera, a little ahead of it. */
  private light(e: Edge, q: InTunnel): void { const p0 = e.road.tube![0] + 1.2 + LAMPS.len / 2, i0 = Math.round((q.s - p0) / LAMPS.step), sd = q.off < 0 ? -1 : 1; this.lamps.forEach((v, i) => { const s = p0 + (i0 + (i >> 1) * 2 - 3) * LAMPS.step, o = offsetPose(along(e, s), sd * TUBE.mid + (i % 2 ? LAMPS.x : -LAMPS.x)); v.set(o[0], roadY(e, s, 0, 0) + LAMPS.h - 0.1, o[1]); }); }
  /** Headlights of the driven car, 0 when they are off. */
  headlight(pos: THREE.Vector3, to: THREE.Vector3, on: number): void { const u = this.mat.uniforms; u.uHead!.value = on; if (on) { (u.uHeadP!.value as THREE.Vector3).copy(pos); (u.uHeadD!.value as THREE.Vector3).copy(to).sub(pos).normalize(); } }
  dispose(): void { for (const m of [...this.parts.map((q) => q.mesh), ...this.veils.map((q) => q.mesh), ...this.roofs, this.shades]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } (this.mat.uniforms.uSigns!.value as THREE.Texture | null)?.dispose(); this.shades.dispose(); this.env?.dispose(); this.group.removeFromParent(); }
}
const AIR = new THREE.Color(0.085, 0.082, 0.075), M = new THREE.Matrix4(), S = new THREE.Vector3(), F = new THREE.Vector3();
