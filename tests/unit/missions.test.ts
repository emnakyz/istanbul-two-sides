import { CityGen } from '../../src/world/gen';
import { describe, expect, it } from 'vitest';
import { RoadNetwork } from '../../src/world/roads';
import { MISSIONS, MissionRunner, resolveSpot, type Facts, type Pose, type Step, stops } from '../../src/gameplay/missions';
import { LINES, N, course, gate } from '../../src/world/ferryLines';
import { inside, placeLots } from '../../src/world/lots';
import { coastField, playable } from '../../src/world/plan';

const net = new RoadNetwork();
const base: Facts = { x: 0, z: 0, driving: false, own: false, speed: 0, carHealth: 100, carDist: 0, interact: false, boarded: false, busy: false };
/** The situation in which a step is fulfilled. */
const solve = (r: MissionRunner, s: Step): Facts => { const t = r.target()!, f = { ...base, x: t.x, z: t.z, under: t.y !== undefined && t.y < 0 }; return s.kind === 'talk' || s.kind === 'use' ? { ...f, interact: true } : s.kind === 'ferry' ? { ...f, arrived: 'uskudar' } : s.kind === 'tram' ? { ...f, tram: s.to } : s.kind === 'reach' ? { ...f, own: true, driving: true } : { ...f, own: true, driving: true, boarded: s.kind === 'pickup' }; };
const play = (r: MissionRunner, max = 400): void => { for (let i = 0; i < max && r.active && r.status === 'running'; i++) r.update(0.1, solve(r, r.current!)); };

describe('missions', () => {
  it('can all be completed in order and pay their reward once', () => {
    const r = new MissionRunner(net); let paid = 0; r.onComplete = (m) => { paid += m.reward; };
    for (const m of MISSIONS) { expect(r.available().map((q) => q.id)).toEqual([m.id]); expect(r.start(m.id)).toBe(true); play(r); }
    expect(r.completed).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16']); expect(paid).toBe(750 + 1200 + 2000 + 2600 + 1800 + 2200 + 3000 + 2400 + 2800 + 6000 + 3500 + 3800 + 3200 + 4200 + 4600 + 5000); expect(r.available()).toEqual([]);
  });
  it('does not reach a marker in the tunnel from the water above it', () => {
    const r = new MissionRunner(net), m = MISSIONS.find((q) => q.id === 'm16')!, i = m.steps.findIndex((s) => s.kind === 'reach'); r.completed = [...m.needs]; r.start('m16', i); const t = r.target()!, f = { ...base, x: t.x, z: t.z, own: true, driving: true };
    r.update(0.1, f); expect(r.step).toBe(i); r.update(0.1, { ...f, under: true }); expect(r.step).toBe(i + 1);
  });
  it('locks later missions until the earlier one is done', () => { const r = new MissionRunner(net); expect(r.start('m2')).toBe(false); r.completed = ['m1']; expect(r.start('m2')).toBe(true); });
  it('fails when the ferry leaves, and restarts from the beginning with the full time', () => {
    const r = new MissionRunner(net); r.completed = ['m1']; let why = ''; r.onFail = (_m, w) => { why = w; }; r.start('m2', 2); const full = r.left!;
    for (let i = 0; i < full * 10 + 5; i++) r.update(0.1, { ...base, own: true, driving: true });
    expect(why).toBe('Süre doldu'); expect(r.status).toBe('failed'); expect(r.save()).toBeNull(); expect(r.retry()).toBe(true); expect(r.step).toBe(0); expect(r.left).toBeNull();
  });
  it('fails on a wrecked or abandoned car', () => {
    const r = new MissionRunner(net); r.start('m1', 3); r.update(0.1, { ...base, carHealth: 5 }); expect(r.reason).toMatch(/kullanılamaz/);
    r.retry(); r.abandon(); r.start('m1', 3); r.update(0.1, { ...base, carDist: 200 }); expect(r.reason).toMatch(/terk/);
  });
  it('lets the player come back to the car from anywhere when that is the task', () => {
    const r = new MissionRunner(net), m = MISSIONS.find((q) => q.id === 'm11')!, back = m.steps.findIndex((s, i) => s.kind === 'enter' && i > 1); r.completed = [...m.needs];
    r.start('m11', back); r.update(0.1, { ...base, carDist: 300 }); expect(r.status).toBe('running'); r.update(0.1, { ...base, own: true, driving: true }); expect(r.step).toBe(back + 1); r.update(0.1, { ...base, carDist: 300 }); expect(r.reason).toMatch(/terk/);
  });
  it('does not accept parking while moving or outside the bay', () => {
    const r = new MissionRunner(net); r.start('m1', 4); const t = r.target()!, on = { ...base, x: t.x, z: t.z, own: true, driving: true };
    for (let i = 0; i < 30; i++) r.update(0.1, { ...on, speed: 3 }); expect(r.active).not.toBeNull(); for (let i = 0; i < 30; i++) r.update(0.1, { ...on, x: t.x + 6 }); expect(r.active).not.toBeNull(); for (let i = 0; i < 10; i++) r.update(0.1, on); expect(r.completed).toEqual(['m1']);
  });
  it('resumes a saved step with the remaining time', () => { const a = new MissionRunner(net); a.completed = ['m1']; a.start('m2', 2); a.update(5, { ...base, own: true }); const s = a.save()!, b = new MissionRunner(net); b.completed = ['m1']; expect(b.start(s.id, s.step, s.left)).toBe(true); expect(b.left).toBeCloseTo(a.left!); });
  it('puts every marker inside the city: on a road or pavement, never in a building or the sea', () => {
    const lots = placeLots(net);
    for (const m of MISSIONS) for (const [i, s] of [m.start, ...(m.car.from < 99 ? [m.car.at] : []), ...Object.values(m.actors).map((a) => a.at), ...m.steps.flatMap((q) => ('at' in q ? [q.at] : q.kind === 'ferry' ? [{ p: [gate(q.from).x, gate(q.from).z] as [number, number] }] : []))].entries()) {
      const p = resolveSpot(net, s), id = `${m.id} #${i}`; if (!(p.y! < 0)) expect(playable(p.x, p.z), id).toBe(true); /* a road below the sea is no place on the surface */ expect(lots.some((l) => inside(l, p.x, p.z, 0.4)), id).toBe(false); if (p.y === undefined) expect(coastField(p.x, p.z), `${id} stands on land`).toBeLessThan(-1.4);
      if ('road' in s) { const d = net.fields(p.x, p.z)[0]; if (p.y === undefined) { if (s.off === 'walk') expect(d, id).toBeGreaterThan(0.2); else expect(d, id).toBeLessThan(-1); } }
    }
  });
  it('keeps the kerb clear where customers get in and out', () => { const p = stops(net), m2 = MISSIONS[1]!, s = m2.steps.find((q) => q.kind === 'pickup')!, at = resolveSpot(net, m2.actors[(s as { npc: string }).npc]!.at); expect(p.length).toBeGreaterThan(MISSIONS.length); expect(p.some((q) => Math.hypot(q.x - at.x, q.z - at.z) < 0.1)).toBe(true); });
  it('leaves the place of every mission car free of street furniture and roadworks', () => {
    const solid = new CityGen().statics().dress.colliders;
    for (const m of MISSIONS) if (m.car.from < 99) { const p = resolveSpot(net, m.car.at), near = solid.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 3 + Math.max(c.hx, c.hz)).filter((c) => { const dx = c.x - p.x, dz = c.z - p.z, f = Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)), l = Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)); return f < 2.4 && l < 1.1; }); expect(near, m.id).toEqual([]); }
  });
  it('keeps roadworks inside the parking lane', () => {
    const works = new CityGen().statics().dress.props.filter((p) => p.id === 'barrier_construction').map((p) => ({ p, e: net.nearest(p.x, p.z).edge })).filter(({ p, e }) => e.road.park > 1 && net.fields(p.x, p.z)[0] > -e.road.park);
    expect(works.length).toBeGreaterThan(40); for (const { p, e } of works) expect(e.hw + net.fields(p.x, p.z)[0], p.x.toFixed(0) + ',' + p.z.toFixed(0)).toBeGreaterThan((e.road.lanes * e.road.laneW + e.road.median) / 2);
  });
  it('never shows the way back over the elevated road the player has just come along', () => {
    const m = MISSIONS.find((q) => q.id === 'm14')!, i = m.steps.findIndex((s) => 'at' in s && 'road' in s.at && s.at.road === 'levent-viyaduk'), [a, b] = [i, i + 1].map((k) => resolveSpot(net, (m.steps[k] as { at: Parameters<typeof resolveSpot>[1] }).at)), way = net.route([a!.x, a!.z], [b!.x, b!.z]);
    expect(way[Math.min(6, way.length - 1)]![1]).toBeGreaterThan(a!.z); // goes on to the south
    const n = MISSIONS.find((q) => q.id === 'm15')!, from = resolveSpot(net, n.car.at), over = net.route([from.x, from.z], [-1800, -2745]); expect(over[Math.min(6, over.length - 1)]![1]).toBeLessThan(from.z); // the car already looks the right way
  });
  it('gives enough time for every timed drive, but not endless time', () => {
    const way = (a: Pose, b: Pose): number => net.route([a.x, a.z], [b.x, b.z]).reduce((d, q, i, r) => d + (i ? Math.hypot(q[0] - r[i - 1]![0], q[1] - r[i - 1]![1]) : 0), 0);
    for (const m of MISSIONS) { let at = resolveSpot(net, m.start), d = 0, t: number | null = null; const check = (): void => { if (t !== null && m.no > '03') { expect(d / t, m.id).toBeLessThan(8); expect(d / t, m.id).toBeGreaterThan(0.3); } };
      for (const [i, s] of m.steps.entries()) { const back = s.kind === 'enter' && m.steps.findIndex((q) => q.kind === 'enter') < i, /* the car stands where it was left */ to = back ? at : resolveSpot(net, 'at' in s ? s.at : 'npc' in s ? m.actors[s.npc]!.at : s.kind === 'enter' ? m.car.at : m.start); if (s.limit) { check(); t = s.limit; d = 0; } d += way(at, to); at = to; } check(); }
  });
});

describe('ferries', () => {
  it('keep to deep water, turn gently and lie along the quay', () => {
    for (const l of LINES) {
      const c = course(l), at = (s: number): [number, number, number] => { const i = Math.round((s / c.len) * N) % N; return [c.p[i * 3]!, c.p[i * 3 + 1]!, c.p[i * 3 + 2]!]; };
      for (const [k, s] of l.stops.entries()) { const [x, z, a] = at(c.dock[k]!), e = Math.hypot(x - s.x, z - s.z); expect(Math.abs(e - s.out), s.id).toBeLessThan(1); expect(Math.abs(Math.sin(a - s.yaw - Math.PI / 2)), s.id).toBeLessThan(0.06); }
      for (let i = 0; i < N; i++) {
        const s = (i / N) * c.len, [x, z, a] = at(s), near = Math.min(...c.dock.map((d) => Math.min(Math.abs(d - s), c.len - Math.abs(d - s)))), da = Math.abs(Math.atan2(Math.sin(at(s + 6)[2] - a), Math.cos(at(s + 6)[2] - a)));
        expect(da, `${l.stops[0].id} ${Math.round(x)},${Math.round(z)}`).toBeLessThan(0.22);
        for (const [f, o] of [[29, 0], [-29, 0], [15, 5.6], [15, -5.6], [-15, 5.6], [-15, -5.6]] as const) expect(coastField(x + Math.sin(a) * f + Math.cos(a) * o, z + Math.cos(a) * f - Math.sin(a) * o), `${l.stops[0].id} ${Math.round(x)},${Math.round(z)}`).toBeGreaterThan(near < 110 ? 0.8 : 4);
        expect(Math.hypot(x + 2086, z + 965) - 10.7 - 5.8, 'open water between the hull and the islet of Kız Kulesi').toBeGreaterThan(15);
      }
    }
  });
});
