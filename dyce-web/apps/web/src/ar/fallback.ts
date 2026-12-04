import { Matrix4 } from 'three';
import type { ARSession } from './index.js';

/**
 * Fallback AR session for desktop or unsupported devices.
 * Places the scene on a flat plane at world origin — no camera passthrough,
 * just a standard R3F orbit view. Always works.
 */
export class FallbackSession implements ARSession {
  onSurfaceFound: ((pose: Matrix4) => void) | null = null;
  onFrame: ((deltaMs: number) => void) | null = null;
  onEnd: (() => void) | null = null;

  private running = false;
  private rafId: number | null = null;
  private lastTime = 0;

  async start(): Promise<void> {
    this.running = true;
    this.lastTime = performance.now();

    // Immediately signal a surface at world origin so the game can place itself
    const identity = new Matrix4(); // identity = at origin, no rotation
    this.onSurfaceFound?.(identity);

    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      this.onFrame?.(now - this.lastTime);
      this.lastTime = now;
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onEnd?.();
  }
}
