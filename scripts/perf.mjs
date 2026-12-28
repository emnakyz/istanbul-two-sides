import { mkdirSync } from 'node:fs';
mkdirSync('reports', { recursive: true });
// Real-time frame statistics on both shores, uncapped, on the real graphics card. usage: node scripts/perf.mjs [preset] [WxH] [url], with PLACES=<regular expression> for some places only; run it alone: nothing else should use the graphics card
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const [, , preset = 'yuksek', size = '1920x1080', url = 'http://127.0.0.1:4174/istanbul-two-sides/'] = process.argv, [width, height] = size.split('x').map(Number);
/** Memory used on the whole card in MB: the browser does not tell its own share. */
const vram = () => { try { return Number(execFileSync('nvidia-smi', ['--query-gpu=memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8' }).trim()); } catch { return null; } };
const before = vram(), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--enable-precise-memory-info', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height } }), t0 = Date.now(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.addInitScript({ path: 'tests/e2e/pilot.js' }); await p.goto(url); await p.waitForFunction(() => window.dbg, null, { timeout: 90000 }); const load = (Date.now() - t0) / 1000;
const gpu = await p.evaluate(() => { const c = dbg.view.renderer.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; }); console.log('load', load.toFixed(1), 's;', gpu);
await p.evaluate(async (q) => { const g = dbg.game; g.input.lock = () => {}; dbg.play(); await dbg.director.apply(null); g.settings.graphics = { ...dbg.PRESETS[q] }; g.applyGraphics(); }, preset);
// name, x, z, camera yaw, hour, rain
const SPOTS = [['Pendik sahil', -30, 128, 1.57, 15, 0], ['Pendik çarşı', -30, -6, 1.6, 15, 0], ['Kadıköy meydan', -1810, -430, -1.57, 15, 0], ['Üsküdar sahil', -1900, -1080, -1.9, 15, 0], ['Köprü', -2015, -1638, -1.86, 15, 0], ['Ortaköy', -2243, -1622, 2.2, 15, 0], ['Beşiktaş caddesi', -2520, -1330, 0.6, 15, 0], ['Karaköy', -2790, -660, 3, 15, 0], ['Galata', -2840, -830, -1.2, 15, 0], ['Galata Köprüsü', -2899.5, -590, 0.05, 15, 0], ['Eminönü', -2905, -434, 0.2, 15, 0], ['Sultanahmet', -2851, -140, 0.6, 15, 0], ['İstiklal', -3004, -1240, 2.92, 15, 0], ['Taksim Meydanı', -2950, -1530, 3.1, 15, 0], ['Taksim girişi', -2895, -1500, -2.36, 15, 0], ['İnönü Caddesi', -2908, -1240, 2.97, 15, 0], ['İstiklal gece', -3004, -1240, 2.92, 22, 0], ['Levent', -2668, -2214, 2.6, 15, 0], ['Levent gece', -2668, -2214, 2.6, 22, 0], ['Maslak', -2702, -2586, 3.14, 15, 0], ['Levent viyadüğü', -2832, -2430, 2.4, 15, 0], ['Şişli', -2895, -1900, 3, 15, 0], ['Kuzey Köprüsü', -1800, -2745, -1.6, 15, 0], ['Kavacık kavşağı', -1236, -2330, 3, 15, 0], ['Göksu Rıhtımı', -1514, -2807, -1.2, 18.4, 0], ['Boğaz Tüneli', -2250, -308, 1.7, 15, 0], ['Tünel girişi', -2879, 146, 2.6, 15, 0], ['Galata gece', -2840, -830, -1.2, 22, 0], ['Beşiktaş yağmur', -2520, -1330, 0.6, 15, 1], ['Kadıköy gece yağmur', -1810, -430, -1.57, 22, 1]];
const rows = [];
for (const [name, x, z, yaw, hour, rain] of SPOTS.filter(([n]) => new RegExp(process.env.PLACES ?? '').test(n))) {
  const r = await p.evaluate(async ([x, z, yaw, hour, rain]) => {
    const g = dbg.game, wait = (ms) => new Promise((f) => setTimeout(f, ms)), deck = dbg.world.net.deckAt(x, z); g.hour = hour; g.setWeather(rain); g.weather.snap(); await g.placePlayer(x, z, yaw, deck ?? undefined); g.cam.yaw = yaw; g.cam.snap(); pilot.blind(() => g.simulate(8)); g.cam.yaw = yaw; await wait(1500);
    const f = []; let l = performance.now(); await new Promise((res) => { const e = l + 5000, k = () => { const n = performance.now(); f.push(n - l); l = n; if (n < e) requestAnimationFrame(k); else res(); }; requestAnimationFrame(k); });
    f.sort((a, c) => a - c); const sum = f.reduce((a, c) => a + c, 0), worst = f.slice(-Math.max(1, Math.round(f.length / 100))), at = (q) => +f[Math.floor(f.length * q)].toFixed(1), i = dbg.view.renderer.info, w = g.physics.world;
    return { fps: Math.round((1000 * f.length) / sum), low1: Math.round((1000 * worst.length) / worst.reduce((a, c) => a + c, 0)), median: at(0.5), p95: at(0.95), p99: at(0.99), max: +f.at(-1).toFixed(1), calls: dbg.view.info.calls, trisM: +(dbg.view.info.tris / 1e6).toFixed(2), chunks: g.world.stream.count, peds: g.peds.active, cars: g.traffic.cars.length, bodies: w.bodies.len(), colliders: w.colliders.len(), geometries: i.memory.geometries, textures: i.memory.textures, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), res: dbg.view.resolution };
  }, [x, z, yaw, hour, rain]);
  rows.push({ name, ...r }); console.log(name.padEnd(20), JSON.stringify(r));
}
const after = vram(); console.log('card memory MB before/after', before, after);
writeFileSync(`reports/perf-${preset}.json`, JSON.stringify({ date: new Date().toISOString(), preset, size, gpu, load, vramBefore: before, vramAfter: after, rows }, null, 1)); await b.close();
