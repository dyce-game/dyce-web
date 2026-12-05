'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { track } from '@/lib/analytics';
import type { Color } from '@/games/ludo/engine';

const LudoScene = dynamic(() => import('@/games/ludo/LudoScene'), { ssr: false });

export default function LudoPage() {
  const { venueSlug, spotSlug } = useParams<{ venueSlug: string; spotSlug: string }>();
  const [winner, setWinner] = useState<Color | null>(null);
  const [started, setStarted] = useState(false);
  const [numHumans, setNumHumans] = useState(1);

  const handleGameOver = useCallback(
    async (w: Color) => {
      setWinner(w);
      track('ludo_game_over', { winner: w, venueSlug, spotSlug });

      // Post score (1 = won, 0 = lost — from red's perspective as player 1)
      try {
        await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueId: venueSlug,
            game: 'ludo',
            score: w === 'red' ? 1 : 0,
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
          <div style={{ fontSize: 56, marginBottom: 8 }}>🎲</div>
          <h1 style={headingStyle}>Ludo AR</h1>
          <p style={subStyle}>Classic board game on your table · 2–4 players</p>

          <div style={{ width: '100%', marginTop: 16 }}>
            <label style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, display: 'block', marginBottom: 8 }}>
              How many humans are playing?
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  onClick={() => setNumHumans(n)}
                  style={{
                    flex: 1,
                    padding: '10px 0',
                    borderRadius: 10,
                    border: `2px solid ${numHumans === n ? '#6c63ff' : 'rgba(255,255,255,0.15)'}`,
                    background: numHumans === n ? '#6c63ff22' : 'transparent',
                    color: '#fff',
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, marginTop: 6 }}>
              Remaining seats filled by bots
            </p>
          </div>

          <button
            onClick={() => {
              track('ludo_start', { numHumans, venueSlug, spotSlug });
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

  if (winner) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: 64, marginBottom: 8 }}>🏆</div>
          <h1 style={headingStyle}>{winner} wins!</h1>
          <p style={subStyle}>Well played</p>
          <button
            onClick={() => {
              setWinner(null);
              setStarted(false);
            }}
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
      <LudoScene numHumans={numHumans} onGameOver={handleGameOver} />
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
  maxWidth: 360,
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
  background: '#6c63ff',
  color: '#fff',
  borderRadius: 28,
  fontSize: 16,
  fontWeight: 700,
  border: 'none',
  cursor: 'pointer',
  width: '100%',
};
