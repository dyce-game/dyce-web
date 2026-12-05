'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { track } from '@/lib/analytics';

const DartsScene = dynamic(() => import('@/games/darts/DartsScene'), { ssr: false });

export default function DartsPage() {
  const { venueSlug, spotSlug } = useParams<{ venueSlug: string; spotSlug: string }>();
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const [started, setStarted] = useState(false);

  const handleGameOver = useCallback(
    async (w: 0 | 1) => {
      setWinner(w);
      track('darts_game_over', { winner: w, venueSlug, spotSlug });
      try {
        await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueId: venueSlug,
            game: 'darts',
            score: w === 0 ? 1 : 0,
          }),
        });
      } catch {
        // non-fatal
      }
    },
    [venueSlug, spotSlug],
  );

  if (!started) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: 56, marginBottom: 8 }}>🎯</div>
          <h1 style={headingStyle}>Darts</h1>
          <p style={subStyle}>501 double-out · 2 players pass-and-play</p>

          <div style={rulesBox}>
            <div style={{ color: '#fff', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>How to play</div>
            {[
              'Tap the board where you want to throw',
              'Each visit is 3 darts; score deducted from 501',
              'Must finish on a double (or bull 50)',
              'Bust: score goes over or lands on 1 — visit cancelled',
            ].map((tip) => (
              <div key={tip} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12, marginBottom: 4 }}>· {tip}</div>
            ))}
          </div>

          <button
            onClick={() => {
              track('darts_start', { venueSlug, spotSlug });
              setStarted(true);
            }}
            style={primaryBtnStyle}
          >
            Start game →
          </button>
        </div>
      </main>
    );
  }

  if (winner !== null) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: 64, marginBottom: 8 }}>🏆</div>
          <h1 style={headingStyle}>Player {winner + 1} wins!</h1>
          <p style={subStyle}>Well thrown</p>
          <button onClick={() => { setWinner(null); setStarted(false); }} style={primaryBtnStyle}>
            Play again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main style={{ minHeight: '100vh', background: '#0d0d1a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px 8px' }}>
      <DartsScene onGameOver={handleGameOver} />
    </main>
  );
}

const pageStyle: React.CSSProperties = { minHeight: '100vh', background: '#0d0d1a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 20px' };
const cardStyle: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12, maxWidth: 380, width: '100%' };
const headingStyle: React.CSSProperties = { color: '#fff', fontSize: 28, fontWeight: 800, margin: 0 };
const subStyle: React.CSSProperties = { color: 'rgba(255,255,255,0.55)', fontSize: 15, lineHeight: 1.5, margin: 0 };
const rulesBox: React.CSSProperties = { background: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: '12px 16px', width: '100%', textAlign: 'left', marginTop: 8 };
const primaryBtnStyle: React.CSSProperties = { display: 'inline-block', marginTop: 8, padding: '14px 36px', background: '#c0392b', color: '#fff', borderRadius: 28, fontSize: 16, fontWeight: 700, border: 'none', cursor: 'pointer', width: '100%' };
