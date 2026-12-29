import { expect, mission, test } from './helpers';

// Missions 04–16 played with the real keys: driving, walking, ferry, tram, dialogue. Every one needs streaming between districts.
for (const [no, start] of [[4, [66, 150]], [5, [-2262, -1616]], [6, [-2892.9, -774.4]], [7, [-2521.5, -1334.6]], [8, [-2757.1, -739.4]], [9, null], [10, [-1950.1, -959.9]], [11, [-2937, -671]], [12, [-2881, -838]], [13, [-2952, -1552]], [14, [-2526, -1400]], [15, [-2672, -2634]], [16, [-2766, -50]]] as const) test(`mission ${no} can be played from start to reward`, async ({ game: page }) => {
  test.setTimeout(no === 4 || no > 13 ? 480_000 : 240_000); /* 04 crosses the whole city, 14 goes to Maslak and back, 15 over the second bridge, 16 under the sea */ const done = Array.from({ length: no - 1 }, (_, i) => `m${i + 1}`), at = start ?? (await page.evaluate(() => { const s = window.dbg.game.ferries.fleet[0].line.stops[0], x = Math.sin(s.yaw), z = Math.cos(s.yaw), [a, b] = s.land; return [s.x + z * a - x * b, s.z - x * a - z * b]; }));
  await mission(page, `m${no}`, done, [at[0]!, at[1]!, 0]); const r = await page.evaluate(() => window.pilot.mission()); expect(r, JSON.stringify(r)).toMatchObject({ done: true });
});
