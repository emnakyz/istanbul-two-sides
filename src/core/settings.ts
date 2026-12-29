/** User settings: presets, validation and persistence. */
export type DesktopPreset = 'dusuk' | 'orta' | 'yuksek' | 'ultra';
export type MobilePreset = 'm-dusuk' | 'm-orta' | 'm-yuksek' | 'm-ultra' | 't-denge' | 't-yuksek';
export type Preset = DesktopPreset | MobilePreset | 'ozel';
export interface GraphicsSettings {
  preset: Preset; scale: number; /** 4 is the light version for phones: smaller and shorter than 1. */ shadows: 0 | 1 | 2 | 3 | 4; ao: boolean; bloom: boolean; aa: 'off' | 'smaa' | 'msaa';
  drawDistance: number; textures: 1 | 2; peds: number; traffic: number;
}
/** Which kind of controls is on: by itself, always fingers, always keys and mouse. */
export type Control = 'auto' | 'touch' | 'keys';
export type Steering = 'buttons' | 'wheel' | 'stick';
/** Groups of touch buttons the player can move: distance from the usual place as a share of the screen, positive towards its middle and downwards. */
export const GROUPS = ['stick', 'steer', 'act', 'drive'] as const;
export type Group = (typeof GROUPS)[number];
export interface TouchSettings { look: number; size: number; opacity: number; lefty: boolean; steer: Steering; at: Partial<Record<Group, readonly [number, number]>> }
export interface Settings { graphics: GraphicsSettings; sensitivity: number; invertY: boolean; showFps: boolean; motion: boolean; volume: number; adaptive: boolean; control: Control; touch: TouchSettings; }

export const PRESETS: Record<DesktopPreset, GraphicsSettings> = {
  dusuk: { preset: 'dusuk', scale: 0.7, shadows: 1, ao: false, bloom: false, aa: 'off', drawDistance: 260, textures: 1, peds: 8, traffic: 8 },
  orta: { preset: 'orta', scale: 0.85, shadows: 1, ao: true, bloom: true, aa: 'smaa', drawDistance: 420, textures: 2, peds: 12, traffic: 11 },
  yuksek: { preset: 'yuksek', scale: 1, shadows: 2, ao: true, bloom: true, aa: 'smaa', drawDistance: 700, textures: 2, peds: 18, traffic: 15 },
  ultra: { preset: 'ultra', scale: 1, shadows: 3, ao: true, bloom: true, aa: 'msaa', drawDistance: 1000, textures: 2, peds: 22, traffic: 18 },
};
/** Phones and tablets. The resolution counts from 1.5 pixels per CSS pixel, so 0.7 is about one. City, roads, missions and physics are the same everywhere. */
export const MOBILE_PRESETS: Record<MobilePreset, GraphicsSettings> = {
  'm-dusuk': { preset: 'm-dusuk', scale: 0.6, shadows: 4, ao: false, bloom: false, aa: 'off', drawDistance: 220, textures: 1, peds: 6, traffic: 6 },
  'm-orta': { preset: 'm-orta', scale: 0.75, shadows: 4, ao: false, bloom: false, aa: 'smaa', drawDistance: 280, textures: 1, peds: 9, traffic: 8 },
  'm-yuksek': { preset: 'm-yuksek', scale: 0.9, shadows: 1, ao: false, bloom: true, aa: 'smaa', drawDistance: 380, textures: 1, peds: 12, traffic: 11 },
  'm-ultra': { preset: 'm-ultra', scale: 1.1, shadows: 1, ao: true, bloom: true, aa: 'smaa', drawDistance: 500, textures: 2, peds: 16, traffic: 13 },
  't-denge': { preset: 't-denge', scale: 0.7, shadows: 4, ao: false, bloom: true, aa: 'smaa', drawDistance: 320, textures: 1, peds: 10, traffic: 9 },
  't-yuksek': { preset: 't-yuksek', scale: 0.9, shadows: 1, ao: true, bloom: true, aa: 'smaa', drawDistance: 480, textures: 1, peds: 14, traffic: 12 },
};
export const isMobile = (p: Preset): p is MobilePreset => p in MOBILE_PRESETS;
export const TOUCH: TouchSettings = { look: 1, size: 1, opacity: 0.7, lefty: false, steer: 'buttons', at: {} };
export const DEFAULTS: Settings = { graphics: { ...PRESETS.yuksek }, sensitivity: 1, invertY: false, showFps: false, motion: true, volume: 0.7, adaptive: false, control: 'auto', touch: { ...TOUCH, at: {} } };

const num = (v: unknown, a: number, b: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const one = <T>(v: unknown, l: readonly T[], d: T): T => (l.includes(v as T) ? (v as T) : d);

function sanitizeTouch(raw: unknown): TouchSettings {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, p = (t.at && typeof t.at === 'object' ? t.at : {}) as Record<string, unknown>, at: TouchSettings['at'] = {};
  for (const g of GROUPS) { const v = p[g]; if (Array.isArray(v) && v.length === 2) at[g] = [num(v[0], -1, 1, 0), num(v[1], -1, 1, 0)]; }
  return { look: num(t.look, 0.3, 3, TOUCH.look), size: num(t.size, 0.8, 1.4, TOUCH.size), opacity: num(t.opacity, 0.3, 1, TOUCH.opacity), lefty: bool(t.lefty, false), steer: one<Steering>(t.steer, ['buttons', 'wheel', 'stick'], 'buttons'), at };
}
/** Accepts anything, returns valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const g = (r.graphics && typeof r.graphics === 'object' ? r.graphics : {}) as Record<string, unknown>;
  const preset = one<Preset>(g.preset, [...Object.keys(PRESETS), ...Object.keys(MOBILE_PRESETS), 'ozel'] as Preset[], 'yuksek'), b = preset === 'ozel' ? PRESETS.yuksek : isMobile(preset) ? MOBILE_PRESETS[preset] : PRESETS[preset];
  return {
    graphics: {
      preset, scale: num(g.scale, 0.5, 1.25, b.scale), shadows: one(g.shadows, [0, 1, 2, 3, 4] as const, b.shadows), ao: bool(g.ao, b.ao), bloom: bool(g.bloom, b.bloom),
      aa: one(g.aa, ['off', 'smaa', 'msaa'] as const, b.aa), drawDistance: num(g.drawDistance, 200, 1200, b.drawDistance), textures: one(g.textures, [1, 2] as const, b.textures),
      peds: num(g.peds, 0, 30, b.peds), traffic: num(g.traffic, 0, 24, b.traffic),
    },
    sensitivity: num(r.sensitivity, 0.2, 3, 1), invertY: bool(r.invertY, false), showFps: bool(r.showFps, false), motion: bool(r.motion, true), volume: num(r.volume, 0, 1, 0.7), adaptive: bool(r.adaptive, false), control: one<Control>(r.control, ['auto', 'touch', 'keys'], 'auto'), touch: sanitizeTouch(r.touch),
  };
}
