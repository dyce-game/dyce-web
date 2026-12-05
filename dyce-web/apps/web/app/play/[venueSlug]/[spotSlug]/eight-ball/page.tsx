'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { track } from '@/lib/analytics';

const EightBallScene = dynamic(() => import('@/games/eight-ball/EightBallScene'), { ssr: false });

export default function EightBallPage() {
  const { venueSlug, spotSlug } = useParams<{ venueSlug: string; spotSlug: string }>();
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const [started, setStarted] = useState(false);

  const handleGameOver = useCallback(
    async (w: 0 | 1) => {
      setWinner(w);
      track('eight_ball_game_over', { winner: w, venueSlug, spotSlug });
      try {
        await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueId: venueSlug,
            game: 'eight-ball',
            score: w === 0 ? 1 : 0, // 1 = player 1 (red) won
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
          <div style={{ fontSize: 56, marginBottom: 8 }}>🎱</div>
          <h1 style={headingStyle}>8-Ball</h1>
          <p style={subStyle}>
            Classic pool on your table · 2 players pass-and-play
          </p>
          <div
            style={{
              background: 'rgba(255,255,255,0.06)',
              borderRadius: 12,
              padding: '12px 16px',
              width: '100%',
              textAlign: 'left',
              marginTop: 8,
            }}
          >
            <div style={{ color: '#fff', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>How to play</div>
            {[
              'Drag on the table to aim and release to shoot',
              'Pocket all your balls (solids or stripes), then sink the 8-ball',
              'First player to legally pocket the 8-ball wins',
              'Scratch = opponent gets ball in hand',
            ].map((tip) => (
              <div key={tip} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12, marginBottom: 4 }}>
                · {tip}
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              track('eight_ball_start', { venueSlug, spotSlug });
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
          <p style={subStyle}>Well played</p>
          <button
            onClick={() => { setWinner(null); setStarted(false); }}
            style={primaryBtnStyle}
          >
            Play again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#0d0d1a',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px 8px',
      }}
    >
      <EightBallScene onGameOver={handleGameOver} />
    </main>
  );
}

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: '#0d0d1a',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '32px 20px',
};

const cardStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
  gap: 12,
  maxWidth: 380,
  width: '100%',
};

const headingStyle: React.CSSProperties = {
  color: '#fff',
  fontSize: 28,
  fontWeight: 800,
  margin: 0,
};

const subStyle: React.CSSProperties = {
  color: 'rgba(255,255,255,0.55)',
  fontSize: 15,
  lineHeight: 1.5,
  margin: 0,
};

const primaryBtnStyle: React.CSSProperties = {
  display: 'inline-block',
  marginTop: 8,
  padding: '14px 36px',
  background: '#1a7a40',
  color: '#fff',
  borderRadius: 28,
  fontSize: 16,
  fontWeight: 700,
  border: 'none',
  cursor: 'pointer',
  width: '100%',
};
