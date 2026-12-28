import { expect, roam, test } from './helpers';

// The street cats: they are there, come to somebody who walks up slowly, run from a car, and keep to dry open ground near the player.
test('cats live at their homes, greet, flee and are never simulated far away', async ({ game: page }) => {
  await roam(page);
  const r = await page.evaluate(async () => {
    const g = window.dbg.game, net = window.dbg.world.net, p = g.player, V = p.pos.constructor, col = g.cats.colony, bad: string[] = []; let most = 0, far = 0;
    const check = (): void => {
      const eye = g.view.camera.position; most = Math.max(most, col.cats.length);
      for (const c of col.cats) {
        far = Math.max(far, Math.hypot(c.x - eye.x, c.z - eye.z));
        const at = `${c.state} ${c.x.toFixed(1)} ${c.z.toFixed(1)}`;
        if (g.peds.graph.blocked(c.x, c.z)) bad.push(`in a house: ${at}`); if (c.y < g.cats.ground(c.x, c.z, c.y) - 0.08) bad.push(`below the ground: ${at}`); if (net.fields(c.x, c.z)[0] <= 0) bad.push(`on the road: ${at}`); if (g.cats.sea(c.x, c.z)) bad.push(`in the sea: ${at}`);
      }
    };
    // Every cat is drawn once, whatever its level of detail, and a paw that stands stands on the ground
    const body = (): void => {
      const m = g.cats.meshes; let drawn = 0; for (const l of m.layers) if (l.mesh.visible) drawn += l.geometry.instanceCount / l.shells; if (drawn !== col.cats.length) bad.push(`${col.cats.length} cats, ${drawn} drawn`);
      for (const b of m.bodies) if (b.cat) for (const p of b.pose.paws) if (p.k < 0 && Math.abs(p.y - g.cats.ground(p.x, p.z, p.y)) > 0.02) bad.push(`paw off the ground: ${b.cat.state} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
    };
    const run = (seconds: number, keys: string[] = [], each?: () => void): void => { for (let t = 0; t < seconds; t += 0.25) { each?.(); g.simulate(0.25, keys); check(); body(); } };
    const seen: number[] = [];
    for (const [x, z] of [[-2868, -806], [-1924, -440], [-2276, -1622]]) { await g.placePlayer(x, z, 0); run(4); seen.push(col.cats.length); }
    // The cat with the most room around it
    const open = (c: { x: number; y: number; z: number }): number[] => Array.from({ length: 16 }, (_, i) => g.physics.ray(new V(c.x, c.y + 0.5, c.z), new V(Math.sin(i * 0.3927), 0, Math.cos(i * 0.3927)), 12, 0xffff));
    const cat = col.cats.slice().sort((a: never, b: never) => open(b).reduce((s, v) => s + v, 0) - open(a).reduce((s, v) => s + v, 0))[0], room = open(cat), yaw = room.indexOf(Math.max(...room)) * 0.3927;
    const from = (d: number): [number, number] => [cat.x + Math.sin(yaw) * d, cat.z + Math.cos(yaw) * d], gap = (): number => Math.hypot(p.pos.x - cat.x, p.pos.z - cat.z);
    await g.placePlayer(...from(5), yaw + Math.PI); Object.assign(cat, { friendly: true, cooldown: 0, state: 'sit', t: 0, dur: 30 });
    let near = Infinity; const states = new Set<string>(); const note = (): void => { near = Math.min(near, gap()); states.add(cat.state); };
    for (let i = 0; i < 6 && gap() > 2.5; i++) { g.cam.yaw = Math.atan2(cat.x - p.pos.x, cat.z - p.pos.z); run(0.5, ['KeyW', 'AltLeft'], note); }
    run(8, [], note);
    // A car from the open side, straight at the cat
    const [sx, sz] = from(Math.min(11, Math.max(...room) - 1)), car = g.garage.spawn('hatchback', g.lib.color('hatchback', 0.7), sx, sz, yaw + Math.PI); g.ride.instant(car);
    Object.assign(cat, { friendly: false, state: 'sit', t: 0, dur: 30 }); const start = [cat.x, cat.z]; let fled = false;
    for (let t = 0; t < 6 && !fled; t += 0.25) run(0.25, ['KeyW'], () => { fled ||= cat.state === 'flee'; });
    run(1.5, ['Space'], () => { fled ||= cat.state === 'flee'; });
    return { seen, near, states: [...states], fled, moved: Math.hypot(cat.x - start[0]!, cat.z - start[1]!), most, far, bad: [...new Set(bad)].slice(0, 8) };
  });
  expect(Math.min(...r.seen), JSON.stringify(r)).toBeGreaterThan(0); expect(r.most).toBeLessThanOrEqual(10); expect(r.far).toBeLessThan(62); expect(r.bad).toEqual([]);
  expect(r.near).toBeLessThan(0.9); expect(r.states).toContain('approach'); expect(r.fled).toBe(true); expect(r.moved).toBeGreaterThan(0.8);
});
