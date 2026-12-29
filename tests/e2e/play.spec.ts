import { expect, mission, roam, state, test } from './helpers';

test('on foot: walk, run, jump, blocked by walls', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => { const g = window.dbg.game, p = g.player, o: Record<string, number | boolean> = {}, d = (a: { x: number; z: number }) => Math.hypot(p.pos.x - a.x, p.pos.z - a.z); g.simulate(0.5); let a = p.pos.clone(); g.simulate(2, ['KeyW']); o.walk = d(a) / 2; a = p.pos.clone(); g.simulate(3, ['KeyW', 'ShiftLeft']); o.run = d(a) / 3; g.simulate(0.5); const y = p.pos.y; let top = 0; g.input.press('Space'); for (let i = 0; i < 50; i++) { g.simulate(1 / 60); top = Math.max(top, p.pos.y - y); } g.input.press('Space', false); g.simulate(1); o.jump = top; o.ground = p.grounded; await g.placePlayer(-30, 98, Math.PI); g.simulate(6, ['KeyW', 'ShiftLeft']); o.inside = !g.physics.capsuleFree(p.pos.x, p.pos.y, p.pos.z, 0.2, 0.5, p.body); o.rec = p.recoveries; return o; });
  expect(r.walk).toBeGreaterThan(1.2); expect(r.run).toBeGreaterThan(3.5); expect(r.jump).toBeGreaterThan(0.5); expect(r.jump).toBeLessThan(1.3); expect(r).toMatchObject({ ground: true, inside: false, rec: 0 });
});

test('cars: enter, refuse exit at speed, crash, exit, no duplicates, twenty times', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const d = window.dbg, g = d.game, msgs: string[] = [], out = { cycles: 0, moved: 0, finite: true, onRoof: 0 }; g.onMessage = (s: string) => msgs.push(s); const total = () => g.garage.parked.length + g.garage.active.length + [...g.garage.kept.values()].reduce((n: number, a: unknown[]) => n + a.length, 0), cars = g.garage.parked.filter((_: unknown, i: number) => i % 2 === 0).slice(0, 20);
    for (const c of cars) await g.placePlayer(c.x + 2, c.z, 0); // visit every place once: parked cars come with their chunk
    const n0 = total(), enter = g.garage.enter; let fresh = 0; g.garage.enter = function (k: string) { const t = total(); enter.call(this, k); fresh += total() - t; }; // a drive may open one more chunk with its own cars
    await window.pilot.blind(async () => { for (const c of cars) { await g.placePlayer(c.x + Math.cos(c.yaw) * 2, c.z - Math.sin(c.yaw) * 2, 0); g.simulate(0.3); if (!g.tryEnter()) continue; window.pilot.settled(); const v = g.driving; if (!v) continue; const p = v.pos.clone(); g.simulate(1.2, ['KeyW']); if (Math.abs(v.speed) > 3) window.pilot.tap('KeyF'); const kept = g.ride.phase === 'driving'; g.simulate(2.5, ['Space']); out.moved = Math.max(out.moved, p.distanceTo(v.pos)); window.pilot.tap('KeyF'); g.simulate(0.5); window.pilot.settled(); if (g.ride.phase !== 'foot') { g.ride.eject(); continue; } if (kept) out.cycles++; if (g.player.pos.y > v.pos.y + 1) out.onRoof++; if (![g.player.pos.x, g.player.pos.y, v.pos.x].every(Number.isFinite)) out.finite = false; } });
    return { ...out, tried: cars.length, same: total() - fresh === n0, refused: msgs.includes('Önce aracı durdur'), visible: g.player.view.root.visible, frozen: g.player.frozen };
  });
  expect(r.tried).toBe(20); expect(r.cycles).toBeGreaterThanOrEqual(15); expect(r.moved).toBeGreaterThan(2); expect(r).toMatchObject({ same: true, refused: true, visible: true, frozen: false, finite: true, onRoof: 0 });
});

test('driving into a wall stops the car and damages it; R brings it back to the road', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => { const g = window.dbg.game, v = g.garage.spawn('hatchback', new window.dbg.THREE.Color(1, 0, 0), -30, 111.5, Math.PI); g.ride.instant(v); g.simulate(0.5); let hit = 0; v.onImpact = (dv: number) => { hit = Math.max(hit, dv); }; g.simulate(5, ['KeyW']); const z = v.pos.z, health = v.health; window.pilot.tap('KeyR'); g.simulate(1); return { hit, health, z, contacts: v.contacts, onRoad: window.dbg.world.net.fields(v.pos.x, v.pos.z)[0], up: v.quat.y !== undefined }; });
  expect(r.hit).toBeGreaterThan(3); expect(r.health).toBeLessThan(100); expect(r.contacts).toBe(4); expect(r.onRoad).toBeLessThan(0);
});

test('R never puts the car into another one, however long the queue in the lane is', async ({ game: page }) => {
  await roam(page); const r = await page.evaluate(async () => {
    const g = window.dbg.game, net = window.dbg.world.net, P = window.pilot; g.traffic.max = 0; for (const c of [...g.traffic.cars]) g.traffic.remove(c); await g.placePlayer(-150, 125, 0); const [x, z] = P.kerb(-150, 125), n = net.nearest(x, z), e = n.edge; g.clearSpot(x, z, 40);
    const spawn = (a: number, b: number, yaw: number) => g.garage.spawn('hatchback', g.lib.color('hatchback', 0.3), a, b, yaw), v = spawn(x, z, Math.PI / 2); g.ride.instant(v); g.simulate(0.3); P.tap('KeyR'); g.simulate(0.2); const at = v.pos.clone(), yaw = v.yaw, own = v.fwd.clone(), queue = [];
    for (const d of [0, 6, -6, 12]) queue.push(spawn(at.x + own.x * d, at.z + own.z * d, yaw)); v.set(at.x + own.z * 7, at.z - own.x * 7, yaw, at.y); g.simulate(0.3); P.tap('KeyR'); g.simulate(0.3);
    const near = Math.min(...queue.map((q) => q.pos.distanceTo(v.pos))), from = v.pos.clone(), moved = Math.hypot(from.x - at.x, from.z - at.z), d0 = net.nearest(from.x, from.z).edge === e; g.simulate(2.5, ['KeyS']); const back = v.pos.distanceTo(from); return { near, moved, d0, back, field: net.fields(from.x, from.z)[0], rec: v.recoveries };
  }), s = JSON.stringify(r); expect(r.near, s).toBeGreaterThan(4); expect(r.moved, s).toBeLessThan(30); expect(r.d0, s).toBe(true); expect(r.field, s).toBeLessThan(0); expect(r.rec, s).toBe(2); expect(r.back, s).toBeGreaterThan(2);
});
test('city life: traffic keeps moving without overlaps, pedestrians stay off the road', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => { const d = window.dbg, g = d.game, net = d.world.net; await g.placePlayer(-62, 100, 0); let overlap = 0, jay = 0, moving = 0; let at: { q: { x: number; z: number }; x: number; z: number }[] = [];
    window.pilot.blind(() => { for (let t = 0; t < 120; t++) { g.simulate(0.5); if (t === 20) at = g.peds.peds.filter((q: { live: boolean }) => q.live).map((q: { x: number; z: number }) => ({ q, x: q.x, z: q.z })); const c = g.traffic.cars; for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (Math.hypot(c[i].car.pos.x - c[j].car.pos.x, c[i].car.pos.z - c[j].car.pos.z) < 1.7) overlap++; moving = Math.max(moving, c.filter((q: { v: number }) => q.v > 1).length); for (const p of g.peds.peds) if (p.live && !p.link?.cross && p.dodge <= 0 && net.fields(p.x, p.z)[0] < -1) jay++; } });
    const walked = at.filter((a) => Math.hypot(a.q.x - a.x, a.q.z - a.z) > 2).length; return { overlap, moving, walked, cars: g.traffic.cars.length, peds: g.peds.active, jay }; });
  expect(r.overlap).toBe(0); expect(r.moving).toBeGreaterThan(4); expect(r.cars).toBeGreaterThan(8); expect(r.peds).toBeGreaterThan(8); expect(r.jay).toBe(0); expect(r.walked).toBeGreaterThan(5);
});

test('fainting returns the player to the promenade', async ({ game: page }) => {
  await roam(page); await page.evaluate(async () => { const g = window.dbg.game; await g.placePlayer(0, 60, 0); g.hurt(200); }); await page.waitForTimeout(1500);
  expect(await page.evaluate(async () => { const { game: g, director: d } = window.dbg; return [g.player.health, g.player.frozen, d.money, Math.round(g.player.pos.x)]; })).toEqual([100, false, 100, -30]);
});

test('mission 1 can be played from start to reward', async ({ game: page }) => {
  await mission(page, 'm1', []); await page.evaluate(async () => { const p = window.pilot; p.walk(58, 163, 2.6); p.tap('KeyE'); p.talk(); p.toCar(); p.drive(16, -164, { stop: false, r: 12, max: 140 }); }); expect((await state(page)).step).toBe(4);
  await page.evaluate(async () => { window.pilot.drive(26, -178, { r: 1.1, speed: 4, max: 60, until: () => !window.dbg.director.run.active }); window.dbg.game.simulate(1.2, ['Space']); }); expect(await state(page)).toMatchObject({ done: ['m1'], money: 1000 });
});
test('mission 2 reaches the ferry in time', async ({ game: page }) => {
  await mission(page, 'm2', ['m1'], [52, 131, 1.6]); await page.evaluate(async () => { const p = window.pilot, d = window.dbg.director; p.toCar(); const t = p.kerb(d.goal.x, d.goal.z); p.drive(t[0], t[1], { r: 1.6, max: 160 }); window.dbg.game.simulate(6, ['Space']); p.talk(); window.dbg.game.simulate(0.2); });
  expect(await state(page)).toMatchObject({ step: 2, status: 'running' }); await page.evaluate(async () => { const p = window.pilot, d = window.dbg.director; p.drive(-6, 131, { r: 1.4, max: 148, until: () => d.talking || d.run.status === 'failed' }); window.dbg.game.simulate(1.5, ['Space']); p.talk(); window.dbg.game.simulate(1); }); expect(await state(page)).toMatchObject({ done: ['m1', 'm2'], money: 1450 });
});
test('mission 3 delivers the parcel at night', async ({ game: page }) => {
  await mission(page, 'm3', ['m1', 'm2'], [14, -14, 1.6]); const r = await page.evaluate(() => window.pilot.mission()); expect(r, JSON.stringify(r)).toMatchObject({ done: true }); expect(await state(page)).toMatchObject({ done: ['m1', 'm2', 'm3'], money: 2250 });
});
test('a patrol stops a wanted driver: fine, pavement, and back to the car', async ({ game: page }) => {
  const r = await page.evaluate(async () => {
    const d = window.dbg, g = d.game, P = g.police, p = window.pilot; g.input.lock = () => undefined; d.play(); await d.director.apply(null); d.director.money = 1000; await g.placePlayer(60, 126, 1.57); const [x, z] = p.kerb(60, 126); g.clearSpot(x, z, 14); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, 1.57); g.ride.instant(v); g.simulate(0.5);
    P.level = 1; P.last.copy(v.pos); P.add(v.pos.x - v.fwd.x * 7, v.pos.z - v.fwd.z * 7, v.yaw, v.pos.y); for (let k = 0; k < 20 && g.ride.phase === 'driving'; k++) g.simulate(0.5, ['Space']); await new Promise((f) => setTimeout(f, 300)); g.simulate(0.5);
    const out = { phase: g.ride.phase, money: d.director.money, level: P.level, cars: P.cars.length, field: d.world.net.fields(g.player.pos.x, g.player.pos.z)[0] }; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); p.walk(v.pos.x + c * 2.1, v.pos.z - s * 2.1, 0.9); return { ...out, again: p.enter() };
  }), s = JSON.stringify(r);
  expect(r.phase, s).toBe('foot'); expect(r.money, s).toBe(750); expect(r.level, s).toBe(0); expect(r.cars, s).toBe(0); expect(r.field, s).toBeGreaterThan(0); expect(r.again, s).toBe('driving');
});
test('a car that crashed inside a junction drives on and leaves no queue behind', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => { const g = window.dbg.game, T = g.traffic; await g.placePlayer(-78, 2, 0); return window.pilot.blind(async () => { let c = null; for (let t = 0; t < 150 && !c; t += 0.2) { g.simulate(0.2); c = T.cars.find((q: any) => q.path.kind === 'conn' && q.s > q.path.len * 0.3 && q.s < q.path.len * 0.8 && Math.hypot(q.car.pos.x + 67, q.car.pos.z + 10) < 26); } // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!c) return { found: false }; const v = T.crash(c), x = v.pos.x, z = v.pos.z; g.simulate(25); const near = (px: number, pz: number): boolean => Math.hypot(px - x, pz - z) < 3; return { found: true, left: g.garage.active.includes(v) || g.garage.parked.some((q: { x: number; z: number }) => near(q.x, q.z)) }; }); });
  expect(r).toEqual({ found: true, left: false });
});
