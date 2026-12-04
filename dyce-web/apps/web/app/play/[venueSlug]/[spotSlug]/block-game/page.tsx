'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Matrix4 } from 'three';
import { ARCanvas } from '@/components/ARCanvas';
import { BlockGameScene } from '@/games/block-game/BlockGameScene';
import { track } from '@/lib/analytics';
import type { ARMode, ARSession } from '@/ar/index';

type Phase = 'detecting' | 'scanning' | 'playing' | 'finished';

export default function BlockGamePage() {
  const params = useParams();
  const venue = (params['venueSlug'] as string) ?? 'unknown';
  const spot = (params['spotSlug'] as string) ?? 'unknown';

  const [mode, setMode] = useState<ARMode | null>(null);
  const [session, setSession] = useState<ARSession | null>(null);
  const [anchorPose, setAnchorPose] = useState<Matrix4 | null>(null);
  const [phase, setPhase] = useState<Phase>('detecting');
  const [currentScore, setCurrentScore] = useState(0);
  const [finalScore, setFinalScore] = useState<number | null>(null);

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

      track('game_opened', { venue, spot, game: 'block-game', ar_mode: detected });
      setSession(s);
    }
    void init();
  }, [venue, spot]);

  function handlePlaced(pose: Matrix4, placementMs: number) {
    setAnchorPose(pose);
    setPhase('playing');
    track('ar_placed', { venue, spot, game: 'block-game', ar_mode: mode, placement_ms: placementMs });
  }

  function handleFailed() {
    track('ar_failed', { venue, spot, game: 'block-game', ar_mode: mode, fail_reason: 'timeout' });
  }

  function handleScore(score: number) {
    setCurrentScore(score);
  }

  async function handleGameOver(score: number) {
    setFinalScore(score);
    setPhase('finished');
    track('game_finished', { venue, spot, game: 'block-game', score });
    await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ venueId: venue, game: 'block-game', score }),
    }).catch(() => null);
  }

  if (!mode || !session) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
        <div style={{ color: '#fff', fontSize: 16 }}>Loading AR…</div>
      </div>
    );
  }

  return (
    <>
      <ARCanvas mode={mode} session={session} onPlaced={handlePlaced} onFailed={handleFailed}>
        {phase === 'playing' && anchorPose && (
          <BlockGameScene
            anchorPose={anchorPose}
            onScore={handleScore}
            onGameOver={handleGameOver}
          />
        )}
      </ARCanvas>

      {/* Score HUD */}
      {phase === 'playing' && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            background: 'rgba(0,0,0,0.65)',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 12,
            fontSize: 22,
            fontWeight: 700,
            zIndex: 100,
          }}
        >
          {currentScore} pts
        </div>
      )}

      {/* Instructions hint */}
      {phase === 'playing' && (
        <div
          style={{
            position: 'fixed',
            bottom: 100,
            left: 0,
            right: 0,
            textAlign: 'center',
            zIndex: 100,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              background: 'rgba(0,0,0,0.6)',
              color: '#fff',
              padding: '8px 16px',
              borderRadius: 20,
              fontSize: 13,
            }}
          >
            Tap two adjacent blocks to swap · match 3+ in a row or column
          </span>
        </div>
      )}

      {/* Game over */}
      {phase === 'finished' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.85)',
            zIndex: 200,
            gap: 16,
          }}
        >
          <div style={{ color: '#fff', fontSize: 28, fontWeight: 800 }}>Time&apos;s up!</div>
          <div style={{ color: '#ffd700', fontSize: 56, fontWeight: 900 }}>{finalScore}</div>
          <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 15 }}>points</div>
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
