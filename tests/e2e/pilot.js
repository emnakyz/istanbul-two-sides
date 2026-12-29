// Runs inside the page: plays the game through its real inputs (keys) with a simple driver, advancing the fixed-step simulation without drawing.
window.pilot = {
  blind(fn) { const v = dbg.view, r = v.render, end = () => { v.render = r; dbg.game.simulate(1 / 60); }; v.render = () => {}; let q; try { q = fn(); } catch (e) { end(); throw e; } if (q instanceof Promise) return q.finally(end); end(); return q; },
  /** Limits the frame rate, to leave the computer usable while tests run; everybody who waits for the same frame gets it. */
  cap(fps) { const raf = window.requestAnimationFrame.bind(window), ms = 1000 / fps - 2; let last = 0; window.requestAnimationFrame = (f) => raf(function wait(t) { if (t !== last && t - last < ms) raf(wait); else { last = t; f(t); } }); },
  /** Pictures drawn at the start (signs, flags) as they lie on the graphics card: share of the sample points that match the drawing, upright and upside down. */
  uploads() {
    const r = dbg.view.renderer, gl = r.getContext(), seen = new Set(), out = [], fb = gl.createFramebuffer(), px = new Uint8Array(4);
    dbg.view.scene.traverse((o) => { for (const m of [o.material ?? []].flat()) if (m.map?.image instanceof HTMLCanvasElement && m.map.flipY) seen.add(m.map); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (const t of seen) {
      const c = t.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, w = r.properties.get(t).__webglTexture; if (!w) continue; gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, w, 0); let up = 0, down = 0, n = 0;
      for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const x = Math.floor(((i + 0.5) / 40) * c.width), y = Math.floor(((j + 0.5) / 40) * c.height), at = (v) => { gl.readPixels(x, v, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const k = (y * c.width + x) * 4; return [0, 1, 2].every((q) => Math.abs(px[q] - d[k + q]) < 12); }; n++; up += at(c.height - 1 - y); down += at(y); }
      out.push({ size: `${c.width}x${c.height}`, up: +(up / n).toFixed(2), down: +(down / n).toFixed(2) });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); r.resetState(); return out;
  },
  tap(code) { const g = dbg.game; g.input.press(code); g.simulate(1 / 60); g.input.press(code, false); },
  /** Walks to a point with W, steering with the camera. */
  walk(x, z, r = 1.2, max = 60) { return this.blind(() => {
    const g = dbg.game, p = g.player, V = p.pos.constructor, VEHICLE = 8; let t = 0, last = p.pos.clone(), still = 0, side = 1, flips = 0;
    // A waiting car waits for whoever leans on it: look for the way round it, as anybody would, and keep to the side once taken
    const free = (yaw) => [-0.38, 0, 0.38].every((o) => g.physics.ray(new V(p.pos.x + Math.cos(yaw) * o, p.pos.y + 0.6, p.pos.z - Math.sin(yaw) * o), new V(Math.sin(yaw), 0, Math.cos(yaw)), 1.5, VEHICLE) > 1.4);
    while (t < max) {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < r) break; const to = Math.atan2(dx, dz); let turn = 0;
      if (d > 1.6 && !free(to)) { turn = [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5].map((k) => k * side).find((k) => free(to + k)); if (turn === undefined) { side = -side; turn = 1.6 * side; } }
      g.cam.yaw = to + turn; g.simulate(0.1, ['KeyW', ...(d > 5 ? ['ShiftLeft'] : [])]); t += 0.1; still = p.pos.distanceTo(last) < 0.05 ? still + 1 : Math.max(0, still - 0.4); last.copy(p.pos);
      if (still > 6) { still = 0; side = -side; flips++; g.cam.yaw = to + 1.5 * side; g.simulate(1, ['KeyW']); t += 1; } // something else in the way: step aside, the other way next time
    }
    return { t: +t.toFixed(1), left: +Math.hypot(x - p.pos.x, z - p.pos.z).toFixed(2), ...(flips ? { flips } : {}) };
  }); },
  /** Something in the car's path within `reach` metres. */
  blocked(v, reach) { const g = dbg.game, s = Math.sin(v.yaw), c = Math.cos(v.yaw), hit = (x, z, r) => { const dx = x - v.pos.x, dz = z - v.pos.z, f = dx * s + dz * c, l = Math.abs(dx * c - dz * s); return f > 0 && f < reach + v.info.length / 2 + r && l < v.info.width / 2 + Math.min(r, 1) + 0.25; }; return g.traffic.cars.some((q) => hit(q.car.pos.x, q.car.pos.z, 2.2)) || g.garage.active.some((q) => q !== v && hit(q.pos.x, q.pos.z, 2.2)) || g.peds.peds.some((q) => q.live && hit(q.x, q.z, 0.4)); },
  /** A light ahead that is not green, close enough that braking has to start now. */
  red(v) { const P = dbg.game.police, l = P.lane; if (!l || !P.signals.has(l.to)) return false; const e = l.pts[l.pts.length - 1], d = Math.hypot(e[0] - v.pos.x, e[1] - v.pos.z) - v.info.length / 2, need = (v.speed * v.speed) / 7, { light } = P.signals.state(l.to, l.edge.id); return d > -1 && d < need + 3 && (light === 'red' || (light === 'yellow' && d > need)); },
  /** Drives along the road graph in the right-hand lane and stops at the target. `fast`: up to o.speed on straight road instead of 12 m/s. */
  drive(x, z, o = {}) { return this.blind(() => { const it = this.steer(x, z, o); for (;;) { const r = it.next(); if (r.done) return r.value; } }); },
  /** The same driver for long ways: lets the browser breathe so that the workers can deliver the next chunks. */
  async tour(x, z, o = {}) {
    const g = dbg.game, it = this.steer(x, z, o), own = Object.getPrototypeOf(g).tick; let waits = 0, bump = 0, vy = 0, y = g.driving?.pos.y ?? 0, low = 99;
    try {
      for (;;) {
        delete g.tick; const r = this.blind(() => { for (let k = 0; k < 8; k++) { const q = it.next(); if (q.done) return q; const v = g.driving; if (v) { const w = (v.pos.y - y) / 0.1; bump = Math.max(bump, Math.abs(w - vy)); vy = w; y = v.pos.y; low = Math.min(low, y); } } return null; });
        if (r) return { ...r.value, waits, bump: +bump.toFixed(2), low: +low.toFixed(1) };
        g.tick = () => undefined; await new Promise((f) => setTimeout(f, 0)); // the page's own frames must not move the car without a driver
        while (g.waiting) { if (++waits > 6000) return { err: 'city not loading', at: g.focusPoint.toArray() }; own.call(g, 1 / 60); await new Promise((f) => setTimeout(f, 5)); }
      }
    } finally { delete g.tick; }
  },
  /** The same driver in real time: the game runs its own frames, only the keys come from here. */
  async real(x, z, o = {}) {
    const g = dbg.game, it = this.steer(x, z, o); let on = []; const hold = (k) => { for (const q of on) if (!k.includes(q)) g.input.press(q, false); for (const q of k) if (!on.includes(q)) g.input.press(q); on = k; };
    try { for (;;) { g.simulate = (t, k = []) => hold(k); const r = it.next(); delete g.simulate; if (r.done) return r.value; if (g.ride.phase !== 'driving') return { err: 'left the car', at: g.player.pos.toArray() }; const t = g.time; while (g.time - t < 0.1) await new Promise((f) => requestAnimationFrame(f)); } } finally { delete g.simulate; hold([]); }
  },
  *steer(x, z, o = {}) {
    const g = dbg.game, v = g.driving, net = dbg.world.net, top = o.speed ?? 11, stop = o.stop ?? true, near = o.r ?? 2; if (!v) return { err: 'not driving' };
    // A point in the middle of the tunnel belongs to the tunnel, whatever street lies above it
    const roadAt = (a, b) => { const d = net.deckAt(a, b), t = d === null ? null : net.tunnelAt(a, b, d); return t && Math.abs(t.off) < 0.05 ? t.edge : net.nearest(a, b).edge; };
    const plan = () => { const raw = net.route([v.pos.x, v.pos.z], [x, z], false, net.tunnelAt(v.pos.x, v.pos.z, v.pos.y) ? v.pos.y : undefined), pts = [raw[0]]; for (let i = 1; i < raw.length - 1; i++) { const a = raw[Math.max(1, i - 1)], b = raw[Math.min(raw.length - 2, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = roadAt(raw[i][0], raw[i][1]), off = e.road.median / 2 + e.road.laneW * 0.5; pts.push([raw[i][0] - ((b[1] - a[1]) / l) * off, raw[i][1] + ((b[0] - a[0]) / l) * off]); } pts.push(raw[raw.length - 1]); return pts; }; let pts = plan();
    const h0 = v.health, r0 = v.recoveries, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let t = 0, i = 0, stuck = 0, back = 0, maxv = 0, wait = 0, held = 0, mark = [v.pos.x, v.pos.z], markT = 0, log = [], jam = false, why = '', helped = 0, away = 0; const holds = [];
    while (t < (o.max ?? 120)) {
      if (g.ride.phase !== 'driving') return { err: 'taken out of the car', t: +t.toFixed(1), left: +Math.hypot(x - v.pos.x, z - v.pos.z).toFixed(1) }; // by the police, after a bump they saw
      const px = v.pos.x, pz = v.pos.z, dl = Math.hypot(x - px, z - pz); if (dl < near && (!stop || Math.abs(v.speed) < 0.3)) break; if (o.until?.()) break;
      if (Math.hypot(px - mark[0], pz - mark[1]) > 3) { if (t - markT > 12) holds.push([Math.round(mark[0]), Math.round(mark[1]), Math.round(t - markT), why].join(' ')); mark = [px, pz]; markT = t; }
      else if (t - markT > 20 && why === 'stuck' && helped < 2) { helped++; holds.push([Math.round(px), Math.round(pz), 'R'].join(' ')); this.tap('KeyR'); g.simulate(0.5); t += 0.5; pts = plan(); i = 0; back = stuck = 0; mark = [v.pos.x, v.pos.z]; markT = t; continue; } // as a player would: R puts the car back on the road
      else if (t - markT > 45) { jam = true; break; }
      const last = i >= pts.length - 2, look = last ? 3 : 6 + Math.abs(v.speed) * 0.5; while (i < pts.length - 1 && Math.hypot(pts[i][0] - px, pts[i][1] - pz) < look) i++;
      const q = pts[i], side = t < wait ? away : 0, err = wrap(Math.atan2(q[0] + Math.cos(v.yaw) * side - px, q[1] - Math.sin(v.yaw) * side - pz) - v.yaw), f = pts[Math.min(pts.length - 1, i + 2)], bend = Math.abs(wrap(Math.atan2(f[0] - q[0], f[1] - q[1]) - v.yaw)), want = Math.min(t < wait ? 1.8 : top /* nudges forward behind whatever stood in the way, never rams it */, 3 + (o.fast ? top - 3 : 9) * Math.max(0, 1 - Math.max(Math.abs(err), bend * 0.8) / (o.fast ? 0.7 : 1.0)), stop ? Math.max(1.1, 0.5 * dl) : 99), k = [];
      const red = back <= 0 && this.red(v), block = red || (back <= 0 && t > wait && this.blocked(v, 2 + Math.abs(v.speed) * 1.1)); held = block && !red ? held + 0.1 : 0; if (Math.abs(v.speed) < 0.3) why = red ? 'light' : block ? 'blocked' : 'stuck'; if (held > 8) { wait = t + 6; held = away = 0; /* a parked car will not drive off: back a little and pass beside it */ for (const o of g.garage.active) { const dx = o.pos.x - px, dz = o.pos.z - pz, s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = dx * s + dz * c; if (o !== v && f > 0 && f < 9 && Math.abs(o.speed) < 0.3) { away = dx * c - dz * s > 0 ? -2 : 2; back = 1.6; } } }
      if (back <= 0 && last && stop && dl > near && dl < 9 && Math.abs(err) > 0.75) back = 2.2; // missed the bay: back up and try again
      if (back > 0) { back -= 0.1; k.push('KeyS', err > 0 ? 'KeyD' : 'KeyA'); } else { if (err > 0.04) k.push('KeyA'); else if (err < -0.04) k.push('KeyD'); if (block || (stop && dl < near * 0.8)) k.push(v.speed > 0.2 ? 'KeyS' : 'Space'); else if (v.speed < want) k.push('KeyW'); else if (v.speed > want + 1) k.push('KeyS'); stuck = !block && Math.abs(v.speed) < 0.3 ? stuck + 0.1 : 0; if (stuck > 2) { stuck = 0; back = 1.8; } }
      g.simulate(0.1, k); t += 0.1; yield t; if (o.trace && Math.round(t * 10) % 10 === 0) log.push([+px.toFixed(0), +pz.toFixed(0), +v.speed.toFixed(1), Math.round(v.health), +err.toFixed(1), block ? 'B' : '', back > 0 ? 'R' : ''].join(' ')); maxv = Math.max(maxv, v.speed);
    }
    return { t: +t.toFixed(1), left: +Math.hypot(x - v.pos.x, z - v.pos.z).toFixed(1), kmh: Math.round(maxv * 3.6), damage: +(h0 - v.health).toFixed(1), rec: v.recoveries - r0, step: dbg.director.run.step, ...(holds.length ? { holds } : {}), ...(o.trace ? { log } : {}), ...(jam ? { jam: [+v.pos.x.toFixed(1), +v.pos.z.toFixed(1), why, ...g.traffic.cars.filter((c) => c.car.pos.distanceTo(v.pos) < 15).map((c) => `${c.car.id} ${c.why} ${c.wait.toFixed(0)} s at ${(c.car.pos.x - v.pos.x).toFixed(1)},${(c.car.pos.z - v.pos.z).toFixed(1)}`), ...g.peds.peds.filter((q) => q.live && Math.hypot(q.x - v.pos.x, q.z - v.pos.z) < 6).map((q) => `person at ${(q.x - v.pos.x).toFixed(1)},${(q.z - v.pos.z).toFixed(1)}`)] } : {}) };
  },
  /** Kerb-lane point next to a place on the pavement. */
  kerb(x, z) { const net = dbg.world.net, e = net.nearest(x, z).edge, c = net.route([x, z], [x, z])[1], dx = c[0] - x, dz = c[1] - z, d = Math.hypot(dx, dz) || 1, k = d - e.road.laneW * (e.road.lanes / 2 - 0.5) - e.road.median / 2; return [x + (dx / d) * k, z + (dz / d) * k]; },
  /** Follows the dialogue to its end. */
  talk() { let n = 0; while (dbg.director.talking && n++ < 20) this.tap('KeyE'); return n; },
  enter() { const g = dbg.game; this.tap('KeyF'); g.simulate(0.5); this.settled(); return g.ride.phase; },
  /** Walking round the car, the door and sitting down take as long as they take. */
  settled(max = 14) { const g = dbg.game; for (let t = 0; t < max && !['foot', 'driving'].includes(g.ride.phase); t += 0.5) g.simulate(0.5); },
  /** Walks to the driver's door of the mission car and gets in. */
  toCar() { const v = dbg.director.car, s = Math.sin(v.yaw), c = Math.cos(v.yaw); this.walk(v.pos.x + c * 2.1, v.pos.z - s * 2.1, 0.9); return this.enter(); },
  /** Walks a longer way along the pavements. */
  async stroll(x, z, r = 1.5) {
    const g = dbg.game, net = dbg.world.net, p = g.player, raw = net.route([p.pos.x, p.pos.z], [x, z], true), way = [];
    for (let i = 1; i < raw.length - 1; i++) { const a = raw[i - 1], b = raw[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = net.nearest(raw[i][0], raw[i][1]).edge, o = e.hw + e.road.walk * 0.4; way.push([raw[i][0] - ((b[1] - a[1]) / l) * o, raw[i][1] + ((b[0] - a[0]) / l) * o]); }
    if (Math.hypot(x - p.pos.x, z - p.pos.z) > 30) for (const [i, q] of way.entries()) if (i % 3 === 0) { this.walk(q[0], q[1], 3, 12); await new Promise((f) => setTimeout(f, 0)); }
    return this.walk(x, z, r, 60);
  },
  /** Plays the active mission to its end with keys only; returns what happened in every step. */
  async mission(max = 40) {
    const d = dbg.director, g = dbg.game, log = [], id = d.run.active.id, wait = (ms) => new Promise((f) => setTimeout(f, ms)), hold = (t) => this.blind(() => g.simulate(t, ['Space']));
    for (let n = 0; n < max && d.run.active?.id === id && d.run.status === 'running'; n++) {
      const s = d.run.current, step = d.run.step, note = { step, kind: s.kind }; log.push(note); this.blind(() => g.simulate(0.2)); const q = d.goal;
      if (['enter', 'reach', 'park', 'pickup', 'dropoff'].includes(s.kind) && g.ride.phase !== 'driving' && d.car) { const v = d.car; await this.stroll(v.pos.x + Math.cos(v.yaw) * 2.1, v.pos.z - Math.sin(v.yaw) * 2.1, 0.9); note.phase = this.enter(); }
      if (s.kind === 'enter') this.blind(() => g.simulate(0.2));
      else if (s.kind === 'reach' && !d.car) { note.walk = (await this.stroll(q.x, q.z, s.r * 0.7)).left; this.blind(() => g.simulate(0.2)); }
      else if (s.kind === 'tram') {
        const t = g.tram, r = t.run, ride = async (until) => { let k = 0; while (!until() && k < 400) { if (g.waiting) await wait(20); this.blind(() => g.simulate(1)); await wait(0); k++; } return k; };
        note.walk = (await this.stroll(q.x, q.z, 1.5)).left; note.wait = await ride(() => r.open && r.stops[r.stop].name === s.from); this.toTram(); this.tap('KeyF'); this.blind(() => g.simulate(1.2)); note.aboard = t.aboard;
        note.ride = await ride(() => r.open && r.stops[r.stop].name === s.to); this.tap('KeyF'); this.blind(() => g.simulate(1.5));
      } else if (s.kind === 'talk' || s.kind === 'use' || s.kind === 'ferry') {
        if (g.ride.phase === 'driving') this.leave(); note.walk = (await this.stroll(q.x, q.z, s.kind === 'talk' ? 2.6 : 1.5)).left;
        if (s.kind === 'ferry') { this.tap('KeyF'); note.aboard = !!g.ferries.aboard; let t = 0; while (g.ferries.aboard && t < 200) { if (g.waiting) await wait(20); else t += 1; this.blind(() => g.simulate(1)); await wait(0); } note.sail = t; await wait(1500); this.blind(() => g.simulate(0.3)); }
        else { this.tap('KeyE'); this.blind(() => g.simulate(0.3)); this.talk(); await wait(s.kind === 'use' ? 1300 : 50); this.blind(() => g.simulate(0.3)); this.talk(); }
      } else {
        const npc = s.kind === 'pickup', [x, z] = npc ? this.kerb(q.x, q.z) : [q.x, q.z], halt = s.kind !== 'reach', r = await this.tour(x, z, { stop: halt, r: npc ? 2.5 : halt ? 1.4 : s.r * 0.7, speed: 13, max: 400, until: () => d.run.step !== step || d.talking || d.run.status !== 'running' }); Object.assign(note, { t: r.t, left: r.left, dmg: r.damage, jam: r.jam, holds: r.holds });
        if (halt) { for (let k = 0; k < 16 && d.run.step === step && !d.talking; k++) hold(1); this.talk(); this.blind(() => g.simulate(0.3)); }
      }
      window.PILOT = note; note.clock = d.run.left && Math.round(d.run.left); if (d.run.step === step && d.run.active?.id === id) { note.stay = (note.stay ?? 0) + 1; if (log.filter((l) => l.step === step).length > 2) break; }
    }
    return { id, done: d.run.completed.includes(id), status: d.run.status, why: d.run.reason, log };
  },
  /** To the front door of the standing tram: first opposite to it, then straight up to it. */
  toTram() { const r = dbg.game.tram.run, a = r.world(r.side * 3.2, 3.02), b = r.world(r.side * 1.65, 3.02); this.walk(a[0], a[1], 0.7, 20); return this.walk(b[0], b[1], 0.5, 6); },
  leave() {
    const g = dbg.game;
    // Something may stand right beside the door: roll on a little and try again, as the message in the game asks for
    for (let k = 0; k < 6; k++) { g.simulate(1, ['Space']); this.tap('KeyF'); g.simulate(0.5); this.settled(); if (g.ride.phase !== 'driving') break; g.simulate(0.8, [k % 3 === 2 ? 'KeyS' : 'KeyW']); }
    return g.ride.phase;
  },
  state() { const d = dbg.director; return { step: d.run.step, status: d.run.status, why: d.run.reason, left: d.run.left && +d.run.left.toFixed(1), done: d.run.completed, money: d.money, phase: dbg.game.ride.phase, talking: d.talking }; },
};
