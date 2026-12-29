/** What fingers on the glass mean, as plain numbers; the pads of the interface (ui/touch.ts) put them into the Input. */
import { clamp } from './rng';

export interface Stick { x: number; y: number; /** 0…1 */ m: number }
/** Deflection of a stick by (dx, dy) pixels: nothing inside the dead zone, then evenly up to 1 at the rim. Direction kept. */
export function stick(dx: number, dy: number, radius: number, dead = 0.14): Stick { const l = Math.hypot(dx, dy), m = clamp((l / radius - dead) / (1 - dead), 0, 1); return m > 0 ? { x: (dx / l) * m, y: (dy / l) * m, m } : { x: 0, y: 0, m: 0 }; }
/** Running starts at the rim and lasts until the thumb is clearly back inside. */
export const runs = (m: number, was: boolean): boolean => m > (was ? 0.78 : 0.94);
/** Share of the full walking or running speed: slow steps just outside the dead zone, a normal walk from four fifths on. */
export const pace = (m: number, run: boolean): number => (m <= 0 ? 0 : run ? Math.max(0.6, m) : 0.35 + 0.65 * Math.min(1, m / 0.8));
/** Pair of steering arrows; x = -1…1 from its left to its right edge. The outer halves steer fully, so that a thumb need not be exact. */
export const arrows = (x: number): number => Math.sign(x) * clamp((Math.abs(x) - 0.1) / 0.45, 0, 1);
/** Pedal; y = 0 at its lower edge, 1 at the upper one. */
export const pedal = (y: number): number => clamp(0.4 + y, 0.4, 1);
/** Steering wheel: how far it turns to full lock, in radians. */
export const LOCK = 1.9;
export const turned = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
