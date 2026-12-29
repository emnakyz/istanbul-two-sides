/** Keyboard + pointer-lock mouse input with edge detection and full reset on focus loss. Touch controls speak the same language: they press keys, some of them only partly. */
export class Input {
  private readonly down = new Set<string>(); private readonly edge = new Set<string>();
  /** Keys pressed by degrees, 0…1: stick and pedals. */ private readonly part = new Map<string, number>();
  dx = 0; dy = 0; wheel = 0; enabled = false; /** Fingers are in charge: the mouse is not captured. */ touch = false;
  onLockLost: () => void = () => undefined;
  constructor(private readonly target: HTMLElement) {
    addEventListener('keydown', (e) => {
      // While playing the game owns these keys (Alt too: Alt+D would jump to the address bar); in menus they belong to the browser
      if ((['F3', 'F4', 'F8', 'F9', 'F10'].includes(e.code) && !e.altKey) || (this.enabled && (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code) || (e.altKey && e.code !== 'F4') || (e.ctrlKey && e.code === 'KeyS')))) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.edge.add(e.code); }
    });
    addEventListener('keyup', (e) => { if (this.enabled && e.code === 'AltLeft') e.preventDefault(); this.down.delete(e.code); });
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
    addEventListener('mousemove', (e) => { if (this.locked) { this.dx += clampMove(e.movementX); this.dy += clampMove(e.movementY); } });
    addEventListener('wheel', (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (!this.locked) { this.reset(); if (!this.touch) this.onLockLost(); } });
    target.addEventListener('mousedown', () => { if (this.enabled && !this.locked && !this.touch) this.lock(); });
  }
  get locked(): boolean { return document.pointerLockElement === this.target; }
  lock(): void {
    if (this.touch) return;
    // The browser rejects a request made right after ESC; the next click retries, so this is informational only.
    // Safari on tablets has no such thing at all: there a keyboard plays without the mouse.
    const p = (this.target as Partial<HTMLElement>).requestPointerLock?.() as unknown as Promise<void> | undefined;
    p?.catch?.((e: unknown) => console.info('Pointer lock postponed:', String(e)));
  }
  unlock(): void { if (this.locked) document.exitPointerLock(); }
  /** Synthetic key state for touch buttons and automated tests. */
  press(code: string, on = true): void { if (on) { if (!this.down.has(code)) this.edge.add(code); this.down.add(code); } else this.down.delete(code); }
  analog(code: string, v: number): void { if (v > 0) this.part.set(code, v); else this.part.delete(code); }
  value(c: string): number { return !this.enabled ? 0 : this.down.has(c) ? 1 : this.part.get(c) ?? 0; }
  held(...c: string[]): boolean { return c.some((k) => this.value(k) > 0); }
  hit(c: string): boolean { return this.edge.has(c); }
  axis(neg: string, pos: string): number { return this.value(pos) - this.value(neg); }
  endFrame(): void { this.edge.clear(); this.dx = this.dy = this.wheel = 0; }
  reset(): void { this.down.clear(); this.part.clear(); this.edge.clear(); this.dx = this.dy = this.wheel = 0; }
}
/** Chrome occasionally reports a huge movement on the first event after locking. */
const clampMove = (v: number): number => (Math.abs(v) > 300 ? 0 : v);
