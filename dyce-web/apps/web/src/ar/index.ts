import type { Matrix4 } from 'three';

/** Implemented by webxr.ts (Android), tracker.ts (iOS), fallback.ts (desktop/unsupported). */
export interface ARSession {
  onSurfaceFound: ((pose: Matrix4) => void) | null;
  onFrame: ((deltaMs: number) => void) | null;
  onEnd: (() => void) | null;
  start(): Promise<void>;
  stop(): void;
}

export type ARMode = 'webxr' | 'tracker' | 'fallback';

export async function detectARMode(): Promise<ARMode> {
  if (typeof navigator === 'undefined') return 'fallback';

  if (
    'xr' in navigator &&
    navigator.xr != null &&
    (await navigator.xr.isSessionSupported('immersive-ar'))
  ) {
    return 'webxr';
  }

  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
    return 'tracker';
  }

  return 'fallback';
}
