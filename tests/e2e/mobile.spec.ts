import type { CDPSession, Locator, Page } from '@playwright/test';
import { expect, mission, roam, state, test } from './helpers';
/** Phone in landscape, emulated by desktop Chrome: real touch events through the browser, but the graphics card and the speed of this computer. */
test.use({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });

/** Fingers on the glass. Start and move list all that are down; the end names the one that was lifted. */
class Hand {
  private readonly on = new Map<number, { x: number; y: number }>(); private constructor(private readonly cdp: CDPSession) {}
  static async of(p: Page): Promise<Hand> { return new Hand(await p.context().newCDPSession(p)); }
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', on = [...this.on]): Promise<unknown> { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: on.map(([id, p]) => ({ id, ...p })) }); }
  async put(id: number, x: number, y: number): Promise<void> { const old = this.on.get(id); if (old && old.x === x && old.y === y) return; this.on.set(id, { x, y }); await this.send(old ? 'touchMove' : 'touchStart'); }
  async lift(id: number): Promise<void> { const p = this.on.get(id); if (!p) return; this.on.delete(id); await this.send('touchEnd', [[id, p]]); }
  async cancel(): Promise<void> { this.on.clear(); await this.send('touchCancel', []); }
  async tap(l: Locator, id = 9): Promise<void> { const [x, y] = await mid(l); await this.put(id, x, y); await this.lift(id); }
}
const mid = async (l: Locator): Promise<[number, number]> => { const b = (await l.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2]; };
const pad = (p: Page, name: string): Locator => p.locator('.pads .g:visible').getByRole('button', { name, exact: true });
const at = (p: Page): Promise<{ x: number; z: number; y: number; yaw: number; speed: number; run: boolean; mode: string }> => p.evaluate(async () => { const { game: g, pads } = window.dbg, q = g.player.pos; return { x: q.x, y: q.y, z: q.z, yaw: g.cam.yaw, speed: g.player.speed, run: g.input.held('ShiftLeft'), mode: pads.mode }; });
const secs = (p: Page, s: number): Promise<unknown> => p.evaluate(async (s) => { const g = window.dbg.game, t = g.time; while (g.time - t < s) await new Promise((f) => requestAnimationFrame(f)); }, s);

test('walks and looks at the same time, runs from the rim, jumps; the thumbs do not disturb each other', async ({ game: page }) => {
  await roam(page); const h = await Hand.of(page); await secs(page, 0.3); const a = await at(page); expect(a.mode).toBe('foot'); await expect(page.locator('.click')).toBeHidden();
  await h.put(1, 90, 300); await h.put(1, 90, 272); await secs(page, 1); const slow = await at(page); expect(slow.speed).toBeGreaterThan(0.6); expect(slow.speed).toBeLessThan(1.7); expect(slow.run).toBe(false);
  await h.put(1, 90, 230); await secs(page, 1.5); const fast = await at(page); expect(fast.run).toBe(true); expect(fast.speed).toBeGreaterThan(3.5);
  await h.put(2, 560, 150); for (let i = 1; i <= 12; i++) await h.put(2, 560 + i * 8, 150); await secs(page, 0.3); const turned = await at(page); expect(turned.yaw).toBeLessThan(fast.yaw - 0.3); expect(turned.speed).toBeGreaterThan(3); await h.lift(2);
  const jump = await mid(pad(page, 'Zıpla')); await h.put(3, ...jump); await secs(page, 0.25); const air = await at(page); await h.lift(3); expect(air.y).toBeGreaterThan(turned.y + 0.2); expect(air.speed).toBeGreaterThan(2);
  await h.lift(1); await secs(page, 1.2); expect((await at(page)).speed).toBeLessThan(0.2);
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport!.scale])).toEqual([0, 0, 1]);
});

test('gets into a car, steers under full throttle, slides from gas to brake, gets out', async ({ game: page }) => {
  await roam(page); const h = await Hand.of(page);
  await page.evaluate(async () => { const d = window.dbg, g = d.game; const [x, z] = window.pilot.kerb(-30, 118); await g.placePlayer(x, z - 2.1, Math.PI / 2); g.traffic.max = 0; g.clearSpot(x + 20, z, 34); const v = g.garage.spawn('hatchback', new d.THREE.Color(0.8, 0.1, 0.1), x, z, Math.PI / 2); g.keep.add(v); g.simulate(0.3); });
  await expect(page.locator('.pads .use')).toBeVisible(); await h.tap(page.locator('.pads .use')); await page.waitForFunction(() => window.dbg.pads.mode === 'car', null, { timeout: 40_000 });
  const car = () => page.evaluate(async () => { const v = window.dbg.game.driving; return { yaw: v.yaw, speed: v.speed, steer: v.input.steer, gas: v.input.throttle, brake: v.input.brake }; }), gas = (await page.locator('.pads .gas').boundingBox())!, wheel = await mid(page.locator('.pads .arrows')), brake = await mid(pad(page, 'Fren, geri vites'));
  await h.put(2, gas.x + gas.width / 2, gas.y + gas.height * 0.85); await secs(page, 0.3); expect((await car()).gas).toBeCloseTo(0.55, 1); await h.put(2, gas.x + gas.width / 2, gas.y + 8); await secs(page, 1.2); const a = await car(); expect(a.gas).toBe(1); expect(a.speed).toBeGreaterThan(2);
  await h.put(1, wheel[0] + 22, wheel[1]); await secs(page, 0.4); const half = await car(); expect(half.steer).toBeLessThan(-0.2); expect(half.steer).toBeGreaterThan(-0.9); await h.put(1, wheel[0] + 70, wheel[1]); await secs(page, 0.7); const b = await car(); expect(b).toMatchObject({ steer: -1, gas: 1 }); expect(b.yaw).toBeLessThan(a.yaw);
  await h.lift(1); await secs(page, 0.6); expect((await car()).steer).toBeCloseTo(0, 5); await h.put(2, ...brake); await page.waitForFunction(() => Math.abs(window.dbg.game.driving.speed) < 0.6, null, { timeout: 20_000 }); await h.lift(2);
  await h.tap(pad(page, 'Farlar')); await secs(page, 0.2); expect(await page.evaluate(() => window.dbg.game.driving.lights)).toBe(true);
  const hand = await mid(pad(page, 'El freni')); await h.put(3, ...hand); await secs(page, 1); await h.lift(3); await h.tap(pad(page, 'Araçtan in')); await page.waitForFunction(() => window.dbg.pads.mode === 'foot', null, { timeout: 30_000 });
});

test('menu, new game, dialogue text, map with two fingers, save, settings and moving the buttons by touch', async ({ game: page }) => {
  const h = await Hand.of(page), name = (n: string): Locator => page.getByRole('button', { name: n, exact: true }); await expect(page.getByText('Dokunarak oynanır.')).toBeVisible();
  await name('Ayarlar').tap(); await page.getByLabel('Direksiyon').selectOption('wheel'); await expect(page.getByLabel('Fare hassasiyeti')).toHaveCount(0); expect(await page.getByLabel('Kalite', { exact: true }).locator('option').allTextContents()).toEqual(['Düşük', 'Orta', 'Yüksek', 'Ultra', 'Özel']);
  await name('Düğmelerin yerini değiştir').tap(); const act = page.locator('.pads .act'), [x, y] = await mid(act); await h.put(1, x, y); await h.put(1, x - 60, y - 40); await h.lift(1); const [x2, y2] = await mid(act); expect(x2).toBeCloseTo(x - 60, 0); expect(y2).toBeCloseTo(y - 40, 0); await name('Bitti').tap(); await name('Geri').tap();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kayip-sehir.ayarlar')!).touch)).toMatchObject({ steer: 'wheel', at: { act: [expect.any(Number), expect.any(Number)] } });
  await name('Yeni Oyun').tap(); await expect(page.locator('.goal b')).toHaveText('Sahilde Kemal’in yanına git'); await expect(page.locator('.goal span').first()).toContainText('Çubukla');
  await h.tap(pad(page, 'Harita')); await expect(page.getByRole('heading', { name: 'Harita' })).toBeVisible(); const zoom = () => page.evaluate(() => window.dbg.ui.mapView.zoom as number), z = await zoom();
  await h.put(1, 500, 200); await h.put(2, 560, 200); await h.put(1, 420, 200); await h.put(2, 640, 200); await h.lift(1); await h.lift(2); expect(await zoom()).toBeGreaterThan(z * 2); expect(await page.evaluate(() => window.dbg.director.waypoint)).toBeNull();
  await h.put(1, 600, 250); await h.lift(1); expect(await page.evaluate(() => window.dbg.director.waypoint)).not.toBeNull(); await name('Kapat').tap(); await secs(page, 0.3);
  await h.tap(pad(page, 'Duraklat')); await expect(page.getByRole('heading', { name: 'Duraklatıldı' })).toBeVisible(); await name('Kaydet').tap(); await expect(page.getByText('Oyun kaydedildi')).toBeVisible(); expect(await page.evaluate(() => window.dbg.director.store.load() !== null)).toBe(true);
});

test('cancelled touches, a turned phone, the background and a lost graphics context end cleanly', async ({ game: page }) => {
  await roam(page); const h = await Hand.of(page), still = () => page.evaluate(async () => { const g = window.dbg.game; return { w: g.input.value('KeyW'), fingers: window.dbg.pads.fingers.size, state: g.state }; });
  await h.put(1, 90, 300); await h.put(1, 90, 230); await secs(page, 0.4); expect((await still()).w).toBe(1); await h.cancel(); await secs(page, 0.2); expect(await still()).toEqual({ w: 0, fingers: 0, state: 'playing' });
  await h.put(1, 90, 300); await h.put(1, 90, 230); await secs(page, 0.2); await page.setViewportSize({ width: 390, height: 844 }); await expect(page.getByText('Telefonunu yan çevir')).toBeVisible(); expect(await still()).toMatchObject({ w: 0, fingers: 0, state: 'paused' }); await h.cancel();
  await page.setViewportSize({ width: 844, height: 390 }); await expect(page.getByText('Telefonunu yan çevir')).toBeHidden(); expect((await still()).state).toBe('playing');
  // Ferry and tram: the button that appears takes the player in, the stick walks on the deck and in the saloon, no jumping there
  await page.evaluate(async () => { const { game: g } = window.dbg, s = g.ferries.fleet[0].line.stops[0], [a, b] = s.land, ox = Math.sin(s.yaw), oz = Math.cos(s.yaw); g.ferries.callTo(s.id); await g.placePlayer(s.x + oz * a - ox * b, s.z - ox * a - oz * b, s.yaw); }); const use = page.locator('.pads .use'); await expect(use).toBeVisible(); await h.tap(use); await page.waitForFunction(() => window.dbg.pads.mode === 'ferry');
  const spot = (who: 'ferries' | 'tram') => page.evaluate(async (w) => window.dbg.game[w].spot.toArray() as number[], who), d0 = await spot('ferries'); await expect(pad(page, 'Zıpla')).toHaveCount(0); await h.put(1, 90, 300); await h.put(1, 90, 230); await secs(page, 1); await h.lift(1); const d1 = await spot('ferries'); expect(Math.hypot(d1[0]! - d0[0]!, d1[2]! - d0[2]!)).toBeGreaterThan(0.8);
  await page.evaluate(async () => { const { game: g } = window.dbg; await g.placePlayer(-2985, -1470, 0); g.tram.callTo('Taksim'); const r = g.tram.run, [x, z] = r.world(r.side * 3.2, 3.02); await g.placePlayer(x, z, 0); g.simulate(1); window.pilot.toTram(); }); await expect(page.locator('.prompt')).toContainText('Tramvaya bin'); await h.tap(page.locator('.prompt')); await page.waitForFunction(() => window.dbg.pads.mode === 'tram' && window.dbg.game.tram.inside); await page.evaluate(() => { window.dbg.game.tram.run.hold = true; });
  const t0 = await spot('tram'); await h.put(1, 90, 300); await h.put(1, 90, 230); await secs(page, 1); await h.lift(1); expect(Math.abs((await spot('tram'))[2]! - t0[2]!)).toBeGreaterThan(0.4); await expect(use).toBeVisible(); await h.tap(use); await page.waitForFunction(() => window.dbg.pads.mode === 'foot', null, { timeout: 15_000 });
  // The page goes to the background: nothing moves on, the game is saved, the sound sleeps and comes back
  await page.evaluate(async () => { window.dbg.sound.unlock(); const o = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')!; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { ...o, configurable: true }); }); expect((await still()).state).toBe('paused');
  await page.waitForFunction(() => window.dbg.sound.ctx.state === 'suspended'); await page.getByRole('button', { name: 'Devam Et' }).tap(); await page.waitForFunction(() => window.dbg.sound.ctx.state === 'running');
  const money = await page.evaluate(async () => { const { director: d, game: g } = window.dbg; d.money = 1234; g.view.renderer.forceContextLoss(); return d.money; }); await expect(page.getByText('Görüntü kesildi')).toBeVisible(); await page.getByRole('button', { name: 'Yeniden aç' }).tap();
  await page.waitForFunction(() => window.dbg?.game.state === 'playing', null, { timeout: 90_000 }); expect(await page.evaluate(() => window.dbg.director.money)).toBe(money);
});

test('mission 1 from the first step to the reward with fingers only', async ({ game: page }) => {
  await mission(page, 'm1', []); const h = await Hand.of(page), use = page.locator('.pads .use'); await secs(page, 0.5);
  // Time runs only between two touches, so that a slow computer drives as well as a fast one; every control comes through the glass
  await page.evaluate(async () => {
    const { game: g, director: d } = window.dbg, P = window.pilot, idle = (): void => undefined; g.tick = idle;
    P.step = (s: number): void => { delete g.tick; P.blind(() => g.simulate(s)); g.tick = idle; };
    P.free = (yaw: number): boolean => { const p = g.player.pos, V = p.constructor; return [-0.38, 0, 0.38].every((o) => g.physics.ray(new V(p.x + Math.cos(yaw) * o, p.y + 0.6, p.z - Math.sin(yaw) * o), new V(Math.sin(yaw), 0, Math.cos(yaw)), 1.5, 8) > 1.4); };
    P.aim = (x: number, z: number): { d: number; err: number } => { const p = g.player.pos, to = Math.atan2(x - p.x, z - p.z), dist = Math.hypot(x - p.x, z - p.z), k = dist < 1.8 ? 0 : [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6].find((q) => P.free(to + q)) ?? 1.6, e = to + k - g.cam.yaw; return { d: dist, err: Math.atan2(Math.sin(e), Math.cos(e)) }; };
    P.wheel = (x: number, z: number, o: object): void => { P.it = P.steer(x, z, o); }; P.wish = (): string[] | { end: unknown } => { let k: string[] = []; g.simulate = (_t: number, q: string[] = []) => { k = q; }; const r = P.it.next(); delete g.simulate; return r.done ? { end: r.value } : k; }; void d;
  });
  const walk = async (x: number, z: number, r: number): Promise<void> => {
    let look = 560; await h.put(1, 90, 300); for (let n = 0; n < 700; n++) { const q = await page.evaluate(([x, z]) => window.pilot.aim(x, z), [x, z] as const); if (q.d < r) break;
      const dx = Math.max(-110, Math.min(110, -q.err / 0.00546)); if (Math.abs(dx) > 1) { if (look + dx < 420 || look + dx > 690) { await h.lift(2); look = dx > 0 ? 440 : 670; } await h.put(2, look, 160); look += dx; await h.put(2, look, 160); }
      await h.put(1, 90, Math.abs(q.err) > 1 ? 296 : q.d > 5 ? 230 : 262); await page.evaluate(() => window.pilot.step(0.1)); }
    await h.lift(1); await h.lift(2); await page.evaluate(() => window.pilot.step(0.4));
  };
  const drive = async (x: number, z: number, o: object): Promise<string> => { let end: unknown = null;
    const [gas, brake, hand, arrows] = [await mid(page.locator('.pads .gas')), await mid(pad(page, 'Fren, geri vites')), await mid(pad(page, 'El freni')), await mid(page.locator('.pads .arrows'))]; await page.evaluate(([x, z, o]) => window.pilot.wheel(x, z, o), [x, z, o] as const);
    for (let n = 0; n < 2200; n++) { const k = await page.evaluate(() => window.pilot.wish() as string[] | { end: unknown }); if (!Array.isArray(k)) { end = k.end; break; } if ((await state(page)).done.length) break; const s = k.includes('KeyA') ? -60 : k.includes('KeyD') ? 60 : 0;
      if (s) await h.put(1, arrows[0] + s, arrows[1]); else await h.lift(1); if (k.includes('KeyW')) await h.put(2, gas[0], gas[1] - 30); else if (k.includes('KeyS')) await h.put(2, brake[0], brake[1] - 30); else await h.lift(2); if (k.includes('Space')) await h.put(3, ...hand); else await h.lift(3); await page.evaluate(() => window.pilot.step(0.1)); }
    for (const i of [1, 2]) await h.lift(i); await h.put(3, ...hand); await page.evaluate(() => window.pilot.step(1.5)); await h.lift(3); return JSON.stringify(end);
  };
  await walk(58, 163, 2.6); expect((await state(page)).step).toBe(1); await h.tap(use); await page.evaluate(() => window.pilot.step(0.1)); expect((await state(page)).talking).toBe(true); await expect(page.getByText('Dokun: devam')).toBeVisible();
  for (let i = 0; i < 12 && (await state(page)).talking; i++) { await h.put(5, 420, 330); await h.lift(5); await page.evaluate(() => window.pilot.step(0.1)); } expect((await state(page)).step).toBe(2);
  const door = await page.evaluate(async () => { const v = window.dbg.director.car; return [v.pos.x + Math.cos(v.yaw) * 2.1, v.pos.z - Math.sin(v.yaw) * 2.1] as const; }); await walk(door[0], door[1], 0.9); await h.tap(use); await page.evaluate(() => window.pilot.step(0.5)); for (let i = 0; i < 30 && (await state(page)).phase !== 'driving'; i++) await page.evaluate(() => window.pilot.step(0.5));
  expect(await state(page)).toMatchObject({ phase: 'driving' }); await page.evaluate(() => window.pilot.step(0.2)); const way = await drive(16, -164, { stop: false, r: 12, max: 140 }); expect((await state(page)).step, way).toBe(4); await drive(26, -178, { r: 1.1, speed: 4, max: 60 });
  expect(await state(page)).toMatchObject({ done: ['m1'], money: 1000 });
});
