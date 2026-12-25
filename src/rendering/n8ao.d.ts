declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Color, Scene } from 'three';
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    autoDetectTransparency: boolean;
    configuration: {
      aoSamples: number; aoRadius: number; denoiseSamples: number; denoiseRadius: number; distanceFalloff: number; intensity: number;
      color: Color; gammaCorrection: boolean; halfRes: boolean; depthAwareUpsampling: boolean; screenSpaceRadius: boolean; transparencyAware: boolean;
    };
  }
}
