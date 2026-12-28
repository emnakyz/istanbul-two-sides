/** Clear → cloudy → light rain. One scalar drives clouds, wet ground, streaks and sound. */
import * as THREE from 'three';
import { damp, smoothstep } from '../core/rng';
import { G } from './materials';
import type { Sky } from './sky';

const N = 16000, BOX = new THREE.Vector3(30, 18, 30);
export class Weather {
  /** 0 clear, 0.5 cloudy, 1 rain. */
  target = 0; value = 0; rain = 0; private wet = 0; private readonly streaks: THREE.LineSegments; private readonly mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Object3D) {
    const p = new Float32Array(N * 6), e = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const x = Math.random() * BOX.x, y = Math.random() * BOX.y, z = Math.random() * BOX.z; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: { uTime: G.uTime, uCam: { value: new THREE.Vector3() }, uBox: { value: BOX }, uRain: { value: 0 }, uColor: { value: new THREE.Color() } },
      // Drops live in a box that wraps around the camera, so a fixed set of lines covers the whole city
      vertexShader: `attribute float aEnd; uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; varying float vA;
        void main() { float sp = 8.5 + fract(position.x * 7.31) * 2.5; vec3 q = position; q.y -= uTime * sp; q.x += uTime * 0.9; vec3 lo = uCam - uBox * 0.5; q = lo + mod(q - lo, uBox); q += aEnd * vec3(-0.035, 0.3 + 0.16 * fract(position.z * 5.17), 0.0);
          float d = distance(q, uCam); vA = smoothstep(1.2, 4.0, d) * smoothstep(15.0, 7.0, d) * (1.0 - aEnd * 0.7); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
      fragmentShader: 'uniform float uRain; uniform vec3 uColor; varying float vA; void main() { gl_FragColor = vec4(uColor, vA * uRain * 0.2); }',
    });
    this.streaks = new THREE.LineSegments(g, this.mat); this.streaks.frustumCulled = false; this.streaks.renderOrder = 1500; this.streaks.visible = false; this.streaks.name = 'rain'; scene.add(this.streaks);
  }
  /** No drops where the camera has a roof over it. */
  shelter(on: boolean): void { if (on) this.streaks.visible = false; }
  /** Jump to the target without a transition (loading, mission start behind a fade). */
  snap(): void { this.value = this.target; this.wet = smoothstep(0.6, 1, this.value); }
  update(dt: number, sky: Sky, cam: THREE.Vector3): void {
    this.value += Math.max(-dt / 45, Math.min(dt / 30, this.target - this.value)); this.rain = smoothstep(0.6, 1, this.value);
    this.wet = damp(this.wet, this.rain, this.rain > this.wet ? 0.12 : 0.018, dt); // streets soak in seconds and dry over minutes
    G.uWet.value = this.wet; G.uRain.value = this.rain; sky.cloud = smoothstep(0, 0.62, this.value) * 0.62 + smoothstep(0.5, 0.85, this.value) * 0.38; // closed before the first drop falls
    this.streaks.visible = this.rain > 0.02; const u = this.mat.uniforms; u.uRain!.value = this.rain; (u.uCam!.value as THREE.Vector3).copy(cam); (u.uColor!.value as THREE.Color).copy(sky.state.fog).multiplyScalar(1.5).addScalar(0.035);
  }
}
