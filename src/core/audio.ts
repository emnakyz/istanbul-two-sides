/** Small synthesised soundscape (no sample files): engine, tyres, impacts, footsteps, horn, sea and city air. */
import { clamp, damp } from './rng';

export class Sound {
  /** The one sound system, so that the police can drive the siren without wiring through the entry point. */
  static current: Sound | null = null; private sirenG: GainNode | null = null;
  siren(gain: number): void { const c = this.ctx; if (!c) return; if (!this.sirenG) { if (gain <= 0) return; const o = c.createOscillator(), w = c.createOscillator(), depth = c.createGain(), g = c.createGain(); o.type = 'square'; o.frequency.value = 760; w.type = 'square'; w.frequency.value = 1.1; depth.gain.value = 160; w.connect(depth).connect(o.frequency); g.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; o.connect(f).connect(g).connect(this.master); o.start(); w.start(); this.sirenG = g; } this.sirenG.gain.setTargetAtTime(gain * 0.07, c.currentTime, 0.1); }
  private ctx: AudioContext | null = null; private master!: GainNode; private eng: { o: OscillatorNode; p: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null; private skid!: GainNode; private sea!: GainNode; private air!: GainNode; private rain!: GainNode; /** Hollow rumble and fans of a tunnel, and its echo of everything else: plugged in only while there is one. */ private rumble!: GainNode; private fans!: GainNode; private echo: { c: ConvolverNode; g: GainNode } | null = null; private echoing = false; private horn!: GainNode; private noise!: AudioBuffer; private rpm = 0.2; private vol = 0.7; private step = 0;
  /** Browsers only allow audio after a user gesture. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume(); return; }
    Sound.current = this; const c = (this.ctx = new AudioContext()), n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = b; }
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    const loop = (type: BiquadFilterType, freq: number, q: number): GainNode => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.master); s.start(0, Math.random()); return g; };
    this.skid = loop('bandpass', 1500, 3); this.sea = loop('lowpass', 420, 0.3); this.air = loop('lowpass', 160, 0.2); this.rain = loop('highpass', 2400, 0.2); this.rumble = loop('lowpass', 88, 0.7); this.fans = loop('bandpass', 235, 1.4);
    const o = c.createOscillator(), p = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; p.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; o.connect(f); p.connect(f); f.connect(g).connect(this.master); o.start(); p.start(); this.eng = { o, p, f, g };
    this.horn = c.createGain(); this.horn.gain.value = 0; for (const hz of [392, 494]) { const h = c.createOscillator(); h.type = 'square'; h.frequency.value = hz; const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1400; h.connect(l).connect(this.horn); h.start(); } this.horn.connect(this.master);
  }
  /** Two seconds of fading noise, the low part longest: what bare walls make of a sound. */
  private hall(c: AudioContext): { c: ConvolverNode; g: GainNode } {
    const n = Math.floor(c.sampleRate * 2.1), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let low = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, w = Math.random() * 2 - 1; low = low * 0.86 + w * 0.14; d[i] = (w * Math.exp(-t * 6.5) * 0.5 + low * 1.7 * Math.exp(-t * 2.3)) * Math.min(1, t * 90); } }
    const conv = c.createConvolver(), g = c.createGain(); conv.buffer = b; g.gain.value = 0; conv.connect(g).connect(c.destination); return { c: conv, g };
  }
  private reverb(k: number): void {
    const c = this.ctx!; if (k > 0.01 && !this.echoing) { this.echo ??= this.hall(c); this.master.connect(this.echo.c); this.echoing = true; }
    if (!this.echo) return; this.echo.g.gain.setTargetAtTime(k * 0.55, c.currentTime, 0.12); if (k <= 0.01 && this.echoing && this.echo.g.gain.value < 0.004) { this.master.disconnect(this.echo.c); this.echoing = false; }
  }
  /** In the background no frame comes that could turn the engine and the sea down. */
  sleep(): void { if (this.ctx?.state === 'running') void this.ctx.suspend(); }
  volume(v: number): void { this.vol = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  private burst(freq: number, q: number, gain: number, len: number): void { const c = this.ctx; if (!c || gain < 0.005) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 1.5, len); }
  impact(dv: number): void { const k = clamp(dv / 14, 0.1, 1); this.burst(190, 0.7, k * 1.6, 0.35); this.burst(1700, 0.8, k * 0.5, 0.2); }
  beep(on: boolean, gain = 0.09): void { if (this.ctx) this.horn.gain.setTargetAtTime(on ? gain : 0, this.ctx.currentTime, 0.015); }
  /** Horn of another car, quieter with distance. */
  far(dist: number): void { if (!this.ctx) return; const g = clamp(0.05 - dist * 0.0006, 0, 0.05), t = this.ctx.currentTime; this.horn.gain.setTargetAtTime(g, t, 0.02); this.horn.gain.setTargetAtTime(0, t + 0.32, 0.03); }
  /** Foot gong of the old tram: two strokes on a small bell. */
  gong(dist: number): void {
    const c = this.ctx; if (!c || dist > 90) return;
    for (const d of [0, 0.24]) for (const [hz, a, len] of [[1180, 0.05, 0.9], [2790, 0.022, 0.45], [4310, 0.01, 0.2]] as const) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + d; o.frequency.value = hz; g.gain.setValueAtTime(a * (1 - dist / 90) ** 2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(this.master); o.start(t); o.stop(t + len); }
  }
  /** Steam horn of a ferry: one long, low chord. */
  ship(dist: number): void {
    const c = this.ctx; if (!c || dist > 600) return; const t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520 - dist * 0.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * (1 - dist / 600) ** 2, t + 0.18); g.gain.setValueAtTime(0.16 * (1 - dist / 600) ** 2, t + 1.9); g.gain.linearRampToValueAtTime(0, t + 2.5); f.connect(g).connect(this.master);
    for (const hz of [98, 123.5, 147]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + 2.6); }
  }
  update(dt: number, s: { paused: boolean; car: { speed: number; top: number; throttle: number; slip: number } | null; walk: number; coast: number; rain: number; /** 0…1: how far a tunnel closes off the city. */ tunnel?: number }): void {
    const c = this.ctx; if (!c || !this.eng) return; const t = c.currentTime, on = s.paused ? 0 : 1, car = s.car, inside = s.tunnel ?? 0, open = 1 - inside * 0.94;
    if (s.paused) this.siren(0);
    if (car) { const v = Math.abs(car.speed), gears = [0, 6, 12, 19, 27, 99], g = gears.findIndex((q) => v < q), lo = gears[g - 1] ?? 0, hi = Math.min(gears[g]!, 42), want = 0.22 + clamp((v - lo * 0.55) / (hi - lo * 0.55), 0, 1) * 0.7 + (v < 1 ? car.throttle * 0.25 : 0); this.rpm = damp(this.rpm, want, 7, dt); }
    const hz = 26 + this.rpm * 105; this.eng.o.frequency.setTargetAtTime(hz, t, 0.03); this.eng.p.frequency.setTargetAtTime(hz * 0.5, t, 0.03); this.eng.f.frequency.setTargetAtTime(160 + this.rpm * 700 + (car?.throttle ?? 0) * 350, t, 0.05); this.eng.g.gain.setTargetAtTime(car ? on * (0.05 + this.rpm * 0.05 + car.throttle * 0.04) : 0, t, 0.08);
    this.skid.gain.setTargetAtTime(car ? on * clamp((car.slip - 2.2) * 0.09, 0, 0.3) : 0, t, 0.05); this.reverb(on * inside); this.rumble.gain.setTargetAtTime(on * inside * (0.62 + (car ? Math.min(0.35, Math.abs(car.speed) * 0.014) : 0)), t, 0.25); this.fans.gain.setTargetAtTime(on * inside * (0.05 + 0.02 * Math.sin(t * 0.31)), t, 0.5); this.sea.gain.setTargetAtTime(on * open * clamp(1 - s.coast / 75, 0, 1) * (0.14 + Math.sin(t * 0.55) * 0.05), t, 0.4); this.air.gain.setTargetAtTime(on * open * 0.16, t, 0.4); this.rain.gain.setTargetAtTime(on * open * s.rain * (car ? 0.05 : 0.11), t, inside > 0 ? 0.25 : 0.6);
    if (s.walk > 0.6 && on) { this.step += dt * (1.1 + s.walk * 0.36); if (this.step > 0.72) { this.step = 0; this.burst(330 + Math.random() * 120, 1.1, 0.05 + s.walk * 0.016, 0.075); } }
  }
}
