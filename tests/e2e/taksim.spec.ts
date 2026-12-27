import { expect, roam, test } from './helpers';

// Tünel, İstiklal Avenue and Taksim Square: on foot, by tram and by car, with the real keys.
test('from Galata to the Republic Monument on foot, without a gap', async ({ game: page }) => {
  test.setTimeout(240_000); await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, p = g.player, way = [[-2908, -842], [-2938, -960], [-2946, -1040], [-2986, -1088], [-3004, -1128], [-3009, -1240], [-2992, -1310], [-2976, -1420], [-2974, -1500], [-2962, -1550]]; await g.placePlayer(-2872, -822, 3); const r0 = p.recoveries, out = []; let jump = 0;
    for (const [x, z] of way) { while (!g.world.stream.ready(p.pos.x, p.pos.z)) { g.tick(1 / 60); await new Promise((f) => setTimeout(f, 5)); } const from = p.pos.clone(), w = await window.pilot.stroll(x, z, 4); out.push(w.left); jump = Math.max(jump, Math.abs(p.pos.y - from.y) / Math.max(1, Math.hypot(p.pos.x - from.x, p.pos.z - from.z))); }
    return { left: out, recoveries: p.recoveries - r0, steepest: jump, street: g.world.net.nearest(p.pos.x, p.pos.z).edge.road.region, cars: g.traffic.cars.filter((c: { car: { pos: { x: number; z: number } } }) => g.world.net.fields(c.car.pos.x, c.car.pos.z)[0] > 1.5).length };
  });
  expect(Math.max(...r.left), JSON.stringify(r)).toBeLessThan(4.1); expect(r.recoveries).toBe(0); expect(r.steepest).toBeLessThan(0.3); expect(r.cars).toBe(0);
});
test('the red tram: get in at Tünel, no way out while it runs, get off at Taksim; a save on board returns to the stop', async ({ game: page }) => {
  test.setTimeout(240_000); await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, d = window.dbg.director, t = g.tram, run = t.run, P = window.pilot, breathe = async (s: number): Promise<void> => { for (let k = 0; k < s; k += 2) { while (g.waiting) { g.tick(1 / 60); await new Promise((f) => setTimeout(f, 5)); } g.simulate(2); await new Promise((f) => setTimeout(f, 0)); } };
    const [sx, sz] = run.at(run.stops[0].s); { const [x, z] = run.world(run.side * 3.4, 0); await g.placePlayer(Math.hypot(x - sx, z - sz) < 6 ? x : sx + 3.4, Math.hypot(x - sx, z - sz) < 6 ? z : sz, 1.5); } for (let i = 0; i < 300 && !(run.stop === 0 && run.open && run.wait > 8); i++) await breathe(2);
    const walk = P.toTram(); P.tap('KeyF'); g.simulate(1.2); const inside = t.aboard; await breathe(24); const rode = Math.hypot(g.player.pos.x - run.x, g.player.pos.z - run.z); // Whichever way he looks, the camera stays inside the car and nobody sees his own head
    let out = 0; const c = Math.cos(run.yaw), k = Math.sin(run.yaw); for (let i = 0; i < 12; i++) { g.cam.yaw = (i / 12) * 6.283; g.simulate(0.2); const q = g.view.camera.position, dx = q.x - run.x, dz = q.z - run.z; if (Math.abs(dx * c - dz * k) > 1 || Math.abs(dx * k + dz * c) > 4 || q.y < run.y + 1.5 || q.y > run.y + 2.7) out++; } const eyes = { out, body: g.player.view.root.visible };
    P.tap('KeyF'); g.simulate(0.5); const kept = t.aboard;
    const s = d.snapshot(), off = Math.hypot(s.player.x - run.at(run.stops[run.stop].s)[0], s.player.z - run.at(run.stops[run.stop].s)[1]); let n = 0; while (!(run.stop === 2 && run.open) && n++ < 120) await breathe(2);
    P.tap('KeyF'); g.simulate(1.2); const end = { body: g.player.view.root.visible, aboard: t.aboard, frozen: g.player.frozen, taksim: Math.hypot(g.player.pos.x - run.at(run.stops[2].s)[0], g.player.pos.z - run.at(run.stops[2].s)[1]), at: P.walk(g.player.pos.x - 6, g.player.pos.z + 5, 1.2, 15).left }; return { walk, inside, rode, kept, off, eyes, out: end };
  });
  expect(r, JSON.stringify(r)).toMatchObject({ inside: true, kept: true, eyes: { out: 0, body: false }, out: { aboard: false, frozen: false, body: true } }); expect(r.out.taksim).toBeLessThan(6); expect(r.rode).toBeLessThan(4.2); expect(r.off).toBeLessThan(4); expect(r.out.at).toBeLessThan(1.3);
});
test('the tram stops for the player on the track and goes on afterwards', async ({ game: page }) => {
  await roam(page); const r = await page.evaluate(async () => { const g = window.dbg.game, run = g.tram.run, [x0, z0] = run.at(60); await g.placePlayer(x0, z0, 0); for (let i = 0; i < 400 && !(run.dir > 0 && run.v > 3 && run.s < 40); i++) g.simulate(0.5); const h = g.player.health, [x, z] = run.at(run.s + 14); g.player.teleport(x, z, 0); g.simulate(12); const near = Math.hypot(g.player.pos.x - run.x, g.player.pos.z - run.z), v = run.v, hurt = h - g.player.health, s = run.s; g.player.teleport(x + 6, z, 0); g.simulate(10); return { near, v, hurt, on: run.s - s }; });
  expect(r.v, JSON.stringify(r)).toBeLessThan(0.05); expect(r.near).toBeGreaterThan(4.6); expect(r.hurt).toBe(0); expect(r.on).toBeGreaterThan(8);
});
test('by car from Dolmabahçe to the edge of the square and back; no car can enter the avenue', async ({ game: page }) => {
  test.setTimeout(240_000); await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, net = window.dbg.world.net, a = window.pilot.kerb(-2720, -1083); await g.placePlayer(a[0] + 4, a[1], 0); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), a[0], a[1], -1.5); g.ride.instant(v);
    const up = await window.pilot.tour(-2890, -1500, { stop: false, r: 9, max: 200, speed: 13 }), down = await window.pilot.tour(-2762, -1090, { stop: false, r: 9, max: 200, speed: 13 }); return { up, down, street: net.edges.filter((e: { road: { id: string; lanes: number } }) => e.road.id === 'istiklal').every((e: { road: { lanes: number } }) => e.road.lanes === 0), lanes: g.traffic.graph.lanes.some((l: { edge: { road: { id: string } } }) => l.edge.road.id === 'istiklal') };
  });
  expect(r.up.left, JSON.stringify(r)).toBeLessThan(9.1); expect(r.down.left).toBeLessThan(9.1); expect(r.street).toBe(true); expect(r.lanes).toBe(false);
});
