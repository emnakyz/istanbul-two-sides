/** All DOM: loading, menus, HUD, map, settings. Turkish throughout; no game rules in here. */
import { DEFAULTS, PRESETS, type GraphicsSettings, type Preset, type Settings } from '../core/settings';
import type { Line, Mission } from '../gameplay/missions';
import { MAP, type Blip, type CityMap } from './map';

export type ScreenId = 'menu' | 'pause' | 'settings' | 'controls' | 'about' | 'missions' | 'map' | 'failed' | 'confirm';
export interface Actions { newGame(): void; resume(): void; load(): void; save(): void; toMenu(): void; retry(): void; quitMission(): void; settings(s: Settings): void; exportSave(): void; importSave(text: string): void; waypoint(x: number, z: number): void; openMap(): void; back(): void; hasSave(): boolean; missions(): { m: Mission; state: 'done' | 'active' | 'open' | 'locked' }[]; settingsNow(): Settings }
export interface Hud { money: number; clock: string; health: number; street: string; area: string; mission: string | null; objective: string; hint: string; left: number | null; car: { kmh: number; lights: boolean; hand: boolean; health: number; reverse: boolean } | null; prompt: [string, string] | null; needClick: boolean; fps: number | null }

type Kids = (Node | string | null)[];
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: Kids): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = String(v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k in e) (e as unknown as Record<string, unknown>)[k] = v; else e.setAttribute(k, String(v)); } e.append(...kids.filter((x): x is Node | string => x !== null)); return e;
}
const btn = (label: string, fn: () => void, cls = '', disabled = false): HTMLButtonElement => h('button', { type: 'button', class: cls, onclick: fn, disabled }, label);
const KEYS_FOOT: [string, string][] = [['W A S D', 'Yürü'], ['Shift', 'Koş'], ['Alt', 'Yavaş yürü'], ['Boşluk', 'Zıpla'], ['E', 'Konuş, etkileş'], ['F', 'Araca, vapura, tramvaya bin'], ['Fare', 'Etrafa bak'], ['Tekerlek', 'Kamera uzaklığı'], ['C', 'Kamera modu'], ['M', 'Harita'], ['F8', 'Fotoğraf modu'], ['F9', 'Şehir turu filmi'], ['F10', 'Arayüzü gizle'], ['Esc', 'Duraklat']];
const KEYS_CAR: [string, string][] = [['W', 'Gaz'], ['S', 'Fren, geri vites'], ['A D', 'Direksiyon'], ['Boşluk', 'El freni'], ['F', 'Araçtan in'], ['L', 'Farlar'], ['H', 'Korna'], ['R', 'Aracı yola al'], ['C', 'Kamera modu'], ['F3', 'Performans bilgisi']];
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') KEYS_CAR.push(['F4', 'Çarpışma görünümü']);

export class UI {
  screen: ScreenId | null = null; private stack: ScreenId[] = []; private readonly layer = h('div'); private readonly loadBox: HTMLElement; private readonly loadText = h('p'); private readonly loadBar = h('i'); private readonly fadeBox = h('div', { class: 'fade' });
  readonly hud = h('div', { class: 'hud', hidden: true }); readonly radar = h('canvas', { width: 400, height: 400 }); private readonly e: Record<string, HTMLElement> = {}; private readonly ring: SVGCircleElement; private readonly cache = new Map<string, string>(); private bannerT = 0; readonly stats = h('pre', { class: 'stats', hidden: true });
  private mapView = { x: 0, z: 0, zoom: 1.6 }; private mapCanvas: HTMLCanvasElement | null = null; mapDraw: ((c: HTMLCanvasElement, v: { x: number; z: number; zoom: number }) => void) | null = null;
  constructor(root: HTMLElement, private readonly act: Actions) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); const mk = (c: string, dash: string): SVGCircleElement => { const q = document.createElementNS(ns, 'circle'); q.setAttribute('cx', '50'); q.setAttribute('cy', '50'); q.setAttribute('r', '47'); q.setAttribute('stroke', c); q.setAttribute('stroke-dasharray', dash); q.style.strokeWidth = '3'; svg.append(q); return q; }; mk('rgba(16,25,30,.7)', '295.3'); this.ring = mk('#e9e2d2', '295.3');
    const E = this.e, d = (k: string, cls: string, ...kids: Kids): HTMLElement => (E[k] = h('div', { class: cls }, ...kids)), t = (k: string, tag: 'b' | 'small' | 'span' | 'i' | 'kbd'): HTMLElement => (E[k] = h(tag));
    this.hud.append(h('div', { class: 'radar' }, this.radar, svg), d('streetBox', 'street', t('street', 'b'), t('area', 'span')), h('div', { class: 'money' }, t('money', 'span'), t('clock', 'small'), t('wanted', 'b')), d('goal', 'goal', t('gTitle', 'small'), t('gText', 'b'), t('gHint', 'span'), h('br'), (E.time = h('span', { class: 'time' }))),
      d('speed', 'speed', t('kmh', 'b'), h('span', {}, 'km/sa'), h('div', {}, t('sLight', 'i'), t('sHand', 'i'), t('sHealth', 'i'))), d('prompt', 'prompt', t('pKey', 'kbd'), t('pText', 'span')), d('talk', 'talk'), d('toasts', 'toasts'), d('banner', 'banner', t('bTitle', 'b'), t('bSub', 'span')), d('pin', 'pin'), d('click', 'click', 'Fareyle bakmak için ekrana tıkla'), (E.fps = h('div', { class: 'fps' })), this.stats);
    E.sLight!.textContent = 'Far'; E.sHand!.textContent = 'El freni'; for (const k of ['goal', 'speed', 'prompt', 'talk', 'pin', 'click']) E[k]!.hidden = true; E.toasts!.setAttribute('role', 'status'); E.talk!.setAttribute('aria-live', 'polite');
    this.loadBox = h('div', { class: 'loading' }, title(), this.loadText, h('div', { class: 'bar' }, this.loadBar), h('p', { class: 'foot' }, 'Masaüstü klavye ve fare gerekir · Desktop keyboard and mouse required')); root.append(this.hud, this.photoBar, this.film, this.layer, this.fadeBox, this.loadBox);
    addEventListener('keydown', (ev) => { if (!this.screen || !['ArrowDown', 'ArrowUp'].includes(ev.code)) return; const a = document.activeElement; if (a instanceof HTMLSelectElement || a instanceof HTMLInputElement) return; ev.preventDefault(); const l = [...this.layer.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = l.indexOf(a as HTMLElement); l[(i + (ev.code === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus(); });
  }
  private readonly photoBar = h('p', { class: 'photo', hidden: true, role: 'status' });
  private readonly film = h('div', { class: 'film', hidden: true });
  /** Cinematic: black bars with the name of the place; null ends it. */
  cinema(s: string | null): void { this.film.hidden = s === null; this.film.replaceChildren(h('b', {}, s ?? '')); }
  /** Help line of the photo mode; null hides it. */
  photo(s: string | null): void { this.photoBar.hidden = s === null; if (s !== null) this.photoBar.textContent = s; }
  loading(text: string, t: number): void { this.loadText.textContent = text; this.loadBar.style.width = `${Math.round(t * 100)}%`; if (t >= 1) { this.loadBox.classList.add('off'); setTimeout(() => this.loadBox.remove(), 800); } }
  fatal(msg: string): void { this.loadText.replaceChildren(h('b', {}, 'Oyun başlatılamadı.'), h('br'), h('span', { class: 'err' }, msg), h('br'), btn('Yeniden dene / Retry', () => location.reload(), 'retry')); }
  fade(on: boolean): Promise<void> { this.fadeBox.classList.toggle('on', on); return new Promise((r) => setTimeout(r, 400)); }

  /** Message that also works while a menu covers the HUD. */
  notice(s: string): void { this.toast(s, 'bad'); if (this.screen) { const p = h('p', { class: 'err', role: 'alert' }, s); this.layer.querySelector('.panel, .screen')?.append(p); setTimeout(() => p.remove(), 6000); } }
  /** The part of the interface missions may use. */
  wanted(level: number, seen: boolean): void { const w = this.e.wanted!; w.hidden = level === 0; if (w.hidden) return; this.set('wanted', '★'.repeat(level) + '☆'.repeat(5 - level)); w.classList.toggle('hot', seen); w.setAttribute('aria-label', `Aranma seviyesi ${level}`); }
  readonly stage = { wanted: (n: number, seen: boolean): void => this.wanted(n, seen), toast: (s: string, k?: 'info' | 'good' | 'bad'): void => this.toast(s, k), banner: (t: string, s: string, k: 'start' | 'done' | 'fail'): void => this.banner(t, s, k), dialogue: (l: Line | null): void => this.dialogue(l), failed: (m: Mission, why: string): void => this.onFailed(m, why), fade: (on: boolean): Promise<void> => this.fade(on) };
  onFailed: (m: Mission, why: string) => void = () => undefined;

  // ---- screens ----------------------------------------------------------------------------------------------------
  show(s: ScreenId | null, extra?: { why?: string; m?: Mission }): void {
    if (s === null) this.stack = []; else if (this.screen && s !== this.screen && ['settings', 'controls', 'about', 'missions', 'map', 'confirm'].includes(s)) this.stack.push(this.screen); this.screen = s; this.mapCanvas = null; this.layer.replaceChildren(); this.hud.hidden = s !== null || this.hudOff; if (!s) return;
    this.layer.append(this.build(s, extra)); this.layer.querySelector<HTMLElement>('button:not(:disabled), select')?.focus({ preventScroll: true });
  }
  private hudOff = true; setHud(on: boolean): void { this.hudOff = !on; this.hud.hidden = !on || this.screen !== null; }
  /** Returns false when there is no previous screen. */
  back(): boolean { const p = this.stack.pop(); if (!p) return false; this.screen = null; this.show(p); return true; }
  private build(s: ScreenId, x?: { why?: string; m?: Mission }): HTMLElement {
    const a = this.act, side = (...k: Kids): HTMLElement => h('section', { class: 'screen side' }, ...k), panel = (t: string, ...k: Kids): HTMLElement => side(h('div', { class: 'panel' }, h('h2', {}, t), ...k)), back = (): HTMLElement => h('div', { class: 'btns' }, btn('Geri', () => a.back()));
    switch (s) {
      case 'menu': return side(title(), h('p', { class: 'lead' }, 'Selim üç gündür ortada yok. Son görüldüğü yer Pendik sahili.'), h('nav', { class: 'menu', 'aria-label': 'Ana menü' }, btn('Devam Et', () => a.load(), '', !a.hasSave()), btn('Yeni Oyun', () => (a.hasSave() ? this.show('confirm') : a.newGame())), btn('Ayarlar', () => this.show('settings')), btn('Kontroller', () => this.show('controls')), btn('Hakkında', () => this.show('about'))), h('p', { class: 'foot' }, `Kurgusal bir semt, kurgusal kişiler. Fare ve klavye ile oynanır. · ${VERSION}`));
      case 'confirm': return panel('Yeni oyun', h('p', {}, 'Mevcut kaydın yerine yeni bir oyun başlayacak. Eski kaydı saklamak istersen önce dışa aktar.'), h('div', { class: 'btns' }, btn('Yeni oyunu başlat', () => a.newGame(), 'main'), btn('Kaydı dışa aktar', () => a.exportSave()), btn('Vazgeç', () => a.back())));
      case 'pause': return side(h('h2', {}, 'Duraklatıldı'), h('nav', { class: 'menu', 'aria-label': 'Duraklatma menüsü' }, btn('Devam Et', () => a.resume()), btn('Harita', () => a.openMap()), btn('Görevler', () => this.show('missions')), btn('Ayarlar', () => this.show('settings')), btn('Kontroller', () => this.show('controls')), btn('Kaydet', () => a.save()), btn('Ana Menü', () => a.toMenu())), h('p', { class: 'foot' }, 'Ana menüye dönünce oyun kaydedilir.'));
      case 'failed': return side(h('h2', {}, 'Görev başarısız'), h('p', { class: 'lead' }, `${x?.m?.title ?? ''}: ${x?.why ?? ''}`), h('nav', { class: 'menu' }, btn('Yeniden dene', () => a.retry()), btn('Görevi bırak', () => a.quitMission())));
      case 'controls': { const list = (k: [string, string][]): HTMLElement => h('dl', { class: 'keys' }, ...k.flatMap(([q, t]) => [h('dt', {}, h('kbd', {}, q)), h('dd', {}, t)])); return panel('Kontroller', h('h3', {}, 'Yaya'), list(KEYS_FOOT), h('h3', {}, 'Araçta'), list(KEYS_CAR), back()); }
      case 'about': return panel('Hakkında', h('p', {}, 'Istanbul: Two Sides, İstanbul’un iki yakasından esinlenen, sıkıştırılmış ve kurgusal bir şehirde geçen üçüncü şahıs açık dünya oyunudur. Three.js, Rapier ve TypeScript ile tarayıcı için yapıldı. Geliştiren: Muhammet Emin Akyüz.'), h('p', {}, h('a', { href: 'https://github.com/emnakyz/istanbul-two-sides', target: '_blank', rel: 'noreferrer' }, 'Kaynak kod ve geri bildirim'), ' · ', h('a', { href: 'licenses/THIRD_PARTY_NOTICES.txt', target: '_blank', rel: 'noreferrer' }, 'Lisans bildirimleri'), ` · Sürüm ${VERSION}${COMMIT && ` (${COMMIT})`}`), h('p', {}, 'Karakterler: Microsoft Rocketbox (MIT). Dokular ve gökyüzü: Poly Haven, ambientCG (CC0). Aşağıdaki modeller CC BY lisansıyla, değiştirilerek kullanıldı:'), this.credits(), back());
      case 'missions': return panel('Görevler', ...a.missions().map(({ m, state }) => h('div', { class: `mission ${state === 'locked' ? 'locked' : ''}` }, h('i', {}, { done: 'Tamamlandı', active: 'Sürüyor', open: 'Haritada işaretli', locked: 'Kilitli' }[state]), h('b', {}, `${m.no}  ${m.title}`), h('p', {}, state === 'locked' ? 'Önceki görevi tamamla.' : m.brief), h('p', {}, `Ödül: ${m.reward} ₺`))), h('div', { class: 'btns' }, ...(a.missions().some((q) => q.state === 'active') ? [btn('Görevi bırak', () => a.quitMission())] : []), btn('Geri', () => a.back())));
      case 'settings': return this.settings(panel, back);
      case 'map': return this.map();
    }
  }
  private credits(): HTMLElement { const box = h('div', { class: 'credits', tabIndex: 0 }, 'Yükleniyor…'); fetch('credits.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))).then((l: string[][]) => box.replaceChildren(...l.map(([n, by, url, lic]) => h('p', {}, h('a', { href: url!, target: '_blank', rel: 'noreferrer' }, n!), ` — ${by}, ${lic}`)))).catch((e: unknown) => { box.textContent = `Liste yüklenemedi: ${String(e)}`; }); return box; }

  private settings(panel: (t: string, ...k: Kids) => HTMLElement, back: () => HTMLElement): HTMLElement {
    const s = structuredClone(this.act.settingsNow()), g = s.graphics, sync: (() => void)[] = []; let id = 0;
    const row = (label: string, el: HTMLElement, out?: HTMLElement): HTMLElement => { el.id = `opt${id++}`; return h('div', { class: 'row' }, h('label', { htmlFor: el.id }, label), el, out ?? null); }, commit = (): void => this.act.settings(structuredClone(s));
    const pick = <T extends string | number>(label: string, get: () => T, set: (v: T) => void, opts: readonly (readonly [T, string])[], custom = true): HTMLElement => { const e = h('select', {}, ...opts.map(([v, t]) => h('option', { value: String(v) }, t))); sync.push(() => { e.value = String(get()); }); e.onchange = () => { set(opts.find(([v]) => String(v) === e.value)![0]); if (custom) g.preset = 'ozel'; commit(); sync.forEach((f) => f()); }; return row(label, e); };
    const slide = (label: string, get: () => number, set: (v: number) => void, min: number, max: number, step: number, fmt: (v: number) => string, custom = false): HTMLElement => { const o = h('output'), e = h('input', { type: 'range', min: String(min), max: String(max), step: String(step) }); sync.push(() => { e.value = String(get()); o.textContent = fmt(get()); }); e.oninput = () => { o.textContent = fmt(+e.value); }; e.onchange = () => { set(+e.value); if (custom) g.preset = 'ozel'; commit(); sync.forEach((f) => f()); }; return row(label, e, o); };
    const tick = (label: string, get: () => boolean, set: (v: boolean) => void, custom = false): HTMLElement => { const e = h('input', { type: 'checkbox' }); sync.push(() => { e.checked = get(); }); e.onchange = () => { set(e.checked); if (custom) g.preset = 'ozel'; commit(); sync.forEach((f) => f()); }; return row(label, e); };
    const full = h('input', { type: 'checkbox' }); sync.push(() => { full.checked = document.fullscreenElement !== null; }); full.onchange = () => { const p = full.checked ? document.documentElement.requestFullscreen() : document.exitFullscreen(); p.catch((e: unknown) => { this.notice(`Tam ekran açılamadı: ${String(e)}`); sync.forEach((f) => f()); }); };
    const pct = (v: number): string => `%${Math.round(v * 100)}`;
    const box = panel('Ayarlar', h('h3', {}, 'Görüntü'),
      pick<Preset>('Kalite', () => g.preset, (v) => { if (v !== 'ozel') Object.assign(g, PRESETS[v]); }, [['dusuk', 'Düşük'], ['orta', 'Orta'], ['yuksek', 'Yüksek'], ['ultra', 'Ultra'], ['ozel', 'Özel']], false),
      slide('Çözünürlük ölçeği', () => g.scale, (v) => { g.scale = v; }, 0.5, 1.25, 0.05, pct, true), pick<GraphicsSettings['shadows']>('Gölgeler', () => g.shadows, (v) => { g.shadows = v; }, [[0, 'Kapalı'], [1, 'Orta'], [2, 'Yüksek'], [3, 'Ultra']]), pick<GraphicsSettings['textures']>('Dokular (yeniden açınca)', () => g.textures, (v) => { g.textures = v; }, [[1, 'Yarım çözünürlük'], [2, 'Tam çözünürlük']]), slide('Çizim mesafesi', () => g.drawDistance, (v) => { g.drawDistance = v; }, 200, 1200, 20, (v) => `${v} m`, true),
      pick<GraphicsSettings['aa']>('Kenar yumuşatma', () => g.aa, (v) => { g.aa = v; }, [['off', 'Kapalı'], ['smaa', 'SMAA'], ['msaa', 'MSAA 4x + SMAA']]), tick('Ortam gölgelemesi (AO)', () => g.ao, (v) => { g.ao = v; }, true), tick('Işık parlaması', () => g.bloom, (v) => { g.bloom = v; }, true), slide('Yaya sayısı', () => g.peds, (v) => { g.peds = v; }, 0, 22, 1, String, true), slide('Trafik', () => g.traffic, (v) => { g.traffic = v; }, 0, 24, 1, String, true),
      tick('Kare hızına göre ölçeği uyarla', () => s.adaptive, (v) => { s.adaptive = v; }), row('Tam ekran', full), tick('FPS göster', () => s.showFps, (v) => { s.showFps = v; }), tick('Hareket efektleri', () => s.motion, (v) => { s.motion = v; }),
      h('h3', {}, 'Kontrol ve ses'), slide('Fare hassasiyeti', () => s.sensitivity, (v) => { s.sensitivity = v; }, 0.2, 3, 0.05, (v) => v.toFixed(2)), tick('Dikey ekseni ters çevir', () => s.invertY, (v) => { s.invertY = v; }), slide('Ses düzeyi', () => s.volume, (v) => { s.volume = v; }, 0, 1, 0.05, pct),
      h('h3', {}, 'Kayıt dosyası'), h('div', { class: 'btns' }, btn('Kaydı dışa aktar', () => this.act.exportSave()), btn('Kayıt içe aktar', () => file.click()), btn('Varsayılan ayarlar', () => { Object.assign(s, structuredClone(DEFAULTS)); Object.assign(g, s.graphics); s.graphics = g; commit(); sync.forEach((f) => f()); })), back());
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: () => { const f = file.files?.[0]; file.value = ''; if (!f) return; const bad = (): void => this.notice('Bu dosya geçerli bir kayıt değil. Mevcut kaydın değişmedi.'); if (f.size > 262_144) bad(); else f.text().then((t) => this.act.importSave(t)).catch(bad); } }); box.append(file); sync.forEach((f) => f()); return box;
  }

  // ---- map --------------------------------------------------------------------------------------------------------
  centreMap(x: number, z: number): void { const u = devicePixelRatio, zoom = Math.max(1.5, (innerHeight * u) / 440, (innerWidth * u) / 1100); this.mapView = { x, z, zoom }; this.clampMap(); }
  /** Keeps the drawn city filling the screen. */
  private clampMap(): void { const v = this.mapView, u = devicePixelRatio, w = (innerWidth * u) / 2 / v.zoom, q = (innerHeight * u) / 2 / v.zoom, mid = (a: number, b: number, c: number): number => (a > c ? (a + c) / 2 : Math.max(a, Math.min(c, b))); v.x = mid(MAP.x0 + w, v.x, MAP.x1 - w); v.z = mid(MAP.z0 + q, v.z, MAP.z1 - q); }
  private map(): HTMLElement {
    const c = (this.mapCanvas = h('canvas')), v = this.mapView, u = devicePixelRatio; c.width = innerWidth * u; c.height = innerHeight * u; let drag: { x: number; y: number; moved: boolean } | null = null;
    c.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; c.setPointerCapture(e.pointerId); }; c.onpointermove = (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 4) return; drag = { x: e.clientX, y: e.clientY, moved: true }; v.x -= (dx * u) / v.zoom; v.z -= (dy * u) / v.zoom; this.clampMap(); };
    c.onpointerup = (e) => { if (drag && !drag.moved) this.act.waypoint(v.x + (e.clientX * u - c.width / 2) / v.zoom, v.z + (e.clientY * u - c.height / 2) / v.zoom); drag = null; }; c.onwheel = (e) => { v.zoom = Math.max((innerWidth * u) / (MAP.x1 - MAP.x0), (innerHeight * u) / (MAP.z1 - MAP.z0), Math.min(9, v.zoom * (e.deltaY < 0 ? 1.15 : 0.87))); this.clampMap(); };
    return h('section', { class: 'screen map' }, c, h('aside', {}, h('h2', {}, 'Harita'), h('p', {}, 'Sürükle: gezin. Tekerlek: yakınlaş.'), h('p', {}, 'Tıkla: yol işareti koy. İşarete tıklarsan kalkar.'), h('div', { class: 'btns' }, btn('Kapat (M)', () => this.act.back()))));
  }
  drawMap(m: CityMap, me: { x: number; z: number; yaw: number }, b: readonly Blip[]): void { if (this.mapCanvas) m.full(this.mapCanvas, this.mapView, me, b); }

  // ---- HUD --------------------------------------------------------------------------------------------------------
  private set(k: string, v: string): void { if (this.cache.get(k) !== v) { this.cache.set(k, v); this.e[k]!.textContent = v; } }
  update(s: Hud): void {
    const E = this.e; this.set('money', `${s.money.toLocaleString('tr-TR')} ₺`); this.set('clock', s.clock); this.set('street', s.street); this.set('area', s.area); this.ring.setAttribute('stroke-dasharray', `${(221.5 * s.health) / 100} 295.3`); this.ring.setAttribute('stroke', s.health < 35 ? '#ff7a5e' : '#e9e2d2');
    E.goal!.hidden = !s.objective; this.set('gTitle', s.mission ?? 'Serbest dolaşım'); this.set('gText', s.objective); this.set('gHint', s.hint); E.time!.hidden = s.left === null; if (s.left !== null) { this.set('time', `${Math.floor(s.left / 60)}:${String(Math.floor(s.left % 60)).padStart(2, '0')}`); E.time!.classList.toggle('low', s.left < 20); }
    E.speed!.hidden = !s.car; if (s.car) { this.set('kmh', String(Math.round(s.car.kmh))); E.sLight!.classList.toggle('on', s.car.lights); E.sHand!.classList.toggle('on', s.car.hand); this.set('sHealth', `Hasar %${Math.round(100 - s.car.health)}`); E.sHealth!.classList.toggle('bad', s.car.health < 50); }
    E.prompt!.hidden = !s.prompt; if (s.prompt) { this.set('pKey', s.prompt[0]); this.set('pText', s.prompt[1]); } E.click!.hidden = !s.needClick; E.fps!.hidden = s.fps === null; if (s.fps !== null) this.set('fps', `${Math.round(s.fps)} FPS`); if (this.bannerT && performance.now() > this.bannerT) { this.bannerT = 0; E.banner!.classList.remove('on'); }
  }
  pin(x: number, y: number, label: string | null, start: boolean): void { if (this.bannerT) label = null; const p = this.e.pin!; p.hidden = label === null; if (label === null) return; this.set('pin', label); p.classList.toggle('start', start); p.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; }
  toast(s: string, kind: 'info' | 'good' | 'bad' = 'info'): void { const p = h('p', { class: kind }, s), b = this.e.toasts!; b.append(p); while (b.childElementCount > 4) b.firstElementChild!.remove(); setTimeout(() => p.remove(), 3200 + s.length * 45); }
  banner(t: string, sub: string, kind: 'start' | 'done' | 'fail'): void { this.set('bTitle', t); this.set('bSub', sub); const b = this.e.banner!; b.className = `banner on ${kind}`; this.bannerT = performance.now() + 5200; }
  dialogue(l: Line | null): void { const t = this.e.talk!; t.hidden = !l; t.replaceChildren(); if (l) t.append(h('b', { class: l[0] === 'Sen' ? 'me' : '' }, `${l[0]}: `), l[1], h('small', {}, 'E: geç')); }
}
const VERSION = String(import.meta.env.GAME_VERSION), COMMIT = String(import.meta.env.GAME_COMMIT);
const title = (): HTMLElement => h('h1', { class: 'title' }, h('img', { src: `${import.meta.env.BASE_URL}favicon.svg`, alt: '' }), h('b', {}, 'ISTANBUL'), h('span', {}, 'TWO SIDES'));
