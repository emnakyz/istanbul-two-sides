import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Governor, LADDER, TARGET, defaultsFor, firstPreset, kindOf, settingsFor, type Caps } from '../../src/core/device';
import { Input } from '../../src/core/input';
import { DEFAULTS, MOBILE_PRESETS, PRESETS, sanitizeSettings } from '../../src/core/settings';
import { arrows, pace, pedal, runs, stick, turned } from '../../src/core/touchMath';
import { MISSIONS } from '../../src/gameplay/missions';
import { touchText } from '../../src/ui/touchText';

const gl = { gpu: 'x', texture: 8192, layers: 2048, vertexUniforms: 256, varyings: 31, hdr: true, extensions: [] };
const caps = (o: Partial<Caps>): Caps => ({ coarse: true, touch: true, side: 390, ratio: 3, memory: 8, cores: 8, gl, ...o });

describe('desktop quality', () => {
  // The owner’s rule: support for phones never changes what a desktop shows. These are the values of version 2.4.0
  it('keeps every value of the four desktop presets and the defaults', () => {
    expect(JSON.stringify(PRESETS)).toBe('{"dusuk":{"preset":"dusuk","scale":0.7,"shadows":1,"ao":false,"bloom":false,"aa":"off","drawDistance":260,"textures":1,"peds":8,"traffic":8},"orta":{"preset":"orta","scale":0.85,"shadows":1,"ao":true,"bloom":true,"aa":"smaa","drawDistance":420,"textures":2,"peds":12,"traffic":11},"yuksek":{"preset":"yuksek","scale":1,"shadows":2,"ao":true,"bloom":true,"aa":"smaa","drawDistance":700,"textures":2,"peds":18,"traffic":15},"ultra":{"preset":"ultra","scale":1,"shadows":3,"ao":true,"bloom":true,"aa":"msaa","drawDistance":1000,"textures":2,"peds":22,"traffic":18}}');
    expect(DEFAULTS).toMatchObject({ graphics: PRESETS.yuksek, sensitivity: 1, invertY: false, showFps: false, motion: true, volume: 0.7, adaptive: false });
  });
  it('is what every device with a mouse gets, also one with a touch screen', () => { for (const c of [caps({ coarse: false }), caps({ coarse: false, touch: false, memory: 2, cores: 2 })]) { expect(kindOf(c)).toBe('desktop'); expect(defaultsFor(c)).toEqual(DEFAULTS); expect(settingsFor(null, c)).toEqual(DEFAULTS); } });
});
describe('device', () => {
  it('tells phone and tablet by the shorter side of the screen', () => { expect(kindOf(caps({}))).toBe('phone'); expect(kindOf(caps({ side: 768 }))).toBe('tablet'); });
  it('starts carefully', () => { expect(firstPreset(caps({ memory: 2 }))).toBe('m-dusuk'); expect(firstPreset(caps({ memory: 6 }))).toBe('m-orta'); expect(firstPreset(caps({}))).toBe('m-yuksek'); expect(firstPreset(caps({ memory: null, cores: 6 }))).toBe('m-orta'); expect(firstPreset(caps({ side: 800 }))).toBe('t-yuksek'); expect(firstPreset(caps({ side: 820, memory: null }))).toBe('t-denge'); });
  it('gives a phone with settings of an older version its own quality and keeps the rest', () => { const s = settingsFor({ graphics: PRESETS.ultra, volume: 0.2 }, caps({})); expect(s.graphics).toEqual(MOBILE_PRESETS['m-yuksek']); expect(s).toMatchObject({ volume: 0.2, adaptive: true }); });
  it('keeps what the player chose on the phone, and does not carry it to a desktop', () => { const own = sanitizeSettings({ graphics: MOBILE_PRESETS['m-dusuk'], touch: {} }); expect(settingsFor(own, caps({}))).toEqual(own); expect(settingsFor(own, caps({ coarse: false })).graphics).toEqual(PRESETS.yuksek); });
  it('bounds the touch settings', () => { expect(sanitizeSettings({ control: 'x', touch: { size: 9, opacity: -1, steer: 'legs', at: { stick: [5, 0.1], act: ['a', 1], evil: [1, 1] } } })).toMatchObject({ control: 'auto', touch: { size: 1.4, opacity: 0.3, steer: 'buttons', at: { stick: [1, 0.1], act: [0, 1] } } }); });
});
describe('governor', () => {
  const run = (start: 'm-orta' | 'm-yuksek', ms: (scale: number, preset: string) => number, seconds: number): { g: Governor; log: string[] } => { const log: string[] = [], g = new Governor(start, LADDER.phone, (p, s) => log.push(`${p} ${s}`)); for (let t = 0; t < seconds * 1000;) { const f = ms(g.scale, g.preset); g.feed(f); t += f; } return { g, log }; };
  it('leaves a device alone that reaches its target', () => { expect(run('m-orta', () => 1000 / TARGET['m-orta'], 120).log).toEqual([]); });
  it('ignores single long frames', () => { let n = 0; expect(run('m-orta', () => (++n % 20 ? 27 : 200), 120).log).toEqual([]); });
  it('lowers the resolution first, then the profile, and does not come back to it', () => { const { log } = run('m-yuksek', (s, p) => (p === 'm-yuksek' ? 60 * s : 20), 600); expect(log.slice(0, 4)).toEqual(['m-yuksek 0.9', 'm-yuksek 0.8', 'm-yuksek 0.7', 'm-orta 1']); expect(log.slice(4)).toEqual([]); });
  it('takes back a step that did not help: a phone that saves power', () => { const { g, log } = run('m-yuksek', () => 33.4, 100); expect(log).toEqual(['m-yuksek 0.9', 'm-yuksek 1']); expect(g.scale).toBe(1); });
  it('rises after a long good time only', () => { expect(run('m-orta', () => 16.7, 50).log).toEqual([]); expect(run('m-orta', () => 16.7, 80).log).toEqual(['m-yuksek 1']); });
});
describe('touch maths', () => {
  it('stick: dead zone, even way to the rim, direction kept', () => { expect(stick(5, 0, 52).m).toBe(0); expect(stick(0, -200, 52)).toEqual({ x: 0, y: -1, m: 1 }); const s = stick(20, 20, 52); expect(s.x).toBeCloseTo(s.y); expect(s.m).toBeGreaterThan(0.4); expect(s.m).toBeLessThan(0.6); });
  it('running has a threshold that does not flicker', () => { expect([runs(0.9, false), runs(0.96, false), runs(0.85, true), runs(0.7, true)]).toEqual([false, true, true, false]); expect([pace(0, false), pace(0.8, false), pace(1, true)]).toEqual([0, 1, 1]); expect(pace(0.1, false)).toBeLessThan(0.5); });
  it('arrows, pedals and wheel', () => { expect([arrows(-1), arrows(0.05), arrows(0.7)]).toEqual([-1, 0, 1]); expect([pedal(0), pedal(0.7), pedal(2)]).toEqual([0.4, 1, 1]); expect(turned(3.1, -3.1)).toBeCloseTo(0.083, 2); });
  it('no mission hint names a key on a touch screen', () => { for (const m of MISSIONS) for (const s of m.steps) for (const t of [s.hint ?? '', s.text]) expect(touchText(t)).not.toMatch(/\b[A-Z]\b (ile|gaz|fren)|WASD|Shift|A\/D/); });
});
describe('input', () => {
  const on: Record<string, ((e: unknown) => void)[]> = {}; let i: Input; const fire = (t: string, e: object = {}): void => on[t]?.forEach((f) => f({ preventDefault: () => undefined, ...e }));
  beforeEach(() => { for (const k of Object.keys(on)) delete on[k]; const add = (t: string, f: (e: unknown) => void): void => { (on[t] ??= []).push(f); }; vi.stubGlobal('addEventListener', add); vi.stubGlobal('document', { addEventListener: add, hidden: false, pointerLockElement: null }); i = new Input({ addEventListener: add } as unknown as HTMLElement); i.enabled = true; return () => vi.unstubAllGlobals(); });
  it('a keyboard gives whole values only, as before', () => {
    fire('keydown', { code: 'KeyW' }); fire('keydown', { code: 'ShiftLeft' }); fire('keydown', { code: 'Space' }); expect([i.value('KeyW'), i.axis('KeyS', 'KeyW'), i.held('ShiftLeft', 'ShiftRight'), i.held('Space'), i.hit('Space')]).toEqual([1, 1, true, true, true]);
    fire('keydown', { code: 'KeyS' }); expect(i.axis('KeyS', 'KeyW')).toBe(0); fire('keyup', { code: 'KeyW' }); expect([i.axis('KeyS', 'KeyW'), i.held('KeyW')]).toEqual([-1, false]); i.enabled = false; expect([i.held('KeyS'), i.axis('KeyS', 'KeyW')]).toEqual([false, 0]);
  });
  it('a stick gives partial values, never a key press', () => { i.analog('KeyD', 0.4); expect([i.axis('KeyA', 'KeyD'), i.held('KeyD'), i.hit('KeyD'), i.held('ShiftLeft')]).toEqual([0.4, true, false, false]); i.analog('KeyD', -0.2); expect(i.held('KeyD')).toBe(false); });
  it('losing the focus lets go of everything', () => { i.analog('KeyW', 0.7); i.press('Space'); fire('blur'); expect([i.value('KeyW'), i.held('Space'), i.hit('Space')]).toEqual([0, false, false]); });
});
