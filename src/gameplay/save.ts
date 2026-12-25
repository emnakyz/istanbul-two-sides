/** Versioned, validated save games with a rolling backup. Pure data: no engine imports. */
import { TERRAIN } from '../world/plan';
import type { ActiveState } from './missions';
export const SAVE_VERSION = 1;
export interface SaveData {
  version: number; savedAt: string; player: At; money: number; hour: number; rain: number; playTime: number;
  missions: { completed: string[]; active: ActiveState | null }; vehicle: (At & { model: string; color: number; driving: boolean }) | null;
  /** The mission car when the player saved while driving another one. */ missionCar: At | null;
}
/** `y` tells the bridge deck from the street below; saves of V1 do not have it. */
interface At { x: number; z: number; y?: number; yaw: number; health: number }
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const KEY = 'kayip-sehir.kayit', BACKUP = 'kayip-sehir.kayit.yedek';

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown, a: number, b: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null);

const placeOf = (v: Record<string, unknown> | null): Omit<At, 'health'> | null => { const x = num(v?.x, TERRAIN.x0, TERRAIN.x1), z = num(v?.z, TERRAIN.z0, TERRAIN.z1 + 60), yaw = num(v?.yaw, -1e4, 1e4), y = num(v?.y, -10, 300); return x === null || z === null || yaw === null ? null : { x, z, yaw, ...(y === null ? {} : { y }) }; };
const carAt = (v: Record<string, unknown> | null): At | null => { const p = placeOf(v); return p && { ...p, health: num(v?.health, 0, 100) ?? 100 }; };
/** Returns a clean copy, or null when anything essential is wrong. Unknown fields are dropped. */
export function parseSave(raw: unknown, missionSteps: Record<string, number>, models: readonly string[]): SaveData | null {
  const r = obj(raw), p = obj(r?.player), m = obj(r?.missions); if (!r || !p || !m || r.version !== SAVE_VERSION) return null;
  const place = placeOf(p), health = num(p.health, 0, 100), money = num(r.money, 0, 1e9), hour = num(r.hour, 0, 24);
  if (place === null || health === null || money === null || hour === null || !Array.isArray(m.completed)) return null;
  const completed = [...new Set(m.completed.filter((q): q is string => typeof q === 'string' && Object.hasOwn(missionSteps, q)))];
  const a = obj(m.active); let active: ActiveState | null = null; if (a && typeof a.id === 'string' && Object.hasOwn(missionSteps, a.id) && !completed.includes(a.id)) { const s = num(a.step, 0, missionSteps[a.id]! - 1); if (s !== null && Number.isInteger(s)) active = { id: a.id, step: s, left: num(a.left, 0, 3600) }; }
  const v = obj(r.vehicle); let vehicle: SaveData['vehicle'] = null; const at = carAt(v); if (v && at && typeof v.model === 'string' && models.includes(v.model)) vehicle = { ...at, model: v.model, color: num(v.color, 0, 0xffffff) ?? 0xffffff, driving: v.driving === true };
  return { version: SAVE_VERSION, savedAt: typeof r.savedAt === 'string' ? r.savedAt.slice(0, 40) : '', player: { ...place, health }, money, hour, rain: num(r.rain, 0, 1) ?? 0, playTime: num(r.playTime, 0, 1e9) ?? 0, missions: { completed, active }, vehicle, missionCar: carAt(obj(r.missionCar)) };
}

export class SaveStore {
  constructor(private readonly store: Store, private readonly missionSteps: Record<string, number>, private readonly models: readonly string[]) {}
  private read(k: string): SaveData | null { const t = this.store.getItem(k); if (!t) return null; try { return parseSave(JSON.parse(t), this.missionSteps, this.models); } catch (e) { console.warn(`Kayıt okunamadı (${k}):`, e); return null; } }
  /** Newest valid save; falls back to the backup when the main slot is damaged. */
  load(): { data: SaveData; fromBackup: boolean } | null { const a = this.read(KEY); if (a) return { data: a, fromBackup: false }; const b = this.read(BACKUP); return b ? { data: b, fromBackup: true } : null; }
  /** False when the browser refuses to store data. */
  write(d: SaveData): boolean { try { const old = this.store.getItem(KEY); if (old && this.read(KEY)) this.store.setItem(BACKUP, old); this.store.setItem(KEY, JSON.stringify(d)); return this.read(KEY) !== null; } catch (e) { console.warn('Kayıt yazılamadı:', e); return false; } }
  export(d: SaveData): string { return JSON.stringify(d, null, 2); }
  import(text: string): SaveData | null { try { return parseSave(JSON.parse(text), this.missionSteps, this.models); } catch { return null; } } // malformed JSON is an ordinary "invalid file" answer
}
