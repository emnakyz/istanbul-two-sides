import type { Page } from '@playwright/test';
import { drive, expect, good, roam, test } from './helpers';

// The tunnel under the Bosphorus with the real keys: both ways, slowly and fast, among the traffic, chased, on foot, out of a save; the camera and the picture inside are measured.

/** Tools on the page: places along the tunnel, and the share of the picture that nothing covers. */
const tools = (page: Page): Promise<{ len: number; from: number; to: number }> => page.evaluate(() => {
  const g = window.dbg.game, net = g.world.net, e = net.edges.find((q: { road: { tube?: unknown } }) => q.road.tube), T = window as unknown as { tube: Record<string, unknown> };
  const at = (s: number, off: number, h = 0): [number, number, number] => { let i = 0; while (i < e.cum.length - 2 && e.cum[i + 1] < s) i++; const a = e.pts[i], b = e.pts[i + 1], l = e.cum[i + 1] - e.cum[i], t = (s - e.cum[i]) / l, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; return [a[0] + (b[0] - a[0]) * t - tz * off, e.y[i] + (e.y[i + 1] - e.y[i]) * t + h, a[1] + (b[1] - a[1]) * t + tx * off]; };
  /** Draws one frame with a glaring background instead of the empty one and counts how much of it is left. */
  const gaps = (): number => { const v = g.view, s = v.scene, old = s.background, c = document.createElement('canvas'), k = c.getContext('2d', { willReadFrequently: true })!; c.width = 320; c.height = 180; s.background = new window.dbg.THREE.Color(40, 0, 40); v.render(g.sky, 1 / 60); k.drawImage(v.canvas, 0, 0, 320, 180); s.background = old; const d = k.getImageData(0, 0, 320, 180).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! > 150 && d[i + 2]! > 150 && d[i + 1]! < 110) n++; return n; };
  /** Puts the player into a car on a lane of the tunnel; `dir` 1 drives with the metres. */
  const car = async (s: number, dir: 1 | -1, lane = 0): Promise<unknown> => { const [x, y, z] = at(s, dir * (3.2 + 3.4 * lane)), p = at(s + dir, 0), q = at(s, 0), yaw = Math.atan2(p[0] - q[0], p[2] - q[2]); if (g.ride.phase === 'driving') { g.driving.body.setLinvel({ x: 0, y: 0, z: 0 }, true); g.simulate(0.1); /* a rolling car would run its driver over */ g.ride.eject(); } await g.placePlayer(x, z, yaw, y); g.clearSpot(x, z, 8); const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), x, z, yaw, y); g.ride.instant(v); g.cam.yaw = yaw; g.cam.snap(); g.simulate(0.3); return v; };
  T.tube = { at, gaps, car, e }; return { len: e.len, from: e.road.tube[0], to: e.road.tube[1] };
});
declare global { interface Window { tube: any } } // eslint-disable-line @typescript-eslint/no-explicit-any -- page-side tools

test('through the tunnel both ways, at 8 and at 25 m/s: no jump, wheels on the road, the camera never outside, no gap in the picture', async ({ game: page }) => {
  test.setTimeout(180_000); await roam(page); const t = await tools(page);
  // Watches every fixed step of the drive: the camera has to be between the walls as soon as it is behind the portal
  await page.evaluate(() => { const g = window.dbg.game, net = g.world.net, w = { deep: 0, out: 0, near: 9, under: 0, seen: [] as number[], shots: 0 }; window.tube.watch = w; const old = g.present.bind(g); g.present = (dt: number) => { old(dt); const c = g.view.camera.position, q = net.tunnelAt(c.x, c.z, c.y); if (g.under > 12) { w.under++; if (!q || q.deep < 0) w.out++; else { w.deep++; const x = Math.abs(q.off), h = q.h, half = 4.97 * (1 - (Math.abs(h - 2) / (h > 2 ? 4.75 : 5.5)) ** 2.3) ** (1 / 2.3); w.near = Math.min(w.near, half - Math.abs(x - 5.32), h); } } }; });
  for (const speed of [25, 8]) for (const dir of speed === 25 ? [1, -1] as const : [(1 as const)]) {
    const [a, b] = await page.evaluate(({ dir, len }) => { const T = window.tube, s0 = dir > 0 ? 24 : len - 24, s1 = dir > 0 ? len - 20 : 20, p = T.at(s0, dir * 3.2), q = T.at(s1, dir * 3.2), n = T.at(s0 + dir, dir * 3.2); return [[p[0], p[2], Math.atan2(n[0] - p[0], n[2] - p[2])], [q[0], q[2]]] as const; }, { dir, len: speed === 8 ? 420 : t.len });
    const name = dir > 0 ? 'east' : 'west', r = await drive(page, a as [number, number, number], [[name, b[0]!, b[1]!]], { speed, fast: true, quiet: true }), q = r[name]!, s = `${speed} m/s ${name} ${JSON.stringify(q)}`;
    good(r); expect(q.kmh, s).toBeGreaterThan(speed * 3.6 * 0.85); expect(q.jump, s).toBeLessThan(0.12); expect(q.air, s).toBeLessThan(6); expect(q.rec, s).toBe(0); expect(q.health, s).toBe(100);
  }
  const w = await page.evaluate(() => window.tube.watch), s = JSON.stringify(w); expect(w.deep, s).toBeGreaterThan(400); expect(w.out, s).toBe(0); expect(w.near, s).toBeGreaterThan(0.12);
  // Nothing but tunnel in the picture: ahead, behind, up, from the bonnet, on the straight, in the bends and close to both portals
  const holes = await page.evaluate(async (t) => {
    const g = window.dbg.game, T = window.tube, out: Record<string, number> = {}; g.traffic.max = 0;
    for (const [s, dir] of [[t.from + 45, 1], [430, -1], [800, 1], [t.to - 160, -1], [t.to - 45, 1]] as const) { await T.car(s, dir); for (const [turn, pitch, mode] of [[0, -0.13, 0], [Math.PI, -0.1, 0], [0.6, 0.7, 0], [0, 0, 2]] as const) { g.cam.mode = mode; g.cam.yaw = g.driving.yaw + turn; g.cam.pitch = pitch; g.cam.snap(); g.simulate(1 / 60); out[`${Math.round(s)}/${turn.toFixed(1)}/${pitch}`] = T.gaps(); } }
    // The same measurement in the open, without the dome of the sky, has to find something
    g.ride.eject(); await g.placePlayer(-2842, 132, 1); g.simulate(0.3); g.cam.pitch = 0.2; g.cam.snap(); g.simulate(1 / 60); g.sky.dome.visible = false; const open = T.gaps(); g.sky.dome.visible = true; return { out, open, sea: g.world.root.visible };
  }, t);
  expect(holes.open, JSON.stringify(holes)).toBeGreaterThan(2000); for (const [k, n] of Object.entries(holes.out)) expect(n, `${k} ${JSON.stringify(holes)}`).toBe(0); expect(holes.sea).toBe(true);
});

test('among the traffic, and with patrol cars behind: everybody stays between the walls and on his own level', async ({ game: page }) => {
  test.setTimeout(180_000); await roam(page); const t = await tools(page);
  const [a, b] = await page.evaluate((len) => { const T = window.tube, p = T.at(20, 3.2), n = T.at(21, 3.2), q = T.at(len - 20, 3.2); return [[p[0], p[2], Math.atan2(n[0] - p[0], n[2] - p[2])], [q[0], q[2]]] as const; }, t.len);
  await page.evaluate(() => { const g = window.dbg.game, net = g.world.net, w = { cars: 0, off: 0, above: 0, lit: 0, lost: 0 }; window.tube.watch = w; const old = g.onFixed; let n = 0; g.onFixed = () => { old(); if (n++ % 30 || g.under < 60) return; for (const c of g.traffic.cars) { const q = net.tunnelAt(c.car.pos.x, c.car.pos.z, c.car.pos.y); if (!q) { if (c.path.kind === 'lane' && c.path.edge.road.tube) w.lost++; /* the streets at the portal are still in reach on the first metres, and the tram of Kadıköy passes overhead */ if (g.under > 120 && c.car.id !== 'tram') w.above++; continue; } w.cars++; const x = Math.abs(q.off); if (x < 1.4 || x > 8.6) w.off++; if (c.car.body.tints.headlight.b > 0) w.lit++; } }; });
  good(await drive(page, a as [number, number, number], [['Asia', b[0]!, b[1]!]], { speed: 17, fast: true })); const w = await page.evaluate(() => window.tube.watch), s = JSON.stringify(w); expect(w.cars, s).toBeGreaterThan(60); expect(w.off, s).toBe(0); expect(w.lit, s).toBeGreaterThan(w.cars * 0.9); expect(w.lost, s).toBe(0); expect(w.above, s).toBe(0);
  const r = await page.evaluate(async (t) => {
    const g = window.dbg.game, P = g.police, net = g.world.net, T = window.tube; P.clear(); g.onFine = () => 0; const v = await T.car(t.from + 260, 1); P.last.copy(v.pos); const goal = T.at(t.from + 700, 3.2);
    const out = { cars: 0, seen: 0, inside: 0, wall: 0, far: 0, tilt: 0, hill: 0 }, start = new Map<object, number>(), it = window.pilot.steer(goal[0], goal[2], { speed: 11, stop: false, r: 14, max: 45 });
    await window.pilot.blind(async () => { for (let k = 1; !it.next().done && g.ride.phase === 'driving'; k++) { P.level = 4; if (k % 20 === 0) await new Promise((f) => setTimeout(f, 0)); out.cars = Math.max(out.cars, P.cars.length); for (const c of P.cars) { out.seen++; const q = net.tunnelAt(c.pos.x, c.pos.z, c.pos.y); /* one that comes back in from the street has to be on the ramp, not on the hill it is cut into */ const d = net.deckAt(c.pos.x, c.pos.z), o = d === null ? null : net.tunnelAt(c.pos.x, c.pos.z, d); if (o && o.deep < 0 && Math.abs(o.off) < 8.5 && Math.abs(c.pos.y - d!) > 0.6) out.hill++; if (!q) continue; out.inside++; if (Math.abs(q.h) > 0.4) out.tilt++; if (Math.abs(q.off) < 1.3 || Math.abs(q.off) > 9.3) out.wall++; if (!start.has(c)) start.set(c, q.s); out.far = Math.max(out.far, Math.abs(q.s - start.get(c)!)); } } });
    P.clear(); return out;
  }, t), u = JSON.stringify(r);
  expect(r.cars, u).toBeGreaterThan(1); expect(r.hill, u).toBe(0); /* one that appears in the other tube drives out and turns round */ expect(r.inside, u).toBeGreaterThan(r.seen * 0.5); expect(r.wall, u).toBe(0); expect(r.tilt, u).toBeLessThan(r.inside * 0.02); expect(r.far, u).toBeGreaterThan(120);
});

test('the walls hold at 30 m/s, one can get out and walk, and a save made inside opens inside', async ({ game: page }) => {
  test.setTimeout(180_000); await roam(page); const t = await tools(page);
  const hits = await page.evaluate(async (t) => {
    const g = window.dbg.game, net = g.world.net, T = window.tube, out: Record<string, number>[] = []; g.traffic.max = 0; for (const c of [...g.traffic.cars]) g.traffic.remove(c);
    for (const [s, dir, turn] of [[t.from + 140, 1, 0.3], [t.from + 140, 1, -0.3], [800, -1, 0.35], [t.to - 100, 1, -0.35], [t.from - 50, 1, 0.3]] as const) { const v = await T.car(s, dir), a = v.yaw + turn; v.body.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); v.body.setLinvel({ x: Math.sin(a) * 30, y: 0, z: Math.cos(a) * 30 }, true); let off = 0, low = 9, high = -9, lost = 0; for (let k = 0; k < 30; k++) { g.simulate(0.1, ['KeyW']); const q = net.tunnelAt(v.pos.x, v.pos.z, v.pos.y); if (!q) { lost++; continue; } off = Math.max(off, Math.abs(Math.abs(q.off) - 5.32)); low = Math.min(low, q.h); high = Math.max(high, q.h); } out.push({ s: Math.round(s), off: +off.toFixed(2), low: +low.toFixed(2), high: +high.toFixed(2), lost, rec: v.recoveries }); } return out;
  }, t);
  for (const h of hits) { const s = JSON.stringify(hits); expect(h.lost, s).toBe(0); expect(h.rec, s).toBe(0); expect(h.off, s).toBeLessThan(4.6); expect(h.low, s).toBeGreaterThan(-0.2); expect(h.high, s).toBeLessThan(1.6); }
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, d = window.dbg.director, net = g.world.net, T = window.tube, p = g.player, v = await T.car(790, 1, 1), out: Record<string, unknown> = {}, photo: unknown[] = []; out.photo = photo; g.simulate(1);
    // Out of the car, onto the walkway, 60 m along it, and against the wall
    out.out = window.pilot.leave(); const w0 = p.recoveries, a = T.at(796, 9.45), b = T.at(850, 9.45), c = T.at(852, 14); window.pilot.walk(a[0], a[2], 0.6, 20); out.left = window.pilot.walk(b[0], b[2], 0.8, 40).left; window.pilot.walk(c[0], c[2], 0.5, 3); const q = net.tunnelAt(p.pos.x, p.pos.z, p.pos.y); out.wall = q && +q.off.toFixed(2); out.h = q && +q.h.toFixed(2); out.rec = p.recoveries - w0; out.people = g.peds.active; out.health = p.health; out.street = document.querySelector('#ui')!.textContent!.includes('Boğaz Tüneli');
    // The photo camera flies into the ceiling and through the wall: it stops there
    g.state = 'photo'; g.photo.start(p.pos); for (const [yaw, pitch] of [[0, 1.4], [1.2, 0], [-1.9, 0.1], [2.8, -1.4]] as const) { g.photo.yaw = yaw; g.photo.pitch = pitch; for (let k = 0; k < 40; k++) { g.input.press('KeyW'); g.photo.update(g.input, g.settings, 0.05); } g.input.press('KeyW', false); const m = g.view.camera.position, k = net.tunnelAt(m.x, m.z, m.y); photo.push(k ? [+(Math.abs(Math.abs(k.off) - 5.32)).toFixed(1), +k.h.toFixed(1)] : null); } g.state = 'playing';
    // Saved at the wheel in the other direction, back to the start, and loaded again
    await T.car(700, -1); g.simulate(0.5); const y = g.driving.pos.y, save = JSON.parse(JSON.stringify(d.snapshot())); await d.apply(null); out.away = +p.pos.y.toFixed(1); d.store.write(save); const back = d.store.load(); await d.apply(back.data); g.simulate(1); const n = g.driving; out.load = n && { dy: +(n.pos.y - y).toFixed(2), under: Math.round(g.under), rec: n.recoveries, wheels: n.contacts, phase: g.ride.phase }; out.gaps = T.gaps();
    window.pilot.tap('KeyR'); g.simulate(0.5); const m = net.tunnelAt(g.driving.pos.x, g.driving.pos.z, g.driving.pos.y); out.tow = m && +Math.abs(m.off).toFixed(1); out.same = v.uid !== n?.uid; return out;
  }), s = JSON.stringify(r);
  expect(r.out, s).toBe('foot'); expect(r.left, s).toBeLessThan(1.2); expect(r.rec, s).toBe(0); expect(r.wall, s).toBeGreaterThan(9); expect(r.wall, s).toBeLessThan(10); expect(r.h, s).toBeLessThan(0.4); expect(r.people, s).toBe(0); expect(r.health, s).toBe(100); expect(r.street, s).toBe(true);
  for (const q of r.photo as ([number, number] | null)[]) { expect(q, s).not.toBeNull(); expect(q![0], s).toBeLessThan(4.9); expect(q![1], s).toBeLessThan(6.6); expect(q![1], s).toBeGreaterThan(0.1); }
  expect(r.away, s).toBeGreaterThan(1); expect(r.load, s).toMatchObject({ rec: 0, wheels: 4, phase: 'driving' }); expect(Math.abs((r.load as { dy: number }).dy), s).toBeLessThan(0.15); expect((r.load as { under: number }).under, s).toBeGreaterThan(500); expect(r.gaps, s).toBe(0); expect(r.tow, s).toBeCloseTo(3.2, 0);
});

test('the streets above go on as if there were no tunnel', async ({ game: page }) => {
  test.setTimeout(150_000); await roam(page); await tools(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, net = g.world.net, T = window.tube, out: Record<string, unknown> = {}, p0 = T.e.road.tube[0];
    // A place on Kennedy Caddesi right above the tube, with traffic and people around
    let s = p0 + 120; for (; s < p0 + 260; s++) { const q = T.at(s, 0); if (net.fields(q[0], q[2])[0] < -3) break; } const [x, , z] = T.at(s, 0), ground = net.nearest(x, z); await g.placePlayer(x + 9, z, 0); g.simulate(12);
    out.road = ground.edge.road.id; out.y = +g.player.pos.y.toFixed(1); out.people = g.peds.active; out.cars = g.traffic.cars.length; const deep = (c: { car: { pos: { x: number; y: number; z: number } } }): number => net.tunnelAt(c.car.pos.x, c.car.pos.z, c.car.pos.y)?.deep ?? -1; out.below = g.traffic.cars.filter((c: never) => deep(c) > 90).length;
    // A fast car below: nobody above jumps aside, brakes or is hurt
    const v = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), ...[T.at(s - 60, 3.2)].flatMap((q) => [q[0], q[2]]) as [number, number], 0, T.at(s - 60, 3.2)[1]), a = T.at(s - 59, 3.2), b = T.at(s - 60, 3.2), yaw = Math.atan2(a[0] - b[0], a[2] - b[2]); v.set(b[0], b[2], yaw, b[1]); const d0 = g.peds.dodges, h0 = g.player.health, park = g.garage.active.length; let above = 0, stop = 0;
    for (let k = 0; k < 40; k++) { v.body.setLinvel({ x: Math.sin(yaw) * 20, y: v.body.linvel().y, z: Math.cos(yaw) * 20 }, true); g.simulate(0.1); const q = net.tunnelAt(v.pos.x, v.pos.z, v.pos.y); if (!q) above++; for (const m of g.movers().filter(g.above)) if (Math.hypot(m.x - v.pos.x, m.z - v.pos.z) < 0.5 && Math.abs(m.y - v.pos.y) < 1) stop++; if (q && q.s > s + 40) break; }
    out.dodges = g.peds.dodges - d0; out.hurt = h0 - g.player.health; out.left = above; out.told = stop; out.woken = g.garage.active.length - park; g.garage.remove(v);
    // Route and street name on the surface; the tube is not drawn from here
    out.route = net.route([x, z], [-2870, -398]).length; await g.placePlayer(-1985, -960, -1.57); g.simulate(0.5); out.tube = g.world.tunnel.group.visible; return out;
  }), s = JSON.stringify(r);
  expect(r.y, s).toBeGreaterThan(1.5); expect(r.people, s).toBeGreaterThan(3); expect(r.cars, s).toBeGreaterThan(5); expect(r.below, s).toBe(0); expect(r.dodges, s).toBeLessThan(3); expect(r.hurt, s).toBe(0); expect(r.left, s).toBe(0); expect(r.told, s).toBe(0); expect(r.woken, s).toBeLessThan(2); expect(r.tube, s).toBe(false);
});
