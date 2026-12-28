import { expect, roam, test } from './helpers';
/* eslint-disable @typescript-eslint/no-explicit-any -- page-side handles */

test('flags and road signs lie the right way up on the graphics card', async ({ game: page }) => {
  // Room pictures that arrive late are uploaded between the others: that is when it went wrong
  await page.route('**/interiors/*.webp', async (r) => { await new Promise((f) => setTimeout(f, 250)); await r.continue(); }); await page.reload(); await page.waitForFunction(() => window.dbg, null, { timeout: 90_000 });
  await roam(page); await page.waitForTimeout(1500); const r = await page.evaluate(() => window.pilot.uploads()); expect(r.length).toBeGreaterThan(0); for (const q of r) expect(q.up, JSON.stringify(r)).toBeGreaterThan(0.95);
});
test('camera stays out of walls; kerbs, slopes and the whole ground carry the player', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const d = window.dbg, g = d.game, p = g.player, o: any = {};
    await g.placePlayer(-30, 107.6, 0); g.cam.yaw = 0; g.cam.pitch = -0.1; g.simulate(1); o.camZ = d.view.camera.position.z; // back against a facade whose wall is at z = 106
    await g.placePlayer(-30, 111, Math.PI); g.cam.yaw = Math.PI; g.simulate(0.5); let low = 9; for (let i = 0; i < 16; i++) { g.simulate(0.1, ['KeyW']); low = Math.min(low, p.pos.y); } o.kerb = p.pos.y - low; o.kerbMoved = 111 - p.pos.z;
    let air = 0, jump = 0, n = 0; g.traffic.max = 0; for (const c of [...g.traffic.cars]) g.traffic.remove(c); // the way up is a street; this measures the slope
    await g.placePlayer(56, 90, Math.PI); g.cam.yaw = Math.PI; g.simulate(0.4); let y = p.pos.y; const start = y; for (let i = 0; i < 120; i++) { g.simulate(0.1, ['KeyW', 'ShiftLeft']); n++; if (!p.grounded) air++; jump = Math.max(jump, Math.abs(p.pos.y - y)); y = p.pos.y; } Object.assign(o, { climbed: Math.abs(y - start), air: air / n, jump });
    let fell = 0, spots = 0; await window.pilot.blind(async () => { for (let x = -340; x <= 340; x += 40) for (let z = -190; z <= 130; z += 32) { await g.placePlayer(x, z, 0); const at = p.pos.y; g.simulate(0.35); spots++; if (p.pos.y < at - 1.2) fell++; } }); Object.assign(o, { fell, spots }); return o;
  });
  expect(r.camZ).toBeGreaterThan(105.9); expect(r.kerb).toBeGreaterThan(0.08); expect(r.kerb).toBeLessThan(0.3); expect(r.kerbMoved).toBeGreaterThan(1.5);
  expect(r.climbed).toBeGreaterThan(0.5); expect(r.air).toBeLessThan(0.05); expect(r.jump).toBeLessThan(0.35); expect(r.fell).toBe(0); expect(r.spots).toBeGreaterThan(150);
});

test('car: accelerate, brake, reverse, steer, handbrake; wheels rest on the road; real size', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(() => window.pilot.blind(async () => {
    const d = window.dbg, g = d.game, o: any = {}; g.traffic.max = 0; for (const c of [...g.traffic.cars]) g.traffic.remove(c); const v = g.garage.spawn('hatchback', new d.THREE.Color(1, 1, 1), -120, 108.6, 1.52); g.ride.instant(v); g.simulate(1);
    o.wheels = [0, 1, 2, 3].map((i) => { const c = v.ctrl.wheelContactPoint(i), k = ['FL', 'FR', 'RL', 'RR'][i]!, w = v.info.wheels[k], hub = v.toWorld([w[0], v.wheelY[i], w[2]], new d.THREE.Vector3()); return Math.abs(hub.y - v.info.wheelRadius - c.y); });
    o.size = [v.info.length, v.info.width, v.info.height]; g.simulate(3, ['KeyW']); o.fast = v.speed; const a = v.pos.clone(); g.simulate(2.5, ['KeyS']); o.brake = a.distanceTo(v.pos); g.simulate(2, ['KeyS']); o.reverse = v.speed; g.simulate(1.5, ['Space']); o.held = Math.abs(v.speed);
    const y0 = v.yaw; g.simulate(1.2, ['KeyW']); g.simulate(0.8, ['KeyW', 'KeyA']); o.left = Math.atan2(Math.sin(v.yaw - y0), Math.cos(v.yaw - y0)); const y1 = v.yaw; g.simulate(1.2, ['KeyW', 'KeyD']); o.right = Math.atan2(Math.sin(v.yaw - y1), Math.cos(v.yaw - y1)); g.simulate(1, ['KeyW']); g.simulate(3, ['Space']); o.stop = Math.abs(v.speed); return o; }));
  for (const w of r.wheels) expect(w).toBeLessThan(0.05); expect(r.size[0]).toBeGreaterThan(3.5); expect(r.size[0]).toBeLessThan(4.8); expect(r.size[2]).toBeGreaterThan(1.3); expect(r.size[2]).toBeLessThan(1.7);
  expect(r.fast).toBeGreaterThan(9); expect(r.brake).toBeLessThan(16); expect(r.reverse).toBeLessThan(-1); expect(r.held).toBeLessThan(0.3); expect(r.left).toBeGreaterThan(0.1); expect(r.right).toBeLessThan(-0.1); expect(r.stop).toBeLessThan(0.3);
});

test('traffic stops at red lights and stays in its lane', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(() => window.pilot.blind(async () => {
    const g = window.dbg.game, T = g.traffic, net = window.dbg.world.net, was = new Map<number, any>(); await g.placePlayer(-78, 2, 0); let red = 0, green = 0, off = 0, waited = 0;
    for (let t = 0; t < 900; t++) { g.simulate(0.1); for (const c of T.cars) { const p = was.get(c.uid); if (p && p !== c.path && p.kind === 'lane' && c.path.kind === 'conn' && T.signals.has(p.to)) { if (T.signals.state(p.to, p.edge.id).light === 'red') red++; else green++; } was.set(c.uid, c.path); if (c.path.kind === 'lane' && c.v > 1 && net.fields(c.car.pos.x, c.car.pos.z)[0] > -0.6) off++; if (c.path.kind === 'lane' && c.v < 0.1 && T.signals.has(c.path.to) && T.signals.state(c.path.to, c.path.edge.id).light === 'red') waited++; } }
    return { red, green, off, waited }; }));
  expect(r.red).toBe(0); expect(r.green).toBeGreaterThan(3); expect(r.off).toBe(0); expect(r.waited).toBeGreaterThan(0);
});

test('cars that turn across the road wait for the player who has the right of way', async ({ game: page }) => {
  test.setTimeout(150_000); await roam(page);
  // The fork before Levent, straight on from the bridge: against one car that turns left in front of him and one that joins the road towards the bridge
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, T = g.traffic, P = window.pilot, out: any[] = []; T.max = 0; await g.placePlayer(-2701, -1880, 0);
    for (const [from, to] of [['tem-guney', 'levent-cikisi'], ['levent-cikisi', 'kopru-levent']]) for (const back of [10, 18, 26]) {
      for (const c of [...T.cars]) T.remove(c); if (g.ride.phase === 'driving') g.ride.eject();
      const [x, z] = P.kerb(-2690, -1850); g.clearSpot(x, z, 6); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, -2.55); g.ride.instant(v); P.blind(() => g.simulate(0.5, ['Space']));
      const lane = T.graph.lanes.find((l: any) => l.to === 'K0' && l.edge.road.id === from && l.out.some((k: any) => k.b.edge.road.id === to)); let c: any = null, why = false, near = 99; const old = g.onFixed;
      // The other car sets out when the player is 30 m before the fork
      g.onFixed = () => { old(); if (!c && Math.hypot(v.pos.x + 2718, v.pos.z + 1936) < 30) { c = T.add('sedan', lane, lane.len - back, 8); c.next = lane.out.find((k: any) => k.b.edge.road.id === to); } if (c) { why ||= c.why === 'junction:yield:player'; near = Math.min(near, Math.hypot(c.car.pos.x - v.pos.x, c.car.pos.z - v.pos.z)); } };
      const t = await P.tour(-2790, -2115, { stop: false, r: 26, speed: 13, max: 60 }); g.onFixed = old; out.push({ from, back, why, near: +near.toFixed(1), left: t.left, damage: t.damage });
    }
    return out; });
  for (const q of r) { const s = JSON.stringify(r); expect(q.damage, s).toBe(0); expect(q.left, s).toBeLessThan(30); expect(q.near, s).toBeLessThan(30); } for (const from of ['tem-guney', 'levent-cikisi']) expect(r.some((q) => q.from === from && q.why), JSON.stringify(r)).toBe(true);
});
test('a failed mission can be retried; the minimap follows the player', async ({ game: page }) => {
  await roam(page); await page.evaluate(async () => { const d = window.dbg.director; d.run.completed = ['m1']; await d.begin('m2'); d.run.abandon(); d.run.start('m2', 1); d.run.fail('Süre doldu'); });
  await expect(page.getByRole('heading', { name: 'Görev başarısız' })).toBeVisible(); await page.getByRole('button', { name: 'Yeniden dene' }).click(); await page.waitForTimeout(1500);
  expect(await page.evaluate(async () => { const { game: g, director: d } = window.dbg; return [g.state, d.run.active?.id, d.run.step, d.run.status, d.car !== null, g.garage.active.filter((v: any) => v.id === d.car.id).length]; })).toEqual(['playing', 'm2', 0, 'running', true, 1]);
  const map = (): Promise<string> => page.evaluate(() => document.querySelector<HTMLCanvasElement>('.radar canvas')!.toDataURL()); await page.evaluate(async () => { await window.dbg.game.placePlayer(-30, 121, 0); }); await page.waitForTimeout(500); const a = await map(), sa = await page.locator('.street').textContent();
  await page.evaluate(async () => { await window.dbg.game.placePlayer(0, -146, 0); }); await page.waitForTimeout(500); expect(await map()).not.toBe(a); expect(await page.locator('.street').textContent()).not.toBe(sa);
});
