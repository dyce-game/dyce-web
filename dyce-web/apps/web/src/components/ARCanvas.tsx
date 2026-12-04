'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Matrix4 } from 'three';
import type { ARSession, ARMode } from '@/ar/index';

type Props = {
  mode: ARMode;
  session: ARSession;
  /** Scene to render once the surface is confirmed */
  children: React.ReactNode;
  /** Called when surface is confirmed with the anchor pose */
  onPlaced?: (pose: Matrix4, placementMs: number) => void;
  /** Called when 15s timeout fires with no surface found */
  onFailed?: () => void;
};

type ScanState = 'scanning' | 'placed' | 'failed';

function SceneInner({
  session,
  mode,
  onPlaced,
  onFailed,
  children,
}: Omit<Props, 'children'> & { children: React.ReactNode }) {
  const { gl } = useThree();
  const [state, setState] = useState<ScanState>('scanning');
  const [anchorPose, setAnchorPose] = useState<Matrix4 | null>(null);
  const startedAt = useRef(Date.now());
  const failTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapped = useRef(false);

  useEffect(() => {
    // Wire up the renderer for WebXR
    if (mode === 'webxr') {
      (session as unknown as { renderer: typeof gl }).renderer = gl;
    }

    session.onSurfaceFound = (pose) => {
      // Keep the latest reticle pose until user taps
      setAnchorPose(pose.clone());
    };

    session.onEnd = () => {
      setState((s) => (s === 'scanning' ? 'failed' : s));
    };

    failTimer.current = setTimeout(() => {
      if (!tapped.current) {
        setState('failed');
        onFailed?.();
      }
    }, 15_000);

    void session.start().catch(() => {
      setState('failed');
      onFailed?.();
    });

    return () => {
      session.stop();
      if (failTimer.current) clearTimeout(failTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTap = useCallback(() => {
    if (state !== 'scanning' || !anchorPose) return;
    tapped.current = true;
    if (failTimer.current) clearTimeout(failTimer.current);
    setState('placed');
    const placementMs = Date.now() - startedAt.current;
    onPlaced?.(anchorPose, placementMs);
  }, [state, anchorPose, onPlaced]);

  return (
    <>
      {/* Orbit controls only in fallback mode */}
      {mode === 'fallback' && <OrbitControls makeDefault />}

      {/* Reticle while scanning */}
      {state === 'scanning' && anchorPose && (
        <group matrixAutoUpdate={false} matrix={anchorPose} onPointerDown={handleTap}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.08, 0.1, 32]} />
            <meshBasicMaterial color="#ffffff" opacity={0.7} transparent />
          </mesh>
          {/* Tap hint dot */}
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.015, 16]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      )}

      {/* Tap-to-place overlay (HTML) */}
      {state === 'scanning' && anchorPose && (
        <group>
          {/* R3F HTML not used here — handled by parent overlay */}
        </group>
      )}

      {/* Anchored scene */}
      {state === 'placed' && anchorPose && (
        <group matrixAutoUpdate={false} matrix={anchorPose}>
          {children}
        </group>
      )}

      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 4, 2]} intensity={0.8} />
    </>
  );
}

export function ARCanvas({ mode, session, children, onPlaced, onFailed }: Props) {
  const [scanState, setScanState] = useState<ScanState>('scanning');

  return (
    <div style={{ position: 'fixed', inset: 0, touchAction: 'none' }}>
      {/* Camera passthrough background — only relevant on WebXR/tracker */}
      {mode !== 'fallback' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'transparent',
            zIndex: 0,
          }}
        />
      )}

      <Canvas
        style={{ position: 'absolute', inset: 0, zIndex: 1, background: 'transparent' }}
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: 70, near: 0.01, far: 100 }}
      >
        <SceneInner
          mode={mode}
          session={session}
          onPlaced={(pose, ms) => {
            setScanState('placed');
            onPlaced?.(pose, ms);
          }}
          onFailed={() => {
            setScanState('failed');
            onFailed?.();
          }}
        >
          {children}
        </SceneInner>
      </Canvas>

      {/* Scanning UI overlay */}
      {scanState === 'scanning' && (
        <div
          style={{
            position: 'absolute',
            bottom: 120,
            left: 0,
            right: 0,
            textAlign: 'center',
            zIndex: 10,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              background: 'rgba(0,0,0,0.6)',
              color: '#fff',
              padding: '10px 20px',
              borderRadius: 20,
              fontSize: 15,
            }}
          >
            Move your phone to scan the table · tap to place
          </div>
        </div>
      )}

      {/* Failed UI */}
      {scanState === 'failed' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.7)',
            zIndex: 10,
            gap: 16,
          }}
        >
          <p style={{ color: '#fff', fontSize: 18, margin: 0 }}>
            Couldn&apos;t find a flat surface.
          </p>
          <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14, margin: 0 }}>
            Try on a table with better lighting.
          </p>
          <button
            onClick={() => globalThis.location.reload()}
            style={{
              marginTop: 8,
              padding: '12px 28px',
              background: '#6c63ff',
              color: '#fff',
              border: 'none',
              borderRadius: 24,
              fontSize: 15,
              cursor: 'pointer',
              minHeight: 44,
              minWidth: 120,
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
