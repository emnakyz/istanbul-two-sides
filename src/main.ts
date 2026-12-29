/** Entry point: wires the game, the mission director and the interface together. */
import * as THREE from 'three';
import { Game, START } from './core/Game';
import { MOBILE_PRESETS, PRESETS, isMobile, sanitizeSettings, type Settings } from './core/settings';
import { Governor, LADDER, defaultsFor, device, kindOf, settingsFor } from './core/device';
import { Sound } from './core/audio';
import { SHOTS } from './core/cinematic';
import { clamp } from './core/rng';
import { asset } from './assets/loader';
import { Director } from './gameplay/director';
import type { Store } from './gameplay/save';
import { MISSIONS } from './gameplay/missions';
import { UI } from './ui/ui';
import { CityMap } from './ui/map';
import { TouchControls, type Mode } from './ui/touch';
import { TERRAIN, coastField, regionAt } from './world/plan';

/** Development server and the browser-test build only; a release build drops everything behind it. */
const DEBUG = import.meta.env.DEV || import.meta.env.MODE === 'e2e';
// The storage keys keep their first names, so that saved games stay valid
const SETTINGS_KEY = 'kayip-sehir.ayarlar';
const caps = device(), kind = kindOf(caps), RESUME = 'kayip-sehir.devam';
const readSettings = (): Settings => { try { return settingsFor(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'), caps); } catch (e) { console.warn('Ayarlar okunamadı, varsayılanlar kullanılıyor:', e); return defaultsFor(caps); } };
const keepSettings = (): void => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(game.settings)); } catch (e) { console.warn('Ayarlar kaydedilemedi:', e); } };

/** A browser that blocks storage throws on the mere access; the game then keeps its save in memory only. */
const storage = (): Store => { try { return localStorage; } catch { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; } };

const game = new Game(document.getElementById('view') as HTMLCanvasElement), sound = new Sound(); game.settings = readSettings(); asset.halfTextures = game.settings.graphics.textures === 1; asset.halfModels = kind !== 'desktop';
let director!: Director, map!: CityMap, showStats = false, statsT = 0, near: ReturnType<Game['nearCar']> = null, nearT = 0, leaveUnsaved = false;

const play = (): void => { game.state = 'playing'; game.input.enabled = true; ui.setHud(true); ui.show(null); game.input.lock(); sound.unlock(); game.view.canvas.focus(); upright(); };
const halt = (state: 'paused' | 'map' | 'menu'): void => { game.state = state; game.input.enabled = false; game.input.unlock(); };
/** Quiet save before the browser may throw the page away; not in the middle of a jump, a talk or a car door. */
const rescue = (): boolean => { const r = game.ride.phase; return ['playing', 'paused', 'map'].includes(game.state) && ui.screen !== 'failed' && !director.talking && !game.waiting && !game.fainted && (r === 'driving' || (r === 'foot' && game.player.grounded)) ? director.save(true) : director.store.load() !== null; };
/** A phone shows its bars until the page fills the screen, and only a tap may ask for that. Where it is not possible (Safari on the iPhone) the game goes on without. */
let wantFull = true; const fullscreen = (): void => {
  if (kind === 'desktop' || !game.input.touch || !wantFull || !document.fullscreenEnabled || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')).catch((e: unknown) => console.info('Full screen or its orientation is not available:', String(e)));
};
document.addEventListener('fullscreenchange', () => { if (ui.screen === 'settings') wantFull = document.fullscreenElement !== null; });
/** A phone held upright waits until it is turned; a tablet is large enough either way. */
let turned = false; const upright = (): void => {
  const up = innerHeight > innerWidth && kind === 'phone' && game.input.touch; if (up && game.state === 'playing') { turned = true; halt('paused'); ui.setHud(false); ui.rotate(true); } else if (!up && turned) { turned = false; ui.rotate(false); play(); }
};
addEventListener('resize', upright);
const pause = (): void => { if (game.state !== 'playing') return; halt('paused'); ui.show('pause'); };
const openMap = (): void => { if (game.state === 'playing') halt('map'); const p = game.focusPoint; ui.centreMap(p.x, p.z); ui.show('map'); };
const PHOTO_HELP = 'WASD: gez · Q E: alçal, yüksel · Fare: bak · Tekerlek: yakınlaştır · Z X: eğ · ← →: saat · Enter: kaydet · H: yazıyı gizle · F8: çık';
const photoText = (): string => (game.input.touch ? 'Çubuk: gez · Kaydır: bak · İki parmak: yakınlaştır' : PHOTO_HELP); let photoHour = 0, photoHelp = true, shoot = false;
const openPhoto = (): void => { photoHour = game.hour; photoHelp = true; game.photo.start(game.focusPoint); game.state = 'photo'; ui.setHud(false); ui.photo(photoText()); };
const closePhoto = (): void => { game.hour = photoHour; ui.photo(null); play(); };
/** Runs right after a frame was drawn, while the canvas still holds it. */
const savePhoto = (): void => game.view.canvas.toBlob((b) => { if (!b) { ui.photo('Fotoğraf kaydedilemedi'); return; } const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = `istanbul-two-sides-photo-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); ui.photo('Fotoğraf indirildi'); setTimeout(() => { if (game.state === 'photo') ui.photo(photoHelp ? photoText() : null); }, 2000); }, 'image/png');
let filming = false;
/** Plays the tour from the menu or from free roam, then puts everything back. */
async function film(): Promise<void> {
  if (filming) { filming = false; return; }
  const from = game.state, p = game.player.pos.clone(), yaw = game.player.yaw, hour = game.hour, rain = game.weather.target; if (from !== 'menu' && from !== 'playing') return;
  if (from === 'playing' && (game.ride.phase !== 'foot' || game.ferries.aboard || game.tram.aboard || director.run.active || director.talking)) { ui.toast(game.ferries.aboard ? 'Şehir turu vapurdayken açılamaz' : game.tram.aboard ? 'Şehir turu tramvaydayken açılamaz' : game.ride.phase !== 'foot' ? 'Şehir turu için önce araçtan in' : 'Görev sürerken şehir turu açılamaz', 'bad'); return; }
  filming = true; game.input.enabled = false; ui.setHud(false); ui.show(null);
  for (const s of SHOTS) { if (!filming) break; await ui.fade(true); ui.cinema(s.name); game.state = 'cinema'; game.hour = s.hour; game.setWeather(s.rain ?? 0); game.weather.snap(); game.cinema.set(s); await game.world.stream.settle(...s.at); game.cinema.set(s); await ui.fade(false); while (filming && !game.cinema.over) await new Promise((r) => setTimeout(r, 50)); }
  filming = false; await ui.fade(true); ui.cinema(null); game.hour = hour; game.setWeather(rain); game.weather.snap(); game.cam.snap(); await game.placePlayer(p.x, p.z, yaw, p.y); if (from === 'menu') { halt('menu'); ui.show('menu'); } else play(); await ui.fade(false);
}
const back = (): void => { if (ui.back()) return; if (game.state === 'map' || game.state === 'paused') { if (ui.screen !== 'failed') play(); } };
const saveName = (): string => `istanbul-two-sides-save-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;

const loadGame = (): void => { const s = director.store.load(); if (!s) { ui.show('menu'); ui.notice('Geçerli bir kayıt bulunamadı'); return; } void enter(async () => { await director.apply(s.data); if (s.fromBackup) ui.toast('Son kayıt bozuktu, yedek kayıt açıldı', 'bad'); }); };
const ui = new UI(document.getElementById('ui')!, {
  newGame: () => { fullscreen(); sound.unlock(); void enter(async () => { await director.apply(null); void director.begin('m1'); }); },
  load: () => { fullscreen(); loadGame(); }, photo: () => { play(); if (game.state === 'playing' && !director.talking) openPhoto(); }, layout: (on) => pads.edit(on),
  resume: () => { fullscreen(); play(); }, back, openMap, save: () => { director.save(); ui.setHud(true); play(); },
  toMenu: () => {
    if (!director.save(true) && !leaveUnsaved) { leaveUnsaved = true; ui.notice('Oyun kaydedilemedi. Kaydı Ayarlar’dan dışa aktarabilir ya da Ana Menü’ye yeniden basıp kaydetmeden çıkabilirsin.'); return; }
    leaveUnsaved = false; void director.apply(null); halt('menu'); ui.setHud(false); ui.show(null); ui.show('menu'); },
  retry: () => { play(); void director.retry(); }, quitMission: () => { director.quit(); play(); },
  settings: (s) => { const old = game.settings; game.settings = sanitizeSettings(s); if (JSON.stringify(old.graphics) !== JSON.stringify(game.settings.graphics)) { game.applyGraphics(); } sound.volume(game.settings.volume); controls(); tune(); keepSettings(); },
  settingsNow: () => game.settings, hasSave: () => director.store.load() !== null,
  exportSave: () => { const d = game.state === 'menu' ? director.store.load()?.data : director.snapshot(); if (!d) { ui.notice('Dışa aktarılacak kayıt yok'); return; } const a = document.createElement('a'), u = URL.createObjectURL(new Blob([director.store.export(d)], { type: 'application/json' })); a.href = u; a.download = saveName(); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); },
  importSave: (t) => { const d = director.store.import(t); if (!d) { ui.notice('Bu dosya geçerli bir kayıt değil. Mevcut kaydın değişmedi.'); return; } const kept = director.store.write(d); void enter(async () => { await director.apply(d); if (!kept) ui.toast('Kayıt tarayıcıya yazılamadı: sayfa kapanınca kaybolur', 'bad'); }); },
  waypoint: (x, z) => { const w = director.waypoint; director.setWaypoint(w && Math.hypot(w[0] - x, w[1] - z) < 10 ? null : [clamp(x, TERRAIN.x0, TERRAIN.x1), clamp(z, TERRAIN.z0, TERRAIN.z1)]); },
  missions: () => MISSIONS.map((m) => ({ m, state: director.run.completed.includes(m.id) ? 'done' : director.run.active === m ? 'active' : m.needs.every((n) => director.run.completed.includes(n)) ? 'open' : 'locked' })),
});
ui.onFailed = (m, why) => { halt('paused'); ui.show('failed', { m, why }); };

// ---- fingers or keys, and the quality a phone can bear -------------------------------------------------------------
ui.device = { kind, touch: caps.touch, defaults: defaultsFor(caps) };
const pads = new TouchControls(game.input, { pause: () => pause(), map: () => openMap(), shoot: () => { shoot = true; }, leavePhoto: () => closePhoto(), moved: (at) => { game.settings.touch.at = at; keepSettings(); } }); ui.pads.append(pads.root); ui.onTap = (c) => pads.tap(c);
ui.onTurned = () => { turned = false; ui.rotate(false); ui.show('pause'); };
const useTouch = (on: boolean): void => { if (on === game.input.touch) return; game.input.reset(); game.input.touch = ui.touch = on; document.documentElement.classList.toggle('touch', on); if (on) game.input.unlock(); else pads.show('none'); };
/** Settings changed: a fixed choice counts at once, the automatic one with the next touch or key. */
const controls = (): void => { const s = game.settings; pads.apply(s.touch, s.sensitivity); if (s.control !== 'auto') useTouch(s.control === 'touch'); };
if (game.settings.control === 'auto') useTouch(kind !== 'desktop'); controls();
addEventListener('pointerdown', (e) => { if (game.settings.control === 'auto') useTouch(e.pointerType !== 'mouse'); }, true);
addEventListener('keydown', (e) => { if (e.code && game.settings.control === 'auto') useTouch(false); }, true);
// iOS stops the sound with every call and every lock of the screen; only a finger may start it again
addEventListener('pointerup', () => { if (game.state === 'playing') sound.unlock(); }); for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => { if (game.input.touch) e.preventDefault(); });
const padMode = (): Mode => { const r = game.ride.phase; return !game.input.touch ? 'none' : game.state === 'photo' ? 'photo' : game.state !== 'playing' || ui.screen !== null ? 'none' : director.talking ? 'talk' : r === 'driving' ? 'car' : r !== 'foot' ? 'wait' : game.tram.aboard ? 'tram' : game.ferries.aboard ? 'ferry' : 'foot'; };
const governor = kind === 'desktop' ? null : new Governor(isMobile(game.settings.graphics.preset) ? game.settings.graphics.preset : 'm-orta', LADDER[kind], (p, scale, changed) => { if (changed) { game.settings.graphics = { ...MOBILE_PRESETS[p] }; game.applyGraphics(); keepSettings(); } game.view.setDynamic(scale); });
const tune = (): void => { const p = game.settings.graphics.preset; if (governor && game.settings.adaptive && isMobile(p)) { if (!game.tuner || governor.preset !== p) governor.start(p); game.tuner = (ms) => governor.feed(ms); } else game.tuner = null; }; tune();
game.view.canvas.addEventListener('webglcontextlost', () => {
  const played = game.state !== 'menu' && game.state !== 'loading', saved = played && !!director && rescue(); game.tick = () => undefined; game.input.reset(); pads.show('none'); // textures and most of the city exist only on the graphics card
  if (game.tuner) { const l = LADDER[kind === 'tablet' ? 'tablet' : 'phone'], p = l[Math.max(0, l.findIndex((q) => q === game.settings.graphics.preset) - 1)]!; game.settings.graphics = { ...MOBILE_PRESETS[p] }; keepSettings(); } // most likely it was too much
  if (saved) sessionStorage.setItem(RESUME, '1'); sound.sleep(); ui.lost(saved, () => location.reload());
});
async function enter(fn: () => void | Promise<void>): Promise<void> { await ui.fade(true); await fn(); play(); await ui.fade(false); }

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape') { if (game.state === 'playing') pause(); else if (game.state === 'photo') closePhoto(); else if (filming) filming = false; else back(); }
  else if (e.code === 'KeyM') { if (game.state === 'playing') openMap(); else if (ui.screen === 'map') back(); }
  else if (e.code === 'F8') { if (game.state === 'playing' && !director.talking) openPhoto(); else if (game.state === 'photo') closePhoto(); }
  else if (e.code === 'F9') void film();
  else if (e.code === 'F10') ui.hud.classList.toggle('off');
  else if (game.state === 'photo' && e.code === 'Enter') shoot = true;
  else if (game.state === 'photo' && e.code === 'KeyH') { photoHelp = !photoHelp; ui.photo(photoHelp ? photoText() : null); }
  else if (e.code === 'F3') { showStats = !showStats; ui.stats.hidden = !showStats; }
  else if (DEBUG && e.code === 'F4' && game.physics) game.physics.debugOn = !game.physics.debugOn;
});
game.input.onLockLost = () => { if (game.state === 'photo') closePhoto(); pause(); }; document.addEventListener('visibilitychange', () => { if (!document.hidden) return; if (game.input.touch) rescue(); pause(); sound.sleep(); });

const pinV = new THREE.Vector3();
function hud(): void {
  const p = game.focusPoint, v = game.driving, d = director, on = game.ride.phase === 'foot', under = game.under > 0, run = d.run, step = run.current, playing = game.state === 'playing';
  if (game.time - nearT > 0.12 || game.time < nearT) { nearT = game.time; near = playing ? game.nearCar() : null; }
  const hour = Math.floor(game.hour), clock = `${String(hour).padStart(2, '0')}:${String(Math.floor((game.hour % 1) * 60)).padStart(2, '0')}`, n = game.world.net.nearest(p.x, p.z, p.y), poi = game.world.land.pois.map((q) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((a, b) => a.d - b.d)[0]!;
  const onRoad = n.d < n.edge.hw + n.edge.road.walk + 2, goal = d.goal, gd = goal ? Math.hypot(goal.x - p.x, goal.z - p.z) : 0, ship = on && !game.ferries.aboard ? game.ferries.near(p.x, p.z) : null, tram = on && !game.ferries.aboard ? game.tram.prompt(p.x, p.z) : null; let prompt: [string, string] | null = null;
  if (playing && !d.talking) { if (d.nearStart) prompt = ['E', `Görevi başlat: ${d.nearStart.title}`]; else if (on && step?.kind === 'talk' && gd < 3.2) prompt = ['E', step.text]; else if (on && step?.kind === 'use' && gd < 2.4) prompt = ['E', step.prompt]; else if (near && !(near.v?.driver)) prompt = ['F', near.v === d.car && d.car ? 'Görev aracına bin' : 'Araca bin']; else if (tram) prompt = ['F', tram]; else if (on && ship) prompt = ship.eta > 0 ? ['F', `${ship.to.name} vapuru ${Math.ceil(ship.eta / 5) * 5} sn sonra yanaşır`] : ['F', `Vapura bin: ${ship.to.name}`]; else if (v && Math.abs(v.speed) < 1 && (step?.kind === 'use' || step?.kind === 'talk') && gd < 25) prompt = ['F', 'Araçtan in']; }
  ui.update({ money: d.money, clock, health: game.player.health, street: game.ferries.aboard ? 'İstanbul Boğazı' : onRoad || under ? n.edge.road.name : poi.d < 60 ? poi.q.name : p.z > 118 && p.x > -384 ? 'Pendik Sahili' : regionAt(p.x, p.z).name, area: game.ferries.aboard ? `${game.ferries.aboard.line.stops[game.ferries.aboard.stop].name} vapuru` : game.tram.aboard ? game.tram.sign : onRoad && poi.d < 45 && !under ? poi.q.name : '', mission: run.active ? `${run.active.no} — ${run.active.title}` : null, objective: step ? step.text : d.nearStart || goal ? 'Kırmızı işarete git ve yeni görevi başlat' : 'Şehri keşfet', hint: step?.hint ?? '', left: run.left, car: v ? { kmh: v.kmh, lights: v.lights, hand: v.input.hand, health: v.health, reverse: v.reversing } : null, prompt, needClick: playing && !game.input.locked && !game.input.touch && 'requestPointerLock' in game.view.canvas, fps: game.settings.showFps ? game.fps : null });
  pads.state(prompt, !!v?.lights);
  // Objective pin: projected position, clamped to the screen edges
  if (goal && playing && !d.talking && gd > 3) { const cam = game.view.camera; pinV.set(goal.x, d.goalY + 2.7, goal.z).project(cam); const behind = pinV.z > 1, w = innerWidth, h = innerHeight; let x = (pinV.x * 0.5 + 0.5) * w, y = (-pinV.y * 0.5 + 0.5) * h; const low = game.input.touch ? Math.min(165, h * 0.45) : 60; /* above the thumbs */ if (behind) { x = w - x; y = h - low - 30; } x = clamp(x, 60, w - 60); y = clamp(y, game.input.touch && x < 140 ? 195 : 90, h - low); if (behind && x > 60 && x < w - 60) x = x < w / 2 ? 60 : w - 60; ui.pin(x, y, `${Math.round(gd)} m`, !run.active); } else ui.pin(0, 0, null, false);
  map.route = d.route; map.minimap(ui.radar, p.x, p.z, v ? v.yaw : game.player.yaw, game.cam.yaw, d.blips(), !!v, under);
}
function stats(): void {
  const r = game.view.renderer, i = r.info; ui.stats.textContent = [`FPS            ${game.fps.toFixed(0)}`, `Kare süresi    ${game.frameMs.toFixed(1)} ms`, `Çizim çağrısı  ${game.view.info.calls}`, `Üçgen          ${(game.view.info.tris / 1e6).toFixed(2)} M`, `Geometri       ${i.memory.geometries}`, `Doku           ${i.memory.textures}`, `Shader         ${i.programs?.length ?? 0}`, `Trafik aracı   ${game.traffic.cars.length} + ${game.garage.active.length} fiziksel`, `Yaya           ${game.peds.active}`, `Yüklü parça    ${game.world.chunksLoaded}`, `Fizik gövdesi  ${game.physics.bodies}`, `Kalite         ${game.settings.graphics.preset}`, `Çözünürlük     ${game.view.resolution}`, `Konum          ${game.focusPoint.x.toFixed(1)}, ${game.focusPoint.z.toFixed(1)}`, `GPU            ${game.view.gpu.slice(0, 52)}`].join('\n');
}

try {
  await game.load(async (l, t) => { ui.loading(l, t * 0.97); await new Promise((r) => setTimeout(r)); });
  director = new Director(game, ui.stage, storage()); await director.load(); map = new CityMap(game.world); game.onFaint = () => void director.faint(); game.onMessage = (s) => ui.toast(s); sound.volume(game.settings.volume);
  game.onHorn = (far) => (far === null ? sound.beep(true) : sound.far(far)); game.onHornEnd = () => sound.beep(false); game.ferries.onHorn = (x, z) => sound.ship(Math.hypot(x - game.focusPoint.x, z - game.focusPoint.z)); game.tram.run.onBell = () => sound.gong(Math.hypot(game.tram.run.x - game.focusPoint.x, game.tram.run.z - game.focusPoint.z)); game.onImpact = (dv) => sound.impact(dv);
  game.onFrame = (dt) => {
    pads.show(padMode()); pads.update(dt);
    if (game.state === 'playing') { if (game.input.hit('KeyE')) director.interact = true; director.update(dt); }
    if (game.state === 'photo') { game.hour = (game.hour + game.input.axis('ArrowLeft', 'ArrowRight') * dt * 1.5 + 24) % 24; if (shoot) { shoot = false; savePhoto(); } }
    const v = game.driving, p = game.focusPoint; sound.update(dt, { paused: game.state !== 'playing', car: v ? { speed: v.speed, top: 46, throttle: v.input.throttle, slip: v.slip } : null, walk: game.ride.phase === 'foot' && game.player.grounded ? game.player.speed : 0, coast: Math.max(0, -coastField(p.x, p.z)), rain: game.weather.rain, tunnel: game.world.tunnel.closed });
    if (game.state === 'playing') hud(); else if (ui.screen === 'map') { map.route = director.route; ui.drawMap(map, { x: p.x, z: p.z, yaw: v ? v.yaw : game.player.yaw }, director.blips()); }
    statsT += dt; if (showStats && statsT > 0.25) { statsT = 0; stats(); }
  };
  ui.loading('Hazır', 1); game.state = 'menu'; ui.show('menu'); game.start(); if (sessionStorage.getItem(RESUME)) { sessionStorage.removeItem(RESUME); loadGame(); }
  // Test and inspection handle
  if (DEBUG) Object.assign(window, { dbg: { PRESETS, game, director, ui, map, sound, pads, governor, THREE, START, view: game.view, sky: game.sky, world: game.world, play, pause } });
} catch (e) { console.error(e); ui.fatal(e instanceof Error ? e.message : String(e)); }
