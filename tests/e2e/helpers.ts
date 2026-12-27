import { test as base, expect, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any -- page-side handle of the game */
declare global { interface Window { dbg: any; pilot: any } }
export { expect };
/** Opens the game and fails the test on any page error, console error or failed request. */
export const test = base.extend<{ game: Page }>({
  game: async ({ page }, use) => {
    const bad: string[] = []; page.on('pageerror', (e) => bad.push(`page error: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text()}`); }); page.on('requestfailed', (r) => bad.push(`request failed: ${r.url()}`)); page.on('response', (r) => { if (r.status() >= 400) bad.push(`HTTP ${r.status()}: ${r.url()}`); });
    await open(page); await use(page); expect(bad).toEqual([]);
  },
});
export async function open(page: Page): Promise<void> { await page.addInitScript({ path: 'tests/e2e/pilot.js' }); const fps = Number(process.env.E2E_FPS); if (fps) await page.addInitScript((ms) => { const raf = window.requestAnimationFrame.bind(window); let last = 0; window.requestAnimationFrame = (f) => raf(function wait(t) { if (t - last < ms) raf(wait); else { last = t; f(t); } }); }, 1000 / fps - 2); await page.goto('./'); await page.waitForFunction(() => window.dbg, null, { timeout: 90_000 }); }
/** Straight into free roam; pointer lock is not available in headless runs. */
export const roam = (page: Page): Promise<void> => page.evaluate(() => { const d = window.dbg; d.game.input.lock = () => undefined; d.play(); return d.director.apply(null); });
export async function mission(page: Page, id: string, done: string[], at?: [number, number, number]): Promise<void> { await page.evaluate(async ([id, done, at]) => { const d = window.dbg; d.game.input.lock = () => undefined; d.play(); await d.director.apply(null); d.director.run.completed = done; if (at) await d.game.placePlayer(...at); await d.director.begin(id); }, [id, done, at] as const); }
export const state = (page: Page): Promise<any> => page.evaluate(() => window.pilot.state());
