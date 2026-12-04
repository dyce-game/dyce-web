'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Matrix4 } from 'three';
import { ARCanvas } from '@/components/ARCanvas';
import { CupPongScene } from '@/games/cup-pong/CupPongScene';
import { track } from '@/lib/analytics';
import type { ARMode, ARSession } from '@/ar/index';

type GamePhase = 'detecting' | 'scanning' | 'playing' | 'finished';

export default function CupPongPage() {
  const params = useParams();
  const venue = (params['venueSlug'] as string) ?? 'unknown';
  const spot = (params['spotSlug'] as string) ?? 'unknown';

  const [mode, setMode] = useState<ARMode | null>(null);
  const [session, setSession] = useState<ARSession | null>(null);
  const [anchorPose, setAnchorPose] = useState<Matrix4 | null>(null);
  const [phase, setPhase] = useState<GamePhase>('detecting');
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [currentScore, setCurrentScore] = useState(0);

  useEffect(() => {
    async function init() {
      const { detectARMode } = await import('@/ar/index');
      const detected = await detectARMode();
      setMode(detected);
      setPhase('scanning');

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

      track('game_opened', { venue, spot, game: 'cup-pong', ar_mode: detected });
      setSession(s);
    }
    void init();
  }, [venue, spot]);

  function handlePlaced(pose: Matrix4, placementMs: number) {
    setAnchorPose(pose);
    setPhase('playing');
    track('ar_placed', { venue, spot, game: 'cup-pong', ar_mode: mode, placement_ms: placementMs });
  }

  function handleFailed() {
    track('ar_failed', { venue, spot, game: 'cup-pong', ar_mode: mode, fail_reason: 'timeout' });
  }

  function handleScore(score: number) {
    setCurrentScore(score);
    track('solo_finished', { venue, spot, game: 'cup-pong', score, partial: true });
  }

  async function handleGameOver(score: number) {
    setFinalScore(score);
    setPhase('finished');
    track('game_finished', { venue, spot, game: 'cup-pong', score });
    // Post score to API (best-effort)
    await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ venueId: venue, game: 'cup-pong', score }),
    }).catch(() => null);
  }

  if (!mode || !session) {
    return (
      <div style={centreStyle}>
        <div style={labelStyle}>Loading AR…</div>
      </div>
    );
  }

  return (
    <>
      <ARCanvas mode={mode} session={session} onPlaced={handlePlaced} onFailed={handleFailed}>
        {phase === 'playing' && anchorPose && (
          <CupPongScene
            anchorPose={anchorPose}
            onScore={handleScore}
            onGameOver={handleGameOver}
          />
        )}
      </ARCanvas>

      {/* HUD */}
      {phase === 'playing' && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            background: 'rgba(0,0,0,0.6)',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 12,
            fontSize: 22,
            fontWeight: 700,
            zIndex: 100,
          }}
        >
          {currentScore} 🏆
        </div>
      )}

      {/* Game over overlay */}
      {phase === 'finished' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.8)',
            zIndex: 200,
            gap: 16,
          }}
        >
          <div style={{ color: '#fff', fontSize: 32, fontWeight: 800 }}>Game Over!</div>
          <div style={{ color: '#ffd700', fontSize: 56, fontWeight: 900 }}>{finalScore}</div>
          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16 }}>cups sunk</div>
          <button
            onClick={() => globalThis.location.reload()}
            style={{
              marginTop: 16,
              padding: '14px 36px',
              background: '#6c63ff',
              color: '#fff',
              border: 'none',
              borderRadius: 28,
              fontSize: 17,
              cursor: 'pointer',
              minHeight: 48,
            }}
          >
            Play Again
          </button>
        </div>
      )}
    </>
  );
}

const centreStyle: React.CSSProperties = {
  display: 'flex',
  height: '100vh',
  alignItems: 'center',
  justifyContent: 'center',
  background: '#000',
};

const labelStyle: React.CSSProperties = {
  color: '#fff',
  fontSize: 16,
};
