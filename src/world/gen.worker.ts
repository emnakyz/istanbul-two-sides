/** Runs the city generator off the main thread. */
import { CityGen } from './gen';
import { buildBackdrop } from './backdrop';
import { ChunkedBuilder, type Soup } from './meshBuilder';
import { buffersOf, packSoups, type GeoData } from './pack';

export type Job = { id: number; kind: 'base' | 'near'; cx: number; cz: number } | { id: number; kind: 'statics' | 'far' | 'farCity' };
let gen: CityGen | null = null;
const post = postMessage as (m: unknown, transfer?: Transferable[]) => void;
onmessage = (e: MessageEvent<Job>): void => {
  const j = e.data;
  try {
    gen ??= new CityGen();
    if (j.kind === 'statics') post({ id: j.id, r: gen.statics() });
    else if (j.kind === 'far') { // one mesh per 1500 m square, so that the half behind the camera is skipped
      const b = new ChunkedBuilder(1500); buildBackdrop(b); const by = new Map<string, [string, Soup][]>(); for (const [n, s] of b.soups) { const i = n.indexOf('|'), k = n.slice(0, i), a = by.get(k), e: [string, Soup] = [n.slice(i + 1), s]; if (a) a.push(e); else by.set(k, [e]); } const r = [...by.values()].flatMap((l) => packSoups(l)); post({ id: j.id, r }, r.flatMap(buffersOf)); }
    else if (j.kind === 'farCity') { const r = gen.farCity(); post({ id: j.id, r }, buffersOf(r.geo)); }
    else if (!('cx' in j)) throw new Error('bad job');
    else if (j.kind === 'base') { const r = gen.base(j.cx, j.cz), geo: GeoData[] = [...r.ground, ...r.walls]; post({ id: j.id, r }, [...geo.flatMap(buffersOf), ...r.collision.flatMap((c) => [c.v.buffer, c.i.buffer] as ArrayBuffer[])]); }
    else { const r = gen.near(j.cx, j.cz); post({ id: j.id, r }, r.detail.flatMap(buffersOf)); }
  } catch (err) { post({ id: j.id, error: err instanceof Error ? `${err.message}\n${err.stack}` : String(err) }); }
};
