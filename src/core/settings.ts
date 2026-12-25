/** User settings: presets, validation and persistence. */
export type Preset = 'dusuk' | 'orta' | 'yuksek' | 'ultra' | 'ozel';
export interface GraphicsSettings {
  preset: Preset; scale: number; shadows: 0 | 1 | 2 | 3; ao: boolean; bloom: boolean; aa: 'off' | 'smaa' | 'msaa';
  drawDistance: number; textures: 1 | 2; peds: number; traffic: number;
}
export interface Settings { graphics: GraphicsSettings; sensitivity: number; invertY: boolean; showFps: boolean; motion: boolean; volume: number; adaptive: boolean; }

export const PRESETS: Record<Exclude<Preset, 'ozel'>, GraphicsSettings> = {
  dusuk: { preset: 'dusuk', scale: 0.7, shadows: 1, ao: false, bloom: false, aa: 'off', drawDistance: 260, textures: 1, peds: 8, traffic: 8 },
  orta: { preset: 'orta', scale: 0.85, shadows: 1, ao: true, bloom: true, aa: 'smaa', drawDistance: 420, textures: 2, peds: 12, traffic: 11 },
  yuksek: { preset: 'yuksek', scale: 1, shadows: 2, ao: true, bloom: true, aa: 'smaa', drawDistance: 700, textures: 2, peds: 18, traffic: 15 },
  ultra: { preset: 'ultra', scale: 1, shadows: 3, ao: true, bloom: true, aa: 'msaa', drawDistance: 1000, textures: 2, peds: 22, traffic: 18 },
};
export const DEFAULTS: Settings = { graphics: { ...PRESETS.yuksek }, sensitivity: 1, invertY: false, showFps: false, motion: true, volume: 0.7, adaptive: false };

const num = (v: unknown, a: number, b: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const one = <T>(v: unknown, l: readonly T[], d: T): T => (l.includes(v as T) ? (v as T) : d);

/** Accepts anything, returns valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const g = (r.graphics && typeof r.graphics === 'object' ? r.graphics : {}) as Record<string, unknown>;
  const preset = one<Preset>(g.preset, ['dusuk', 'orta', 'yuksek', 'ultra', 'ozel'], 'yuksek'), b = preset === 'ozel' ? PRESETS.yuksek : PRESETS[preset];
  return {
    graphics: {
      preset, scale: num(g.scale, 0.5, 1.25, b.scale), shadows: one(g.shadows, [0, 1, 2, 3] as const, b.shadows), ao: bool(g.ao, b.ao), bloom: bool(g.bloom, b.bloom),
      aa: one(g.aa, ['off', 'smaa', 'msaa'] as const, b.aa), drawDistance: num(g.drawDistance, 200, 1200, b.drawDistance), textures: one(g.textures, [1, 2] as const, b.textures),
      peds: num(g.peds, 0, 30, b.peds), traffic: num(g.traffic, 0, 24, b.traffic),
    },
    sensitivity: num(r.sensitivity, 0.2, 3, 1), invertY: bool(r.invertY, false), showFps: bool(r.showFps, false), motion: bool(r.motion, true), volume: num(r.volume, 0, 1, 0.7), adaptive: bool(r.adaptive, false),
  };
}
