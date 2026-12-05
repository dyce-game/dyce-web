'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { track } from '@/lib/analytics';
import { scoreRating, TOTAL_ARROWS, MAX_SCORE } from '@/games/archery/engine';

const ArcheryScene = dynamic(() => import('@/games/archery/ArcheryScene'), { ssr: false });

export default function ArcheryPage() {
  const { venueSlug, spotSlug } = useParams<{ venueSlug: string; spotSlug: string }>();
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const [started, setStarted] = useState(false);

  const handleGameOver = useCallback(
    async (score: number) => {
      setFinalScore(score);
      track('archery_game_over', { score, venueSlug, spotSlug });
      try {
        await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ venueId: venueSlug, game: 'archery', score }),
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
          <div style={{ fontSize: 56, marginBottom: 8 }}>🏹</div>
          <h1 style={headingStyle}>Archery</h1>
          <p style={subStyle}>{TOTAL_ARROWS} arrows · aim for the gold · watch the wind</p>
          <div style={rulesBox}>
            <div style={{ color: '#fff', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Scoring</div>
            {[
              'Bullseye X (yellow centre): 10 pts',
              'Yellow rings: 10 / 9 pts',
              'Red rings: 8 / 7 pts',
              'Blue rings: 6 / 5 pts',
              'Black / white rings: 4–1 pts',
              'Miss (outside target): 0 pts',
            ].map((tip) => (
              <div key={tip} style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12, marginBottom: 3 }}>· {tip}</div>
            ))}
          </div>
          <button
            onClick={() => { track('archery_start', { venueSlug, spotSlug }); setStarted(true); }}
            style={primaryBtnStyle}
          >
            Start →
          </button>
        </div>
      </main>
    );
  }

  if (finalScore !== null) {
    return (
      <main style={pageStyle}>
        <div style={cardStyle}>
          <div style={{ fontSize: 64, marginBottom: 8 }}>🏆</div>
          <h1 style={headingStyle}>{finalScore}/{MAX_SCORE}</h1>
          <p style={{ color: '#f1c40f', fontSize: 18, fontWeight: 700, margin: 0 }}>{scoreRating(finalScore)}</p>
          <p style={subStyle}>
            {finalScore >= 90 ? 'Incredible shooting!' : finalScore >= 70 ? 'Great round!' : 'Keep practising!'}
          </p>
          <button onClick={() => { setFinalScore(null); setStarted(false); }} style={primaryBtnStyle}>
            Shoot again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main style={{ minHeight: '100vh', background: '#0d0d1a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px 8px' }}>
      <ArcheryScene onGameOver={handleGameOver} />
    </main>
  );
}

const pageStyle: React.CSSProperties = { minHeight: '100vh', background: '#0d0d1a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 20px' };
const cardStyle: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12, maxWidth: 380, width: '100%' };
const headingStyle: React.CSSProperties = { color: '#fff', fontSize: 28, fontWeight: 800, margin: 0 };
const subStyle: React.CSSProperties = { color: 'rgba(255,255,255,0.55)', fontSize: 15, lineHeight: 1.5, margin: 0 };
const rulesBox: React.CSSProperties = { background: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: '12px 16px', width: '100%', textAlign: 'left', marginTop: 8 };
const primaryBtnStyle: React.CSSProperties = { display: 'inline-block', marginTop: 8, padding: '14px 36px', background: '#27ae60', color: '#fff', borderRadius: 28, fontSize: 16, fontWeight: 700, border: 'none', cursor: 'pointer', width: '100%' };
