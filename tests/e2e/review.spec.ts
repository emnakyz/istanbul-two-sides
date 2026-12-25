import { expect, roam, test } from './helpers';
/* eslint-disable @typescript-eslint/no-explicit-any -- page-side handles */
// One check per defect found by the independent review of 2026-12-24

test('a wreck left behind is cleared; traffic brakes for a car abandoned in its lane', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(() => window.pilot.blind(async () => {
    const d = window.dbg, g = d.game, T = g.traffic, o: any = {}; await g.placePlayer(-62, 100, 0); const bay = g.garage.parked.find((q: any) => Math.hypot(q.x + 62, q.z - 100) > 80), at0 = [bay.x, bay.z]; g.garage.promote(bay); g.simulate(6); o.bay = g.garage.parked.find((q: any) => Math.hypot(q.x - at0[0]!, q.z - at0[1]!) < 0.5)?.stray;
    const c = T.cars.filter((q: any) => q.path.kind === 'lane').sort((a: any, b: any) => Math.hypot(b.car.pos.x + 62, b.car.pos.z - 100) - Math.hypot(a.car.pos.x + 62, a.car.pos.z - 100))[0], w = T.crash(c), far = Math.hypot(w.pos.x + 62, w.pos.z - 100); g.simulate(20); o.far = far; o.wreck = g.garage.active.includes(w) || g.garage.parked.some((q: any) => Math.hypot(q.x - w.pos.x, q.z - w.pos.z) < 2);
    for (const q of [...T.cars]) T.remove(q); T.max = 0; const l = T.graph.lanes.filter((q: any) => q.edge.road.name === 'Sahil Yolu' && q.len > 60)[0], at = (s: number): any => { let i = 0; while (l.cum[i + 1] < s) i++; return l.pts[i]; }, p = at(40), n = at(44), yaw = Math.atan2(n[0] - p[0], n[1] - p[1]);
    const v = g.garage.spawn('sedan', new d.THREE.Color(1, 1, 1), p[0], p[1], yaw); await g.placePlayer(p[0] > 0 ? p[0] - 110 : p[0] + 110, 121, 0); g.simulate(3); o.parked = !g.garage.active.includes(v); const t = T.add('hatchback', l, 8, 8); let min = 99; for (let i = 0; i < 100; i++) { g.simulate(0.1); if (T.cars.includes(t)) min = Math.min(min, Math.hypot(t.car.pos.x - p[0], t.car.pos.z - p[1])); } o.min = min; return o;
  }));
  expect(r.bay).toBe(false); expect(r.far).toBeGreaterThan(45); expect(r.wreck).toBe(false); expect(r.parked).toBe(true); expect(r.min).toBeGreaterThan(4.2);
});

test('the map opens from the pause menu, menus work by keyboard, the horn stops', async ({ game: page }) => {
  await roam(page); const horn: string[] = []; await page.exposeFunction('note', (s: string) => { horn.push(s); });
  await page.evaluate(async () => { const d = window.dbg, g = d.game, on = g.onHorn, off = g.onHornEnd; g.onHorn = (f: any) => { if (f === null) (window as any).note('on'); on(f); }; g.onHornEnd = () => { (window as any).note('off'); off(); }; g.ride.instant(g.garage.spawn('sedan', new d.THREE.Color(1, 1, 1), -60, 111, 1.55)); });
  await page.keyboard.down('h'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(300); expect(horn).toEqual(['on', 'off']); await page.keyboard.up('h');
  await page.getByRole('button', { name: 'Harita' }).click(); await page.waitForTimeout(300);
  expect(await page.evaluate(async () => { const c = document.querySelector<HTMLCanvasElement>('.map canvas')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, s = new Set<number>(); for (let i = 0; i < d.length; i += 4004) s.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!); return s.size; })).toBeGreaterThan(5);
  await page.keyboard.press('m'); await expect(page.getByRole('heading', { name: 'Duraklatıldı' })).toBeVisible();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Space'); await expect(page.getByRole('heading', { name: 'Ayarlar' })).toBeVisible();
  const names = new Set<string>(); for (let i = 0; i < 5; i++) { names.add(await page.evaluate(() => document.activeElement?.id ?? '')); await page.keyboard.press('Tab'); } expect(names.size).toBe(5);
  const box = page.getByLabel('FPS göster'), was = await box.isChecked(); await box.focus(); await page.keyboard.press('Space'); expect(await box.isChecked()).toBe(!was);
});

test('odd saves: mission car kept, mid-air over the sea, storage refused; passenger stands up', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const { game: g, director: d, THREE } = window.dbg, o: any = {}; d.run.completed = ['m1']; await d.begin('m2'); d.run.abandon(); d.run.start('m2', 1); const home = d.car.pos.clone(); await g.placePlayer(home.x + 6, home.z + 14, 0); const v = g.garage.spawn('suv', new THREE.Color(1, 0, 0), -120, 108.6, 1.52); d.car.body.setTranslation({ x: -100, y: 1.6, z: 108.6 }, true); g.ride.instant(v); g.simulate(1); d.car.health = 61; const before = d.car.pos.clone(); await d.apply(JSON.parse(JSON.stringify(d.snapshot()))); g.simulate(1); Object.assign(o, { carOff: Math.hypot(d.car.pos.x - before.x, d.car.pos.z - before.z), health: d.car.health, status: d.run.status, drives: g.driving?.id });
    await d.apply(null); d.run.completed = ['m1']; await d.begin('m2'); d.run.abandon(); d.run.start('m2', 2); const a = d.cast.get('elif'); o.sat = a.mode; d.quit(); g.simulate(0.3); o.mode = d.cast.get('elif')?.mode ?? 'gone'; o.pose = a.view.current;
    const s = d.snapshot(); s.player.x = 0; s.player.z = 205; s.vehicle = null; await d.apply(s); const rec = g.player.recoveries; g.simulate(8); Object.assign(o, { falls: g.player.recoveries - rec, grounded: g.player.grounded }); return o;
  });
  expect(r.carOff).toBeLessThan(1); expect(r).toMatchObject({ health: 61, status: 'running', drives: 'suv', sat: 'seat', falls: 0, grounded: true }); expect(r.mode).not.toBe('seat'); expect(r.pose).not.toBe('ride');
  await page.evaluate(async () => { const d = window.dbg.director; d.money = 777; d.store.write = () => false; window.dbg.pause(); }); await page.getByRole('button', { name: 'Ana Menü' }).click(); await expect(page.getByRole('alert')).toContainText('kaydedilemedi'); expect(await page.evaluate(() => window.dbg.director.money)).toBe(777);
  await page.getByRole('button', { name: 'Ana Menü' }).click(); await expect(page.getByRole('button', { name: 'Yeni Oyun' })).toBeVisible();
});

test('Alt shortcuts, autosave after a jump, route on the full map, no entering while fainted', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const { game: g, director: d, map, ui, THREE } = window.dbg, o: any = {}, key = (code: string, init: object): boolean => { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init }); dispatchEvent(e); dispatchEvent(new KeyboardEvent('keyup', { code })); return e.defaultPrevented; };
    o.alt = key('KeyD', { altKey: true }); o.altF4 = key('F4', { altKey: true }); await g.placePlayer(-60, 108.6, 1.55); const v = g.garage.spawn('sedan', new THREE.Color(1, 1, 1), -60, 111, 1.55); g.simulate(1);
    g.player.vel.y = 4; g.player.grounded = false; g.simulate(0.05); o.air = !g.player.grounded; g.ride.instant(v); let saves = 0; const save = d.save.bind(d); d.save = (q: boolean) => { saves++; return save(q); }; d.dirty = true; d.auto = 5; g.simulate(0.5); o.saves = saves; g.ride.eject(); await g.placePlayer(-30, 121, 0);
    g.fainted = true; await g.placePlayer(v.pos.x + Math.cos(v.yaw) * 2, v.pos.z - Math.sin(v.yaw) * 2, 0); o.fainted = g.tryEnter(); g.fainted = false; o.awake = g.tryEnter(); g.ride.eject(); g.simulate(0.1); o.screen = ui.screen; void map; return o;
  });
  expect(r).toEqual({ alt: true, altF4: false, air: true, saves: 1, fainted: false, awake: true, screen: null });
  await page.keyboard.press('m'); await page.waitForTimeout(400); expect(await page.evaluate(async () => { const { director: d, map } = window.dbg; d.setWaypoint([0, -146]); return map.route.length; })).toBe(0); await page.waitForTimeout(300); expect(await page.evaluate(() => window.dbg.map.route.length)).toBeGreaterThan(3);
});
