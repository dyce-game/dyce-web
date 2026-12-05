import { Matrix4 } from 'three';
import type { ARSession } from './index.js';

/**
 * iOS Safari AR session using a tracker library (8thWall OSS or Zappar).
 * Chosen at runtime by NEXT_PUBLIC_AR_TRACKER env var.
 *
 * The actual WASM bundle is loaded lazily on iOS only — Android never pays the cost.
 * Phase 1 decision gate: whichever library tracks reliably on venue tables wins.
 */
export class TrackerSession implements ARSession {
  onSurfaceFound: ((pose: Matrix4) => void) | null = null;
  onFrame: ((deltaMs: number) => void) | null = null;
  onEnd: (() => void) | null = null;

  private running = false;
  private rafId: number | null = null;
  private lastTime = 0;

  // Injected by ARCanvas once a canvas element exists
  canvas: HTMLCanvasElement | null = null;

  async start(): Promise<void> {
    const tracker = process.env['NEXT_PUBLIC_AR_TRACKER'];

    if (tracker === 'zappar') {
      await this.startZappar();
    } else if (tracker === '8thwall') {
      await this.start8thWall();
    } else {
      throw new Error(
        'NEXT_PUBLIC_AR_TRACKER is not set. Set it to "8thwall" or "zappar".',
      );
    }
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onEnd?.();
  }

  private async start8thWall(): Promise<void> {
    // 8thWall bundle is loaded via a <script> tag at runtime (not bundled by webpack).
    // Add <script src="/ar-lib/8thwall.js"> to your layout before using this tracker.
    const XR8 = (typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>)['XR8'] : null) as EightWallXR | undefined;
    if (!XR8) throw new Error('8thWall XR8 global not found. Ensure /ar-lib/8thwall.js is loaded via <script> tag.');

    this.running = true;
    XR8.addCameraPipelineModules([
      XR8.GlTextureRenderer.pipelineModule(),
      XR8.Threejs.pipelineModule(),
      XR8.XrController.pipelineModule(),
      {
        name: 'dyce-ar-surface',
        onUpdate: ({ processCpuResult }: { processCpuResult: { reality?: { rotation?: unknown; position?: unknown } } }) => {
          const reality = processCpuResult?.reality;
          if (!reality?.rotation || !reality?.position) return;
          const m = new Matrix4();
          this.onSurfaceFound?.(m);
        },
      },
    ]);

    XR8.run({
      canvas: this.canvas ?? document.createElement('canvas'),
    });
  }

  private async startZappar(): Promise<void> {
    // Zappar loaded via script tag at runtime — read from window to avoid webpack bundling
    const ZapparThree = (typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>)['ZapparThree'] : null) as ZapparThreeLib | undefined;
    if (!ZapparThree) throw new Error('ZapparThree global not found. Ensure the Zappar SDK <script> tag is loaded.');

    const apiKey = process.env['NEXT_PUBLIC_ZAPPAR_API_KEY'] ?? '';
    ZapparThree.zapparPermissionRequestUI().catch(() => null);
    ZapparThree.zapparInitialize(apiKey);

    const camera = new ZapparThree.Camera();
    const tracker = new ZapparThree.InstantWorldTracker();

    this.running = true;
    let placed = false;
    this.lastTime = performance.now();

    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      const delta = now - this.lastTime;
      this.lastTime = now;

      camera.updateFrame();
      this.onFrame?.(delta);

      if (!placed) {
        const m = new Matrix4();
        m.fromArray(Array.from(tracker.anchor.poseCameraRelative(camera.poseWithOrigin)));
        this.onSurfaceFound?.(m);
        placed = true;
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}

// Minimal type stubs
interface EightWallXR {
  GlTextureRenderer: { pipelineModule(): object };
  Threejs: { pipelineModule(): object };
  XrController: { pipelineModule(): object };
  addCameraPipelineModules(modules: object[]): void;
  run(opts: { canvas: HTMLCanvasElement }): void;
}

interface ZapparThreeLib {
  zapparPermissionRequestUI(): Promise<void>;
  zapparInitialize(key: string): void;
  Camera: new () => { updateFrame(): void; poseWithOrigin: Float32Array };
  InstantWorldTracker: new () => { anchor: { poseCameraRelative(pose: Float32Array): Float32Array } };
}
