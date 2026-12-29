/** Mission data and the reusable state machine. No rendering code: everything the rules need arrives as plain facts. */
import { buried, tramStop, type V2 } from '../world/plan';
import { along, offsetPose, type RoadNetwork } from '../world/roads';
import { gate } from '../world/ferryLines';
import { MISSIONS_V2 } from './missions2';

/** Fixed point, or a kerb-side place on a road: `at` is x for east-west roads and z for north-south ones; side +1 = right of the road's own direction. */
export type Spot = { p: V2; yaw?: number } | { road: string; at: number; side: 1 | -1; off: 'walk' | 'park' | 'lane' };
/** `y` only where a road runs above the ground. */
export interface Pose { x: number; z: number; yaw: number; y?: number }
const known = new WeakMap<RoadNetwork, WeakMap<Spot, Pose>>();
/** Asked every frame for the mission goal; walking along the road for it takes up to 20 ms, so each place is worked out once. */
export function resolveSpot(net: RoadNetwork, s: Spot): Pose {
  if ('p' in s) return { x: s.p[0], z: s.p[1], yaw: s.yaw ?? 0 };
  let m = known.get(net); if (!m) known.set(net, (m = new WeakMap())); const old = m.get(s); if (old) return old;
  let best: Pose & { d: number } = { d: Infinity, x: 0, z: 0, yaw: 0 };
  for (const e of net.edges) if (e.road.id === s.road) { const a = net.nodes.get(e.a)!, b = net.nodes.get(e.b)!, ew = Math.abs(a.x - b.x) > Math.abs(a.z - b.z); for (let q = 0; q <= e.len; q += 0.5) { const p = along(e, q), d = Math.abs((ew ? p.x : p.z) - s.at); if (d >= best.d) continue; const o = offsetPose(p, s.side * (s.off === 'walk' ? e.hw + e.road.walk * 0.55 : s.off === 'park' ? e.hw - Math.max(1.1, e.road.park / 2) : e.road.median / 2 + e.road.laneW * (e.road.lanes / 2 - 0.5))); best = { d, x: o[0], z: o[1], yaw: Math.atan2(p.tx * s.side, p.tz * s.side), y: e.y ? net.deckAt(o[0], o[1]) ?? undefined : undefined }; } }
  if (best.d === Infinity) throw new Error(`unknown road ${s.road}`); m.set(s, Object.freeze(best)); return best;
}

export type Line = readonly [speaker: string, text: string];
interface Base { text: string; /** Seconds allowed from this step on (until a later step sets it again or the mission ends). */ limit?: number; hint?: string }
export type Step = Base & (
  | { kind: 'talk'; npc: string; lines: readonly Line[] }
  | { kind: 'enter' }
  | { kind: 'reach'; at: Spot; r: number }
  /** Take the ferry that leaves from this pier. */
  | { kind: 'ferry'; from: string }
  /** Ride the red tram from one stop to another and get off there. */
  | { kind: 'tram'; from: string; to: string }
  | { kind: 'park'; at: Spot; w: number; l: number }
  | { kind: 'pickup'; npc: string; r: number; lines: readonly Line[] }
  | { kind: 'dropoff'; npc: string; at: Spot; w: number; l: number; lines: readonly Line[] }
  | { kind: 'use'; at: Spot; prompt: string; prop?: string; give?: string; lines?: readonly Line[] });
export interface Actor { model: string; name: string; at: Spot; /** Steps (inclusive) in which the actor exists. */ from: number; to: number }
export interface Mission {
  id: string; no: string; title: string; brief: string; done: string; reward: number; start: Spot; needs: string[]; hour?: number; /** 0 clear, 0.5 cloudy, 1 rain. */ weather?: number;
  car: { model: string; color: number; at: Spot; from: number }; actors: Record<string, Actor>; steps: Step[];
}

const SAHIL: Spot = { p: [58, 163], yaw: -2.2 }, ELIF: Spot = { road: 'carsi', at: -112, side: 1, off: 'walk' }, NURI: Spot = { road: 'carsi', at: 24, side: -1, off: 'walk' };
export const MISSIONS: readonly Mission[] = [
  {
    id: 'm1', no: '01', title: 'Sahilde İlk Gün', reward: 750, needs: [], start: { p: [-18, 130], yaw: Math.PI / 2 }, weather: 0,
    brief: 'Kemal sahilde seni bekliyor. Kayıp dostunuz Selim’in izini sürmek için ona ihtiyacın var.', done: 'Araba yerine ulaştı. Selim’in izi şimdilik istasyonda bitiyor.',
    actors: { kemal: { model: 'npc_kemal', name: 'Kemal', at: SAHIL, from: 0, to: 2 } },
    car: { model: 'sedan', color: 0x1f3a63, at: { p: [158.25, 131], yaw: 0 }, from: 0 },
    steps: [
      { kind: 'reach', at: SAHIL, r: 5, text: 'Sahilde Kemal’in yanına git', hint: 'WASD ile yürü, Shift ile koş' },
      { kind: 'talk', npc: 'kemal', text: 'Kemal ile konuş', lines: [['Kemal', 'Geldin demek. Bu sahil çok değişti ama deniz aynı deniz.'], ['Sen', 'Selim’den haber var mı?'], ['Kemal', 'Arabasını otoparkta bırakmış, lacivert olan. Anahtarı bende.'], ['Kemal', 'Onu istasyonun önüne çek. Orada birinin gözü üstünde olacak.'], ['Sen', 'Tamam. Bir çizik bile olmaz.']] },
      { kind: 'enter', text: 'Otoparktaki lacivert arabaya bin', hint: 'Arabanın yanında F ile bin' },
      { kind: 'reach', at: { p: [16, -164] }, r: 14, text: 'Pendik İstasyonu’na sür', hint: 'W gaz, S fren, A/D direksiyon' },
      { kind: 'park', at: { p: [26, -178], yaw: Math.PI }, w: 4.4, l: 8, text: 'Arabayı işaretli alana park et' },
    ],
  },
  {
    id: 'm2', no: '02', title: 'Son Vapur', reward: 1200, needs: ['m1'], start: { p: [52, 129.5], yaw: Math.PI / 2 }, weather: 0.5,
    brief: 'Elif’in son vapura yetişmesi gerek. Duraktaki taksi senin.', done: 'Elif vapura yetişti. Giderken Selim’in adını andı: marinada bir tekne varmış.',
    actors: { elif: { model: 'npc_elif', name: 'Elif', at: ELIF, from: 0, to: 9 } },
    car: { model: 'taxi', color: 0xffffff, at: { p: [35.2, 127.9], yaw: Math.PI / 2 - 0.036 }, from: 0 },
    steps: [
      { kind: 'enter', text: 'Durağın önündeki taksiye bin' },
      { kind: 'pickup', npc: 'elif', r: 8, text: 'Elif’i Çarşı Caddesi’nden al', hint: 'Yanında dur, kendisi binecek', lines: [['Elif', 'Çok şükür geldiniz! Son vapur kalkmak üzere.'], ['Sen', 'Kemerinizi bağlayın, yetişiriz.']] },
      { kind: 'dropoff', npc: 'elif', at: { p: [-6, 131], yaw: Math.PI / 2 }, w: 5, l: 10, text: 'Vapur kalkmadan iskeledeki alana yetiş', limit: 150, hint: 'İşaretli alanda tamamen dur', lines: [['Elif', 'Yetiştik! Selim de hep son vapura kalırdı…'], ['Sen', 'Selim’i tanıyor musunuz?'], ['Elif', 'Marinadaki tekneyi sorun. Gitmem gerek!']] },
    ],
  },
  {
    id: 'm3', no: '03', title: 'Gece Teslimatı', reward: 2000, needs: ['m2'], start: { road: 'carsi', at: 14, side: -1, off: 'walk' }, hour: 21.4, weather: 1,
    brief: 'Marmara Market’in sahibi Nuri Usta, gece marinaya gidecek bir paket için güvenilir birini arıyor.', done: 'Paket teknede. Üzerindeki el yazısı Selim’in. Demek ki hâlâ bu şehirde.',
    actors: { nuri: { model: 'ped_03', name: 'Nuri Usta', at: NURI, from: 0, to: 2 } },
    car: { model: 'van', color: 0xffffff, at: { road: 'carsi', at: 32, side: -1, off: 'park' }, from: 0 },
    steps: [
      { kind: 'talk', npc: 'nuri', text: 'Nuri Usta ile konuş', lines: [['Nuri Usta', 'Geç oldu ama bu iş gündüz gözüyle yapılmaz.'], ['Nuri Usta', 'Paketi al, ara sokaklardan git. Ana caddeye çıkma.'], ['Sen', 'Kime teslim edeceğim?'], ['Nuri Usta', 'Marinadaki tekneye bırak. Sahibi seni bulur.']] },
      { kind: 'use', at: { road: 'carsi', at: 27, side: -1, off: 'walk' }, prompt: 'Paketi al', prop: 'crate', give: 'Paket alındı', text: 'Paketi al' },
      { kind: 'enter', text: 'Beyaz kamyonete bin' },
      { kind: 'reach', at: { road: 'firin', at: -112, side: -1, off: 'lane' }, r: 9, text: 'Fırın Sokak’tan geç', limit: 260 },
      { kind: 'reach', at: { road: 'istasyon', at: 30, side: -1, off: 'lane' }, r: 10, text: 'İstasyon Caddesi’nden sahile in' },
      { kind: 'park', at: { p: [-150, 138.5], yaw: 0 }, w: 5.2, l: 9.5, text: 'Marinadaki alana yanaş' },
      { kind: 'use', at: { p: [-150, 146.2], yaw: 0 }, prompt: 'Paketi teslim et', give: 'Paket teslim edildi', text: 'Paketi tekneye teslim et', lines: [['Sen', 'Bu el yazısı… Selim, neredesin?']] },
    ],
  },
  ...MISSIONS_V2,
];

/** What the rules can see each frame. */
export interface Facts { x: number; z: number; driving: boolean; /** Driving the mission car. */ own: boolean; speed: number; carHealth: number; carDist: number; interact: boolean; boarded: boolean; /** Set while a dialogue is open. */ busy: boolean; /** Pier the player has just come to by ferry. */ arrived?: string | null; /** Stop at which the player has just got off the tram. */ tram?: string | null; /** In a tunnel: places on the streets above are not reached from there, nor the other way round. */ under?: boolean }
export type Status = 'idle' | 'running' | 'failed';
export interface ActiveState { id: string; step: number; left: number | null }

export class MissionRunner {
  completed: string[] = []; active: Mission | null = null; step = 0; left: number | null = null; status: Status = 'idle'; reason = ''; private hold = 0; private boarding = false;
  onStep: (m: Mission, step: number) => void = () => undefined; onComplete: (m: Mission) => void = () => undefined; onFail: (m: Mission, why: string) => void = () => undefined;
  /** Opens a dialogue; the runner continues when `done` is called. */
  say: (lines: readonly Line[], npc: string | null, done: () => void) => void = (_l, _n, done) => done();
  onEvent: (e: 'board' | 'leave' | 'take', step: Step) => void = () => undefined;
  constructor(private readonly net: RoadNetwork, readonly list: readonly Mission[] = MISSIONS) {}

  available(): Mission[] { return this.active ? [] : this.list.filter((m) => !this.completed.includes(m.id) && m.needs.every((n) => this.completed.includes(n))); }
  get current(): Step | null { return this.active?.steps[this.step] ?? null; }
  start(id: string, step = 0, left: number | null = null): boolean {
    const m = this.list.find((q) => q.id === id); if (!m || (this.active && this.status === 'running') || step < 0 || step >= m.steps.length || !m.needs.every((n) => this.completed.includes(n))) return false;
    this.active = m; this.step = step; this.status = 'running'; this.reason = ''; this.left = left ?? m.steps[step]!.limit ?? null; this.hold = 0; this.boarding = false; this.onStep(m, step); return true;
  }
  /** Restart from the first step of the mission. */
  retry(): boolean { const id = this.active?.id; if (!id) return false; this.active = null; this.status = 'idle'; return this.start(id); }
  abandon(): void { this.active = null; this.status = 'idle'; this.left = null; }
  fail(why: string): void { if (!this.active || this.status !== 'running') return; this.status = 'failed'; this.reason = why; this.onFail(this.active, why); }
  private next(): void {
    const m = this.active!; this.hold = 0; this.boarding = false; this.step++;
    if (this.step >= m.steps.length) { this.completed.push(m.id); this.active = null; this.status = 'idle'; this.left = null; this.onComplete(m); return; }
    const l = m.steps[this.step]!.limit; if (l !== undefined) this.left = l; this.onStep(m, this.step);
  }
  save(): ActiveState | null { return this.active && this.status === 'running' ? { id: this.active.id, step: this.step, left: this.left } : null; }
  /** Position of the current objective. */
  target(): Pose | null { const s = this.current, m = this.active; if (!s || !m) return null; switch (s.kind) { case 'talk': case 'pickup': return resolveSpot(this.net, m.actors[s.npc]!.at); case 'enter': return resolveSpot(this.net, m.car.at); case 'ferry': return gate(s.from); case 'tram': return tramStop(s.from); default: return resolveSpot(this.net, s.at); } }

  update(dt: number, f: Facts): void {
    const m = this.active, s = this.current; if (!m || !s || this.status !== 'running' || f.busy || this.boarding) return;
    if (this.left !== null) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.fail('Süre doldu'); return; } }
    if (f.carHealth <= 8) { this.fail('Araç kullanılamaz hale geldi'); return; }
    // On foot for a step, or told to go back to the car: no reason to fail for being far from it
    const enter = m.steps.findIndex((q) => q.kind === 'enter'); if (enter >= 0 && this.step > enter && s.kind !== 'use' && s.kind !== 'enter' && f.carDist > 140) { this.fail('Aracı terk ettin'); return; }
    const t = this.target()!, d = !!f.under === (t.y !== undefined && buried(t.x, t.z, t.y)) ? Math.hypot(f.x - t.x, f.z - t.z) : Infinity, needsCar = enter >= 0 && this.step > enter;
    const inside = (w: number, l: number): boolean => { const c = Math.cos(t.yaw), q = Math.sin(t.yaw), dx = f.x - t.x, dz = f.z - t.z; return d < Infinity && Math.abs(dx * c - dz * q) < w / 2 && Math.abs(dx * q + dz * c) < l / 2; };
    const settle = (ok: boolean): boolean => { this.hold = ok && Math.abs(f.speed) < 0.35 ? this.hold + dt : 0; return this.hold > 0.6; };
    switch (s.kind) {
      case 'reach': if (d < s.r && (!needsCar || f.own)) this.next(); break;
      case 'talk': if (d < 3.2 && !f.driving && f.interact) { this.boarding = true; this.say(s.lines, s.npc, () => { if (this.active === m) this.next(); }); } break;
      case 'enter': if (f.own) this.next(); break;
      case 'tram': if (f.tram === s.to) this.next(); break;
      case 'ferry': if (f.arrived && f.arrived !== s.from) this.next(); break;
      case 'park': if (f.own && settle(inside(s.w - 1.6, s.l - 2.4))) this.next(); break;
      case 'pickup': if (f.boarded) { this.boarding = true; this.say(s.lines, null, () => { if (this.active === m) this.next(); }); } else if (f.own && settle(d < s.r)) this.onEvent('board', s); break;
      case 'dropoff': if (f.own && settle(inside(s.w, s.l))) { this.boarding = true; this.onEvent('leave', s); this.say(s.lines, s.npc, () => { if (this.active === m) this.next(); }); } break;
      case 'use': if (d < 2.4 && !f.driving && f.interact) { this.boarding = true; this.onEvent('take', s); this.say(s.lines ?? [], null, () => { if (this.active === m) this.next(); }); } break;
    }
  }
}
/** Where missions let somebody in or out, park, or begin with a car: nobody else parks there, the way out would be blocked. */
export const stops = (net: RoadNetwork): Pose[] => MISSIONS.flatMap((m) => [m.car.at, ...m.steps.flatMap((s) => (s.kind === 'pickup' ? [m.actors[s.npc]!.at] : s.kind === 'dropoff' || s.kind === 'park' ? [s.at] : []))]).map((s) => resolveSpot(net, s));
