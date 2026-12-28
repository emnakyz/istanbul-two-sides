/** Landmarks of the districts west of Pendik: one generator per kind, placed from the plan. */
import { CHUNK, LANDMARKS, type Landmark } from '../plan';
import { ChunkedBuilder, Soup } from '../meshBuilder';
import type { LandmarkOut } from '../landmarks';
import { funicular, mall, port, stadium, stage, tower } from './modern';
import { fountain, mosque, mosqueSmall } from './mosques';
import { bazaar, gardenGate, imperial, obelisk, orientStation, topkapi } from './oldcity';
import { fortress } from './fortress';
import { galleria } from './galleria';
import { barracks, palace, palaceFront, school, station } from './palaces';
import { pitch, skatepark, stalls, teagarden } from './parks';
import { pier } from './piers';
import { skyscraper } from './skyline';
import { monument, statue } from './statues';
import { arcade, church, hotel, lycee, maksem, metro, mosqueModern, opera, parkSteps, pool, republic, tunel } from './taksim';
import { clocktower, galata, lighthouse, maiden } from './towers';
export { buildFarLandmarks } from './far';

/** `b`: always there when the chunk is loaded; `det`: fine parts, only near the player. All geometry of a landmark goes to the chunk of its centre. */
export type Generator = (l: Landmark, b: ChunkedBuilder, det: ChunkedBuilder, out: LandmarkOut) => void;
export const GENERATORS: Record<string, Generator> = { galata, maiden, clocktower, lighthouse, 'mosque-small': mosqueSmall, mosque, fountain, 'palace-front': palaceFront, palace, station, barracks, school, pier, stadium, tower, mall, port, funicular, stage, statue, monument, pitch, skatepark, teagarden, stalls, imperial, bazaar, 'orient-station': orientStation, topkapi, obelisk, 'garden-gate': gardenGate, republic, opera, 'mosque-modern': mosqueModern, maksem, 'park-steps': parkSteps, pool, metro, hotel, tunel, lycee, arcade, church, skyscraper, galleria, fortress };

/** Swallows a layer that the caller does not want. */
class Nowhere extends ChunkedBuilder { private readonly none = Object.assign(new Soup(), { vert: () => undefined, mute: true }); override soup(): Soup { return this.none; } }

/** A `null` builder skips that layer, so (null, null, out) gives only colliders, props and names; `chunk` limits the run to landmarks centred in that chunk. */
export function buildLandmarks2(b: ChunkedBuilder | null, det: ChunkedBuilder | null, out: LandmarkOut, chunk?: readonly [cx: number, cz: number]): void {
  const none = new Nowhere(1);
  for (const l of LANDMARKS) if (l.on !== 'v1' && (!chunk || (Math.floor(l.x / CHUNK) === chunk[0] && Math.floor(l.z / CHUNK) === chunk[1]))) GENERATORS[l.kind]?.(l, b ?? none, det ?? none, out);
}
