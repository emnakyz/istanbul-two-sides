import { describe, expect, it } from 'vitest';
import { CAR, TramRun, type Person } from '../../src/gameplay/streetTram';
import { heightAt } from '../../src/world/plan';

const DT = 1 / 60;
const until = (r: TramRun, done: () => boolean, people: readonly Person[] = [], max = 400): number => { let t = 0; while (!done() && t < max) { r.step(DT, people); t += DT; } return t; };

describe('tram of İstiklal Avenue', () => {
  it('calls at every stop in turn, to Taksim and back', () => {
    const r = new TramRun(), calls: string[] = []; r.onStop = (i) => calls.push(r.stops[i]!.name); until(r, () => calls.length === 5, [], 900);
    expect(calls).toEqual(['Galatasaray', 'Taksim', 'Galatasaray', 'Tünel', 'Galatasaray']);
  });
  it('starts and stops gently, never faster than a jogger, and stays on the rails', () => {
    const r = new TramRun(); let v = 0, x = r.x, z = r.z; const end = r.stops.at(-1)!.s;
    for (let t = 0; t < 300; t += DT) {
      r.step(DT, []); expect(r.v).toBeLessThanOrEqual(3.41); expect(Math.abs(r.v - v) / DT).toBeLessThan(2.7); v = r.v; expect(Math.hypot(r.x - x, r.z - z)).toBeLessThan(0.08); x = r.x; z = r.z;
      expect(r.s).toBeGreaterThan(CAR.half); expect(r.s).toBeLessThanOrEqual(end + 0.01); const [a, b] = r.at(r.s); expect(Math.hypot(a - r.x, b - r.z)).toBeLessThan(0.15); expect(Math.abs(r.y - heightAt(r.x, r.z) - 0.14)).toBeLessThan(0.12);
    }
  });
  it('opens the doors only while standing and shuts them before it leaves', () => {
    const r = new TramRun(); let opened = 0; for (let t = 0; t < 200; t += DT) { r.step(DT, []); if (r.open) opened++; if (r.v > 0) expect(r.doors).toBe(0); } expect(opened).toBeGreaterThan(300);
  });
  it('stops in front of somebody on the track, rings, and goes on when the way is free', () => {
    const r = new TramRun(); let bells = 0; r.onBell = () => { bells++; }; until(r, () => r.v > 3.3); const [x, z] = r.at(r.s + CAR.half + 9), who = [{ x, z }]; bells = 0;
    for (let t = 0; t < 20; t += DT) { r.step(DT, who); expect(r.clear(who, 20)).toBeGreaterThan(0.3); } expect(r.v).toBeLessThan(0.05); expect(bells).toBeGreaterThan(1); const s = r.s; until(r, () => r.s > s + 5, [], 20); expect(r.s).toBeGreaterThan(s + 4.9);
  });
  it('does not stop for people who walk beside the track', () => { const r = new TramRun(); until(r, () => r.v > 3.3); const [x, z] = r.at(r.s + 12), c = Math.cos(r.yaw), s = Math.sin(r.yaw), side = [{ x: x - c * 2.6, z: z + s * 2.6 }]; for (let t = 0; t < 4; t += DT) { r.step(DT, side); expect(r.v).toBeGreaterThan(3); } });
  it('waits while somebody is getting in, and tells the time until it comes', () => {
    const r = new TramRun(); expect(r.eta(0)).toBe(0); r.hold = true; until(r, () => false, [], 60); expect(r.standing).toBe(true); expect(r.open).toBe(true); r.hold = false;
    const guess = r.eta(1), t = until(r, () => r.standing && r.stop === 1 && r.open); expect(Math.abs(guess - t)).toBeLessThan(12);
  });
});
