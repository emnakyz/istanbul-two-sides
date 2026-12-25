import { expect, roam, test } from './helpers';
/* eslint-disable @typescript-eslint/no-explicit-any -- page-side handles */

test('walking off a quay puts the player back once, on ground he can walk away from', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, p = g.player, out: any[] = [];
    for (const [x, z] of [[-60, 175], [0, 194], [-150, 149], [80, 174.5], [-215.5, 173]] as const) {
      await g.placePlayer(x, z, 0); g.cam.yaw = 0; g.simulate(0.5); const from = p.recoveries; let k = 0;
      while (p.recoveries === from && k++ < 80) g.simulate(0.1, ['KeyW']); // yaw 0 looks south, out to sea
      const fell = p.recoveries - from; g.simulate(6); const again = p.recoveries - from - fell, at = p.pos.z;
      g.cam.yaw = Math.PI; g.simulate(4, ['KeyW']); out.push({ x, z, fell, again, back: at - p.pos.z, more: p.recoveries - from - fell - again });
    }
    return out;
  });
  for (const q of r) { expect(q, JSON.stringify(q)).toMatchObject({ fell: 1, again: 0, more: 0 }); expect(q.back, JSON.stringify(q)).toBeGreaterThan(2); }
});

test('the Bosphorus bridge can be driven both ways; a save on the deck stays on the deck', async ({ game: page }) => {
  await roam(page);
  for (const [from, to] of [[[-1700, -1547], [-2330, -1731]], [[-2330, -1731], [-1700, -1547]]] as const) {
    const r = await page.evaluate(async ([from, to]) => {
      const g = window.dbg.game, dx = to[0] - from[0], dz = to[1] - from[1], l = Math.hypot(dx, dz), x = from[0] - (dz / l) * 6, z = from[1] + (dx / l) * 6, y = g.world.net.deckAt(x, z); // middle lane on the right
      await g.placePlayer(x, z, 0, y); g.clearSpot(x, z, 12); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, Math.atan2(dx, dz), y); g.ride.instant(v); g.simulate(0.3);
      const t = await window.pilot.tour(to[0], to[1], { speed: 18, stop: false, r: 14, max: 120 }); return { deck: y, left: t.left, low: t.low, jam: t.jam ?? null, y: v.pos.y, health: v.health };
    }, [from, to]);
    expect(r.jam, JSON.stringify(r)).toBeNull(); expect(r.left).toBeLessThan(16); expect(r.low, 'never below the deck').toBeGreaterThan(15); expect(r.health).toBeGreaterThan(40);
  }
  const s = await page.evaluate(async () => { const { game: g, director: d } = window.dbg, y = g.driving.pos.y, save = d.snapshot(); await d.apply(save); g.simulate(1); return { y, now: g.driving?.pos.y ?? null, rec: g.player.recoveries, ok: d.save(true) }; });
  expect(s.ok).toBe(true); expect(Math.abs(s.now! - s.y)).toBeLessThan(0.6);
});

test('the Galata bridge: by car to Sultanahmet and back, on foot along the anglers', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, net = window.dbg.world.net, P = window.pilot; await g.placePlayer(-2780, -722, 0); const [x, z] = P.kerb(-2780, -722); g.clearSpot(x, z, 9); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, -2.2, undefined); g.ride.instant(v); g.simulate(0.3);
    const there = await P.tour(-2862, -171, { speed: 12, stop: false, r: 12, max: 260 }), up = v.pos.y, back = await P.tour(-2850, -688, { speed: 12, stop: false, r: 12, max: 260 }); g.ride.eject?.(); g.simulate(1);
    const y = net.deckAt(-2897.5, -600); await g.placePlayer(-2897.5, -600, 0, y); const from = g.player.pos.y, walk = P.walk(-2899.5, -500, 1.5, 60); return { there, back, up, deck: y, from, walk, y: g.player.pos.y, rec: g.player.recoveries };
  });
  for (const t of [r.there, r.back]) { expect(t.jam ?? null, JSON.stringify(r)).toBeNull(); expect(t.err ?? null, JSON.stringify(r)).toBeNull(); expect(t.left, JSON.stringify(r)).toBeLessThan(14); }
  expect(r.up, 'on the hill').toBeGreaterThan(13); expect(Math.abs(r.from - r.deck), JSON.stringify(r)).toBeLessThan(0.4); expect(r.walk.left, JSON.stringify(r)).toBeLessThan(2); expect(r.y).toBeGreaterThan(5); expect(r.rec, JSON.stringify(r)).toBe(0);
});

test('every district loads, carries the player and is unloaded again', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, out: any[] = [];
    for (const [n, x, z] of [['Kartal', -595, 95], ['Kadıköy', -1880, -440], ['Üsküdar', -1900, -1080], ['Beşiktaş', -2520, -1330], ['Galata', -2840, -830], ['Eminönü', -2905, -432], ['Sultanahmet', -2851, -140], ['Pendik', -60, 108]] as const) { await g.placePlayer(x, z, 0); g.simulate(1); const p = g.player.pos; out.push({ n, off: Math.hypot(p.x - x, p.z - z), rec: g.player.recoveries, chunks: g.world.stream.count }); }
    return out;
  });
  for (const q of r) { expect(q.off, JSON.stringify(q)).toBeLessThan(8); expect(q.rec).toBe(0); expect(q.chunks, 'old chunks leave the memory').toBeLessThan(90); }
});

test('patrol cars follow over the bridge and never leave the road', async ({ game: page }) => {
  await roam(page);
  for (const a of [{ x: -1792, z: -1580, tx: -2330, tz: -1731, bridge: true }, { x: -1900, z: -1080, tx: -1880, tz: -440, bridge: false }]) {
    const r = await page.evaluate(async ({ x, z, tx, tz, bridge }) => {
      const g = window.dbg.game, P = g.police, net = window.dbg.world.net, y = bridge ? net.deckAt(x, z) : undefined; if (g.ride.phase === 'driving') g.ride.eject(); P.clear(); g.onFine = () => 0;
      await g.placePlayer(x, z, 0, y); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, Math.atan2(tx - x, tz - z), y); g.ride.instant(v); g.simulate(0.3); P.last.copy(v.pos);
      const out = { cars: 0, seen: 0, off: 0, deck: 0 }, it = window.pilot.steer(tx, tz, { speed: 9, stop: false, r: 14, max: 30 });
      await window.pilot.blind(async () => { for (let k = 1; !it.next().done && g.ride.phase === 'driving'; k++) { P.level = 4; if (k % 20 === 0) await new Promise((f) => setTimeout(f, 0)); out.cars = Math.max(out.cars, P.cars.length); for (const c of P.cars) { out.seen++; const d = net.deckAt(c.pos.x, c.pos.z); if (d !== null && Math.abs(d - c.pos.y) < 1.5) out.deck++; else if (net.fields(c.pos.x, c.pos.z)[0] > 6) out.off++; } } });
      return out;
    }, a);
    expect(r.cars, JSON.stringify(r)).toBeGreaterThan(1); expect(r.off, JSON.stringify(r)).toBeLessThan(r.seen * 0.06); if (a.bridge) expect(r.deck, JSON.stringify(r)).toBeGreaterThan(r.seen * 0.4);
  }
});
