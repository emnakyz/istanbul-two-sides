/** One physically based material for every opaque city surface: textures live in two arrays, shading parameters in a per-layer table. */
import * as THREE from 'three';
import { BRIDGE_LINE, G, patch } from './materials';
import { LANDMARKS, heightAt } from '../world/plan';
import { FLAG, LAYER_TEXTURES, METRES, SURFACES, SURFACE_NAMES, type Surface } from '../world/layers';
import { emptyRooms, loadRooms, ROOM, ROOM_GRID } from '../world/interiors';

const B = BRIDGE_LINE, f = (v: number): string => v.toFixed(4), STEEL = SURFACE_NAMES.indexOf('metalB');
/** Floodlit towers, light along cables and hangers. The steel is found by its place, so the bridge needs no layer of its own. */
const BRIDGE_LIGHTS = `if (l == ${STEEL}) { vec2 q = position.xz - vec2(${f(B.x)}, ${f(B.z)}); float s = dot(q, vec2(${f(B.dx)}, ${f(B.dz)})), o = abs(dot(q, vec2(${f(-B.dz)}, ${f(B.dx)}))), m = s / ${f(B.span)} - 0.5;
        if (s > -190.0 && s < ${f(B.span + 192)} && o < 17.0) { bool tower = min(abs(s), abs(s - ${f(B.span)})) < 4.6; if (tower || (o > 13.9 && position.y > 35.5 - 29.0 * m * m)) { vGlow = 2.6; vLA.z += ${FLAG.glowFlat}.0; vLC.z = tower ? 0.16 : 0.55; } } }`;

/** Monuments that are floodlit at night: their ground plan, turned box by box. */
const LIT = LANDMARKS.filter((l) => /^(mosque|mosque-small|galata|maiden|palace|palace-front|clocktower|clock|barracks|fountain|lighthouse|imperial|topkapi|obelisk|bazaar|orient-station|republic|mosque-modern|maksem|church|opera|park-steps|tunel|arcade|lycee|fortress)$/.test(l.kind) || l.id === 'haydarpasa');

/** Which monument may stand in a cell (0: none). The city has millions of vertices, a loop over all monuments in each of them costs more than a millisecond. The outermost cells stay empty. */
const FX = -3500, FZ = -2960, FC = 8, FW = 532, FH = 464;
const floodMap = (): THREE.DataTexture => {
  const d = new Uint8Array(FW * FH); if (LIT.length > 254) throw new Error('floodMap: too many monuments for one byte');
  LIT.forEach((l, n) => { const r = Math.hypot(l.foot[0] / 2 + 3, l.foot[1] / 2 + 3) + FC, c = Math.cos(l.yaw), s = Math.sin(l.yaw);
    for (let j = Math.floor((l.z - r - FZ) / FC); j <= (l.z + r - FZ) / FC; j++) for (let i = Math.floor((l.x - r - FX) / FC); i <= (l.x + r - FX) / FC; i++) {
      if (i < 1 || j < 1 || i >= FW - 1 || j >= FH - 1) continue; const x = FX + (i + 0.5) * FC - l.x, z = FZ + (j + 0.5) * FC - l.z, m = FC * 0.7072;
      if (Math.abs(x * c - z * s) < l.foot[0] / 2 + 3 + m && Math.abs(x * s + z * c) < l.foot[1] / 2 + 3 + m) d[j * FW + i] = n + 1; } });
  const t = new THREE.DataTexture(d, FW, FH, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; return t;
};
const FLOOD_A = LIT.map((l) => new THREE.Vector4(l.x, l.z, Math.cos(l.yaw), Math.sin(l.yaw))), FLOOD_B = LIT.map((l) => new THREE.Vector4(l.foot[0] / 2 + 3, l.foot[1] / 2 + 3, l.kind === 'maiden' ? 2 : heightAt(l.x, l.z), l.height)), FLOOD = { uFloodMap: { value: floodMap() } };

/**
 * Shop window: the three pictures of a room (world/interiors.ts) at their depths. The pictures are seen from ROOM.from metres before the glass, so a point q of the
 * window's plane that lies z metres behind it is found at 0.5 + (q - 0.5) * from / (from + z). S = how far the line of sight moves in q per metre of depth.
 */
const RM = ROOM, C0 = [0.5 / ROOM_GRID[0], 0.25 / ROOM_GRID[1]] as const, DAY = 0.3;
const SHOP_WINDOW = `
        vec3 P = -vViewPosition, X = -viewX, Y = -viewY, n0 = normalize(cross(X, Y)); float V = max(abs(dot(P, n0)), 0.05), xx = dot(X, X), xy = dot(X, Y), yy = dot(Y, Y);
        vec3 S = (P - n0 * dot(P, n0)) / max(V, 0.1 * length(P)); float sx = dot(S, X), sy = dot(S, Y), g = 1.0 / max(xx * yy - xy * xy, 1e-12);
        const vec2 cell = vec2(${f(C0[0])}, ${f(C0[1])}); vec2 c = floor(vCUv / cell), q = vCUv / cell - c, gx = dx / cell, gy = dy / cell, s = (gx * (sx * yy - sy * xy) + gy * (sy * xx - sx * xy)) * g;
        float room = (c.x + ${f(ROOM_GRID[0])} * (${f(ROOM_GRID[1] * 2 - 1)} - c.y)) * 3.0, k = ${f(RM.from)} / ${f(RM.from + RM.front)}, z = 1.0 + ${f(RM.front)} / V;
        vec2 p = 0.5 + (q + s * ${f(RM.front)} - 0.5) * k; vec4 A = textureGrad(uRooms, vec3(p, room + 2.0), gx * k * z, gy * k * z); A.a *= step(abs(p.x - 0.5), 0.5) * step(abs(p.y - 0.5), 0.5); gRoom = A.rgb;
        if (A.a < 0.99) {
          k = ${f(RM.from)} / ${f(RM.from + RM.mid)}; z = 1.0 + ${f(RM.mid)} / V; vec2 h = q + s * ${f(RM.mid)}; p = 0.5 + (h - 0.5) * k; vec4 M = textureGrad(uRooms, vec3(p, room + 1.0), gx * k * z, gy * k * z); M.a *= step(abs(h.x - 0.5), 0.5) * step(abs(h.y - 0.5), 0.5); vec3 B = M.rgb;
          if (M.a < 0.99) { // the line of sight ends at the back wall or before it at a side, the floor or the ceiling
            vec2 e = (step(0.0, s) - q) / (s + (step(0.0, s) * 2.0 - 1.0) * 1e-5); float t = clamp(min(e.x, e.y), 0.0, ${f(RM.depth)}); k = ${f(RM.from)} / (${f(RM.from)} + t); z = 1.0 + t / V;
            B = mix(textureGrad(uRooms, vec3(0.5 + (q + s * t - 0.5) * k, room), gx * k * z, gy * k * z).rgb, B, M.a); }
          gRoom = mix(B, gRoom, A.a); }`;

/**
 * Curtain wall: q = place within one pane, c = its number (panes, storeys). Panes are slightly out of plane, so that every one of them mirrors another piece of the sky; behind them lies an open
 * office floor with ceiling lights, blinds and a back wall at its real depth. Lines thinner than a pixel fade into their average. Results: gPane = share of glass, gRoom = what is seen through it.
 */
const CURTAIN = `
        vec2 c = floor(vCUv), q = vCUv - c, w = max(abs(dx) + abs(dy), 1e-5); float fine = 1.0 - smoothstep(0.35, 1.1, max(w.x, w.y)), wide = 1.0 - smoothstep(0.7, 1.5, max(w.x * 0.25, w.y)), sp = vLA.y, m = vLC.y;
        float h1 = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(sin(c.y * 91.7 + floor(vCUv.x / 200.0) * 7.31) * 24634.6345), h3 = fract(sin(dot(vec2(floor(c.x / 4.0), c.y), vec2(39.346, 11.135))) * 43758.5453), h4 = fract(h1 * 57.31);
        float bar = mix(2.0 * m, clamp((m - min(q.x, 1.0 - q.x)) / w.x + 0.5, 0.0, 1.0), 1.0 - smoothstep(0.25, 0.8, w.x)), low = mix(sp, clamp((sp - q.y) / w.y + 0.5, 0.0, 1.0) * clamp(q.y / w.y + 0.5, 0.0, 1.0) + clamp((q.y - 1.0) / w.y + 0.5, 0.0, 1.0), 1.0 - smoothstep(0.3, 0.9, w.y));
        gPane = (1.0 - bar) * (1.0 - low); float lamp = vGlow > 1.5 ? 1.0 : vGlow;
        // Offices: whole storeys are lit, others in groups of four panes
        float busy = step(h2, lamp * 0.55), lit = mix(lamp * 0.62, max(busy * step(0.08, h3), step(h3, lamp * 0.5)) * (0.55 + 0.45 * mix(0.5, h4, fine)), wide); gLit = lit * smoothstep(0.12, 0.45, uNight + 0.1 * h2);
        vec3 room = vec3(0.17, 0.165, 0.155), warm = mix(vec3(1.0, 0.8, 0.56), vec3(0.86, 0.95, 1.0), smoothstep(0.35, 0.65, h2)); float glare = mix(1.7, 0.75, fine); /* from afar the lamps are all that is left of a lit room */
        if (max(w.x, w.y) < 0.4) { // the view into the room: how far the line of sight moves on the wall per metre of depth, as in the shop windows
          vec3 P = -vViewPosition, X = -viewX, Y = -viewY, n0 = cross(X, Y); n0 /= max(length(n0), 1e-12); float V = max(abs(dot(P, n0)), 0.05), xx = dot(X, X), xy = dot(X, Y), yy = dot(Y, Y); // on the rim of a triangle both may point the same way: one NaN would blacken the whole picture
          vec3 S = (P - n0 * dot(P, n0)) / max(V, 0.1 * length(P)); float sx = dot(S, X), sy = dot(S, Y), g = 1.0 / max(xx * yy - xy * xy, 1e-12); vec2 s = clamp((dx * (sx * yy - sy * xy) + dy * (sy * xx - sx * xy)) * g, -40.0, 40.0);
          float D = 5.0 + 5.0 * h2, up = s.y > 0.0 ? 1.0 : 0.0, t = min(D, (up - q.y) / (abs(s.y) < 1e-4 ? 1e-4 : s.y)), k = smoothstep(0.4, 0.2, max(w.x, w.y)); vec2 e = vCUv + s * t; vec3 seen; float shine = 0.0;
          if (t >= D) { float a = fract(sin(floor(e.x / 3.0) * 17.3 + c.y * 5.1) * 9631.7); seen = mix(vec3(0.34, 0.32, 0.29), vec3(0.2, 0.25, 0.3), a) * (0.8 + 0.4 * step(0.5, fract(e.x / 3.0 + a))) * mix(0.55, 1.0, smoothstep(0.28, 0.42, e.y - c.y)); }
          else if (up > 0.5) { shine = step(abs(fract(t / 2.4) - 0.5), 0.11) * step(0.12, fract(e.x * 0.5)); seen = vec3(0.36); } else { float a = fract(sin(dot(floor(vec2(e.x / 1.5, t / 1.8)), vec2(27.1, 61.7))) * 7919.0); seen = mix(vec3(0.1, 0.1, 0.11), vec3(0.3, 0.25, 0.19), step(0.6, a)); }
          float pillar = step(abs(fract((vCUv.x + s.x * 1.2) / 6.0) - 0.5), 0.045); seen = mix(seen, vec3(0.42, 0.41, 0.39), pillar) * exp(-0.07 * t); shine *= 1.0 - pillar;
          room = mix(room, seen, k); glare = mix(glare, 0.42 + 2.2 * shine, k); }
        float blind = step(0.72, h4) * fine * step(1.0 - 0.7 * fract(h1 * 13.7), q.y); room = mix(room, vec3(0.5, 0.49, 0.46) * (0.9 + 0.1 * step(0.5, fract(q.y * 22.0))), blind); glare = mix(glare, 0.3, blind);
        gRoom = clamp(room * (0.1 * (1.0 - uNight) + 0.012) + room * warm * glare * gLit * 3.4, 0.0, 8.0);
        float panel = sp > 0.3 ? 0.9 + 0.1 * h3 : 0.75 + 0.4 * h1 * fine; diffuseColor.rgb = mix(vec3(0.022), vec3(panel) * vLB.rgb / max(vColor.rgb, vec3(0.05)), 1.0 - gPane); /* the vertex colour belongs to the glass only */ gNR = vec4(0.5 + (h1 - 0.5) * 0.011 * fine, 0.5 + (h3 - 0.5) * 0.011 * fine, mix(0.5, 0.05, gPane), 1.0);`;
/** What the panes mirror: the sky as it is drawn, the houses and towers around as dark blocks with a few lights, streets below the horizon. */
const TOWN = `
      vec3 townMirror(vec3 R, float far) {
        float hl = max(length(R.xz), 1e-3), up = R.y / hl, az = atan(R.z, R.x); vec3 c = textureLod(uSky, vec2(az * 0.15915494 + 0.5, asin(clamp(abs(R.y), 0.0, 1.0)) * 0.31830989 + 0.5), 0.6 + 2.0 * far).rgb;
        float a = az * 6.0 + dot(vWPos.xz, vec2(0.021, 0.017)), k = floor(a), f = fract(a), h = fract(sin(k * 41.7) * 9173.1), hn = fract(sin((k + 1.0) * 41.7) * 9173.1), y = vWPos.y - 50.0;
        float top = mix(0.05 + 0.75 * h * h * h, 0.05 + 0.75 * hn * hn * hn, smoothstep(0.94, 0.98, f)) - max(y, 0.0) * 0.0035, soft = 0.012 + 0.03 * far, block = smoothstep(top + soft, top - soft, up);
        vec3 wall = uHaze * mix(0.2, 0.42, h) * (0.85 + 0.15 * step(0.5, fract(up * 24.0))); float g = fract(sin(dot(floor(vec2(a * 9.0, up * 24.0)), vec2(12.99, 78.23))) * 43758.5); wall += vec3(1.0, 0.75, 0.45) * step(0.86, g) * uNight * 0.5 * (1.0 - far);
        return mix(c, wall, block * smoothstep(-1.2, -0.05, up) + (1.0 - smoothstep(-1.2, -0.05, up)) * 1.0) * mix(1.0, 0.6, smoothstep(0.0, -0.8, up));
      }`;

const N = 64, SIZE = 1024;
/** The five facade textures are the last ones; their windows sit on a regular grid. */
const FACADE = LAYER_TEXTURES.indexOf('facade_modern_1');
const table = (): { a: THREE.Vector4[]; b: THREE.Vector4[]; c: THREE.Vector4[]; d: THREE.Vector4[] } => {
  const t = { a: [] as THREE.Vector4[], b: [] as THREE.Vector4[], c: [] as THREE.Vector4[], d: [] as THREE.Vector4[] }, col = new THREE.Color();
  if (SURFACE_NAMES.length > N) throw new Error('too many city surfaces');
  for (let i = 0; i < N; i++) {
    const s: Surface = SURFACES[SURFACE_NAMES[i] ?? 'frame']; col.set(s.color ?? 0xffffff);
    t.a.push(new THREE.Vector4(s.tex ? 1 / METRES[s.tex] : 1, s.amp ?? 0, s.flags ?? 0, s.normal ?? 1));
    t.b.push(new THREE.Vector4(col.r, col.g, col.b, s.rough ?? 1));
    t.c.push(new THREE.Vector4(s.metal ?? 0, s.env ?? 1, s.glow ?? 0, s.tex ? LAYER_TEXTURES.indexOf(s.tex) : -1));
    t.d.push(new THREE.Vector4(...(s.atlas ?? [0, 0, 1, 1])));
  }
  return t;
};
/** Rows of numbers the vertex shader looks up: three per surface, two per floodlit monument. A texture, because 41 % of Android devices offer only 256 uniform vectors (docs/MOBILE_SUPPORT.md) and these tables alone are more. */
const tableMap = (rows: readonly (readonly THREE.Vector4[])[]): THREE.DataTexture => {
  const w = Math.max(...rows.map((r) => r.length)), d = new Float32Array(w * rows.length * 4); rows.forEach((r, j) => r.forEach((v, i) => v.toArray(d, (j * w + i) * 4)));
  const t = new THREE.DataTexture(d, w, rows.length, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
};
const U = { uColors: { value: null as THREE.Texture | null }, uNormals: { value: null as THREE.Texture | null }, uAtlas: { value: null as THREE.Texture | null }, uRooms: { value: null as THREE.Texture | null } };

/** The two texture arrays for other materials; filled once the images are there. */
export const cityTextures = (): { uColors: typeof U.uColors; uNormals: typeof U.uNormals } => ({ uColors: U.uColors, uNormals: U.uNormals });

/** Uploads the layer images straight from the decoded bitmaps; nothing passes through a canvas. */
export async function loadCityTextures(renderer: THREE.WebGLRenderer, atlas: HTMLCanvasElement, half: boolean): Promise<void> {
  const S = half ? SIZE / 2 : SIZE, n = LAYER_TEXTURES.length, gl = renderer.getContext() as WebGL2RenderingContext;
  const make = (srgb: boolean): THREE.DataArrayTexture => {
    const t = new THREE.DataArrayTexture(null, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true; renderer.initTexture(t); return t;
  };
  const colors = make(true), normals = make(false);
  await Promise.all([...Array(n).keys()].flatMap((i) => ([['c', colors], ['n', normals]] as const).map(async ([k, t]) => {
    const r = await fetch(`textures/city/${i}${k}.jpg`); if (!r.ok) throw new Error(`city texture ${i}${k}: HTTP ${r.status}`);
    const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(half ? { resizeWidth: S, resizeHeight: S, resizeQuality: 'high' as const } : {}) });
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (renderer.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture);
    renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, bmp); bmp.close();
  })));
  for (const t of [colors, normals]) { renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (renderer.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  renderer.state.unbindTexture();
  const at = new THREE.CanvasTexture(atlas); at.colorSpace = THREE.SRGBColorSpace; at.anisotropy = 8; at.minFilter = THREE.LinearMipmapLinearFilter; at.generateMipmaps = true;
  U.uColors.value = colors; U.uNormals.value = normals; U.uAtlas.value = at;
  const empty = emptyRooms(); U.uRooms.value = empty; loadRooms(renderer, half).then((t) => { U.uRooms.value = t; empty.dispose(); }, (e: unknown) => console.warn('shop interiors:', e)); // the game does not wait for them
}

export function cityMaterial(o: { decal?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), t = table(), rows = tableMap([t.a, t.b, t.c, FLOOD_A, FLOOD_B]); m.name = 'city';
  if (o.decal) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; }
  patch(m, 'city', (s) => {
    Object.assign(s.uniforms, U, FLOOD, { uTable: { value: rows }, uNoise: G.uNoise, uWet: G.uWet, uNight: G.uNight, uRain: G.uRain, uTime: G.uTime, uSky: G.uSky, uHaze: G.uHaze });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aLayer; attribute float aGlow;
      uniform highp sampler2D uTable;
      flat varying vec4 vLA; flat varying vec4 vLB; flat varying vec4 vLC; varying vec2 vCUv; varying vec3 vWPos; varying float vGlow; varying float vFlood; uniform sampler2D uFloodMap;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { int l = int(aLayer + 0.5); vLA = texelFetch(uTable, ivec2(l, 0), 0); vLB = texelFetch(uTable, ivec2(l, 1), 0); vLC = texelFetch(uTable, ivec2(l, 2), 0); vCUv = uv * vLA.x; vWPos = position; vGlow = aGlow * 2.0; ${BRIDGE_LIGHTS}
        vFlood = 0.0; int fv = int(vLA.z + 0.5); if ((fv & ${FLAG.ground | FLAG.atlas}) == 0) { int i = int(texelFetch(uFloodMap, clamp(ivec2(floor((position.xz - vec2(${FX}.0, ${FZ}.0)) / ${FC}.0)), ivec2(0), ivec2(${FW - 1}, ${FH - 1})), 0).r * 255.0 + 0.5) - 1; if (i >= 0) { vec4 a = texelFetch(uTable, ivec2(i, 3), 0), b = texelFetch(uTable, ivec2(i, 4), 0); vec2 e = position.xz - a.xy, k = vec2(e.x * a.z - e.y * a.w, e.x * a.w + e.y * a.z); float h = position.y - b.z;
          if (abs(k.x) < b.x && abs(k.y) < b.y && h < b.w * 1.3) vFlood = (0.25 + 0.75 * exp(-max(h, 0.0) / (b.w * 0.55))) * (1.0 - 0.85 * max(normal.y, 0.0)); } } }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray uColors; uniform sampler2DArray uNormals; uniform sampler2D uAtlas; uniform sampler2DArray uRooms; uniform sampler2D uNoise; uniform float uWet; uniform float uNight; uniform float uRain; uniform float uTime;
      flat varying vec4 vLA; flat varying vec4 vLB; flat varying vec4 vLC; varying vec2 vCUv; varying vec3 vWPos; varying float vGlow; varying float vFlood;
      uniform sampler2D uSky; uniform vec3 uHaze;
      float gMacro; float gPuddle; vec4 gNR; bool gGround; bool gShop; bool gCurtain; float gPane; float gLit; vec3 gRoom;${TOWN}
      /** Rings of falling drops: one drop per cell and second, two layers. */
      vec2 rings(vec2 p) {
        vec2 o = vec2(0.0);
        for (int i = 0; i < 2; i++) {
          vec2 q = p * (i == 0 ? 4.7 : 7.1) + float(i) * 17.3, c = floor(q); float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453), t = uTime * 1.5 + h, k = fract(t), g = fract(h * 57.0 + floor(t) * 0.618);
          vec2 v = fract(q) - 0.3 - 0.4 * vec2(g, fract(g * 13.7)); float r = length(v); o += v / max(r, 0.01) * sin((r - k * 0.42) * 60.0) * smoothstep(0.07, 0.0, abs(r - k * 0.42)) * (1.0 - k);
        }
        return o;
      }`)
      .replace('#include <map_fragment>', `
      int fl = int(vLA.z + 0.5); gGround = (fl & ${FLAG.ground}) != 0; gNR = vec4(0.5, 0.5, 1.0, 0.0); gPuddle = 0.0;
      // All derivatives in one place, outside the branches (measured in 2.3.0: no difference in speed)
      vec3 viewX = dFdx(vViewPosition), viewY = dFdy(vViewPosition); vec2 dx = dFdx(vCUv), dy = dFdy(vCUv), wP = fwidth(vWPos.xz), nUv = gGround ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y * 1.7);
      gMacro = texture2D(uNoise, nUv * 0.011).r * 0.6 + texture2D(uNoise, nUv * 0.057).g * 0.4; float nB = texture2D(uNoise, nUv * 0.03).g, nC = texture2D(uNoise, nUv * 0.035).r + (texture2D(uNoise, nUv * 0.21).b - 0.5) * 0.08;
      gShop = (fl & ${FLAG.atlas}) != 0 && (fl & ${FLAG.advert}) == 0 && vCUv.x < 0.5 && vCUv.y > 0.25 && vCUv.y < 0.5; if (gShop) { ${SHOP_WINDOW} } gCurtain = (fl & ${FLAG.curtain}) != 0; gPane = gLit = 0.0;
      if (gCurtain) { ${CURTAIN} }
      else if (vLC.w >= 0.0) {
        vec3 tc = textureGrad(uColors, vec3(vCUv, vLC.w), dx, dy).rgb;
        if ((fl & ${FLAG.antiTile}) != 0) tc = mix(tc, textureGrad(uColors, vec3(vec2(vCUv.y, -vCUv.x) * 0.61 + 0.37, vLC.w), vec2(dx.y, -dx.x) * 0.61, vec2(dy.y, -dy.x) * 0.61).rgb, smoothstep(0.42, 0.58, nB));
        diffuseColor.rgb *= tc; gNR = vec4(textureGrad(uNormals, vec3(vCUv, vLC.w), dx, dy).rgb, 1.0);
      } else if (gShop) diffuseColor.rgb = gRoom * 0.12 + 0.012; // the room has its own light; what the sun shows is mostly dust on the glass
      else if ((fl & ${FLAG.atlas}) != 0) diffuseColor.rgb *= textureGrad(uAtlas, vCUv, dx, dy).rgb;
      if (!gCurtain) diffuseColor.rgb *= vLB.rgb * mix(1.0 - vLA.y, 1.0 + vLA.y * 0.75, smoothstep(0.25, 0.75, gMacro));
      if (gGround) { gPuddle = uWet * smoothstep(0.555, 0.6, nC + (texture2D(uNoise, nUv * 0.6).b - 0.5) * 0.05) * smoothstep(0.9962, 0.9992, dot(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); // water stands only where it is flat
        diffuseColor.rgb *= 1.0 - uWet * (0.34 + 0.2 * gMacro + 0.18 * gPuddle); } else diffuseColor.rgb *= 1.0 - uWet * 0.12;
      if ((fl & ${FLAG.matte}) != 0) { // lawns: less neon, dry and trodden patches of two sizes, so that they do not read as one green sheet
        float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), dry = smoothstep(0.47, 0.72, nB * 0.6 + nC * 0.4), worn = smoothstep(0.6, 0.78, texture2D(uNoise, nUv * 0.13).r);
        diffuseColor.rgb = mix(mix(vec3(l), diffuseColor.rgb, 0.8), l * vec3(1.42, 1.02, 0.42), 0.12 + 0.42 * dry + 0.25 * worn) * (0.9 + 0.22 * dry); }
      if ((fl & ${FLAG.bands}) != 0) { // darker granite courses every 7.2 m, fields in slightly different tones, worn and stained
        vec2 q = vWPos.xz / 7.2, c = floor(q), e = abs(fract(q) - 0.5), w = wP / 7.2; float j = max(smoothstep(0.481 - w.x, 0.481 + w.x, e.x), smoothstep(0.481 - w.y, 0.481 + w.y, e.y));
        diffuseColor.rgb *= mix(vec3(0.94 + 0.1 * fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453)), vec3(0.72, 0.73, 0.75), j * clamp(1.0 - max(w.x, w.y) * 1.5, 0.0, 1.0)); }
      if ((fl & ${FLAG.slabs}) != 0) { vec2 q = vWPos.xz / 0.9, c = floor(q), e = abs(fract(q) - 0.5), w = wP / 0.9; float j = max(smoothstep(0.494 - w.x, 0.494 + w.x, e.x), smoothstep(0.494 - w.y, 0.494 + w.y, e.y));
        diffuseColor.rgb *= (0.88 + 0.16 * fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453)) * (1.0 - 0.45 * j * clamp(1.0 - max(w.x, w.y) * 2.0, 0.0, 1.0)); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(min(1.0, gNR.b * vLB.w) * mix(0.9, 1.08, gMacro), 0.05, 1.0);
        roughnessFactor = gGround ? mix(roughnessFactor, mix(0.17 + 0.2 * gMacro, 0.04, gPuddle), uWet * 0.94) : mix(roughnessFactor, roughnessFactor * 0.6, uWet);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLC.x * (1.0 - gPane);')
      .replace('#include <normal_fragment_maps>', `if (gNR.w > 0.5) {
        vec3 q0 = viewX, q1 = viewY, q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * dx.x + q0p * dy.x, B = q1p * dx.y + q0p * dy.y; float dt = max(dot(T, T), dot(B, B));
        vec2 nn = (gNR.rg * 2.0 - 1.0) * vLA.w; vec3 geoN = normal; if (dt > 0.0) normal = normalize(-(T * nn.x + B * nn.y) * inversesqrt(dt) + normal * sqrt(max(0.05, 1.0 - dot(nn, nn))));
        normal = normalize(mix(normal, geoN, max(gPuddle * 0.92, gGround ? uWet * 0.45 : 0.0))); // a film of water fills the grain
        if (gGround && uRain > 0.01 && dx.x * dx.x + dy.y * dy.y < 0.01) { vec2 r = rings(vWPos.xz) * uRain * (0.06 + 0.2 * gPuddle) * smoothstep(26.0, 6.0, length(vViewPosition)); normal = normalize(normal + (viewMatrix * vec4(r.x, 0.0, r.y, 0.0)).xyz); } }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nif ((int(vLA.z + 0.5) & ${FLAG.matte}) != 0) { material.specularF90 = 0.12; material.specularColorBlended *= 0.5; }\nif (gShop) material.specularColorBlended *= 2.0; // a pane mirrors on both of its sides\nif (gCurtain) material.specularColorBlended = mix(material.specularColorBlended, vColor.rgb * 0.36, gPane); // coated glass`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined(USE_ENVMAP) && defined(STANDARD)\nif (!gCurtain) radiance *= vLC.y; else if (gPane > 0.0) radiance = mix(radiance, townMirror(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), smoothstep(150.0, 1200.0, length(vViewPosition))), gPane); if (gGround && uWet > 0.0) radiance *= 1.0 - uWet * 0.45 * smoothstep(0.45, 0.05, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix).y); // low rays meet houses, not the sky\n#endif')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.64, 0.34) * 0.62 * vFlood * smoothstep(0.2, 0.7, uNight);
      if (gCurtain) totalEmissiveRadiance += gRoom * gPane * mix(vec3(1.0), vColor.rgb, 0.4);
      else if (gShop) totalEmissiveRadiance += gRoom * vColor.rgb * mix(${f(DAY)}, vLC.z * 0.72, vGlow > 1.5 ? smoothstep(0.15, 0.4, uNight) : vGlow > 0.004 ? smoothstep(vGlow, vGlow + 0.05, uNight * 0.62) : 0.0);
      else if (vGlow > 0.004) { float on = vGlow > 1.5 ? smoothstep(0.15, 0.4, uNight) : smoothstep(vGlow, vGlow + 0.05, uNight * 0.62);
        vec3 tint = mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.86, 0.66), fract(vGlow * 37.0)); int tl = int(vLC.w + 0.5);
        if ((int(vLA.z + 0.5) & ${FLAG.glowMap}) != 0 && tl >= ${FACADE}) { // whole-block facades: single windows light up, the wall stays dark
          bool half0 = tl == ${FACADE} || tl == ${FACADE + 2}; vec2 n = tl == ${FACADE} ? vec2(14.0, 8.0) : tl == ${FACADE + 2} ? vec2(12.0) : vec2(6.0), q = vCUv * n + (half0 ? 0.0 : 0.5), w = max(abs(dx), abs(dy)) * n, e = abs(fract(q) - 0.5);
          float far = smoothstep(0.35, 0.9, max(w.x, w.y)), h = fract(sin(dot(floor(q) + floor(vGlow * 997.0), vec2(12.9898, 78.233))) * 43758.5453);
          float win = (1.0 - smoothstep(0.34 - w.x, 0.34 + w.x, e.x)) * (1.0 - smoothstep(0.33 - w.y, 0.33 + w.y, e.y)) * step(h, 0.32);
          totalEmissiveRadiance += mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.86, 0.68), fract(h * 91.0)) * mix(win * (0.45 + 1.6 * h), 0.09, far) * on * vLC.z;
        } else if (vGlow > 2.2) totalEmissiveRadiance += mix(vec3(0.3, 0.42, 1.0), vec3(1.0, 0.28, 0.5), 0.5 + 0.5 * sin(dot(vWPos.xz, vec2(${f(B.dx)}, ${f(B.dz)})) * 0.012 + uTime * 0.12)) * on * vLC.z;
        else { if (vGlow < 1.5) { float k = fract(vGlow * 91.0); tint = k > 0.93 ? vec3(0.42, 0.6, 1.0) : tint * (0.35 + 0.75 * k); } // homes: every lamp has its own colour and brightness, a few televisions
          totalEmissiveRadiance += ((int(vLA.z + 0.5) & ${FLAG.glowFlat}) != 0 ? vec3(1.0) : pow(diffuseColor.rgb, vec3(0.8))) * tint * on * vLC.z; } }`);
  });
  return m;
}
