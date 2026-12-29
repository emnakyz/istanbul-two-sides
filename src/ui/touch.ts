/** Touch controls: draws the pads and turns fingers into keys of the Input. The game itself does not know that nobody holds a keyboard. */
import type { Input } from '../core/input';
import { clamp, damp } from '../core/rng';
import { GROUPS, type Group, type TouchSettings } from '../core/settings';
import { LOCK, arrows, pace, pedal, runs, stick, turned, type Stick } from '../core/touchMath';
import { icon, type Icon } from './icons';

/** What the player is doing decides which buttons there are; `wait` while he gets in or out. */
export type Mode = 'none' | 'foot' | 'tram' | 'ferry' | 'car' | 'talk' | 'photo' | 'wait';
export interface TouchActions { pause(): void; map(): void; shoot(): void; leavePhoto(): void; /** Buttons were moved. */ moved(at: TouchSettings['at']): void }
type Finger = { k: 'key'; code: string; el: HTMLElement } | { k: 'pedal'; code: string; v: number } | { k: 'stick'; x: number; y: number; dx: number; dy: number } | { k: 'look'; x: number; y: number } | { k: 'arrows'; v: number } | { k: 'wheel'; a: number; v: number } | { k: 'drag'; g: Group; x: number; y: number; from: readonly [number, number] };

/** Size of the stick in CSS pixels at button size 1; the thumb moves this far to the rim. */
const RADIUS = 52, TURN = 2.6;
const el = (cls: string, ...kids: (Node | string)[]): HTMLDivElement => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
const button = (code: string, name: string, i: Icon, cls = ''): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.dataset.c = code; b.setAttribute('aria-label', name); b.append(icon(i)); return b; };

export class TouchControls {
  readonly root = el('pads'); mode: Mode = 'none'; private readonly fingers = new Map<number, Finger>(); private set!: TouchSettings; private mouse = 1; private editing: 'foot' | 'car' | null = null;
  private readonly now = { x: 0, y: 0 }; private steer = 0; private run = false; private latch = false; private origin: { x: number; y: number } | null = null; private prompt = ''; private bent = '';
  private readonly knob = el('knob'); private readonly rim = icon('wheel'); private readonly groups: Record<Group, HTMLElement>;
  private readonly bGas = button('KeyW', 'Gaz', 'gas', 'pedal gas'); private readonly bBrake = button('KeyS', 'Fren, geri vites', 'brake', 'pedal'); private readonly bRun = button('@run', 'Koş', 'run'); private readonly bUse = button('KeyE', 'Etkileş', 'talk', 'use'); private readonly bLights = button('KeyL', 'Farlar', 'lights'); private readonly bLeave = button('KeyF', 'Araçtan in', 'leave');
  constructor(private readonly input: Input, private readonly act: TouchActions) {
    const pad = el('arrows', icon('left'), icon('right')), wheel = el('wheel'); wheel.append(this.rim); pad.dataset.c = '@arrows'; wheel.dataset.c = '@wheel';
    this.groups = { stick: el('g stick', this.knob), steer: el('g steer', pad, wheel), act: el('g act', this.bUse, button('KeyC', 'Kamera', 'camera', 'cam'), this.bRun, button('Space', 'Zıpla', 'jump', 'jump')), drive: el('g drive', el('row', button('KeyR', 'Aracı yola al', 'reset'), this.bLights, button('KeyC', 'Kamera', 'camera'), this.bLeave), el('row', el('col', button('KeyH', 'Korna', 'horn'), button('Space', 'El freni', 'hand')), this.bBrake, this.bGas)) };
    for (const g of GROUPS) this.groups[g].dataset.g = g;
    this.root.append(...GROUPS.map((g) => this.groups[g]), el('g shots', button('ArrowLeft', 'Saati geri al', 'earlier'), button('ArrowRight', 'Saati ileri al', 'later'), button('KeyE', 'Yüksel', 'up'), button('KeyQ', 'Alçal', 'down'), button('@shoot', 'Fotoğrafı çek', 'shutter', 'jump')), el('g tops', button('@map', 'Harita', 'map', 'mapb'), button('@pause', 'Duraklat', 'pause', 'pauseb'), button('@leave', 'Fotoğraf modundan çık', 'close', 'closeb')));
    const r = this.root; r.addEventListener('pointerdown', (e) => this.down(e)); r.addEventListener('pointermove', (e) => this.move(e)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) r.addEventListener(t, (e) => this.up(e.pointerId));
    // Safari would show its magnifying glass and select text; menus on long presses likewise
    r.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); r.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => this.release()); matchMedia('(orientation: portrait)').addEventListener('change', () => this.release()); addEventListener('resize', () => this.layout());
  }
  /** `mouse`: sensitivity of the mouse, which the camera applies to everything; the fingers have their own. */
  apply(t: TouchSettings, mouse: number): void { this.set = t; this.mouse = mouse; const s = document.documentElement.style; s.setProperty('--ts', String(t.size)); s.setProperty('--to', String(t.opacity)); this.root.classList.toggle('lefty', t.lefty); this.root.dataset.steer = t.steer; this.layout(); }
  show(m: Mode): void { if (m !== this.mode && !this.editing) this.enter(m); }
  private enter(m: Mode): void { this.release(); this.mode = m; this.root.dataset.mode = m; this.bUse.hidden = true; this.prompt = ''; if (m !== 'none') this.layout(); }
  /** Shows the buttons of one kind so that they can be dragged to another place. */
  edit(on: 'foot' | 'car' | null): void { if (on === this.editing) return; this.editing = on; this.root.classList.toggle('edit', on !== null); this.enter(on ?? 'none'); this.bUse.hidden = on === null; }
  /** What can be used here (key and text as in the prompt), and what is switched on. */
  state(p: readonly [string, string] | null, lights: boolean): void {
    const k = p ? p[0] : ''; if (k !== this.prompt) { this.prompt = k; this.bUse.hidden = !k; this.bLeave.classList.toggle('hint', k === 'F' && this.mode === 'car'); if (k) { this.bUse.dataset.c = `Key${k}`; this.bUse.replaceChildren(icon(k === 'E' ? 'talk' : 'enter')); } }
    if (p) this.bUse.setAttribute('aria-label', p[1]); this.bLights.classList.toggle('on', lights);
  }
  tap(code: string): void { this.input.press(code); this.input.press(code, false); }
  /** Lets go of everything, as if all fingers had left the glass. */
  release(): void { for (const id of [...this.fingers.keys()]) this.up(id); this.now.x = this.now.y = this.steer = 0; this.latch = false; this.write(); }

  /** Moves the groups to where the player wants them, never off the screen. */
  layout(): void {
    if (!this.set) return; const w = innerWidth, h = innerHeight; for (const g of GROUPS) { const e = this.groups[g], a = this.set.at[g] ?? [0, 0]; if (!e.offsetWidth) continue; const side = e.offsetLeft + e.offsetWidth / 2 < w / 2 ? 1 : -1, x = clamp(a[0] * w * side, 4 - e.offsetLeft, w - 4 - e.offsetLeft - e.offsetWidth), y = clamp(a[1] * h, 4 - e.offsetTop, h - 4 - e.offsetTop - e.offsetHeight); e.style.transform = x || y ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` : ''; }
  }
  private get walks(): boolean { return this.mode === 'foot' || this.mode === 'tram' || this.mode === 'ferry' || this.mode === 'photo'; }
  private get radius(): number { return RADIUS * this.set.size * (Math.min(innerWidth, innerHeight) >= 600 ? 1.25 : 1); }

  private down(e: PointerEvent): void {
    if (e.button > 0 || this.mode === 'none') return; e.preventDefault(); const t = e.target as Element, b = t.closest<HTMLElement>('[data-c]'), x = e.clientX, y = e.clientY, c = b?.dataset.c ?? '', add = (f: Finger): void => { this.fingers.set(e.pointerId, f); };
    this.root.setPointerCapture(e.pointerId); // a button that disappears under the finger must not swallow its end
    if (this.editing) { const g = t.closest<HTMLElement>('[data-g]')?.dataset.g as Group | undefined; if (g) add({ k: 'drag', g, x, y, from: this.set.at[g] ?? [0, 0] }); return; }
    if (c === '@pause') this.act.pause(); else if (c === '@map') this.act.map(); else if (c === '@shoot') this.act.shoot(); else if (c === '@leave') this.act.leavePhoto(); else if (c === '@run') { this.latch = !this.latch; this.bRun.classList.toggle('on', this.latch); }
    else if (c === '@arrows') { add({ k: 'arrows', v: 0 }); this.move(e); } else if (c === '@wheel') add({ k: 'wheel', a: this.angle(b!, x, y), v: 0 });
    else if (b === this.bGas || b === this.bBrake) { add({ k: 'pedal', code: c, v: 0 }); this.move(e); }
    else if (b) { add({ k: 'key', code: c, el: b }); b.classList.add('down'); this.input.press(c); }
    else if (this.mode === 'talk') this.tap('KeyE');
    else if ((this.walks || (this.mode === 'car' && this.set.steer === 'stick')) && !this.has('stick') && (this.set.lefty ? innerWidth - x : x) < innerWidth * 0.45 && y > innerHeight * 0.28) { const r = this.radius; this.origin = { x: clamp(x, r + 8, innerWidth - r - 8), y: clamp(y, r + 8, innerHeight - r - 8) }; add({ k: 'stick', x, y, dx: x - this.origin.x, dy: y - this.origin.y }); }
    else add({ k: 'look', x, y });
  }
  private has(k: Finger['k']): boolean { for (const f of this.fingers.values()) if (f.k === k) return true; return false; }
  private angle(b: HTMLElement, x: number, y: number): number { const r = b.getBoundingClientRect(); return Math.atan2(y - r.top - r.height / 2, x - r.left - r.width / 2); }
  private move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId); if (!f) return; const x = e.clientX, y = e.clientY;
    if (f.k === 'stick') { const o = this.origin!, r = this.radius * 1.35, d = Math.hypot(x - o.x, y - o.y); if (d > r) { o.x += ((x - o.x) * (d - r)) / d; o.y += ((y - o.y) * (d - r)) / d; } /* the base follows a thumb that went too far, so that turning back is quick */ f.dx = x - o.x; f.dy = y - o.y; }
    else if (f.k === 'look') this.look(f, x, y);
    else if (f.k === 'arrows') { const r = this.groups.steer.querySelector('.arrows')!.getBoundingClientRect(); f.v = arrows(((x - r.left) / r.width) * 2 - 1); }
    else if (f.k === 'wheel') { const a = this.angle(this.groups.steer.querySelector('.wheel')!, x, y); f.v = clamp(f.v + turned(f.a, a) / LOCK, -1, 1); f.a = a; }
    else if (f.k === 'pedal') { const g = this.bGas.getBoundingClientRect(), b = this.bBrake.getBoundingClientRect(), gas = Math.abs(x - g.left - g.width / 2) < Math.abs(x - b.left - b.width / 2), r = gas ? g : b; f.code = gas ? 'KeyW' : 'KeyS'; f.v = pedal((r.bottom - y) / r.height); } // the thumb may slide from one to the other
    else if (f.k === 'drag') { const o = this.groups[f.g], side = o.offsetLeft + o.offsetWidth / 2 < innerWidth / 2 ? 1 : -1; this.set = { ...this.set, at: { ...this.set.at, [f.g]: [clamp(f.from[0] + ((x - f.x) / innerWidth) * side, -1, 1), clamp(f.from[1] + (y - f.y) / innerHeight, -1, 1)] } }; this.layout(); }
  }
  private look(f: { x: number; y: number }, x: number, y: number): void {
    const other = [...this.fingers.values()].find((q) => q.k === 'look' && q !== f) as { x: number; y: number } | undefined, px = f.x, py = f.y; f.x = x; f.y = y;
    if (other) { this.input.wheel -= (Math.hypot(x - other.x, y - other.y) - Math.hypot(px - other.x, py - other.y)) / 32; return; } // two fingers: distance of the camera
    const k = (TURN * this.set.look) / this.mouse; this.input.dx += (x - px) * k; this.input.dy += (y - py) * k;
  }
  private up(id: number): void {
    const f = this.fingers.get(id); if (!f) return; this.fingers.delete(id);
    if (f.k === 'key') { f.el.classList.remove('down'); this.input.press(f.code, false); } else if (f.k === 'stick') { this.origin = null; this.latch = false; } else if (f.k === 'drag') this.act.moved(this.set.at);
  }
  /** Once per frame: smooths stick and steering and hands everything to the Input. */
  update(dt: number): void {
    if (this.mode === 'none' || this.editing) return; let s: Stick = { x: 0, y: 0, m: 0 }, want = 0, turning = false;
    for (const f of this.fingers.values()) if (f.k === 'stick') s = stick(f.dx, f.dy, this.radius); else if (f.k === 'arrows' || f.k === 'wheel') { want = f.v; turning = true; }
    const n = this.now, soft = (a: number, b: number, r: number): number => { const v = damp(a, b, r, dt); return Math.abs(v - b) < 0.01 ? b : v; }; n.x = soft(n.x, s.x, 24); n.y = soft(n.y, s.y, 24);
    if (this.mode === 'car') { if (this.set.steer === 'stick') want = s.x; this.steer = soft(this.steer, want, turning && this.set.steer === 'wheel' ? 40 : 12); }
    this.write();
  }
  private write(): void {
    const i = this.input, n = this.now, m = Math.min(1, Math.hypot(n.x, n.y)), walk = this.walks, run = walk && this.mode !== 'photo' && m > 0 && (this.latch || runs(m, this.run)), k = !walk || m < 0.01 ? 0 : (this.mode === 'photo' ? m : pace(m, run)) / m, x = this.mode === 'car' ? this.steer : n.x * k, y = n.y * k;
    if (run !== this.run) { this.run = run; i.press('ShiftLeft', run); } this.bRun.classList.toggle('on', run || this.latch);
    i.analog('KeyD', x); i.analog('KeyA', -x); let gas = 0, brake = 0; for (const f of this.fingers.values()) if (f.k === 'pedal') { if (f.code === 'KeyW') gas = Math.max(gas, f.v); else brake = Math.max(brake, f.v); }
    i.analog('KeyW', this.mode === 'car' ? gas : -y); i.analog('KeyS', this.mode === 'car' ? brake : y); this.bGas.style.setProperty('--v', String(gas)); this.bBrake.style.setProperty('--v', String(brake)); this.draw();
  }
  private draw(): void {
    const o = this.origin, g = this.groups.stick, r = this.radius, now = `${o ? `${o.x.toFixed(0)},${o.y.toFixed(0)}` : ''}|${this.now.x.toFixed(2)},${this.now.y.toFixed(2)}|${this.steer.toFixed(2)}`; if (now === this.bent) return; this.bent = now;
    g.classList.toggle('live', !!o); if (o) g.style.transform = `translate(${(o.x - g.offsetLeft - g.offsetWidth / 2).toFixed(1)}px, ${(o.y - g.offsetTop - g.offsetHeight / 2).toFixed(1)}px)`; else if (!this.editing) this.layout();
    this.knob.style.transform = `translate(${(this.now.x * r * 0.8).toFixed(1)}px, ${((this.mode === 'car' ? 0 : this.now.y) * r * 0.8).toFixed(1)}px)`; this.rim.style.transform = `rotate(${(this.steer * LOCK).toFixed(3)}rad)`;
  }
}
