'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Matrix4 } from 'three';
import type { ARSession, ARMode } from '@/ar/index';

// Zappar R3F components â€” only imported on the iOS/tracker path.
// Dynamic import keeps the WASM bundle out of the Android/desktop bundles.
import dynamic from 'next/dynamic';

const ZapparCamera = dynamic(
  () => import('@zappar/zappar-react-three-fiber').then((m) => m.ZapparCamera),
  { ssr: false },
);
const InstantTracker = dynamic(
  () => import('@zappar/zappar-react-three-fiber').then((m) => m.InstantTracker),
  { ssr: false },
);

type Props = {
  mode: ARMode;
  session: ARSession;
  children: React.ReactNode;
  onPlaced?: (pose: Matrix4, placementMs: number) => void;
  onFailed?: () => void;
};

type ScanState = 'scanning' | 'placed' | 'failed';

// â”€â”€â”€ WebXR / Fallback path â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function SceneInner({
  session,
  mode,
  onPlaced,
  onFailed,
  children,
  startFnRef,
}: Omit<Props, 'children'> & {
  children: React.ReactNode;
  startFnRef: React.MutableRefObject<(() => void) | null>;
}) {
  const { gl } = useThree();
  const [state, setState] = useState<ScanState>('scanning');
  const [anchorPose, setAnchorPose] = useState<Matrix4 | null>(null);
  const startedAt = useRef(Date.now());
  const failTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapped = useRef(false);

  useEffect(() => {
    if (mode === 'webxr') {
      (session as unknown as { renderer: typeof gl }).renderer = gl;
    }

    session.onSurfaceFound = (pose) => { setAnchorPose(pose.clone()); };
    session.onEnd = () => { setState((s) => (s === 'scanning' ? 'failed' : s)); };

    // Exposed to parent button â€” must be called inside a user-gesture handler
    // so navigator.xr.requestSession gets transient activation.
    startFnRef.current = () => {
      startedAt.current = Date.now();
      failTimer.current = setTimeout(() => {
        if (!tapped.current) { setState('failed'); onFailed?.(); }
      }, 15_000);
      void session.start().catch(() => { setState('failed'); onFailed?.(); });
    };

    return () => {
      session.stop();
      startFnRef.current = null;
      if (failTimer.current) clearTimeout(failTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTap = useCallback(() => {
    if (state !== 'scanning' || !anchorPose) return;
    tapped.current = true;
    if (failTimer.current) clearTimeout(failTimer.current);
    setState('placed');
    onPlaced?.(anchorPose, Date.now() - startedAt.current);
  }, [state, anchorPose, onPlaced]);

  return (
    <>
      {mode === 'fallback' && <OrbitControls makeDefault />}

      {state === 'scanning' && anchorPose && (
        <group matrixAutoUpdate={false} matrix={anchorPose} onPointerDown={handleTap}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.08, 0.1, 32]} />
            <meshBasicMaterial color="#ffffff" opacity={0.7} transparent />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.015, 16]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      )}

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

// â”€â”€â”€ Zappar iOS path â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function ZapparScene({
  children,
  onPlaced,
  onFailed,
  onScanStateChange,
}: {
  children: React.ReactNode;
  onPlaced?: (pose: Matrix4, placementMs: number) => void;
  onFailed?: () => void;
  onScanStateChange: (s: ScanState) => void;
}) {
  const [placed, setPlaced] = useState(false);
  const startedAt = useRef(Date.now());

  function handleTap() {
    if (placed) return;
    setPlaced(true);
    onScanStateChange('placed');
    onPlaced?.(new Matrix4(), Date.now() - startedAt.current);
  }

  // 15 s timeout
  useEffect(() => {
    const t = setTimeout(() => {
      if (!placed) { onScanStateChange('failed'); onFailed?.(); }
    }, 15_000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <ZapparCamera />
      <InstantTracker placementMode={!placed}>
        {placed ? (
          <group onClick={handleTap}>{children}</group>
        ) : (
          <group onClick={handleTap}>
            {/* Reticle â€” tap to place */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.08, 0.1, 32]} />
              <meshBasicMaterial color="#ffffff" opacity={0.7} transparent />
            </mesh>
          </group>
        )}
      </InstantTracker>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 4, 2]} intensity={0.8} />
    </>
  );
}

// â”€â”€â”€ Root component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function ARCanvas({ mode, session, children, onPlaced, onFailed }: Props) {
  const [scanState, setScanState] = useState<ScanState>('scanning');
  const [arStarted, setArStarted] = useState(mode === 'fallback');
  const startFnRef = useRef<(() => void) | null>(null);

  function handleStartAR() {
    setArStarted(true);
    startFnRef.current?.();
  }

  // â”€â”€ Zappar (iOS) branch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (mode === 'tracker') {
    return (
      <div style={{ position: 'fixed', inset: 0, touchAction: 'none' }}>
        {!arStarted ? (
          <Splash onStart={() => setArStarted(true)} />
        ) : (
          <Suspense fallback={null}>
            <Canvas style={{ position: "absolute", inset: 0, zIndex: 1 }} gl={{ alpha: true, antialias: true }} camera={{ fov: 70, near: 0.01, far: 100 }}>
              <ZapparScene
                onPlaced={onPlaced}
                onFailed={onFailed}
                onScanStateChange={setScanState}
              >
                {children}
              </ZapparScene>
            </Canvas>
            <ScanOverlay scanState={scanState} />
          </Suspense>
        )}
      </div>
    );
  }

  // â”€â”€ WebXR (Android) + Fallback (desktop) branch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  return (
    <div style={{ position: 'fixed', inset: 0, touchAction: 'none' }}>
      <Canvas
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          background: 'transparent',
          visibility: arStarted ? 'visible' : 'hidden',
        }}
        gl={{ alpha: true, antialias: true }}
        camera={{ fov: 70, near: 0.01, far: 100 }}
      >
        <SceneInner
          mode={mode}
          session={session}
          startFnRef={startFnRef}
          onPlaced={(pose, ms) => { setScanState('placed'); onPlaced?.(pose, ms); }}
          onFailed={() => { setScanState('failed'); onFailed?.(); }}
        >
          {children}
        </SceneInner>
      </Canvas>

      {!arStarted && mode !== 'fallback' && (
        <Splash onStart={handleStartAR} />
      )}

      <ScanOverlay scanState={scanState} />
    </div>
  );
}

// â”€â”€â”€ Shared UI pieces â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function Splash({ onStart }: { onStart: () => void }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#000',
        zIndex: 20,
        gap: 20,
      }}
    >
      <div style={{ fontSize: 56 }}>ðŸ“·</div>
      <p style={{ color: '#fff', fontSize: 18, fontWeight: 700, margin: 0, textAlign: 'center', maxWidth: 260 }}>
        Tap to start AR
      </p>
      <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: 14, margin: 0, textAlign: 'center', maxWidth: 260 }}>
        Your browser will ask for camera permission â€” allow it to see your table.
      </p>
      <button
        onClick={onStart}
        style={{
          marginTop: 8,
          padding: '16px 40px',
          background: '#6c63ff',
          color: '#fff',
          border: 'none',
          borderRadius: 32,
          fontSize: 17,
          fontWeight: 700,
          cursor: 'pointer',
          minHeight: 52,
          minWidth: 160,
        }}
      >
        Start AR
      </button>
    </div>
  );
}

function ScanOverlay({ scanState }: { scanState: ScanState }) {
  if (scanState === 'scanning') {
    return (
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
          Move your phone to scan the table Â· tap to place
        </div>
      </div>
    );
  }

  if (scanState === 'failed') {
    return (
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
        <p style={{ color: '#fff', fontSize: 18, margin: 0 }}>Couldn&apos;t find a flat surface.</p>
        <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14, margin: 0 }}>Try on a table with better lighting.</p>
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
    );
  }

  return null;
}

