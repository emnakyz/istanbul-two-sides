/** Pure rules of traffic and crowd behaviour, separated so that they can be tested without physics. */

/** Room needed to move over: to the car ahead in the target lane and to the one coming up behind (bumper to bumper). */
export const laneChangeSafe = (ahead: number, behind: number, v: number, vBehind: number): boolean =>
  ahead > 3 + v * 0.7 && behind > 2 + vBehind * 0.6 + Math.max(0, vBehind - v) * 2.5;

export type JamStep = 'wait' | 'round' | 'back' | 'push' | 'recycle';
/** What a car does that has stood for `wait` seconds for no good reason (a red light does not count). */
export function jamStep(wait: number, gap: number, seen: boolean): JamStep {
  if (wait > 40 && !seen) return 'recycle';
  if (wait < 7) return 'wait';
  if (wait > 30) return gap < 2 && Math.floor(wait) % 2 ? 'back' : 'push'; // keeps trying both: whoever stands behind may have made room by now
  return gap < 2 && wait > 11 ? 'back' : 'round';
}

/** Lateral offset in metres along a manoeuvre: a lane change fades `a` out, a pass goes out to `a`, holds and returns. */
export function shiftAt(m: { a: number; from: number; len: number; hold: number }, odo: number): number {
  const ease = (t: number): number => { const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };
  return m.hold ? m.a * (ease((odo - m.from) / m.len) - ease((odo - m.from - m.len - m.hold) / m.len)) : m.a * (1 - ease((odo - m.from) / m.len));
}

/** Where the camera can be when it looks from the player toward a point: a few metres behind him, a bit to either side. */
export function eyes(fx: number, fz: number, x: number, z: number): [number, number][] {
  const l = Math.hypot(x - fx, z - fz) || 1, ux = (x - fx) / l, uz = (z - fz) / l;
  return [[fx, fz], ...[-3, 0, 3].map((k): [number, number] => [fx - ux * 6 - uz * k, fz - uz * 6 + ux * k])];
}

/** Share of the configured crowd that is out: fewer at night and in the rain. */
export const crowdShare = (night: number, wet: number, atNight: number, inRain: number): number =>
  (1 - (1 - atNight) * Math.min(1, night)) * (1 - (1 - inRain) * Math.min(1, wet));

/** Whether a circle of radius `r` touches a car body: its length counts, not only its middle. */
export function hitsBody(x: number, z: number, r: number, cx: number, cz: number, yaw: number, length: number, width: number): boolean {
  const n = Math.max(0, length / 2 - width / 2), fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (let k = -1; k <= 1; k++) if (Math.hypot(cx + fx * n * k - x, cz + fz * n * k - z) < r + width / 2) return true;
  return false;
}
