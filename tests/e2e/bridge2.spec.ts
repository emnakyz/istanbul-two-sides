import { drive, expect, good, roam, test } from './helpers';

// The northern bridge and the roads on both shores, with the real keys: slowly and fast in both directions, the ring over both bridges, the shore road, the police.
const WEST = [-2360, -2779, 1.55] as const, EAST = [-1250, -2717, -1.35] as const;

test('over the northern bridge both ways, at 8 and at 25 m/s: wheels on the deck, no jump, nobody falls', async ({ game: page }) => {
  test.setTimeout(300_000); await roam(page);
  for (const speed of [25, 8]) for (const [from, name, x, z] of [[WEST, 'to Asia', -1290, -2712], [EAST, 'to Europe', -2350, -2791]] as const) {
    const r = await drive(page, from, [[name, x, z]], { speed, fast: true, quiet: true }); good(r); const q = r[name]!, s = `${speed} m/s ${name} ${JSON.stringify(q)}`;
    expect(q.kmh, s).toBeGreaterThan(speed * 3.6 * 0.85); expect(q.kmh, s).toBeLessThan(speed * 3.6 * 1.25); expect(q.jump, s).toBeLessThan(0.1); expect(q.air, s).toBeLessThan(6); expect(q.rec, s).toBe(0); expect(q.health, s).toBe(100);
  }
});
test('the barriers hold at 30 m/s, and a car in the sea comes back to the bridge', async ({ game: page }) => {
  test.setTimeout(200_000); await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, net = g.world.net, out: Record<string, number>[] = []; g.traffic.max = 0;
    for (const [x, z, side] of [[-1900, -2762, 1], [-1700, -2736, -1]] as const) { // towards the railing, towards the median
      const y = net.deckAt(x, z); await g.placePlayer(x, z, 0, y); for (const c of [...g.traffic.cars]) g.traffic.remove(c); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, 1.4965 - side * 0.3, y); g.ride.instant(v); g.simulate(0.2);
      v.body.setLinvel({ x: v.fwd.x * 30, y: 0, z: v.fwd.z * 30 }, true); let low = 99, out0 = 0; for (let k = 0; k < 40; k++) { g.simulate(0.1, ['KeyW']); const n = net.nearest(v.pos.x, v.pos.z, v.pos.y); low = Math.min(low, v.pos.y); out0 = Math.max(out0, n.d); } out.push({ low, off: +out0.toFixed(1), rec: v.recoveries });
    }
    // Put over the railing into the water: the game sets the car back on the deck
    const v = g.driving; v.set(-1800, -2790, 1.5, 3); g.simulate(3); const d = net.deckAt(v.pos.x, v.pos.z); return { out, rec: v.recoveries, deck: d === null ? null : Math.abs(d - v.pos.y), at: [v.pos.x, v.pos.y, v.pos.z] };
  });
  const s = JSON.stringify(r); for (const q of r.out) { expect(q.low, s).toBeGreaterThan(49); expect(q.off, s).toBeLessThan(12.5); expect(q.rec, s).toBe(0); } expect(r.rec, s).toBeGreaterThan(0); expect(r.deck, s).not.toBeNull(); expect(r.deck, s).toBeLessThan(0.5);
});
test('the ring from Maslak over the new bridge and Kavacık to the first bridge and back, in traffic, and down to the quay', async ({ game: page }) => {
  test.setTimeout(400_000); await roam(page);
  good(await drive(page, [-2676, -2866, 1.75], [['bridge', -1800, -2741], ['Kavacık', -1232, -2352], ['first bridge', -1500, -1481]], { speed: 18, fast: true }));
  good(await drive(page, [-1470, -1467, 1.3], [['Kavacık', -1238, -2330], ['slope road', -1376, -2660], ['quay', -1477, -2800], ['Kandilli', -1553, -2318], ['Beylerbeyi', -1700, -1684]], { speed: 14 }));
  // The place for two on the quay, reached on foot from the road
  const r = await page.evaluate(async () => { const g = window.dbg.game; g.ride.eject?.(); await g.placePlayer(-1482, -2806, -1.57); const w = window.pilot.walk(-1515, -2806, 1.6, 60); g.simulate(8); return { left: w.left, people: g.peds.active, rec: g.player.recoveries }; }); expect(r.left, JSON.stringify(r)).toBeLessThan(1.7); expect(r.people, JSON.stringify(r)).toBeGreaterThan(2);
});
test('patrol cars follow over the bridge, among the traffic', async ({ game: page }) => {
  test.setTimeout(200_000); await roam(page);
  for (const a of [{ x: -2120, z: -2769, tx: -1500, tz: -2723 }, { x: -1560, z: -2738, tx: -2150, tz: -2782 }]) {
    const r = await page.evaluate(async ({ x, z, tx, tz }) => {
      const g = window.dbg.game, P = g.police, net = g.world.net, y = net.deckAt(x, z); if (g.ride.phase === 'driving') g.ride.eject(); P.clear(); g.onFine = () => 0;
      await g.placePlayer(x, z, 0, y); g.clearSpot(x, z, 8); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, Math.atan2(tx - x, tz - z), y); g.ride.instant(v); g.simulate(0.3); P.last.copy(v.pos);
      const out = { cars: 0, seen: 0, off: 0, deck: 0, far: 0, traffic: 0 }, start = new Map<object, number>(), it = window.pilot.steer(tx, tz, { speed: 10, stop: false, r: 14, max: 32 });
      await window.pilot.blind(async () => { for (let k = 1; !it.next().done && g.ride.phase === 'driving'; k++) { P.level = 4; if (k % 20 === 0) await new Promise((f) => setTimeout(f, 0)); out.cars = Math.max(out.cars, P.cars.length); out.traffic = Math.max(out.traffic, g.traffic.cars.filter((c: { path: { y?: number[] } }) => c.path.y).length); for (const c of P.cars) { out.seen++; const d = net.deckAt(c.pos.x, c.pos.z); if (d !== null && Math.abs(d - c.pos.y) < 1.5) { out.deck++; if (!start.has(c)) start.set(c, c.pos.x); out.far = Math.max(out.far, Math.abs(c.pos.x - start.get(c)!)); } else if (net.fields(c.pos.x, c.pos.z)[0] > 6) out.off++; } } });
      return out;
    }, a);
    const s = JSON.stringify(r); expect(r.cars, s).toBeGreaterThan(1); expect(r.off, s).toBeLessThan(r.seen * 0.06); expect(r.deck, s).toBeGreaterThan(r.seen * 0.5); expect(r.far, s).toBeGreaterThan(120); expect(r.traffic, s).toBeGreaterThan(3);
  }
});
