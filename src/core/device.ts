/** What the device can do, asked of the browser itself and never guessed from its name; the picture quality that follows from it, and the measured correction afterwards. */
import { DEFAULTS, MOBILE_PRESETS, isMobile, sanitizeSettings, type MobilePreset, type Settings } from './settings';

export interface Caps {
  /** The main pointer is a finger (phone, tablet); false on a laptop whose screen can also be touched. */ coarse: boolean; /** Can be touched at all. */ touch: boolean;
  /** Shorter side of the screen in CSS pixels. */ side: number; ratio: number;
  /** Gigabytes and threads, where the browser tells them. */ memory: number | null; cores: number | null;
  gl: { gpu: string; texture: number; layers: number; vertexUniforms: number; varyings: number; /** Can draw into half-float pictures: without it there is no light above white. */ hdr: boolean; extensions: string[] } | null;
}
export type Kind = 'desktop' | 'phone' | 'tablet';

export function readCaps(): Caps {
  const n = navigator as Navigator & { deviceMemory?: number }, is = (q: string): boolean => matchMedia(q).matches;
  return { coarse: is('(pointer: coarse)'), touch: n.maxTouchPoints > 0 || is('(any-pointer: coarse)'), side: Math.min(screen.width, screen.height), ratio: devicePixelRatio, memory: n.deviceMemory ?? null, cores: n.hardwareConcurrency || null, gl: readGl() };
}
function readGl(): Caps['gl'] {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null;
  const e = g.getSupportedExtensions() ?? [], info = g.getExtension('WEBGL_debug_renderer_info');
  const out = { gpu: String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER)), texture: g.getParameter(g.MAX_TEXTURE_SIZE) as number, layers: g.getParameter(g.MAX_ARRAY_TEXTURE_LAYERS) as number, vertexUniforms: g.getParameter(g.MAX_VERTEX_UNIFORM_VECTORS) as number, varyings: g.getParameter(g.MAX_VARYING_VECTORS) as number, hdr: e.includes('EXT_color_buffer_float') || e.includes('EXT_color_buffer_half_float'), extensions: e };
  g.getExtension('WEBGL_lose_context')?.loseContext(); return out; // phones allow only a few contexts and keep the memory of each
}

let known: Caps | null = null;
/** Asked once: every answer costs a WebGL context. */
export const device = (): Caps => (known ??= readCaps());

export const kindOf = (c: Caps): Kind => (!c.coarse ? 'desktop' : c.side < 600 ? 'phone' : 'tablet');

/** Quality at the very first start. Careful on purpose: frame times correct it, and too much would end in a closed tab. Safari does not tell its memory. */
export function firstPreset(c: Caps): MobilePreset {
  const m = c.memory ?? 4, n = c.cores ?? 4; if (m <= 3 || (c.memory !== null && n <= 4) || (c.gl?.texture ?? 0) < 4096) return 'm-dusuk';
  if (kindOf(c) === 'tablet') return m >= 8 && n >= 8 ? 't-yuksek' : 't-denge';
  return m >= 8 && n >= 8 ? 'm-yuksek' : 'm-orta';
}

/** What a new player on this device begins with. */
export const defaultsFor = (c: Caps): Settings => (kindOf(c) === 'desktop' ? structuredClone(DEFAULTS) : { ...structuredClone(DEFAULTS), graphics: { ...MOBILE_PRESETS[firstPreset(c)] }, adaptive: true });
/** Stored settings, made to fit the device: a phone that once opened a desktop version, or a profile for phones on a desktop, gets the quality of a first start; everything else stays. */
export function settingsFor(raw: unknown, c: Caps): Settings {
  const s = sanitizeSettings(raw), d = defaultsFor(c), p = s.graphics.preset, small = kindOf(c) !== 'desktop', old = !raw || typeof raw !== 'object' || !('touch' in raw);
  return small ? (old || (p !== 'ozel' && !isMobile(p)) ? { ...s, graphics: d.graphics, adaptive: true } : s) : isMobile(p) ? { ...s, graphics: d.graphics, adaptive: false } : s;
}

/** From the cheapest to the most expensive one, for the automatic steps. */
export const LADDER: Record<'phone' | 'tablet', readonly MobilePreset[]> = { phone: ['m-dusuk', 'm-orta', 'm-yuksek', 'm-ultra'], tablet: ['m-dusuk', 't-denge', 't-yuksek'] };
/** Frames per second each profile is meant to reach. */
export const TARGET: Record<MobilePreset, number> = { 'm-dusuk': 28, 'm-orta': 34, 'm-yuksek': 42, 'm-ultra': 50, 't-denge': 34, 't-yuksek': 42 };

const WINDOW = 4000, LOWEST = 0.7;
/**
 * Fits the quality to the device by what it really manages. It looks at the median of four seconds, never at single frames; it first lowers the resolution in steps, then the profile.
 * Going up takes much longer than going down, and a profile that was too much once is not tried again. A step down that did not help is taken back: the cause is
 * then not the picture (a phone that saves power shows 30 frames whatever it draws).
 */
export class Governor {
  scale = 1; private frames: number[] = []; private sum = 0; private slow = 0; private good = 0; private rest = 0; private before: number | null = null; private readonly refused = new Set<MobilePreset>();
  constructor(public preset: MobilePreset, private readonly ladder: readonly MobilePreset[], private readonly apply: (preset: MobilePreset, scale: number, changed: boolean) => void) {}
  /** The player or a restart chose another profile. */
  start(p: MobilePreset): void { this.preset = p; this.scale = 1; this.clear(); this.slow = this.good = 0; this.before = null; this.rest = 1; }
  clear(): void { this.frames = []; this.sum = 0; }
  feed(ms: number): void {
    if (ms <= 0 || ms > 400) { this.clear(); return; } this.frames.push(ms); this.sum += ms; if (this.sum < WINDOW) return;
    const l = this.frames.sort((a, b) => a - b), mid = l[l.length >> 1]!; this.clear(); this.judge(mid);
  }
  private judge(ms: number): void {
    if (this.rest > 0) { this.rest--; return; } const want = 1000 / TARGET[this.preset];
    if (this.before !== null) { const was = this.before; this.before = null; if (ms > want * 1.1 && ms > was * 0.96) { this.step(this.scale + 0.1); this.rest = 30; return; } }
    if (ms > want * 1.1) { this.good = 0; if (++this.slow < 2) return; this.slow = 0; this.down(ms); } else { this.slow = 0; if (ms < want * 0.8) { if (++this.good >= (this.scale < 1 ? 5 : 15)) { this.good = 0; this.up(); } } else this.good = 0; }
  }
  private down(ms: number): void {
    if (this.scale > LOWEST + 0.01) { this.before = ms; this.step(this.scale - 0.1); return; } const i = this.ladder.indexOf(this.preset); if (i <= 0) return;
    this.refused.add(this.preset); this.preset = this.ladder[i - 1]!; this.scale = 1; this.rest = 1; this.apply(this.preset, 1, true);
  }
  private up(): void {
    if (this.scale < 1) { this.step(this.scale + 0.1); return; } const next = this.ladder[this.ladder.indexOf(this.preset) + 1]; if (!next || this.refused.has(next)) return;
    this.preset = next; this.rest = 1; this.apply(next, 1, true);
  }
  private step(s: number): void { this.scale = Math.round(Math.min(1, Math.max(LOWEST, s)) * 10) / 10; this.rest = Math.max(this.rest, 1); this.apply(this.preset, this.scale, false); }
}
