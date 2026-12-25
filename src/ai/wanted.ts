/** Pure rules of the wanted level: offences, escape, arrest, fines and where a patrol may appear. */

export type Offence = 'red' | 'speed' | 'wrong' | 'car' | 'person';
export const OFFENCE_TEXT: Readonly<Record<Offence, string>> = { red: 'Kırmızı ışık ihlali', speed: 'Aşırı hız', wrong: 'Ters yönde sürüş', car: 'Araca çarptın', person: 'Yayaya çarptın' };
export const MAX_LEVEL = 5;

/** New level after an offence that the police saw. A light bump (under 18 km/h) is only a warning. */
export function raise(level: number, kind: Offence, speed: number): number {
  if (kind === 'car' && speed < 5) return level;
  // Repeating a traffic offence while already wanted for it does not add up past two stars
  if ((kind === 'red' || kind === 'speed' || kind === 'wrong') && level >= 2) return level;
  const start = kind === 'person' ? 2 : 1;
  return Math.min(MAX_LEVEL, Math.max(start, level + 1));
}
/** Seconds out of sight after which one star is lost. */
export const escapeAfter = (level: number): number => 8 + 4 * level;
export const carsFor = (level: number): number => Math.min(4, Math.max(0, level));
export const fineFor = (level: number): number => [0, 250, 600, 1200, 2500, 5000][level] ?? 0;
export const ARREST_SECONDS = 3;
/** Seconds the player has been standing next to the police; moving off runs the clock back quickly. */
export const arrestTick = (t: number, close: boolean, speed: number, dt: number): number => (close && speed < 0.8 ? t + dt : Math.max(0, t - 3 * dt));
export const speeding = (speed: number, limit: number): boolean => speed > limit * 1.4 + 3;
/** A patrol appears far away, outside the picture and never in front of where the player is looking. */
export function spawnAllowed(dx: number, dz: number, yaw: number, visible: boolean): boolean {
  const d = Math.hypot(dx, dz);
  return !visible && d >= 90 && d <= 220 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < 0.6;
}
