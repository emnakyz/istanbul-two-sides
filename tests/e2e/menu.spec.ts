import { readFileSync } from 'node:fs';
import { expect, open, roam, test } from './helpers';

test('menu, new game, pause, map and controls work with real clicks and keys', async ({ game: page }) => {
  await expect(page.getByRole('heading', { name: 'ISTANBUL' }).first()).toBeVisible(); await expect(page.getByRole('button', { name: 'Devam Et' })).toBeDisabled();
  await page.getByRole('button', { name: 'Hakkında' }).click(); await expect(page.locator('.credits p')).toHaveCount((JSON.parse(readFileSync('public/credits.json', 'utf8')) as unknown[]).length); await page.getByRole('button', { name: 'Geri' }).click();
  await page.getByRole('button', { name: 'Kontroller' }).click(); await expect(page.getByText('Araca, vapura, tramvaya bin')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: 'Yeni Oyun' })).toBeVisible();
  await page.evaluate(async () => { window.dbg.game.input.lock = () => undefined; }); await page.getByRole('button', { name: 'Yeni Oyun' }).click();
  await expect(page.locator('.goal b')).toHaveText('Sahilde Kemal’in yanına git'); await expect(page.locator('.money')).toContainText('250 ₺');
  await page.keyboard.press('m'); await expect(page.getByRole('heading', { name: 'Harita' })).toBeVisible(); await page.mouse.click(900, 200); expect(await page.evaluate(() => window.dbg.director.waypoint)).not.toBeNull(); await page.keyboard.press('m');
  await page.keyboard.press('Escape'); await expect(page.getByRole('heading', { name: 'Duraklatıldı' })).toBeVisible(); const t = await page.evaluate(() => window.dbg.game.hour); await page.waitForTimeout(500); expect(await page.evaluate(() => window.dbg.game.hour)).toBe(t);
  await page.getByRole('button', { name: 'Görevler' }).click(); await expect(page.getByText('Sürüyor')).toBeVisible(); await expect(page.getByText('Kilitli')).toHaveCount(15); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Duraklatıldı' })).toHaveCount(0); expect(await page.evaluate(() => window.dbg.game.state)).toBe('playing');
  await page.keyboard.press('F3'); await expect(page.locator('.stats')).toContainText('Çizim çağrısı'); await page.keyboard.press('F4'); expect(await page.evaluate(() => window.dbg.game.physics.debugOn)).toBe(true);
});

test('every quality preset renders and settings survive a reload', async ({ game: page }) => {
  await page.getByRole('button', { name: 'Ayarlar' }).click(); const q = page.getByLabel('Kalite'), out: number[] = [];
  for (const v of ['dusuk', 'orta', 'ultra', 'yuksek', 'dusuk']) { await q.selectOption(v); await page.waitForTimeout(500); out.push(await page.evaluate(() => window.dbg.view.info.calls)); }
  expect(Math.min(...out)).toBeGreaterThan(50); await page.getByLabel('FPS göster').check(); await page.getByLabel('Fare hassasiyeti').fill('2'); await page.setViewportSize({ width: 1000, height: 640 }); await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.dbg.view.camera.aspect)).toBeCloseTo(1000 / 640, 2);
  await open(page); expect(await page.evaluate(async () => { const s = window.dbg.game.settings; return [s.graphics.preset, s.showFps, s.sensitivity]; })).toEqual(['dusuk', true, 2]);
});

test('saves restore position, money, mission and car; damaged and foreign files are refused', async ({ game: page }) => {
  await roam(page);
  const before = await page.evaluate(async () => { const { game: g, director: d } = window.dbg; d.run.completed = ['m1']; await d.begin('m2'); d.run.abandon(); d.run.start('m2', 1); d.money = 4321; g.hour = 20.5; g.ride.instant(d.car); g.simulate(1); d.save(); return { x: d.car.pos.x, z: d.car.pos.z }; });
  await open(page); await expect(page.getByRole('button', { name: 'Devam Et' })).toBeEnabled(); await page.evaluate(async () => { window.dbg.game.input.lock = () => undefined; }); await page.getByRole('button', { name: 'Devam Et' }).click(); await page.waitForTimeout(1200);
  const s = await page.evaluate(async () => { const { game: g, director: d } = window.dbg; return { x: d.car.pos.x, z: d.car.pos.z, money: d.money, hour: g.hour, step: d.run.step, id: d.run.active.id, done: d.run.completed, phase: g.ride.phase, cars: g.garage.active.length }; });
  expect(Math.hypot(s.x - before.x, s.z - before.z)).toBeLessThan(1); expect(s).toMatchObject({ money: 4321, step: 1, id: 'm2', done: ['m1'], phase: 'driving', cars: 1 }); expect(s.hour).toBeGreaterThan(20.4);
  // Saved in some other car during the mission: the player continues in that car, not in the mission car
  const other = await page.evaluate(async () => { const { game: g, director: d, THREE } = window.dbg; g.ride.eject(); const v = g.garage.spawn('suv', new THREE.Color(0x336699), d.car.pos.x + 9 * Math.sin(d.car.yaw), d.car.pos.z + 9 * Math.cos(d.car.yaw), d.car.yaw); g.ride.instant(v); g.simulate(0.5); const p = v.pos.clone(); await d.apply(JSON.parse(JSON.stringify(d.snapshot()))); return { id: g.driving.id, off: Math.hypot(p.x - g.driving.pos.x, p.z - g.driving.pos.z), mission: d.car.id }; });
  expect(other.off).toBeLessThan(1); expect(other).toMatchObject({ id: 'suv', mission: 'taxi' });
  const r = await page.evaluate(async () => { const { director: d } = window.dbg; d.save(true); localStorage.setItem('kayip-sehir.kayit', '{"broken'); const back = d.store.load(); return { fromBackup: back?.fromBackup, money: back?.data.money, bad: [d.store.import('not json'), d.store.import('{}'), d.store.import('{"version":9}')], ok: d.store.import(d.store.export(d.snapshot()))?.money }; });
  expect(r).toEqual({ fromBackup: true, money: 4321, bad: [null, null, null], ok: 4321 });
});

test('a new game starts on safe ground and the real mouse turns the camera', async ({ game: page }) => {
  await page.getByRole('button', { name: 'Yeni Oyun' }).click(); await page.waitForTimeout(1500); await page.mouse.move(600, 360); await page.waitForTimeout(300); // the way from the button must not count
  const look = () => page.evaluate(async () => { const g = window.dbg.game; return { locked: g.input.locked, yaw: g.cam.yaw, pitch: g.cam.pitch, grounded: g.player.grounded, visible: g.player.view.root.visible, health: g.player.health }; });
  const a = await look(); expect(a).toMatchObject({ locked: true, grounded: true, visible: true, health: 100 }); for (let i = 1; i <= 20; i++) await page.mouse.move(600 + i * 12, 360 + i * 3); await page.waitForTimeout(300); const b = await look();
  expect(b.yaw).toBeLessThan(a.yaw - 0.2); expect(b.pitch).toBeLessThan(a.pitch - 0.05);
});

test('the sound sleeps while the page is hidden and comes back with a click or a key', async ({ game: page }) => {
  await page.evaluate(async () => { window.dbg.game.input.lock = () => undefined; }); await page.getByRole('button', { name: 'Yeni Oyun' }).click(); const is = (s: string) => page.waitForFunction((s) => window.dbg.sound.ctx?.state === s, s, { timeout: 15_000 }); await is('running'); await page.waitForTimeout(1500);
  const hide = () => page.evaluate(async () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Reflect.deleteProperty(document, 'hidden'); });
  await hide(); await is('suspended'); await expect(page.getByRole('heading', { name: 'Duraklatıldı' })).toBeVisible(); await page.getByRole('button', { name: 'Devam Et' }).click(); await is('running');
  await hide(); await is('suspended'); await page.keyboard.press('Escape'); await is('running'); expect(await page.evaluate(() => [window.dbg.game.state, window.dbg.pads.mode, document.documentElement.className])).toEqual(['playing', 'none', '']);
});

test('photo mode: the city stands still, the camera flies, a picture is saved; F10 hides the interface', async ({ game: page }) => {
  await roam(page); const hour = await page.evaluate(() => window.dbg.game.hour); await page.keyboard.press('F8'); expect(await page.evaluate(() => window.dbg.game.state)).toBe('photo'); await expect(page.locator('.photo')).toContainText('F8: çık'); await expect(page.locator('.hud')).toBeHidden();
  const at = (): Promise<{ cam: number[]; me: number[] }> => page.evaluate(async () => { const g = window.dbg.game; return { cam: g.view.camera.position.toArray(), me: g.player.pos.toArray() }; }), a = await at();
  await page.keyboard.down('e'); await page.waitForTimeout(700); await page.keyboard.up('e'); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight'); const b = await at(); expect(b.cam[1]! - a.cam[1]!).toBeGreaterThan(1); expect(b.me).toEqual(a.me);
  const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]); expect(file.suggestedFilename()).toMatch(/^istanbul-two-sides-photo-.*\.png$/);
  await page.keyboard.press('F8'); expect(await page.evaluate(() => window.dbg.game.state)).toBe('playing'); expect(Math.abs((await page.evaluate(() => window.dbg.game.hour)) - hour)).toBeLessThan(0.05);
  await page.keyboard.press('F10'); await expect(page.locator('.hud')).toBeHidden(); await page.keyboard.press('F10'); await expect(page.locator('.hud')).toBeVisible();
});
test('F9 plays the city tour from the menu; Escape ends it and restores the hour', async ({ game: page }) => {
  await page.getByRole('button', { name: 'Yeni Oyun' }).waitFor(); const hour = await page.evaluate(() => window.dbg.game.hour as number); await page.keyboard.press('F9');
  await page.waitForFunction(() => window.dbg.game.state === 'cinema' && window.dbg.game.cinema.t > 1.5, null, { timeout: 30_000 }); await expect(page.getByText('Pendik', { exact: true })).toBeVisible();
  await page.waitForFunction(() => window.dbg.game.cinema.shot.name === 'Maltepe Sahili' && window.dbg.game.cinema.t > 0.5, null, { timeout: 40_000 }); await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.dbg.game.state === 'menu', null, { timeout: 20_000 }); await expect(page.getByRole('button', { name: 'Yeni Oyun' })).toBeVisible(); expect(Math.abs((await page.evaluate(() => window.dbg.game.hour as number)) - hour)).toBeLessThan(0.2);
});
