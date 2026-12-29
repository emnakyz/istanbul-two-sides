import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { GraphicsSettings } from '../core/settings';
import { patch } from './materials';
import { HAZE, type Sky } from './sky';

/** Height/distance fog with sun in-scattering, exposure, ACES tone curve, colour grade and vignette in one pass. */
class AtmosphereGrade extends Effect {
  constructor(private readonly cam: THREE.PerspectiveCamera) {
    super('AtmosphereGrade', /* glsl */ `
      uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uSun; uniform vec3 uFog; uniform vec3 uGlow;
      uniform float uDensity; uniform float uLow; uniform float uExposure; uniform float uSat; uniform float uVig;
      ${HAZE}
      vec3 aces(vec3 v) {
        const mat3 i = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 o = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        v = i * v; vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return clamp(o * (a / b), 0.0, 1.0);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        if (depth < 1.0) {
          vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0); v.xyz /= v.w;
          vec3 w = mat3(uCamWorld) * v.xyz; float d = length(w); vec3 r = w / max(d, 1e-4); float y0 = uCamWorld[3].y;
          // Analytic integral of an exponential height falloff along the view ray.
          float k = 0.0065, dy = r.y * d; float h = exp(-k * max(y0, 0.0)) * (abs(dy) > 0.01 ? (1.0 - exp(-k * dy)) / (k * dy) : 1.0);
          float f = 1.0 - exp(-uDensity * 0.00095 * d * clamp(h, 0.0, 3.0));
          vec3 fc = haze(r, uFog, uGlow, uSun, uLow);
          c = mix(c, fc, clamp(f, 0.0, 0.985));
        }
        c = aces(c * uExposure * 1.55);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);
        c += (1.0 - smoothstep(0.0, 0.35, l)) * vec3(-0.0015, 0.0008, 0.0042);   // slightly cool shadows
        vec2 q = uv - 0.5; c *= 1.0 - uVig * dot(q, q) * 0.9;
        outputColor = vec4(max(c, 0.0), inputColor.a);
      }`, {
      attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, THREE.Uniform>([
        ['uInvProj', new THREE.Uniform(new THREE.Matrix4())], ['uCamWorld', new THREE.Uniform(new THREE.Matrix4())], ['uSun', new THREE.Uniform(new THREE.Vector3(0, 1, 0))],
        ['uFog', new THREE.Uniform(new THREE.Color())], ['uGlow', new THREE.Uniform(new THREE.Color())], ['uDensity', new THREE.Uniform(1)], ['uLow', new THREE.Uniform(0)],
        ['uExposure', new THREE.Uniform(1)], ['uSat', new THREE.Uniform(1.04)], ['uVig', new THREE.Uniform(0.38)],
      ]),
    });
  }
  sync(sky: Sky, boost: number): void {
    const u = this.uniforms;
    (u.get('uInvProj')!.value as THREE.Matrix4).copy(this.cam.projectionMatrixInverse);
    (u.get('uCamWorld')!.value as THREE.Matrix4).copy(this.cam.matrixWorld);
    (u.get('uSun')!.value as THREE.Vector3).copy(sky.sunDir);
    (u.get('uFog')!.value as THREE.Color).copy(sky.state.fog); (u.get('uGlow')!.value as THREE.Color).copy(sky.state.glow);
    u.get('uDensity')!.value = sky.state.density; u.get('uLow')!.value = sky.state.low; u.get('uExposure')!.value = sky.state.exposure * boost;
  }
}

/** Owns the WebGL renderer, camera, cascaded sun shadows and the post chain. */
export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 4200);
  readonly gpu: string;
  readonly info = { calls: 0, tris: 0 };
  private csm: CSM | null = null;
  private composer!: EffectComposer; private grade!: AtmosphereGrade;
  private readonly known = new Set<THREE.Material>();
  private g!: GraphicsSettings;
  boost = 1; /** Neither sun nor sky here: the shadow maps rest. */ dark = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.scene.matrixAutoUpdate = this.scene.matrixWorldAutoUpdate = false; // render() updates once, not every pass
    const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    addEventListener('resize', () => this.resize());
  }
  /** Apply quality settings; adjusts shadows and rebuilds the post chain. */
  configure(g: GraphicsSettings): void {
    this.g = g;
    this.renderer.shadowMap.enabled = g.shadows > 0;
    // Always three cascades: changing the count would recompile every material in the city
    const size = [1024, 1280, 2048, 3072, 1024][g.shadows]!, far = [110, 120, 240, 320, 70][g.shadows]!;
    if (!this.csm) {
      this.csm = new CSM({ camera: this.camera, parent: this.scene, cascades: 3, maxFar: far, mode: 'custom', shadowMapSize: size, lightDirection: new THREE.Vector3(0, -1, 0), lightIntensity: 1, lightNear: 1, lightFar: 900, lightMargin: 260,
        customSplitsCallback: (_n: number, _near: number, f: number, out: number[]) => { out.push(...(f > 150 ? [16 / f, 66 / f, 1] : [12 / f, 40 / f, 1])); } });
      this.csm.fade = true; for (const m of this.known) this.hookCsm(m);
    }
    this.csm.maxFar = far;
    this.csm.lights.forEach((l, i) => { l.castShadow = true; l.shadow.normalBias = [0.03, 0.08, 0.3][i]!; l.shadow.bias = -0.00012 * (i + 1); l.shadow.radius = 1.6; if (l.shadow.mapSize.x !== size) { l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; } });
    for (const s of this.stale) s.n = 99;
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: g.aa === 'msaa' ? 4 : 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (g.ao) {
      const ao = new N8AOPostPass(this.scene, this.camera, innerWidth, innerHeight), c = ao.configuration;
      c.aoRadius = 2.2; c.distanceFalloff = 1; c.intensity = 2.1; c.gammaCorrection = false; c.halfRes = g.preset !== 'ultra'; c.depthAwareUpsampling = true;
      ao.autoDetectTransparency = false; c.transparencyAware = false; // would draw the whole scene two more times
      c.aoSamples = g.preset === 'ultra' ? 16 : 12; c.denoiseSamples = 6; c.denoiseRadius = 8; c.color = new THREE.Color(0.02, 0.025, 0.04);
      // N8AO samples in a loop after an early return: ask for level 0, else the D3D compiler warns about undefined derivatives
      const blur = (ao as unknown as { poissonBlurQuad: { material: THREE.ShaderMaterial } }).poissonBlurQuad.material; blur.fragmentShader = blur.fragmentShader.replace(/texture2D\((tDiffuse|sceneDepth), uv \+ offset\)/g, 'textureLod($1, uv + offset, 0.0)');
      this.composer.addPass(ao);
    }
    this.grade = new AtmosphereGrade(this.camera);
    const fx: Effect[] = [];
    if (g.bloom) fx.push(new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.6, luminanceSmoothing: 0.5, intensity: 0.32, radius: 0.7 }));
    this.composer.addPass(new EffectPass(this.camera, ...fx, this.grade));
    if (g.aa !== 'off') this.composer.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: g.preset === 'ultra' ? SMAAPreset.ULTRA : SMAAPreset.HIGH })));
    this.camera.far = g.drawDistance >= 900 ? 4200 : 3200;
    this.resize();
  }
  private hookCsm(m: THREE.Material): void {
    if (!this.csm || !(m instanceof THREE.MeshStandardMaterial)) return;
    const own = m.onBeforeCompile; // our patch dispatcher
    this.csm.setupMaterial(m);
    const csmHook = m.onBeforeCompile;
    m.onBeforeCompile = own;
    m.userData.csm = csmHook;
    m.needsUpdate = true;
  }
  /** Every lit material must pass through here once, otherwise it receives all cascade lights at once. */
  register(root: THREE.Object3D): void {
    root.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(mm) ? mm : mm ? [mm] : []) this.registerMaterial(m);
    });
  }
  registerMaterial(m: THREE.Material): void {
    if (this.known.has(m)) return;
    this.known.add(m); if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; // glass: one draw instead of back and front
    if (m instanceof THREE.MeshStandardMaterial) patch(m, 'csm', (s) => (m.userData.csm as ((s: unknown, r: unknown) => void) | undefined)?.(s, this.renderer));
    this.hookCsm(m);
  }
  resize(): void {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio((this.g?.scale ?? 1) * (this.dynamic ?? 1) * Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(w, h); this.composer?.setSize(w, h); this.csm?.updateFrustums();
  }
  /** Extra factor of the adaptive resolution. */
  dynamic = 1; setDynamic(k: number): void { this.dynamic = k; this.resize(); }
  /** Compiles all scene programs in parallel, without blocking the page. */
  async compile(): Promise<void> {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.renderer.setRenderTarget(t); // same output encoding as the post chain
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
      // What the first sight of a boat or a tree would otherwise wait for in the middle of the game: the program’s variables and the textures
      for (const p of this.renderer.info.programs ?? []) p.getUniforms();
      const seen = new Set<unknown>(); this.scene.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat()) for (const t of Object.values(m)) if (t instanceof THREE.Texture && !seen.has(t)) { seen.add(t); this.renderer.initTexture(t); } });
    } finally { this.renderer.setRenderTarget(null); t.dispose(); }
  }
  private readonly stale = [0, 1, 2].map(() => ({ n: 99, p: new THREE.Vector3(), q: new THREE.Quaternion() }));
  /** Far cascades are refreshed every 2nd/4th frame, sooner when the camera moves, and not both in one frame unless it turns fast. */
  private refreshShadows(): void {
    let busy = false; this.csm!.lights.forEach((l, i) => {
      const s = this.stale[i]!, sh = l.shadow; if (this.dark) { sh.autoUpdate = sh.needsUpdate = false; s.n = 99; return; } if (i === 0) { sh.autoUpdate = true; return; }
      const turn = s.q.angleTo(this.camera.quaternion), due = ++s.n >= (i === 1 ? 2 : 4) || s.p.distanceTo(this.camera.position) > i * 0.7 || turn > 0.012 * i;
      sh.autoUpdate = false; if (due && (!busy || s.n > 5 || turn > 0.08)) { busy = true; sh.needsUpdate = true; s.n = 0; s.p.copy(this.camera.position); s.q.copy(this.camera.quaternion); }
    });
  }
  render(sky: Sky, dt: number): void {
    this.camera.updateMatrixWorld();
    const csm = this.csm!;
    csm.lightDirection.copy(sky.sunDir).negate();
    for (const l of csm.lights) { l.color.copy(sky.state.color); l.intensity = sky.state.sun; }
    csm.update(); this.scene.updateMatrixWorld(); this.refreshShadows();
    this.grade.sync(sky, this.boost);
    this.renderer.info.reset();
    this.composer.render(dt);
    this.info.calls = this.renderer.info.render.calls; this.info.tris = this.renderer.info.render.triangles;
  }
  get resolution(): string { const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()); return `${v.x}x${v.y}`; }
}
