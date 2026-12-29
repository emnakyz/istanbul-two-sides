import { test as base, expect, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any -- page-side handle of the game */
declare global { interface Window { dbg: any; pilot: any } }
export { expect };
/** Opens the game and fails the test on any page error, console error or failed request. */
export const test = base.extend<{ game: Page }>({
  game: async ({ page }, use) => {
    const bad: string[] = []; page.on('pageerror', (e) => bad.push(`page error: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text()}`); }); page.on('requestfailed', (r) => bad.push(`request failed: ${r.url()}`)); page.on('response', (r) => { if (r.status() >= 400) bad.push(`HTTP ${r.status()}: ${r.url()}`); });
    await open(page); await use(page); expect(bad).toEqual([]);
  },
});
export async function open(page: Page): Promise<void> { await page.addInitScript({ path: 'tests/e2e/pilot.js' }); await page.goto('./'); await page.waitForFunction(() => window.dbg, null, { timeout: 90_000 }); const fps = Number(process.env.E2E_FPS); if (fps) await page.evaluate((f) => window.pilot.cap(f), fps); }
/** Straight into free roam; pointer lock is not available in headless runs. The drives and missions are about something else: nobody is arrested for a bump that a patrol happens to see (play.spec.ts has the arrest). */
export const roam = (page: Page): Promise<void> => page.evaluate(() => { const d = window.dbg; d.game.input.lock = () => undefined; d.game.police.onArrest = () => undefined; d.play(); return d.director.apply(null); });
export async function mission(page: Page, id: string, done: string[], at?: [number, number, number]): Promise<void> { await page.evaluate(async ([id, done, at]) => { const d = window.dbg; d.game.input.lock = () => undefined; d.game.police.onArrest = () => undefined; d.play(); await d.director.apply(null); d.director.run.completed = done; if (at) await d.game.placePlayer(...at); await d.director.begin(id); }, [id, done, at] as const); }
export const state = (page: Page): Promise<any> => page.evaluate(() => window.pilot.state());

export type Leg = readonly [name: string, x: number, z: number];
export interface Ride { left: number; jam?: (number | string)[]; err?: string; waits: number; kmh: number; jump: number; air: number; under: number; health: number; rec: number }
/** Drives a list of legs with one car; `jump` is the largest change of height in one step of 1/60 s, `air` counts steps without a wheel on the ground, `under` steps below a road deck the car should be on (its ends lie on the road before it). */
export const drive = (page: Page, from: readonly [number, number, number], legs: readonly Leg[], o: { speed: number; fast?: boolean; quiet?: boolean }): Promise<Record<string, Ride>> => page.evaluate(async ({ from, legs, o }) => {
  const g = window.dbg.game, P = window.pilot, net = g.world.net, out: Record<string, Ride> = {}; if (o.quiet) g.traffic.max = 0;
  const e = net.nearest(from[0], from[1]).edge, y = e.y ? net.deckAt(from[0], from[1]) : undefined, [x, z] = e.y ? [from[0], from[1]] : P.kerb(from[0], from[1]); await g.placePlayer(from[0], from[1], 0, y); g.clearSpot(x, z, 9); if (o.quiet) for (const c of [...g.traffic.cars]) g.traffic.remove(c);
  const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, from[2], y); g.ride.instant(v); g.simulate(0.3);
  for (const [name, tx, tz] of legs) {
    let last = v.pos.y, jump = 0, air = 0, under = 0; const old = g.onFixed, r0 = v.recoveries; g.onFixed = () => { old(); jump = Math.max(jump, Math.abs(v.pos.y - last)); last = v.pos.y; if (!v.contacts) air++; const d = net.deckAt(v.pos.x, v.pos.z); if (d !== null && Math.abs(d - v.pos.y) < 2.5 && v.pos.y < d - 0.5 && net.fields(v.pos.x, v.pos.z)[0] > 0) under++; };
    const r = await P.tour(tx, tz, { stop: false, r: 14, max: 420, ...o }); g.onFixed = old; out[name] = { left: r.left, jam: r.jam, err: r.err, waits: r.waits, kmh: r.kmh, jump: +jump.toFixed(2), air, under, health: Math.round(v.health), rec: v.recoveries - r0 };
  }
  return out;
}, { from, legs, o });
export const good = (r: Record<string, Ride>): void => { for (const [n, q] of Object.entries(r)) { const s = `${n} ${JSON.stringify(q)}`; expect(q.jam ?? null, s).toBeNull(); expect(q.err ?? null, s).toBeNull(); expect(q.left, s).toBeLessThan(15); expect(q.jump, s).toBeLessThan(0.3); expect(q.air, s).toBeLessThan(40); expect(q.under, s).toBe(0); } };
