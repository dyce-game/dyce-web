'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Matrix4 } from 'three';
import { ARCanvas } from '@/components/ARCanvas';
import { MiniGolfScene } from '@/games/mini-golf/MiniGolfScene';
import { track } from '@/lib/analytics';
import type { ARMode, ARSession } from '@/ar/index';

type Phase = 'detecting' | 'scanning' | 'playing' | 'finished';

type HoleResult = { holeId: number; strokes: number; par: number };

export default function MiniGolfPage() {
  const params = useParams();
  const venue = (params['venueSlug'] as string) ?? 'unknown';
  const spot = (params['spotSlug'] as string) ?? 'unknown';

  const [mode, setMode] = useState<ARMode | null>(null);
  const [session, setSession] = useState<ARSession | null>(null);
  const [anchorPose, setAnchorPose] = useState<Matrix4 | null>(null);
  const [phase, setPhase] = useState<Phase>('detecting');

  const [holeResults, setHoleResults] = useState<HoleResult[]>([]);
  const [currentHole, setCurrentHole] = useState(1);
  const [finalStrokes, setFinalStrokes] = useState<number | null>(null);
  const [finalPar, setFinalPar] = useState<number | null>(null);

  useEffect(() => {
    async function init() {
      const { detectARMode } = await import('@/ar/index');
      const detected = await detectARMode();
      setMode(detected);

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

      track('game_opened', { venue, spot, game: 'mini-golf', ar_mode: detected });
      setSession(s);
    }
    void init();
  }, [venue, spot]);

  function handlePlaced(pose: Matrix4, placementMs: number) {
    setAnchorPose(pose);
    setPhase('playing');
    track('ar_placed', { venue, spot, game: 'mini-golf', ar_mode: mode, placement_ms: placementMs });
  }

  function handleFailed() {
    track('ar_failed', { venue, spot, game: 'mini-golf', ar_mode: mode, fail_reason: 'timeout' });
  }

  function handleHoleComplete(holeId: number, strokes: number, par: number) {
    setHoleResults((prev) => [...prev, { holeId, strokes, par }]);
    setCurrentHole(holeId + 1);
  }

  async function handleGameOver(strokes: number, par: number) {
    setFinalStrokes(strokes);
    setFinalPar(par);
    setPhase('finished');
    track('game_finished', { venue, spot, game: 'mini-golf', score: strokes, par });
    await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ venueId: venue, game: 'mini-golf', score: strokes }),
    }).catch(() => null);
  }

  if (!mode || !session) {
    return (
      <div style={centreStyle}>
        <div style={{ color: '#fff', fontSize: 16 }}>Loading AR…</div>
      </div>
    );
  }

  const parDiff = finalStrokes != null && finalPar != null ? finalStrokes - finalPar : null;

  return (
    <>
      <ARCanvas mode={mode} session={session} onPlaced={handlePlaced} onFailed={handleFailed}>
        {phase === 'playing' && anchorPose && (
          <MiniGolfScene
            anchorPose={anchorPose}
            onHoleComplete={handleHoleComplete}
            onGameOver={handleGameOver}
          />
        )}
      </ARCanvas>

      {/* HUD — hole + score */}
      {phase === 'playing' && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'space-between',
            padding: '0 20px',
            zIndex: 20,
            pointerEvents: 'none',
          }}
        >
          <div style={hudChipStyle}>
            Hole {Math.min(currentHole, 9)} / 9
          </div>
          <div style={hudChipStyle}>
            {holeResults.reduce((s, r) => s + r.strokes, 0)} strokes
          </div>
        </div>
      )}

      {/* Instructions */}
      {phase === 'playing' && (
        <div
          style={{
            position: 'fixed',
            bottom: 60,
            left: 0,
            right: 0,
            textAlign: 'center',
            zIndex: 20,
            pointerEvents: 'none',
          }}
        >
          <span style={{ background: 'rgba(0,0,0,0.6)', color: '#fff', padding: '8px 16px', borderRadius: 20, fontSize: 13 }}>
            Drag back and release to putt
          </span>
        </div>
      )}

      {/* Game over */}
      {phase === 'finished' && finalStrokes != null && (
        <div style={overlayStyle}>
          <div style={{ fontSize: 48 }}>⛳</div>
          <h2 style={{ color: '#fff', fontSize: 28, fontWeight: 800, margin: 0 }}>Round complete!</h2>

          {/* Scorecard */}
          <div style={{ width: '100%', maxWidth: 320, background: 'rgba(255,255,255,0.07)', borderRadius: 14, overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: '10px 16px', borderBottom: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
              <span>Hole</span><span style={{ textAlign: 'center' }}>Par</span><span style={{ textAlign: 'right' }}>Strokes</span>
            </div>
            {holeResults.map((r) => (
              <div key={r.holeId} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: '8px 16px', borderBottom: '1px solid rgba(255,255,255,0.05)', color: '#fff', fontSize: 14 }}>
                <span>{r.holeId}</span>
                <span style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>{r.par}</span>
                <span style={{ textAlign: 'right', color: r.strokes <= r.par ? '#2ecc71' : r.strokes === r.par + 1 ? '#f1c40f' : '#e74c3c', fontWeight: 700 }}>{r.strokes}</span>
              </div>
            ))}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: '10px 16px', background: 'rgba(255,255,255,0.05)', color: '#fff', fontSize: 15, fontWeight: 700 }}>
              <span>Total</span>
              <span style={{ textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>{finalPar}</span>
              <span style={{ textAlign: 'right', color: parDiff != null && parDiff <= 0 ? '#2ecc71' : '#f1c40f' }}>
                {finalStrokes} {parDiff != null && parDiff !== 0 && `(${parDiff > 0 ? '+' : ''}${parDiff})`}
              </span>
            </div>
          </div>

          <button onClick={() => globalThis.location.reload()} style={playAgainBtnStyle}>
            Play Again
          </button>
        </div>
      )}
    </>
  );
}

const centreStyle: React.CSSProperties = {
  display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#000',
};

const hudChipStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.6)',
  color: '#fff',
  padding: '8px 14px',
  borderRadius: 20,
  fontSize: 13,
  fontWeight: 600,
};

const overlayStyle: React.CSSProperties = {
  position: 'fixed', inset: 0,
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  background: 'rgba(0,0,0,0.88)', zIndex: 200, gap: 20, padding: '0 20px',
};

const playAgainBtnStyle: React.CSSProperties = {
  padding: '14px 40px', background: '#6c63ff', color: '#fff',
  border: 'none', borderRadius: 28, fontSize: 17, cursor: 'pointer', minHeight: 48,
};
