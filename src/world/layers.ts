/** Surfaces of the city's single texture-array material: which layer a material name uses and how it is shaded. Worker-safe. */
export const LAYER_TEXTURES = [
  'asphalt', 'asphalt_patch', 'curb_concrete', 'paving', 'paving_promenade', 'grass', 'concrete', 'marble', 'soil', 'stone_blocks', 'granite_cobble', 'plaster', 'plaster_dirty',
  'brick', 'tiles_ceramic', 'roof_tiles', 'metal_shutter', 'wood_planks', 'metal_painted', 'sand_or_pebbles', 'facade_modern_1', 'facade_modern_2', 'facade_modern_3', 'facade_old_1', 'facade_old_2',
] as const;
type Tex = (typeof LAYER_TEXTURES)[number];
export const METRES: Record<Tex, number> = {
  asphalt: 3, asphalt_patch: 3, curb_concrete: 1.5, paving: 1.9, paving_promenade: 1.8, grass: 1.4, concrete: 2.5, marble: 2, soil: 2, stone_blocks: 3, granite_cobble: 1.6, plaster: 2.5, plaster_dirty: 3,
  brick: 1.4, tiles_ceramic: 1.3, roof_tiles: 2.9, metal_shutter: 2, wood_planks: 1.5, metal_painted: 1.5, sand_or_pebbles: 2.2, facade_modern_1: 24, facade_modern_2: 18, facade_modern_3: 48, facade_old_1: 18, facade_old_2: 18,
};
/** Shader switches. */
export const FLAG = { ground: 1, antiTile: 2, matte: 4, slabs: 8, glowMap: 16, glowFlat: 32, atlas: 64, bands: 128, curtain: 256, advert: 512 } as const;
export interface Surface {
  /** Texture; plain vertex colour without one. */
  tex?: Tex; color?: number; amp?: number; normal?: number; rough?: number; metal?: number; env?: number; flags?: number; glow?: number;
  /** Region of the shop/window atlas: u0, v0, width, height. */
  atlas?: readonly [number, number, number, number];
}
const { ground: G, antiTile: A, matte: M, slabs: S, glowMap: L, glowFlat: F, atlas: X, bands: B, curtain: C, advert: V } = FLAG;
const facade = (tex: Tex): Surface => ({ tex, amp: 0.1, flags: L, glow: 0.9 });
/** Everything opaque in the city. The position in this table is the layer id stored per vertex. */
export const SURFACES = {
  asphalt: { tex: 'asphalt', amp: 0.24, color: 0xb4b4b6, flags: G | A }, asphalt2: { tex: 'asphalt', amp: 0.2, color: 0xa3a3a6, flags: G | A }, asphaltPatch: { tex: 'asphalt', amp: 0.22, color: 0xa8a8aa, flags: G | A }, cycle: { tex: 'asphalt_patch', amp: 0.15, color: 0xc4685a, flags: G },
  curb: { tex: 'curb_concrete', amp: 0.2, flags: G }, paving: { tex: 'paving', amp: 0.2, flags: G }, promenade: { tex: 'paving_promenade', amp: 0.16, color: 0xe2dfda, flags: G | B }, grass: { tex: 'grass', amp: 0.3, rough: 3.4, flags: G | A | M }, concrete: { tex: 'concrete', amp: 0.22, flags: G }, yard: { tex: 'concrete', amp: 0.3, color: 0xb0aca4, flags: G },
  marble: { tex: 'marble', amp: 0.1, rough: 8, color: 0xcfc8b8, flags: G | S }, soil: { tex: 'soil', amp: 0.25, flags: G | A }, cobble: { tex: 'granite_cobble', amp: 0.2, flags: G }, gravel: { tex: 'sand_or_pebbles', amp: 0.2, flags: G }, coping: { tex: 'stone_blocks', amp: 0.2, color: 0xb9b4aa, flags: G }, quay: { tex: 'stone_blocks', amp: 0.2, color: 0xb9b4aa, flags: G },
  stone: { tex: 'stone_blocks', amp: 0.14 }, plaster: { tex: 'plaster', amp: 0.13, normal: 0.7 }, plasterDirty: { tex: 'plaster_dirty', amp: 0.22 }, brick: { tex: 'brick', amp: 0.15 }, tiles: { tex: 'tiles_ceramic', amp: 0.08 }, roof: { tex: 'roof_tiles', amp: 0.25 }, shutter: { tex: 'metal_shutter', amp: 0.12 }, wood: { tex: 'wood_planks', amp: 0.18 },
  metalB: { tex: 'metal_painted', amp: 0.1 }, concreteB: { tex: 'concrete', amp: 0.2 }, marbleB: { tex: 'marble', amp: 0.1, rough: 6 },
  facade_modern_1: facade('facade_modern_1'), facade_modern_2: facade('facade_modern_2'), facade_modern_3: facade('facade_modern_3'), facade_old_1: facade('facade_old_1'), facade_old_2: facade('facade_old_2'),
  frame: { rough: 0.42, metal: 0.05 }, iron: { rough: 0.5, metal: 0.35 }, lead: { rough: 0.62, metal: 0.2, amp: 0.22 }, gold: { rough: 0.25, metal: 1 }, lampPanel: { rough: 0.6, flags: F, glow: 2.4 }, farLand: { rough: 1 }, farRoof: { rough: 0.9 }, steel: { rough: 0.45, metal: 0.55 }, paintB: { rough: 0.7 }, granite: { tex: 'stone_blocks', amp: 0.16, color: 0x9da1a6, flags: G | B }, trackbed: { tex: 'granite_cobble', amp: 0.15, color: 0x8f9296, flags: G }, rail: { rough: 0.35, metal: 0.8 }, glowTile: { tex: 'tiles_ceramic', amp: 0.08, rough: 0.8, glow: 0.55 },
  /**
   * Glass curtain walls of the office towers, drawn by the shader alone (rendering/cityMaterial.ts). UVs count panes and storeys, the vertex colour tints the glass, the glow is the share of lit
   * offices. Here `color` and `metal` belong to the panels between the storeys, `amp` is their share of a storey and `env` half the width of a glazing bar in panes.
   */
  curtain: { color: 0x3a4248, amp: 0.24, env: 0.03, metal: 0.4, flags: C, glow: 1 }, curtainBand: { color: 0xe8e8e4, amp: 0.36, env: 0.022, metal: 0.05, flags: C, glow: 1 }, curtainSheer: { color: 0x8d979e, amp: 0.09, env: 0.016, metal: 0.7, flags: C, glow: 1 },
  hedge: { tex: 'grass', amp: 0.4, rough: 3.4, color: 0xb9cc98, flags: M }, basin: { color: 0x1f5a63, rough: 0.12, env: 0.45, flags: G },
  // One 4096² canvas: signs on the upper half, below it shop interiors, windows and blade signs
  sign: { atlas: [0, 0.5, 1, 0.5], rough: 0.45, flags: X, glow: 1.25 }, shopGlass: { atlas: [0, 0.25, 0.5, 0.25], rough: 0.06, env: 1.35, flags: X, glow: 0.8 }, glassWin: { atlas: [0.5, 0.25, 0.25, 0.25], rough: 0.08, env: 1.5, flags: X, glow: 1.15 }, blade: { atlas: [0.75, 0.25, 0.25, 0.25], rough: 0.45, flags: X, glow: 1.5 }, board: { atlas: [0, 0, 1, 0.25], rough: 0.5, flags: X, glow: 1.1 },
  /** Screens and advertising columns: the part of the canvas that belonged to the shop windows before they became rooms. */
  advert: { atlas: [0, 0.25, 0.5, 0.25], rough: 0.2, flags: X | V, glow: 0.75 },
  /** Painted steel under floodlights: the towers of the northern bridge. */
  steelLit: { rough: 0.55, metal: 0.1, amp: 0.06, glow: 0.42 },
} as const satisfies Record<string, Surface>;
export type SurfaceName = keyof typeof SURFACES;
export const SURFACE_NAMES = Object.keys(SURFACES) as SurfaceName[];
/** Mesh families besides the opaque city surface. */
export const DECALS = ['asphaltPatch', 'paint', 'roadDecal'] as const;
