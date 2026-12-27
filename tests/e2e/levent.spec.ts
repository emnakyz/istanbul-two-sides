import { expect, roam, test } from './helpers';
import type { Page } from '@playwright/test';

// Levent and Maslak: by car from Beşiktaş and Taksim, over the elevated road, on foot across a plaza, with the real keys.
type Leg = readonly [name: string, x: number, z: number];
interface Ride { left: number; jam?: number[]; err?: string; waits: number; kmh: number; jump: number; air: number; under: number; health: number; rec: number }
/** Drives a list of legs with one car; `jump` is the largest change of height in one step of 1/60 s, `air` counts steps without a wheel on the ground, `under` steps below a road deck the car should be on (its ends lie on the road before it). */
const drive = (page: Page, from: readonly [number, number, number], legs: readonly Leg[], o: { speed: number; fast?: boolean; quiet?: boolean }): Promise<Record<string, Ride>> => page.evaluate(async ({ from, legs, o }) => {
  const g = window.dbg.game, P = window.pilot, net = g.world.net, out: Record<string, Ride> = {}; if (o.quiet) g.traffic.max = 0;
  const e = net.nearest(from[0], from[1]).edge, y = e.y ? net.deckAt(from[0], from[1]) : undefined, [x, z] = e.y ? [from[0], from[1]] : P.kerb(from[0], from[1]); await g.placePlayer(from[0], from[1], 0, y); g.clearSpot(x, z, 9); if (o.quiet) for (const c of [...g.traffic.cars]) g.traffic.remove(c);
  const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, from[2], y); g.ride.instant(v); g.simulate(0.3);
  for (const [name, tx, tz] of legs) {
    let last = v.pos.y, jump = 0, air = 0, under = 0; const old = g.onFixed, r0 = v.recoveries; g.onFixed = () => { old(); jump = Math.max(jump, Math.abs(v.pos.y - last)); last = v.pos.y; if (!v.contacts) air++; const d = net.deckAt(v.pos.x, v.pos.z); if (d !== null && Math.abs(d - v.pos.y) < 2.5 && v.pos.y < d - 0.5 && net.fields(v.pos.x, v.pos.z)[0] > 0) under++; };
    const r = await P.tour(tx, tz, { stop: false, r: 14, max: 420, ...o }); g.onFixed = old; out[name] = { left: r.left, jam: r.jam, err: r.err, waits: r.waits, kmh: r.kmh, jump: +jump.toFixed(2), air, under, health: Math.round(v.health), rec: v.recoveries - r0 };
  }
  return out;
}, { from, legs, o });
const good = (r: Record<string, Ride>): void => { for (const [n, q] of Object.entries(r)) { const s = `${n} ${JSON.stringify(q)}`; expect(q.jam ?? null, s).toBeNull(); expect(q.err ?? null, s).toBeNull(); expect(q.left, s).toBeLessThan(15); expect(q.jump, s).toBeLessThan(0.3); expect(q.air, s).toBeLessThan(40); expect(q.under, s).toBe(0); } };

test('by car from Beşiktaş over Levent and Maslak to Taksim and back', async ({ game: page }) => {
  test.setTimeout(400_000); await roam(page);
  good(await drive(page, [-2553, -1575, Math.PI], [['Barbaros', -2424, -2080], ['Levent', -2656, -2310], ['Maslak', -2692, -2850], ['Şişli', -2900, -1880], ['Taksim', -2892, -1640]], { speed: 13 }));
  good(await drive(page, [-2894, -1690, Math.PI], [['Zincirlikuyu', -2660, -2175], ['Maslak', -2692, -2850], ['Levent', -2650, -2270], ['Beşiktaş', -2556, -1530]], { speed: 13 }));
});
test('at 25 m/s through the district: the city is there in time, no jump, no fall', async ({ game: page }) => {
  test.setTimeout(300_000); await roam(page);
  const r = await drive(page, [-2560, -1800, -1.85], [['viaduct', -2806, -2700], ['second bridge', -2520, -2799], ['round the north', -2692, -2850], ['down the avenue', -2643, -2215], ['to the bridge', -2560, -1798]], { speed: 25, fast: true, quiet: true });
  good(r); expect(r.viaduct!.kmh).toBeGreaterThan(75); for (const q of Object.values(r)) expect(q.rec).toBe(0);
});
test('the elevated road can be driven both ways and stays above the streets', async ({ game: page }) => {
  test.setTimeout(240_000); await roam(page);
  good(await drive(page, [-2575, -1805, -1.85], [['north', -2806, -2700]], { speed: 18, fast: true })); good(await drive(page, [-2819, -2660, 0.2], [['south', -2738, -1960]], { speed: 18, fast: true }));
  // A car on the deck and the traffic below do not see each other
  const r = await page.evaluate(async () => { const g = window.dbg.game, net = g.world.net, x = -2799, z = -2124, y = net.deckAt(x, z); g.ride.eject?.(); await g.placePlayer(x, z, 0, y); return { up: g.player.pos.y, deck: y, seen: g.obstacles().filter((o: { x: number; y?: number }) => o.y !== undefined).length }; }); expect(Math.abs(r.up - r.deck), JSON.stringify(r)).toBeLessThan(0.5); expect(r.seen).toBeGreaterThan(0);
});
test('on foot across the plazas of Levent, among people', async ({ game: page }) => {
  test.setTimeout(200_000); await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, p = g.player, P = window.pilot; await g.placePlayer(-2666, -2232, Math.PI); g.simulate(20); const people = g.peds.active, r0 = p.recoveries, left: number[] = [];
    for (const [x, z] of [[-2668, -2226], [-2670, -2192], [-2664, -2186]]) left.push(P.walk(x, z, 1.6, 40).left); await g.placePlayer(-2609, -2242, 0); for (const [x, z] of [[-2603, -2238], [-2594, -2238]]) left.push(P.walk(x, z, 1.6, 40).left); const door = p.pos.y;
    await g.placePlayer(-2655, -2374, 1.5); for (const [x, z] of [[-2640, -2378.5], [-2600, -2378.5], [-2594, -2374]]) left.push(P.walk(x, z, 1.6, 50).left);
    // Down the way to the car park: as far as the shutter
    await g.placePlayer(-2458.5, -2234, -1.57); P.walk(-2477, -2234, 1.2, 25); return { left, people, rec: p.recoveries - r0, door, park: [p.pos.x, p.pos.y, p.pos.z], top: g.world.net.nearest(-2462, -2234).d };
  });
  for (const l of r.left) expect(l, JSON.stringify(r)).toBeLessThan(1.7); expect(r.people, JSON.stringify(r)).toBeGreaterThan(5); expect(r.rec, JSON.stringify(r)).toBe(0); expect(r.park[0], JSON.stringify(r)).toBeLessThan(-2475);
});
test('patrol cars follow along the avenue and over the elevated road and stay on the roads', async ({ game: page }) => {
  test.setTimeout(200_000); await roam(page);
  for (const a of [{ x: -2652, z: -2270, tx: -2680, tz: -2660, deck: false }, { x: -2823, z: -2262, tx: -2806, tz: -2700, deck: true }]) {
    const r = await page.evaluate(async ({ x, z, tx, tz, deck }) => {
      const g = window.dbg.game, P = g.police, net = g.world.net, y = deck ? net.deckAt(x, z) : undefined; if (g.ride.phase === 'driving') g.ride.eject(); P.clear(); g.onFine = () => 0;
      await g.placePlayer(x, z, 0, y); g.clearSpot(x, z, 8); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, Math.atan2(tx - x, tz - z), y); g.ride.instant(v); g.simulate(0.3); P.last.copy(v.pos);
      const out = { cars: 0, seen: 0, off: 0, deck: 0 }, it = window.pilot.steer(tx, tz, { speed: 9, stop: false, r: 14, max: 30 });
      await window.pilot.blind(async () => { for (let k = 1; !it.next().done && g.ride.phase === 'driving'; k++) { P.level = 4; if (k % 20 === 0) await new Promise((f) => setTimeout(f, 0)); out.cars = Math.max(out.cars, P.cars.length); for (const c of P.cars) { out.seen++; const d = net.deckAt(c.pos.x, c.pos.z); if (d !== null && Math.abs(d - c.pos.y) < 1.5) out.deck++; else if (net.fields(c.pos.x, c.pos.z)[0] > 6) out.off++; } } });
      return out;
    }, a);
    expect(r.cars, JSON.stringify(r)).toBeGreaterThan(1); expect(r.off, JSON.stringify(r)).toBeLessThan(r.seen * 0.06); if (a.deck) expect(r.deck, JSON.stringify(r)).toBeGreaterThan(r.seen * 0.3);
  }
});
