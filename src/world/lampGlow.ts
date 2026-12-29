/** Pools of light on the ground under street lamps and in front of cars. Only eight lamps are real lights; the rest brighten what is already drawn below them, in one draw call. */
import * as THREE from 'three';
import type { Lamp } from './dress';

const SIZE = 19, CAP = 512;
/** A car with its lights on. */
export interface CarLights { pos: THREE.Vector3; quat: THREE.Quaternion; info: { length: number; headlights: readonly (readonly [number, number, number])[] }; /** 1 in the dark, less while there is daylight. */ on: number }
const P = new THREE.Vector3(), DISC = new THREE.Vector3(0.5, 0.5, 1), S = new THREE.Vector3(6.5, 1, 15), M = new THREE.Matrix4();
export class LampGlow {
  private readonly mesh: THREE.InstancedMesh; /** A shining disc on every headlamp: in some models the lamp itself stays dark. */ private readonly discs: THREE.InstancedMesh; private readonly at = new Map<Lamp, THREE.Matrix4>();
  constructor(parent: THREE.Object3D, private readonly floor: (x: number, z: number, y: number) => number) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, // picture × (1 + light): keeps the paving visible
      vertexShader: 'attribute float aOn; varying vec2 vP; varying float vOn; void main() { vP = position.xz * 2.0; vOn = aOn; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; varying float vOn; void main() { float r = 1.0 - min(1.0, dot(vP, vP)); gl_FragColor = vec4((vOn < 0.0 ? vec3(4.6, 4.4, 3.9) : vec3(9.0, 5.6, 2.6)) * r * r * r * abs(vOn), 1.0); }',
    });
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.setAttribute('aOn', new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = Object.assign(new THREE.InstancedMesh(g, m, CAP), { frustumCulled: false, matrixAutoUpdate: false, count: 0, renderOrder: 2, name: 'lamp glow' }); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.mesh);
    this.discs = Object.assign(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, // the scale across the disc carries its brightness
      vertexShader: 'varying vec2 vP; varying float vOn; void main() { vP = position.xy * 2.0; vOn = length(instanceMatrix[2].xyz); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; varying float vOn; void main() { float r = max(0.0, 1.0 - length(vP)); gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * (2.6 * smoothstep(0.55, 0.85, r) + 0.7 * r * r) * vOn, 1.0); }',
    }), 128), { frustumCulled: false, matrixAutoUpdate: false, count: 0, renderOrder: 3, name: 'headlamps' }); this.discs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.discs);
  }
  /** `real`: brightness of the real light at a lamp, 0…1. */
  update(lamps: readonly Lamp[], real: ReadonlyMap<Lamp, number>, cars: readonly CarLights[], night: number): void {
    const on = this.mesh.geometry.getAttribute('aOn') as THREE.InstancedBufferAttribute; let n = 0;
    for (const l of lamps) { const on1 = real.get(l) ?? 0, k = l.pool ? 0.4 - 0.12 * on1 : 1 - on1; /* masts: wide and weak, also under a real light, which does not reach as far */ if (k < 0.02 || n >= CAP) continue; this.matrix(l).toArray(this.mesh.instanceMatrix.array, n * 16); on.array[n++] = k * night; }
    for (const c of cars) { if (n >= CAP) break; M.compose(P.set(0, 0.16, c.info.length / 2 + 6.4).applyQuaternion(c.quat).add(c.pos), c.quat, S).toArray(this.mesh.instanceMatrix.array, n * 16); on.array[n++] = -c.on; } // negative: white headlights
    let h = 0; for (const c of cars) for (const [x, y, z] of c.info.headlights) if (h < 128) M.compose(P.set(x, y, z + 0.14).applyQuaternion(c.quat).add(c.pos), c.quat, DISC.setZ(c.on)).toArray(this.discs.instanceMatrix.array, h++ * 16); this.discs.count = h; this.discs.visible = h > 0; if (h) this.discs.instanceMatrix.needsUpdate = true;
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = on.needsUpdate = true;
  }
  /** Lies on the slope of the ground. */
  private matrix(l: Lamp): THREE.Matrix4 {
    let m = this.at.get(l); if (m) return m; const y = this.floor(l.x, l.z, l.y - 5), d = 5, f = (x: number, z: number): number => { const h = this.floor(l.x + x, l.z + z, l.y - 5); return Math.abs(h - y) > 3 ? y : h; /* past the edge of a bridge lies the sea */ }, n = new THREE.Vector3(f(-d, 0) - f(d, 0), 2 * d, f(0, -d) - f(0, d)).normalize();
    m = new THREE.Matrix4().compose(new THREE.Vector3(l.x, y + 0.07, l.z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(SIZE * (l.pool ?? 1), 1, SIZE * (l.pool ?? 1))); this.at.set(l, m); return m;
  }
}
