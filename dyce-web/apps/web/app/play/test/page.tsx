'use client';

import { useEffect, useState } from 'react';
import type { Matrix4 } from 'three';
import { ARCanvas } from '@/components/ARCanvas';
import { PlacementTestScene } from './placement-scene';
import { track } from '@/lib/analytics';
import type { ARMode } from '@/ar/index';
import type { ARSession } from '@/ar/index';

export default function PlacementTestPage() {
  const [mode, setMode] = useState<ARMode | null>(null);
  const [session, setSession] = useState<ARSession | null>(null);
  const [status, setStatus] = useState<string>('Detecting AR capability…');

  useEffect(() => {
    async function init() {
      const { detectARMode } = await import('@/ar/index');
      const detected = await detectARMode();
      setMode(detected);
      setStatus(`Mode: ${detected} — move phone over a flat surface`);

      let s: ARSession;
      if (detected === 'webxr') {
        const { WebXRSession } = await import('@/ar/webxr');
        s = new WebXRSession();
      } else if (detected === 'tracker') {
        const { TrackerSession } = await import('@/ar/tracker');
        s = new TrackerSession();
      } else {
        const { FallbackSession } = await import('@/ar/fallback');
        s = new FallbackSession();
      }
      setSession(s);
    }
    void init();
  }, []);

  function handlePlaced(_pose: Matrix4, placementMs: number) {
    setStatus(`✅ Placed in ${(placementMs / 1000).toFixed(1)}s`);
    track('ar_placed', {
      venue: 'test',
      spot: 'test',
      game: 'placement-test',
      ar_mode: mode,
      placement_ms: placementMs,
    });
  }

  function handleFailed() {
    setStatus('❌ Surface not found after 15s');
    track('ar_failed', {
      venue: 'test',
      spot: 'test',
      game: 'placement-test',
      ar_mode: mode,
      fail_reason: 'timeout',
    });
  }

  if (!mode || !session) {
    return (
      <div
        style={{
          display: 'flex',
          height: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          background: '#000',
          fontSize: 16,
        }}
      >
        {status}
      </div>
    );
  }

  return (
    <>
      <ARCanvas mode={mode} session={session} onPlaced={handlePlaced} onFailed={handleFailed}>
        <PlacementTestScene />
      </ARCanvas>

      {/* Debug overlay — remove before Phase 2 */}
      <div
        style={{
          position: 'fixed',
          top: 16,
          left: 16,
          background: 'rgba(0,0,0,0.6)',
          color: '#fff',
          padding: '8px 14px',
          borderRadius: 8,
          fontSize: 13,
          zIndex: 100,
          pointerEvents: 'none',
        }}
      >
        {status}
      </div>
    </>
  );
}
