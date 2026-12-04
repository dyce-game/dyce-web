import { Matrix4 } from 'three';
import type { ARSession } from './index.js';

/**
 * Android Chrome WebXR AR session using hit-test against detected planes.
 * Passes surface poses to the game via onSurfaceFound.
 * The Three.js renderer must be provided so we can call renderer.xr.setSession().
 */
export class WebXRSession implements ARSession {
  onSurfaceFound: ((pose: Matrix4) => void) | null = null;
  onFrame: ((deltaMs: number) => void) | null = null;
  onEnd: (() => void) | null = null;

  private xrSession: XRSession | null = null;
  private hitTestSource: XRHitTestSource | null = null;
  private rafId: number | null = null;
  private lastTime = 0;

  // Three.js WebGLRenderer — caller sets this before start()
  renderer: { xr: { setSession(s: XRSession): Promise<void>; getCamera(): object } } | null = null;

  async start(): Promise<void> {
    if (!navigator.xr) throw new Error('WebXR not available');

    this.xrSession = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay', 'anchors'],
    });

    if (this.renderer) {
      await this.renderer.xr.setSession(this.xrSession);
    }

    // Create a hit-test source from the viewer reference space
    const viewerSpace = await this.xrSession.requestReferenceSpace('viewer');
    this.hitTestSource = await (this.xrSession as XRSession & {
      requestHitTestSource(opts: { space: XRReferenceSpace }): Promise<XRHitTestSource>;
    }).requestHitTestSource({ space: viewerSpace as XRReferenceSpace });

    this.xrSession.addEventListener('end', () => {
      this.hitTestSource?.cancel();
      this.hitTestSource = null;
      this.xrSession = null;
      this.onEnd?.();
    });

    this.xrSession.requestAnimationFrame((time, frame) => this.onXRFrame(time, frame));
  }

  stop(): void {
    if (this.xrSession) {
      void this.xrSession.end();
    }
  }

  private onXRFrame(time: number, frame: XRFrame): void {
    if (!this.xrSession || !frame) return;

    const delta = this.lastTime ? time - this.lastTime : 0;
    this.lastTime = time;

    this.onFrame?.(delta);

    if (this.hitTestSource) {
      const refSpace = this.xrSession.requestReferenceSpace('local') as unknown as XRReferenceSpace;
      const results = frame.getHitTestResults(this.hitTestSource);
      if (results.length > 0) {
        // We need a local reference space for the pose — use a sync approach via viewer
        const localSpace = this.getLocalSpace(frame);
        if (localSpace) {
          const hit = results[0]!;
          const pose = hit.getPose(localSpace);
          if (pose) {
            const m = new Matrix4();
            m.fromArray(pose.transform.matrix as unknown as number[]);
            this.onSurfaceFound?.(m);
          }
        }
      }
    }

    // Schedule next frame
    this.rafId = this.xrSession.requestAnimationFrame((t, f) => this.onXRFrame(t, f));
  }

  private cachedLocalSpace: XRReferenceSpace | null = null;

  private getLocalSpace(frame: XRFrame): XRReferenceSpace | null {
    if (this.cachedLocalSpace) return this.cachedLocalSpace;
    // Use the frame's session to get a local reference space asynchronously
    // For the first few frames before it resolves, we skip the hit results
    void (this.xrSession as XRSession)
      .requestReferenceSpace('local')
      .then((space) => {
        this.cachedLocalSpace = space as XRReferenceSpace;
      })
      .catch(() => null);
    void frame; // acknowledge parameter use
    return null;
  }
}
