/** Orchestrator: owns every system, the fixed-step loop and the high-level game state. */
import * as THREE from 'three';
import { asset } from '../assets/loader';
import { Sound } from './audio';
import { Input } from './input';
import { CameraRig } from './cameraRig';
import { PhotoCamera } from './photo';
import { CinematicCamera } from './cinematic';
import { DEFAULTS, type Settings } from './settings';
import { clamp } from './rng';
import { GROUP, Physics, STEP } from '../physics/physics';
import { View } from '../rendering/view';
import { Sky } from '../rendering/sky';
import { Weather } from '../rendering/weather';
import { G } from '../rendering/materials';
import type { Standing } from '../rendering/tunnelView';
import { loadCityTextures } from '../rendering/cityMaterial';
import { cameraFrustum } from '../world/instances';
import { buried, heightAt, playable } from '../world/plan';
import { keepInside } from '../world/tunnel';
import { inside } from '../world/lots';
import { gate } from '../world/ferryLines';
import { cityAtlas } from '../world/signs';
import { World } from '../world/world';
import { CharacterView } from '../characters/characterView';
import { Player, type MoveInput } from '../characters/player';
import { VehicleLibrary } from '../vehicles/library';
import { Garage } from '../vehicles/garage';
import { Occupancy } from '../vehicles/occupancy';
import { Ferries } from '../gameplay/ferries';
import { stops } from '../gameplay/missions';
import { Birds } from '../ai/birds';
import { Cargo } from '../ai/cargo';
import { Pigeons, type Threat } from '../ai/pigeons';
import { Cats } from '../ai/catModel';
import { buildTramTrack } from '../world/tram';
import type { Vehicle } from '../vehicles/vehicle';
import { LaneGraph, Signals } from '../ai/lanes';
import { Traffic, type Obstacle } from '../ai/traffic';
import { PedGraph } from '../ai/pedgraph';
import { Pedestrians, type Mover } from '../ai/pedestrians';
import { Police } from '../ai/police';
import { StreetTram } from '../gameplay/streetTram';

export type State = 'loading' | 'menu' | 'playing' | 'paused' | 'map' | 'photo' | 'cinema';
export const START = { x: -30, z: 128, yaw: Math.PI / 2, hour: 16.6 };
/** So far behind a portal nobody sees the streets outside: people there need not walk. */
const DEEP = 30;
const MOVE: MoveInput = { x: 0, z: 0, run: false, jump: false, walk: false };

export class Game {
  state: State = 'loading'; settings: Settings = structuredClone(DEFAULTS); hour = START.hour; time = 0; frames = 0; fps = 0; frameMs = 0;
  readonly view: View; readonly input: Input; sky!: Sky; weather!: Weather; world!: World; physics!: Physics; cam!: CameraRig; photo!: PhotoCamera; cinema!: CinematicCamera; player!: Player; lib!: VehicleLibrary; garage!: Garage; ride!: Occupancy; ferries!: Ferries; /** The red tram of İstiklal. */ tram!: StreetTram; birds!: Birds; cargo!: Cargo; pigeons!: Pigeons; cats!: Cats; private track!: THREE.Group; traffic!: Traffic; signals!: Signals; peds!: Pedestrians;
  /** Set while two people talk: who is in the picture. */
  talk: { speaker: THREE.Vector3; listener: THREE.Vector3; flip: boolean } | null = null;
  police!: Police; /** Takes the fine out of the wallet; wired by the director. */ onFine: (lira: number) => number = () => 0;
  /** Tests place the camera themselves. */
  freeCam = false; timeFlow = 1 / 120; private acc = 0; private last = 0; private jump = false; private readonly headlamp = new THREE.SpotLight(0xffefd2, 0, 60, 0.62, 0.55, 1.3); private readonly focus = new THREE.Vector3();
  onMessage: (s: string) => void = () => undefined; onFrame: (dt: number) => void = () => undefined; onFixed: () => void = () => undefined; private lostFrames = 0;

  constructor(canvas: HTMLCanvasElement) { this.view = new View(canvas); this.input = new Input(canvas); }

  async load(step: (label: string, t: number) => Promise<void>): Promise<void> {
    this.view.configure(this.settings.graphics); await step('Gökyüzü ve ışık hazırlanıyor', 0.05);
    this.sky = new Sky(this.view.renderer, this.view.scene); this.weather = new Weather(this.view.scene); this.lib = new VehicleLibrary(); this.lib.onRig = (r) => this.view.register(r.root);
    // Surface textures go first: everything drawn waits for them, and the browser opens only six connections. Models follow while the workers build the city; errors surface where the promises are awaited
    const textures = loadCityTextures(this.view.renderer, cityAtlas(), asset.halfTextures); textures.catch(() => undefined);
    const people = Array.from({ length: 12 }, (_, i) => `ped_${String(i + 1).padStart(2, '0')}`), cars = this.lib.load(), heroView = CharacterView.create('hero'), crowd = Promise.all(people.map((id) => asset.gltf(`models/characters/${id}.glb`))); for (const q of [cars, heroView, crowd] as Promise<unknown>[]) q.catch(() => undefined);
    const sky = this.sky.load(), physics = await Physics.create(); sky.catch(() => undefined); this.physics = physics; /* the sky is first needed by the prewarm */ this.world = new World(this.view, physics);
    await this.world.build(async (l, t) => step(l, 0.1 + t * 0.7), START, textures); this.view.scene.add(physics.debugMesh);
    await step('Araçlar park ediliyor', 0.76); await cars; this.lib.root.matrixAutoUpdate = false; this.view.scene.add(this.lib.root);
    this.garage = new Garage(physics, this.world, this.lib, this.view.scene); this.garage.fill(stops(this.world.net)); this.world.onSolid = (k) => this.garage.enter(k); this.world.offSolid = (k) => { this.garage.leave(k, this.keep); for (const v of this.traffic.crashed.keys()) if (!this.garage.active.includes(v)) this.traffic.crashed.delete(v); }; for (const k of this.world.stream.solidKeys()) this.garage.enter(k);
    await step('Şehir halkı uyanıyor', 0.86); const hero = await heroView; await crowd; this.addCharacter(hero); this.player = new Player(physics, hero, this.world.net); this.player.teleport(START.x, START.z, START.yaw); this.player.onLand = (drop) => { if (drop > 3) this.hurt((drop - 2.6) * 14); };
    this.ride = new Occupancy(this.player, physics, this.world.net); this.ride.message = (s) => this.onMessage(s); this.ride.onChange = (p) => { if (p === 'entering' || p === 'exiting') return; this.cam.snapSoft(); if (p === 'driving' && this.ride.vehicle && (this.sky.state.night > 0.3 || this.weather.rain > 0.3)) this.ride.vehicle.lights = true; };
    this.ferries = new Ferries(physics, this.player); this.surface.matrixAutoUpdate = false; this.view.scene.add(this.surface); const add = (o: THREE.Object3D): void => { this.view.register(o); this.surface.add(o); }; this.birds = new Birds(); this.cargo = new Cargo(this.ferries.fleet); this.pigeons = new Pigeons(26, (x, z) => World.surface(x, z, this.world.net), (x, y, z) => physics.capsuleFree(x, y, z)); await Promise.all([this.ferries.load(add), this.birds.load(add), this.cargo.load(add), this.pigeons.load(add), (this.tram = new StreetTram(physics, this.player)).load(add, (v) => this.addCharacter(v))]); this.tram.message = (s) => this.onMessage(s); this.ferries.onArrive = (s) => { const q = gate(s.id); void this.placePlayer(q.x, q.z, q.yaw + Math.PI).then(() => this.cam.snap()); this.onMessage(`${s.name} İskelesi’ne vardın`); };
    this.cam = new CameraRig(this.view.camera, physics); this.cam.yaw = START.yaw; this.photo = new PhotoCamera(this.view.camera, (x, z, y) => World.surface(x, z, this.world.net, y), (p) => keepInside(this.world.net, p)); this.cinema = new CinematicCamera(this.view.camera);
    const graph = new LaneGraph(this.world.net), track = buildTramTrack(graph, this.world.colliders); this.track = track.root; add(this.track); for (const b of track.colliders) { physics.addBox(b); this.world.colliders.push(b); }
    this.signals = new Signals(this.world.net); this.traffic = new Traffic(physics, graph, this.signals, this.lib, this.garage); this.traffic.max = this.settings.graphics.traffic; this.traffic.onHonk = (x, z) => this.onHorn(Math.hypot(x - this.focusPoint.x, z - this.focusPoint.z));
    this.garage.onSpawn = (c) => { c.onImpact = (dv) => { if (Math.hypot(c.pos.x - this.focusPoint.x, c.pos.z - this.focusPoint.z) < 40) this.onImpact(dv); if (c === this.driving) this.cam.kick(clamp(dv / 12, 0, 1)); }; };
    const solid = new Map<number, { x: number; z: number; yaw: number; w: number; d: number }[]>(), cell = (x: number, z: number): number => Math.floor(x / 32) * 4096 + Math.floor(z / 32);
    for (const c of [...this.world.lots, ...this.world.colliders.filter((q) => (q.hx > 1.6 || q.hz > 1.6) && (q.tag === 'platform' ? q.y + q.hy - heightAt(q.x, q.z) > 0.45 : q.tag !== 'median' && q.tag !== 'invisible')).map((q) => ({ x: q.x, z: q.z, yaw: q.yaw, w: q.hx * 2, d: q.hz * 2 }))]) { const r = Math.hypot(c.w, c.d) / 2 + 1; for (let i = Math.floor((c.x - r) / 32); i <= Math.floor((c.x + r) / 32); i++) for (let j = Math.floor((c.z - r) / 32); j <= Math.floor((c.z + r) / 32); j++) { const k = i * 4096 + j, a = solid.get(k); if (a) a.push(c); else solid.set(k, [c]); } }
    const walled = (x: number, z: number): boolean => (solid.get(cell(x, z)) ?? []).some((c) => inside(c, x, z, 0.15));
    this.peds = new Pedestrians(physics, new PedGraph(this.world.net, walled), this.world.net, this.signals, this.world.colliders, this.world.lots); this.peds.max = this.settings.graphics.peds;
    await this.peds.load(people, 36, (v) => this.addCharacter(v));
    this.cats = new Cats(this.world.net, this.world.dress.cats, physics, this.peds.graph.blocked); await this.cats.load(add);
    this.police = new Police(physics, this.lib, this.traffic, this.peds, this.signals, this.garage, this.world.net, this.view.scene); this.police.onMessage = (s) => this.onMessage(s); this.police.onSiren = (g) => Sound.current?.siren(this.state === 'playing' ? g : 0); this.police.onArrest = (f) => void this.arrested(f);
    // The driven car has a real headlight
    const lit = (p: THREE.Vector3): number => (buried(p.x, p.z, p.y) ? 1 : this.sky.state.night);
    this.world.carLights = () => [...this.traffic.cars.map(({ car: { pos, quat, info } }) => ({ pos, quat, info, on: lit(pos) })), ...this.garage.active.filter((v) => v.lights && v !== this.driving).map((v) => ({ pos: v.rPos, quat: v.rQuat, info: v.info, on: lit(v.rPos) }))];
    this.headlamp.castShadow = false; this.view.scene.add(this.headlamp, this.headlamp.target);
    physics.step(); // builds the query structures used by the first camera sweep and character move
    await step('Işıklar yakılıyor', 0.94); await sky; await this.prewarm(); await step('Hazır', 1);
  }
  /** Adds a skinned character and hooks its materials into the shadow system. */
  addCharacter(c: CharacterView): void { this.lib.root.updateMatrixWorld(); this.view.register(c.root); this.view.scene.add(c.root); }
  /** Compiles every shader variant behind the loading screen. */
  private async prewarm(): Promise<void> {
    const rigs = Object.keys(this.lib.info).map((id, i) => { const r = this.lib.rig(id, this.lib.color(id, 0)); r.root.position.set(START.x - 8 + i * 3, 2.5, START.z + 12); this.view.scene.add(r.root); return r; });
    this.view.register(this.lib.root); this.world.update(this.view.camera, 700, 0); this.sky.update(this.hour); this.view.camera.position.set(START.x, 4, START.z - 8); this.view.camera.lookAt(START.x, 2, START.z + 12); this.view.camera.updateMatrixWorld(); this.lib.update(this.view.camera, cameraFrustum(this.view.camera)); this.view.register(this.lib.root); await this.view.compile(); this.view.render(this.sky, STEP); for (const r of rigs) r.dispose();
  }

  start(): void { this.last = performance.now(); const loop = (t: number): void => { requestAnimationFrame(loop); const ms = Math.max(0, t - this.last); this.last = t; this.frameMs += (ms - this.frameMs) * 0.08; this.fps = 1000 / Math.max(1, this.frameMs); this.adapt(ms); this.tick(Math.min(0.1, ms / 1000)); }; requestAnimationFrame(loop); }
  /** Where the player is, on foot or in a car; during the cinematic the place it shows. */
  get focusPoint(): THREE.Vector3 { return this.state === 'cinema' ? this.cinema.at : this.driving?.pos ?? this.player.pos; }
  applyGraphics(): void { const g = this.settings.graphics; this.view.configure({ ...g }); this.traffic.max = g.traffic; this.peds.max = g.peds; }
  onHorn: (far: number | null) => void = () => undefined; onHornEnd: () => void = () => undefined; onImpact: (dv: number) => void = () => undefined; private horn = false;
  get driving(): Vehicle | null { return this.ride.phase === 'driving' ? this.ride.vehicle : null; }

  /** Where the player will be in about two seconds: the city loads ahead of a fast car. */
  private stream(): void { const f = this.focusPoint, v = this.driving, vx = v ? v.fwd.x * v.speed : this.player.vel.x, vz = v ? v.fwd.z * v.speed : this.player.vel.z; this.world.stream.update(f.x, f.z, f.x + vx * 2.2, f.z + vz * 2.2); }
  tick(dt: number): void {
    this.frames++; this.time += dt; G.uTime.value = this.time; const run = this.state === 'playing' && this.input.enabled, sim = this.state === 'playing' || this.state === 'menu' || this.state === 'cinema';
    if (!run && this.horn) { this.horn = false; this.onHornEnd(); }
    if (this.state === 'photo') this.photo.update(this.input, this.settings, dt); else if (this.state === 'cinema') this.cinema.update(dt);
    if (run) { this.commands(); this.cam.look(this.input, this.settings); }
    this.stream(); const f = this.focusPoint; this.waiting = !this.world.stream.ready(f.x, f.z);
    if (sim && !this.waiting) { this.hour = (this.hour + dt * this.timeFlow) % 24; this.forecast(dt); this.acc += dt; let n = 0; while (this.acc >= STEP && n++ < 6) { this.acc -= STEP; this.fixed(run); } if (this.acc > STEP) { this.lostFrames++; this.acc = 0; } }
    this.present(sim ? dt : 0); this.onFrame(dt); this.input.endFrame();
  }
  private commands(): void {
    const i = this.input, v = this.driving; if (i.hit('Space') && this.ride.phase === 'foot') this.jump = true;
    if (i.hit('KeyF')) { if (v) this.ride.requestExit(); else if (this.ride.phase === 'foot' && !this.ferries.aboard && !this.tryEnter() && !this.tram.use()) this.ferries.board(); }
    if (i.hit('KeyC')) this.cam.mode = (this.cam.mode + 1) % (v ? 3 : 2);
    const h = !!v && i.held('KeyH'); if (h !== this.horn) { this.horn = h; if (h) this.onHorn(null); else this.onHornEnd(); }
    if (v) { if (i.hit('KeyL')) v.lights = !v.lights; if (i.hit('KeyR')) { v.recover(true); this.cam.snap(); this.onMessage('Araç yola geri alındı'); } }
  }
  nearCar(): ReturnType<Garage['nearest']> { return this.ride.phase === 'foot' && !this.ferries.aboard && !this.tram.aboard ? this.garage.nearest(this.player.pos, 2.4, this.keep) : null; }
  tryEnter(): boolean { if (this.fainted) return false; const n = this.nearCar(); if (!n) return false; if (n.v?.driver) return false; const v = n.v ?? this.garage.promote(n.parked!); return this.ride.enter(v); }

  /** Birds, ships, cats, trams: everything that only exists above the ground, besides the city itself. */
  private readonly surface = new THREE.Group();
  /** How far the player is inside a tunnel, in metres from the portal; 0 in the open. Far enough in, the life of the streets above stands still. */
  under = 0; private autoLights: Vehicle | null = null;
  private below(): void {
    const f = this.focusPoint, v = this.driving; this.under = Math.max(0, this.world.net.tunnelAt(f.x, f.z, f.y)?.deep ?? 0);
    if (this.under > 0) { if (v && !v.lights) { v.lights = true; this.autoLights = v; } } else if (this.autoLights) { if (this.autoLights === v && this.sky.state.night < 0.3 && this.weather.rain < 0.3) v.lights = false; this.autoLights = null; }
  }
  /** Whether something takes part in what happens on the streets. */
  private readonly above = (p: { x: number; z: number; y?: number }): boolean => p.y === undefined || !buried(p.x, p.z, p.y);
  /** The ground below the player is still being built: time stands still instead of dropping them out of the world. */
  waiting = false;
  private steps = 0;
  private fixed(run: boolean): void {
    const i = this.input, v = this.driving, p = this.player;
    if (this.state === 'playing') {
      MOVE.x = run ? i.axis('KeyA', 'KeyD') : 0; MOVE.z = run ? i.axis('KeyS', 'KeyW') : 0; MOVE.run = i.held('ShiftLeft', 'ShiftRight'); MOVE.walk = i.held('AltLeft'); MOVE.jump = this.jump; this.jump = false; p.step(MOVE, this.cam.yaw); this.ferries.walk(MOVE.x, MOVE.z, this.cam.yaw, MOVE.run); this.tram.walk(MOVE.x, MOVE.z, this.cam.yaw);
      if (v) v.input = { throttle: i.value('KeyW'), brake: i.value('KeyS'), steer: i.axis('KeyD', 'KeyA'), hand: i.held('Space') };
    }
    for (const c of this.garage.active) c.preStep();
    this.focus.copy(this.state === 'menu' ? this.view.camera.position : this.state === 'cinema' ? this.cinema.at : v ? v.pos : p.pos);
    this.below(); this.traffic.step(this.focus, this.obstacles(), this.visible, v); if (this.under > DEEP) this.peds.clear(); else this.peds.step(this.focus, this.ride.phase === 'foot' && this.above(p.pos) ? p.pos : null, this.movers().filter(this.above), this.visible, this.extra); this.ferries.step(); const look = this.tram.step(this.walkers()); if (look !== null) this.cam.yaw = look.set ?? this.cam.yaw + look.turn; this.onFixed(); this.physics.step(); for (const c of this.garage.active) c.postStep();
    this.garage.update(this.focus, v, this.keep, this.traffic.crashed); if (this.steps++ % 60 === 0) this.garage.tow(1, this.focus, this.visible); if (this.state === 'playing') this.dangers();
    if (this.state === 'playing' && !this.fainted) this.police.step({ pos: this.focusPoint, yaw: v ? v.yaw : p.yaw, look: this.cam.yaw, speed: v ? v.speed : p.speed, car: v }, this.visible);
  }
  // ---- health ---------------------------------------------------------------------------------------------------
  private calm = 0; private bump = 0; private edge = 0; /** The player fainted: the interface fades, then calls revive(). */ onFaint: () => void = () => undefined; fainted = false;
  hurt(n: number): void { const p = this.player; if (this.fainted) return; p.health = Math.max(0, p.health - n); this.calm = 7; if (p.health <= 0) { this.fainted = true; p.frozen = true; this.onFaint(); } }
  async revive(): Promise<void> { const p = this.player; this.fainted = false; p.health = 100; p.frozen = false; await this.placePlayer(START.x, START.z, START.yaw); }
  private dangers(): void {
    const p = this.player, foot = this.ride.phase === 'foot'; this.calm -= STEP; this.bump -= STEP; this.edge -= STEP; if (this.calm < 0 && p.health < 100 && !this.fainted) p.health = Math.min(100, p.health + 3 * STEP);
    const f = this.focusPoint; if (this.edge < 0 && !this.ferries.aboard && !this.under && !playable(f.x, f.z, 3)) { this.edge = 9; this.onMessage('Bu bölge henüz keşfe kapalı'); }
    if (!foot || this.bump > 0) return;
    for (const m of this.movers()) { const v = Math.hypot(m.vx, m.vz); if (v < 3.5 || Math.abs((m.y ?? p.pos.y) - p.pos.y) > 2.5) continue; const ux = m.vx / v, uz = m.vz / v, dx = p.pos.x - m.x, dz = p.pos.z - m.z, along = dx * ux + dz * uz, side = dx * -uz + dz * ux; if (Math.abs(along) > m.half + 0.45 || Math.abs(side) > m.r + 0.35) continue; this.bump = 1.2; this.hurt(v * 4.2); p.vel.set(ux * v * 0.7 - uz * Math.sign(side) * 2, 2.6, uz * v * 0.7 + ux * Math.sign(side) * 2); p.grounded = false; this.cam.kick(0.7); this.onImpact(v); break; }
  }
  /** Weather wanders by itself every few minutes unless a mission has set it. */
  private skyT = 170; setWeather(w: number, hold = 300): void { this.weather.target = w; this.skyT = hold; }
  private forecast(dt: number): void { this.skyT -= dt; if (this.skyT < 0) { const r = Math.random(); this.setWeather(r < 0.55 ? 0 : r < 0.8 ? 0.5 : 1, 150 + Math.random() * 150); } }
  /** Optional: trades resolution for frame rate. */
  private slowT = 0; private fastT = 0; /** Phones and tablets measure in their own way (core/device.ts). */ tuner: ((ms: number) => void) | null = null; private adapt(ms: number): void {
    if (this.tuner) { if (this.state === 'playing' && !this.waiting) this.tuner(ms); return; }
    if (!this.settings.adaptive) { if (this.view.dynamic !== 1) this.view.setDynamic(1); return; } if (ms > 250 || document.hidden) return; const s = ms / 1000; this.slowT = this.fps < 52 ? this.slowT + s : 0; this.fastT = this.fps > 57 ? this.fastT + s : 0;
    if (this.slowT > 1.5 && this.view.dynamic > 0.6) { this.view.setDynamic(this.view.dynamic - 0.1); this.slowT = 0; } else if (this.fastT > 10 && this.view.dynamic < 1) { this.view.setDynamic(Math.min(1, this.view.dynamic + 0.05)); this.fastT = 0; }
  }
  /** Height of the storey closest to `y`: undefined for the ground, the deck height on a bridge. */
  level(x: number, z: number, y?: number): number | undefined { const d = y === undefined ? null : this.world.net.deckAt(x, z); return d !== null && Math.abs(d - y!) < 3 ? d : undefined; }
  async placePlayer(x: number, z: number, yaw: number, y?: number): Promise<void> {
    this.ferries.leave(); this.tram.leave();
    this.police.clear();
    if (!this.world.stream.ready(x, z)) { await this.world.stream.settle(x, z); this.physics.world.step(); } // rays see new colliders only after a step
    // Saved in mid-air over the sea, or an edited save: there must be something to stand on
    const floor = this.level(x, z, y), deep = floor !== undefined && !!this.world.net.tunnelAt(x, z, floor), top = new THREE.Vector3(x, (floor ?? heightAt(x, z)) + (deep ? 4 : 6), z); if ((!playable(x, z) && !deep) || top.y - this.physics.ray(top, new THREE.Vector3(0, -1, 0), 30, GROUP.ground) < (deep ? floor : 0) - 0.3) { ({ x, z, yaw } = START); y = undefined; if (!this.world.stream.ready(x, z)) { await this.world.stream.settle(x, z); this.physics.world.step(); } }
    this.player.frozen = false; this.player.teleport(x, z, yaw, floor === undefined || y === undefined ? undefined : floor); if (!this.physics.capsuleFree(this.player.pos.x, this.player.pos.y, this.player.pos.z, 0.25, 0.5, this.player.body)) { for (let r = 1; r < 8; r++) for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r, py = World.surface(px, pz, this.world.net, this.player.pos.y); if (this.physics.capsuleFree(px, py, pz, 0.27, 0.55, this.player.body)) { this.player.teleport(px, pz, yaw, py); r = 9; break; } } } this.cam.yaw = yaw; this.cam.pitch = -0.12; this.cam.mode = 0; this.cam.snap(); }
  /** Stopped by the police: the fine is paid and the player is set down on the pavement; the car stays where it is. */
  private async arrested(fine: number): Promise<void> {
    const paid = this.onFine(fine), f = this.focusPoint, n = this.world.net.nearest(f.x, f.z, f.y), v = this.driving; this.onMessage(`Polis seni durdurdu. Ceza: ${paid.toLocaleString('tr-TR')} ₺`); if (v) v.input = { throttle: 0, brake: 1, steer: 0, hand: true };
    const deck = this.level(f.x, f.z, f.y); if (deck !== undefined) return; // no teleporting off a bridge
    /* on the pavement, clear of the junctions at both ends */ const e = n.edge, end = e.cum.at(-1)!, gap = Math.min(16, end / 2), at = Math.min(end - gap, Math.max(gap, n.s)), i = Math.max(1, e.cum.findIndex((c) => c >= at)), a = e.pts[i - 1]!, b = e.pts[i]!, t = (at - e.cum[i - 1]!) / (e.cum[i]! - e.cum[i - 1]! || 1), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), side = (f.x - a[0]) * -Math.cos(yaw) + (f.z - a[1]) * Math.sin(yaw) >= 0 ? 1 : -1, off = (e.hw + e.road.walk * 0.5) * side;
    this.ride.eject(); await this.placePlayer(a[0] + (b[0] - a[0]) * t - Math.cos(yaw) * off, a[1] + (b[1] - a[1]) * t + Math.sin(yaw) * off, yaw);
  }
  /** New game: everything back to the opening scene. */
  async reset(): Promise<void> { this.hour = START.hour; this.setWeather(0); this.weather.snap(); this.player.health = 100; await this.placePlayer(START.x, START.z, START.yaw); }
  /** What pigeons fly up from: the player and moving cars. */
  private scares(): Threat[] { if (this.under) return []; const p = this.focusPoint, l: Threat[] = [{ x: p.x, z: p.z, r: this.ride.phase === 'foot' ? 2.6 : 6 }]; for (const v of this.garage.active) if (Math.abs(v.speed) > 1 && this.above(v.pos)) l.push({ x: v.pos.x, z: v.pos.z, r: 6 }); return l; }
  /** Removes parked and AI cars standing where a mission needs room. */
  clearSpot(x: number, z: number, r: number): void {
    for (const p of [...this.garage.parked]) if (Math.hypot(p.x - x, p.z - z) < r) this.garage.unpark(p);
    for (const c of [...this.traffic.cars]) if (Math.hypot(c.car.pos.x - x, c.car.pos.z - z) < r + 2) this.traffic.remove(c);
    for (const v of [...this.garage.active]) if (!v.driver && !this.keep.has(v) && Math.hypot(v.pos.x - x, v.pos.z - z) < r) this.garage.remove(v);
  }
  /** Mission vehicles and the last car driven stay simulated. */
  readonly keep = new Set<Vehicle>();
  readonly extra: Obstacle[] = [];
  private obstacles(): Obstacle[] {
    const o = [...this.extra], p = this.player; if (this.ride.phase === 'foot') o.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, r: 0.45, vx: p.vel.x, vz: p.vel.z, ped: true });
    this.peds.obstacles(o);
    for (const c of this.police.cars) o.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z, r: 1.1, vx: Math.sin(c.yaw) * c.v, vz: Math.cos(c.yaw) * c.v });
    const car = (x: number, y: number | undefined, z: number, fx: number, fz: number, v: number, i: { length: number; width: number }): void => { const n = Math.max(2, Math.round(i.length / 1.8)); for (let k = 0; k < n; k++) { const s = ((k + 0.5) / n - 0.5) * i.length; o.push({ x: x + fx * s, y, z: z + fz * s, r: i.width / 2, vx: fx * v, vz: fz * v }); } };
    for (const c of this.garage.active) car(c.pos.x, c.pos.y, c.pos.z, c.fwd.x, c.fwd.z, c.speed, c.info);
    for (const c of this.garage.parked) if (c.stray) car(c.x, c.car.pos.y, c.z, Math.sin(c.yaw), Math.cos(c.yaw), 0, c.car.info);
    return o;
  }
  /** Everybody the tram has to stop for. */
  private *walkers(): Generator<{ x: number; z: number }> { for (const p of this.peds.peds) if (p.live) yield p; if (this.ride.phase === 'foot' && !this.tram.aboard && !this.ferries.aboard) yield this.player.pos; }
  private movers(): Mover[] {
    const o: Mover[] = this.garage.active.map((c) => ({ x: c.pos.x, y: c.pos.y, z: c.pos.z, vx: c.fwd.x * c.speed, vz: c.fwd.z * c.speed, r: c.info.width / 2, half: c.info.length / 2 }));
    for (const c of this.police.cars) o.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z, vx: Math.sin(c.yaw) * c.v, vz: Math.cos(c.yaw) * c.v, r: 0.85, half: 2.3 });
    for (const c of this.traffic.cars) o.push({ x: c.car.pos.x, y: c.car.pos.y, z: c.car.pos.z, vx: Math.sin(c.yaw) * c.v, vz: Math.cos(c.yaw) * c.v, r: c.car.info.width / 2, half: c.car.info.length / 2 }); o.push(this.tram.mover()); return o;
  }
  private readonly sph = new THREE.Sphere(new THREE.Vector3(), 3.5);
  readonly visible = (x: number, z: number): boolean => { const c = this.view.camera.position; if (Math.hypot(x - c.x, z - c.z) > 230) return false; this.sph.center.set(x, this.under ? c.y : 4, z); return cameraFrustum(this.view.camera).intersectsSphere(this.sph); };

  private present(dt: number): void {
    const a = clamp(this.acc / STEP, 0, 1), p = this.player, s = this.settings, cam = this.view.camera, night = this.sky.state.night;
    for (const c of this.garage.active) c.frame(a, night); this.traffic.frame(); this.peds.frame(dt, cam.position, this.visible); this.ride.update(dt); p.frame(a, dt); this.ferries.frame(this.time, cam.position); this.tram.frame(dt, night, cam.position); if (!this.world.tunnel.dark) { this.birds.frame(dt, this.time, cam.position, this.ferries.fleet); this.cargo.frame(dt, this.time, cam.position, this.visible); this.pigeons.frame(dt, this.time, cam.position, this.scares(), this.visible); this.cats.frame(dt, this.time, cam.position, this.ride.phase === 'foot' && !this.tram.aboard && !this.ferries.aboard && !this.under ? p : null, this.garage.active.filter((c) => this.above(c.pos)), this.visible); this.track.visible = Math.hypot(cam.position.x + 1800, cam.position.z + 350) < 420; }
    const v = this.ride.vehicle, ph = this.ride.phase;
    if (!this.freeCam && this.state !== 'photo' && this.state !== 'cinema') { if (this.state === 'menu') this.cam.menu(this.time); else if (v && ph !== 'approach') this.cam.driving(v.rPos, v.rQuat, v.yaw, v.speed, v.info.length, v.info.height, dt, s, v.body); else if (this.tram.inside) this.cam.eyes(p.render, dt); else if (this.talk && ph === 'foot') this.cam.talk(this.talk.speaker, this.talk.listener, this.talk.flip, p.body); else this.cam.onFoot(ph === 'approach' ? p.view.root.position : p.render, p.speed, dt, s, this.ferries.aboard?.body ?? (this.tram.aboard ? this.tram.body : p.body)); }
    const d = this.driving; if (d) { d.toWorld([0, 0.75, d.info.length / 2 - 0.1], this.headlamp.position); d.toWorld([0, -0.6, d.info.length / 2 + 14], this.headlamp.target.position); } this.headlamp.intensity = d?.lights ? 260 * (0.25 + (this.under ? Math.max(0.5, night) : night)) : 0; this.headlamp.target.updateMatrixWorld();
    G.uClear.value = this.state === 'menu' || this.state === 'photo' || this.state === 'cinema' || this.freeCam ? 0 : cam.position.distanceTo(v ? v.rPos : p.render) - 0.4;
    cam.updateMatrixWorld(); this.weather.update(dt, this.sky, cam.position); this.sky.update(this.hour); G.uNight.value = this.sky.state.night;
    const tube = this.world.tunnel; tube.update(cam, dt, this.sky, this.view.scene, tube.group.visible ? this.standing() : []); tube.headlight(this.headlamp.position, this.headlamp.target.position, d?.lights ? 1 : 0); this.weather.shelter(tube.inside > 2); this.view.dark = tube.dark; this.view.boost = tube.boost; this.surface.visible = !tube.dark;
    this.world.update(cam, s.graphics.drawDistance, night); this.lib.update(cam, cameraFrustum(cam), tube.dark ? cam.position.y + 9 : undefined); this.world.setSignals(this.signalLight); this.world.setClocks(this.hour); this.physics.updateDebug(cam.position); this.view.render(this.sky, Math.max(dt, 0.001));
  }
  /** Cars and people a tunnel has to draw a shadow for. */
  private standing(): Standing[] {
    const o: Standing[] = [...this.traffic.cars.map(({ car: c }) => ({ pos: c.pos, quat: c.quat, width: c.info.width, length: c.info.length })), ...this.garage.active.map((v) => ({ pos: v.rPos, quat: v.rQuat, width: v.info.width, length: v.info.length })), ...this.police.cars.map((c) => ({ pos: c.pos, quat: c.rig.root.quaternion, width: this.lib.info.police!.width, length: this.lib.info.police!.length }))];
    if (this.ride.phase !== 'driving') o.push({ pos: this.player.view.root.position, quat: this.player.view.root.quaternion, width: 0.1, length: 0.1 }); return o;
  }
  private readonly signalLight = (n: string, e: number): 'red' | 'yellow' | 'green' => this.signals.state(n, e).light;
  /** Advances the simulation without waiting for real time (tests). */
  simulate(seconds: number, keys: string[] = []): void { for (const k of keys) this.input.press(k); const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { const r = this.view.render; if (i < n - 1) this.view.render = () => undefined; try { this.tick(STEP); } finally { this.view.render = r; } } for (const k of keys) this.input.press(k, false); }
}
