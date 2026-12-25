import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveStore, parseSave, type SaveData } from '../../src/gameplay/save';
import { DEFAULTS, PRESETS, sanitizeSettings } from '../../src/core/settings';

const steps = { m1: 5, m2: 3 }, models = ['sedan'];
const good: SaveData = { version: 1, savedAt: '2026-01-01', player: { x: 1, z: 2, yaw: 0.5, health: 80 }, money: 900, hour: 17.5, rain: 1, playTime: 60, missions: { completed: ['m1'], active: { id: 'm2', step: 1, left: 42 } }, vehicle: { model: 'sedan', color: 0x123456, x: 3, z: 4, yaw: 1, health: 70, driving: true }, missionCar: null };
const memory = (): { m: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => undefined); });

describe('save games', () => {
  it('survive a round trip', () => { const s = new SaveStore(memory(), steps, models); expect(s.write(good)).toBe(true); expect(s.load()).toEqual({ data: good, fromBackup: false }); expect(s.import(s.export(good))).toEqual(good); });
  it('fall back to the previous save when the newest is damaged', () => { const mem = memory(), s = new SaveStore(mem, steps, models); s.write(good); s.write({ ...good, money: 5 }); mem.m.set('kayip-sehir.kayit', '{"version":1,"pla'); const l = s.load()!; expect(l.fromBackup).toBe(true); expect(l.data.money).toBe(900); });
  it('never lets a damaged save replace a good backup', () => { const mem = memory(), s = new SaveStore(mem, steps, models); s.write(good); s.write({ ...good, money: 5 }); mem.m.set('kayip-sehir.kayit', 'xx'); s.write({ ...good, money: 7 }); mem.m.set('kayip-sehir.kayit', 'xx'); expect(s.load()!.data.money).toBe(900); });
  it('ignores mission names that only exist on the object prototype', () => { expect(parseSave({ ...good, missions: { completed: ['toString', '__proto__', 'constructor', 'm1'], active: { id: 'constructor', step: 0 } } }, steps, models)?.missions).toEqual({ completed: ['m1'], active: null }); });
  it('reports storage that refuses to write', () => { const mem = memory(); mem.setItem = () => { throw new Error('QuotaExceeded'); }; expect(new SaveStore(mem, steps, models).write(good)).toBe(false); });
  it.each([null, 5, 'x', [], {}, { ...good, version: 2 }, { ...good, money: -1 }, { ...good, money: NaN }, { ...good, player: { ...good.player, x: 1e9 } }, { ...good, player: { ...good.player, health: '80' } }, { ...good, missions: null }])('reject invalid data %#', (v) => { expect(parseSave(v, steps, models)).toBeNull(); });
  it('keep the parked mission car, and still accept saves written before it existed', () => { const c = { x: 5, z: 6, yaw: 0, health: 40 }, { missionCar: _, ...old } = good; void _; expect(parseSave({ ...good, missionCar: c }, steps, models)!.missionCar).toEqual(c); expect(parseSave(old, steps, models)!.missionCar).toBeNull(); expect(parseSave({ ...good, missionCar: { x: 'a' } }, steps, models)!.missionCar).toBeNull(); });
  it('work anywhere in the city, also on the bridge deck', () => { for (const p of [{ x: -2860, z: -830 }, { x: -2014, z: -1639, y: 32.2 }]) { const g = { ...good, player: { ...good.player, ...p }, vehicle: { ...good.vehicle!, ...p } }, s = new SaveStore(memory(), steps, models); expect(s.write(g)).toBe(true); expect(s.load()!.data).toEqual(g); } });
  it('drop unknown missions, steps and vehicles but keep the rest', () => { const p = parseSave({ ...good, evil: 1, missions: { completed: ['m1', 'm1', 'zz', 3], active: { id: 'm2', step: 99 } }, vehicle: { ...good.vehicle, model: 'tank' } }, steps, models)!; expect(p.missions).toEqual({ completed: ['m1'], active: null }); expect(p.vehicle).toBeNull(); expect(p).not.toHaveProperty('evil'); });
});
describe('settings', () => {
  it('turn garbage into defaults', () => { for (const v of [null, 3, 'x', [], { graphics: 'no' }, { graphics: { scale: NaN, shadows: 9, aa: 'x', preset: 'mega' }, sensitivity: 'fast' }]) expect(sanitizeSettings(v)).toEqual(DEFAULTS); });
  it('clamp numbers and keep valid choices', () => { const s = sanitizeSettings({ graphics: { ...PRESETS.dusuk, scale: 99 }, sensitivity: 0 }); expect(s.graphics.scale).toBe(1.25); expect(s.graphics.preset).toBe('dusuk'); expect(s.sensitivity).toBe(0.2); });
});
