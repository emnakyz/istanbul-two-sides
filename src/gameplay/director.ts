/** Stages missions in the world: actors, mission car, markers, passengers, dialogue, economy, saving. */
import * as THREE from 'three';
import { posture } from '../vehicles/bodyPose';
import { seated } from '../vehicles/boarding';
import type { Game } from '../core/Game';
import { CharacterView } from '../characters/characterView';
import { World } from '../world/world';
import { clamp, damp, dampAngle } from '../core/rng';
import type { V2 } from '../world/plan';
import type { Vehicle } from '../vehicles/vehicle';
import type { Blip } from '../ui/map';
import { buried, heightAt, tramStop } from '../world/plan';
import { gate } from '../world/ferryLines';
import { MISSIONS, MissionRunner, resolveSpot, type Facts, type Line, type Mission, type Pose, type Step } from './missions';
import { SAVE_VERSION, SaveStore, type SaveData, type Store } from './save';

export interface Screen {
  wanted(level: number, seen: boolean): void; toast(s: string, kind?: 'info' | 'good' | 'bad'): void; banner(title: string, sub: string, kind: 'start' | 'done' | 'fail'): void; dialogue(l: Line | null): void; failed(m: Mission, why: string): void; fade(on: boolean): Promise<void>;
}
interface Actor { view: CharacterView; x: number; z: number; yaw: number; mode: 'stand' | 'walk' | 'seat' | 'gone'; to: V2; then: () => void; home: number }
const P = new THREE.Vector3(), Q = new THREE.Quaternion();

export class Director {
  readonly run: MissionRunner; readonly store: SaveStore; money = 250; playTime = 0; car: Vehicle | null = null; waypoint: V2 | null = null; route: V2[] = [];
  private readonly cast = new Map<string, Actor>(); private readonly views = new Map<string, CharacterView>(); private readonly ring: THREE.Mesh; private readonly zone: THREE.Mesh; private readonly beam: THREE.Mesh; private readonly mark = new THREE.Group(); private crate: THREE.Object3D | null = null;
  private lines: Line[] = []; private lineT = 0; private lineDone: (() => void) | null = null; private talker: Actor | null = null; private boarded = false; private routeT = 0; private auto = 0; interact = false; nearStart: Mission | null = null; dirty = false;

  constructor(private readonly g: Game, private readonly ui: Screen, storage: Store) {
    g.onFine = (f) => { const paid = Math.min(this.money, f); this.money -= paid; this.save(true); return paid; }; this.run = new MissionRunner(g.world.net); this.store = new SaveStore(storage, Object.fromEntries(MISSIONS.map((m) => [m.id, m.steps.length])), Object.keys(g.lib.info));
    const mat = (c: number, o: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 56).rotateX(-Math.PI / 2), mat(0xffb52e, 0.85)); this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), mat(0xffb52e, 0.2));
    (this.beam.material as THREE.MeshBasicMaterial).alphaMap = fadeMap(); this.zone = new THREE.Mesh(new THREE.BufferGeometry(), mat(0xffb52e, 0.8)); this.mark.add(this.ring, this.beam); this.mark.visible = false; this.zone.visible = false; g.view.scene.add(this.mark, this.zone);
    const r = this.run; r.say = (l, n, done) => this.say(l, n, done); r.onStep = (m, s) => this.onStep(m, s); r.onEvent = (e, s) => this.onEvent(e, s);
    r.onComplete = (m) => { this.money += m.reward; ui.banner('Görev tamamlandı', `${m.title}  ·  +${m.reward} ₺`, 'done'); ui.toast(m.done, 'good'); this.settle(); this.save(true); };
    r.onFail = (m, why) => { this.hush(); ui.failed(m, why); };
  }
  async load(): Promise<void> {
    for (const id of new Set(MISSIONS.flatMap((m) => Object.values(m.actors).map((a) => a.model)))) { const v = await CharacterView.create(id); v.root.visible = false; this.g.addCharacter(v); this.views.set(id, v); }
    const { asset } = await import('../assets/loader'); if (this.g.world.propInfo.crate) { this.crate = (await asset.gltf('models/props/crate.glb')).scene.clone(true); this.g.view.register(this.crate); this.crate.visible = false; this.g.view.scene.add(this.crate); }
  }

  // ---- mission staging ------------------------------------------------------------------------------------------
  async begin(id: string): Promise<void> { const m = MISSIONS.find((q) => q.id === id); if (!m) return; await this.ui.fade(true); this.clearCast(); this.run.abandon(); this.scene(m); if (this.run.start(id)) this.ui.banner(`${m.no} — ${m.title}`, m.brief, 'start'); this.save(true); await this.ui.fade(false); }
  async retry(): Promise<void> { const m = this.run.active; if (!m) return; this.run.abandon(); await this.ui.fade(true); this.g.ride.eject(); if (this.car) { this.g.garage.remove(this.car); this.drop(); } this.clearCast(); const s = resolveSpot(this.g.world.net, m.start); this.g.player.health = 100; await this.g.placePlayer(s.x, s.z, s.yaw); this.scene(m); this.run.start(m.id); await this.ui.fade(false); }
  private scene(m: Mission): void { if (m.hour !== undefined) this.g.hour = m.hour; if (m.weather !== undefined) { this.g.setWeather(m.weather, 420); this.g.weather.snap(); } }
  /** The player fainted: missions fail, otherwise a small fee and back to the promenade. */
  async faint(): Promise<void> { this.hush(); await this.ui.fade(true); const fee = Math.min(this.money, 150); this.money -= fee; await this.g.revive(); this.ui.toast(fee ? `Bayıldın. Sahildeki revir ${fee} ₺ aldı.` : 'Bayıldın. Sahilde kendine geldin.', 'bad'); if (this.run.active) this.run.fail('Yaralandın'); await this.ui.fade(false); }
  quit(): void { this.hush(); this.run.abandon(); this.settle(); }
  private drop(): void { if (this.car) this.g.keep.delete(this.car); this.car = null; }
  /** Leaves the world as it is after a mission; the car stays usable. */
  private settle(): void { this.g.ferries.callTo(null); this.g.tram.callTo(null); for (const a of this.cast.values()) { if (a.mode === 'seat') this.alight(a); a.home = 1; } this.drop(); this.boarded = false; this.mark.visible = this.zone.visible = false; this.route = []; if (this.crate) this.crate.visible = false; }
  private clearCast(): void { for (const a of this.cast.values()) a.view.root.visible = false; this.cast.clear(); this.boarded = false; }
  private onStep(m: Mission, step: number): void {
    const net = this.g.world.net; if (!this.car && step >= m.car.from) { const s = resolveSpot(net, m.car.at); this.takeCar(m, s.x, s.z, s.yaw, 100); }
    for (const [k, a] of Object.entries(m.actors)) { const c = this.cast.get(k); if (step >= a.from && step <= a.to) { if (!c) { const s = resolveSpot(net, a.at), view = this.views.get(a.model)!; view.root.visible = true; view.setState(null); this.cast.set(k, { view, x: s.x, z: s.z, yaw: s.yaw, mode: 'stand', to: [s.x, s.z], then: () => undefined, home: 0 }); } } else if (c && c.mode === 'stand') c.home = 1; }
    const sail = m.steps.slice(step).find((q) => q.kind === 'ferry'); this.g.ferries.callTo(sail?.kind === 'ferry' ? sail.from : null);
    const ride = m.steps.slice(step).find((q) => q.kind === 'tram'); this.g.tram.callTo(ride?.kind === 'tram' ? ride.from : null);
    const s = m.steps[step]!; if (s.kind === 'dropoff' && !this.boarded) this.seat(s.npc); // restored from a save
    if (s.kind === 'pickup') { const t = this.run.target()!; this.g.clearSpot(t.x, t.z, 11); } // room to pull in and out of the parked row
    if (this.crate) { this.crate.visible = s.kind === 'use' && s.prop === 'crate'; if (this.crate.visible) { const t = this.run.target()!; this.crate.position.set(t.x, World.surface(t.x, t.z, net), t.z); this.crate.rotation.y = t.yaw + 0.3; } }
    this.setZone(s); this.routeT = 0; if (step > 0) { this.ui.toast(s.text); this.dirty = true; }
  }
  private takeCar(m: Mission, x: number, z: number, yaw: number, health: number, y?: number): void { this.g.clearSpot(x, z, 4.2); this.car = this.g.garage.spawn(m.car.model, new THREE.Color(m.car.color), x, z, yaw, this.g.level(x, z, y)); this.car.health = health; this.g.keep.add(this.car); }
  private setZone(s: Step): void {
    const z = this.zone, t = this.run.target(); z.visible = false; if ((s.kind !== 'park' && s.kind !== 'dropoff') || !t) return; const w = s.w / 2, l = s.l / 2, b = 0.16, v: number[] = [], c = Math.cos(t.yaw), q = Math.sin(t.yaw);
    const box = (x0: number, z0: number, x1: number, z1: number): void => { const n = Math.max(1, Math.ceil(Math.max(x1 - x0, z1 - z0))), long = z1 - z0 > x1 - x0; for (let i = 0; i < n; i++) { const a0 = long ? x0 : x0 + ((x1 - x0) * i) / n, a1 = long ? x1 : x0 + ((x1 - x0) * (i + 1)) / n, b0 = long ? z0 + ((z1 - z0) * i) / n : z0, b1 = long ? z0 + ((z1 - z0) * (i + 1)) / n : z1; for (const [px, pz] of [[a0, b0], [a0, b1], [a1, b1], [a0, b0], [a1, b1], [a1, b0]] as const) { const X = t.x + px * c + pz * q, Z = t.z - px * q + pz * c; v.push(X, World.surface(X, Z, this.g.world.net) + 0.035, Z); } } };
    box(-w, -l, -w + b, l); box(w - b, -l, w, l); box(-w, -l, w, -l + b); box(-w, l - b, w, l); for (let k = -l + 1; k < l - 0.6; k += 1.1) box(-0.5, k, 0.5, k + 0.12);
    z.geometry.dispose(); z.geometry = new THREE.BufferGeometry(); z.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); z.geometry.computeBoundingSphere(); z.visible = true;
  }
  private onEvent(e: 'board' | 'leave' | 'take', s: Step): void {
    if (e === 'board' && s.kind === 'pickup') { const a = this.cast.get(s.npc); if (!a || a.mode !== 'stand' || !this.car) return; const p = this.door(); a.mode = 'walk'; a.to = [p.x, p.z]; a.then = () => { if (this.car && Math.abs(this.car.speed) < 1.2 && Math.hypot(a.x - this.door().x, a.z - this.door().z) < 1.6) this.seat(s.npc); else a.mode = 'stand'; }; }
    if (e === 'leave' && s.kind === 'dropoff') { const a = this.cast.get(s.npc); if (!a) return; this.alight(a); this.boarded = false; }
    if (e === 'take' && s.kind === 'use') { this.g.player.view.setState('interact', { fade: 0.15, restart: true }); this.g.player.frozen = true; setTimeout(() => { if (this.crate) this.crate.visible = s.prop !== 'crate' && this.crate.visible; if (!this.lines.length) this.release(); if (s.give) this.ui.toast(s.give, 'good'); }, 900); }
  }
  /** Passenger door position of the mission car. */
  private door(): Pose { const c = this.car!; c.toWorld([-c.info.width / 2 - 0.55, 0, c.info.seat[2]], P); return { x: P.x, z: P.z, yaw: c.yaw }; }
  /** Puts a passenger on their feet beside the car. */
  private alight(a: Actor): void { const p = this.door(); a.x = p.x; a.z = p.z; a.yaw = p.yaw - Math.PI / 2; a.mode = 'stand'; a.view.setState(null); }
  private seat(npc: string): void { const a = this.cast.get(npc); if (!a || !this.car) return; a.mode = 'seat'; a.view.setState('ride', { fade: 0.05 }); this.boarded = true; }

  // ---- dialogue -------------------------------------------------------------------------------------------------
  private say(l: readonly Line[], npc: string | null, done: () => void): void { if (!l.length) { setTimeout(done, 1000); return; } this.lines = [...l]; this.lineDone = done; this.talker = npc ? this.cast.get(npc) ?? null : null; this.lineT = 0; if (this.talker && this.g.ride.phase === 'foot') { const p = this.g.player, a = this.talker; p.frozen = true; p.yaw = Math.atan2(a.x - p.pos.x, a.z - p.pos.z); p.view.speed = 0; p.view.root.rotation.set(0, p.yaw, 0); } this.showLine(); }
  private showLine(): void { const l = this.lines[0]!; this.lineT = 2.2 + l[1].length * 0.055; this.ui.dialogue(l); const me = l[0] === 'Sen', a = this.talker; if (a) { a.view.setState(me ? 'listen' : 'talk', { fade: 0.3 }); a.view.partner = this.g.player.view; if (this.g.ride.phase === 'foot') { const y = World.surface(a.x, a.z, this.g.world.net, this.g.player.pos.y), npc = new THREE.Vector3(a.x, y, a.z), own = this.g.player.pos; this.g.player.view.setState(me ? 'talk' : 'listen', { fade: 0.3 }); this.g.player.view.partner = a.view; this.g.talk = me ? { speaker: own, listener: npc, flip: true } : { speaker: npc, listener: own, flip: false }; } } }
  get talking(): boolean { return this.lines.length > 0; }
  skipLine(): void { this.lines.shift(); if (this.lines.length) { this.showLine(); return; } const d = this.lineDone; this.hush(); d?.(); }
  private release(): void { if (this.g.ride.phase === 'foot') { this.g.player.frozen = false; this.g.player.view.setState(null, { fade: 0.25 }); } }
  private hush(): void { if (this.g.talk) { this.g.talk = null; this.g.cam.yaw = this.g.player.yaw; this.g.cam.pitch = -0.12; } this.lines = []; this.lineDone = null; this.ui.dialogue(null); if (this.talker && this.talker.mode === 'stand') this.talker.view.setState(null, { fade: 0.3 }); this.talker = null; this.release(); }

  // ---- per frame --------------------------------------------------------------------------------------------------
  update(dt: number): void {
    const g = this.g, p = g.player, v = g.driving, x = v ? v.pos.x : p.pos.x, z = v ? v.pos.z : p.pos.z; this.playTime += dt; this.ui.wanted(g.police.level, g.police.seen);
    if (this.lines.length) { this.lineT -= dt; if (this.lineT <= 0 || this.interact) { this.interact = false; this.skipLine(); } }
    const y = v ? v.pos.y : p.pos.y, under = buried(x, z, y), f: Facts = { x, z, under, driving: g.ride.phase !== 'foot', own: !!v && v === this.car, speed: v?.speed ?? 0, carHealth: this.car?.health ?? 100, carDist: this.car ? Math.hypot(this.car.pos.x - x, this.car.pos.z - z) : 0, interact: this.interact, boarded: this.boarded, busy: this.lines.length > 0, arrived: g.ferries.arrived, tram: g.tram.arrived }; g.ferries.arrived = g.tram.arrived = null; this.run.update(dt, f);
    // Offer the next mission at its start marker
    this.nearStart = null; const offer = this.run.active ? [] : this.run.available(); let goal: Pose | null = this.run.target(), start = false; const cur = this.run.current; if (cur?.kind === 'enter' && this.car) goal = { x: this.car.pos.x, z: this.car.pos.z, yaw: 0 }; if (cur?.kind === 'ferry' && g.ferries.aboard) goal = gate(g.ferries.aboard.line.stops[g.ferries.aboard.stop].id); if (cur?.kind === 'tram' && g.tram.aboard) goal = tramStop(cur.to);
    if (!this.run.active) for (const m of offer) { const s = resolveSpot(g.world.net, m.start), d = Math.hypot(s.x - x, s.z - z); if (!goal || d < Math.hypot(goal.x - x, goal.z - z)) { goal = s; start = true; } if (d < 2 && f.speed < 2 && !f.driving && !under) { this.nearStart = m; if (this.interact) { this.interact = false; void this.begin(m.id); return; } } }
    this.interact = false; const r = start ? 1.1 : cur?.kind === 'reach' ? Math.min(3.2, cur.r * 0.5) : cur?.kind === 'enter' ? 0 : cur?.kind === 'pickup' ? 2.4 : cur?.kind === 'park' || cur?.kind === 'dropoff' ? 0 : 0.8;
    this.mark.visible = !!goal && r > 0 && !this.talking; if (goal && r > 0) { const y = World.surface(goal.x, goal.z, g.world.net, goal.y), k = 1 + Math.sin(g.time * 2.6) * 0.05; this.mark.position.set(goal.x, y + 0.05, goal.z); this.ring.scale.set(r * k, 1, r * k); this.beam.scale.set(r * 0.92, 2.6, r * 0.92); const c = start ? 0xe2512f : 0xffb52e; (this.ring.material as THREE.MeshBasicMaterial).color.set(c); (this.beam.material as THREE.MeshBasicMaterial).color.set(c); }
    this.goal = goal; this.actors(dt); this.routeT -= dt; if (this.routeT <= 0) { this.routeT = 0.7; const t: V2 | null = this.waypoint ?? (goal && !start ? [goal.x, goal.z] : null); this.route = t && Math.hypot(t[0] - x, t[1] - z) > 22 ? g.world.net.route([x, z], t, !g.driving, under ? y : undefined, this.waypoint ? undefined : goal?.y) : []; } if (this.waypoint && Math.hypot(this.waypoint[0] - x, this.waypoint[1] - z) < 9) { this.waypoint = null; this.routeT = 0; this.ui.toast('İşaretli noktaya vardın'); }
    this.auto += dt; if ((this.dirty && this.auto > 4) || this.auto > 90) { if (!this.talking && g.ride.phase !== 'entering' && g.ride.phase !== 'exiting' && (g.driving || p.grounded)) { this.save(true); this.dirty = false; } }
  }
  goal: Pose | null = null; get goalY(): number { const g = this.goal; return g ? World.surface(g.x, g.z, this.g.world.net, g.y) : 0; }
  setWaypoint(w: V2 | null): void { this.waypoint = w; this.routeT = 0; const p = this.g.focusPoint; this.route = w ? this.g.world.net.route([p.x, p.z], w, !this.g.driving, buried(p.x, p.z, p.y) ? p.y : undefined) : []; }
  private actors(dt: number): void {
    const g = this.g, net = g.world.net; g.extra.length = 0;
    for (const [k, a] of this.cast) {
      const w = a.view.root; if (a.mode === 'gone') continue;
      if (a.mode === 'seat') { const c = this.car; if (!c) { a.home = 1; a.mode = 'stand'; continue; } w.position.copy(c.rPos); w.quaternion.copy(c.rQuat); a.view.pose.target = seated(c.info, 0, -1, a.view.pose.target ?? posture()); a.x = w.position.x; a.z = w.position.z; a.view.speed = 0; a.view.update(dt); continue; }
      let sp = 0; if (a.mode === 'walk') { const dx = a.to[0] - a.x, dz = a.to[1] - a.z, d = Math.hypot(dx, dz); if (d < 0.25) { a.mode = 'stand'; a.then(); } else { sp = Math.min(1.5, d * 3); a.x += (dx / d) * sp * dt; a.z += (dz / d) * sp * dt; a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 8, dt); } }
      else { const p = g.player.pos, d = Math.hypot(p.x - a.x, p.z - a.z); if (d < 7 && g.ride.phase === 'foot') a.yaw = dampAngle(a.yaw, Math.atan2(p.x - a.x, p.z - a.z), 3, dt); if (a.home && (d > 40 || !g.visible(a.x, a.z)) && d > 18) { a.mode = 'gone'; w.visible = false; this.cast.delete(k); continue; } }
      w.position.set(a.x, damp(w.position.y || 0, World.surface(a.x, a.z, net), 20, dt), a.z); if (Math.abs(w.position.y - World.surface(a.x, a.z, net)) > 0.6) w.position.y = World.surface(a.x, a.z, net); Q.setFromAxisAngle(UP, a.yaw); w.quaternion.copy(Q); a.view.speed = damp(a.view.speed, sp, 10, dt); a.view.update(dt); g.extra.push({ x: a.x, y: w.position.y, z: a.z, r: 0.35, vx: 0, vz: 0, ped: true });
    }
  }
  blips(): Blip[] {
    const o: Blip[] = this.g.world.land.pois.map((p) => ({ x: p.x, z: p.z, kind: 'poi', label: p.name })); if (this.car && this.car !== this.g.driving) o.push({ x: this.car.pos.x, z: this.car.pos.z, kind: 'car', label: 'Görev aracı' });
    if (!this.run.active) for (const m of this.run.available()) { const s = resolveSpot(this.g.world.net, m.start); o.push({ x: s.x, z: s.z, kind: 'mission', label: m.title }); } if (this.waypoint) o.push({ x: this.waypoint[0], z: this.waypoint[1], kind: 'waypoint', label: 'İşaret' }); if (this.run.active && this.goal) o.push({ x: this.goal.x, z: this.goal.z, kind: 'goal', label: 'Hedef' }); return o;
  }

  // ---- saving -----------------------------------------------------------------------------------------------------
  snapshot(): SaveData {
    const g = this.g, p = g.player, v = g.driving ?? this.car ?? null, quay = g.ferries.refuge ?? g.tram.refuge, at = g.driving ? g.driving.pos : quay ? { x: quay.x, y: heightAt(quay.x, quay.z), z: quay.z } : p.pos;
    return { version: SAVE_VERSION, savedAt: new Date().toISOString(), player: { x: r2(at.x), z: r2(at.z), y: r2(at.y), yaw: r2(p.yaw), health: Math.round(clamp(p.health, 1, 100)) }, money: this.money, hour: r2(g.hour), rain: g.weather.target, playTime: Math.round(this.playTime), missions: { completed: [...this.run.completed], active: this.run.save() }, vehicle: v ? { model: v.id, color: v.color.getHex(), x: r2(v.pos.x), z: r2(v.pos.z), y: r2(v.pos.y), yaw: r2(v.yaw), health: Math.round(v.health), driving: v === g.driving } : null, missionCar: this.car && this.car !== v ? { x: r2(this.car.pos.x), z: r2(this.car.pos.z), y: r2(this.car.pos.y), yaw: r2(this.car.yaw), health: Math.round(this.car.health) } : null };
  }
  save(quiet = false): boolean { this.auto = 0; const ok = this.store.write(this.snapshot()); if (!ok) this.ui.toast('Kayıt yazılamadı. Tarayıcı depolama alanını kontrol et.', 'bad'); else if (!quiet) this.ui.toast('Oyun kaydedildi', 'good'); return ok; }
  /** Fresh start or restore. */
  async apply(d: SaveData | null): Promise<void> {
    const g = this.g; this.hush(); g.ride.eject(); g.ferries.leave(); g.ferries.callTo(null); g.tram.leave(); g.tram.callTo(null); this.clearCast(); this.run.abandon(); if (this.car) { g.garage.remove(this.car); this.drop(); } this.waypoint = null; this.route = []; this.mark.visible = this.zone.visible = false; if (this.crate) this.crate.visible = false; g.player.health = 100;
    if (!d) { this.run.completed = []; this.money = 250; this.playTime = 0; await g.reset(); return; }
    this.run.completed = [...d.missions.completed]; this.money = d.money; this.playTime = d.playTime; g.hour = d.hour; g.setWeather(d.rain); g.weather.snap(); g.player.health = d.player.health; await g.placePlayer(d.player.x, d.player.z, d.player.yaw, d.player.y);
    const m = d.missions.active ? MISSIONS.find((q) => q.id === d.missions.active!.id) : undefined, s = d.vehicle, own = !!m && !!s && s.model === m.car.model && s.color === new THREE.Color(m.car.color).getHex();
    const c = own ? s : d.missionCar; if (m && c) this.takeCar(m, c.x, c.z, c.yaw, c.health, c.y); if (d.missions.active) this.run.start(d.missions.active.id, d.missions.active.step, d.missions.active.left);
    let v = own ? this.car : null; if (s && !v) { g.clearSpot(s.x, s.z, 3); v = g.garage.spawn(s.model, new THREE.Color(s.color), s.x, s.z, s.yaw, g.level(s.x, s.z, s.y)); v.health = s.health; } if (s?.driving && v) g.ride.instant(v);
  }
}
const UP = new THREE.Vector3(0, 1, 0), r2 = (v: number): number => Math.round(v * 100) / 100;
function fadeMap(): THREE.Texture { const d = new Uint8Array(64 * 4); for (let i = 0; i < 64; i++) { const v = Math.pow(1 - i / 63, 1.6) * 255; d.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(d, 1, 64); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
