'use client';

import { useState, useCallback } from 'react';
import { Matrix4 } from 'three';
import type { Room } from 'colyseus.js';
import type { WhotRoomState } from '@/lib/colyseus-client';
import { sendAction } from '@/lib/colyseus-client';

type Props = {
  anchorPose: Matrix4;
  room: Room<WhotRoomState>;
  state: WhotRoomState;
  mySeat: number;
};

// Whot card suits
const SUIT_SYMBOLS: Record<string, string> = {
  circle: '●',
  triangle: '▲',
  cross: '✚',
  square: '■',
  star: '★',
};

const SUIT_COLORS: Record<string, string> = {
  circle: '#e74c3c',
  triangle: '#3498db',
  cross: '#2ecc71',
  square: '#f39c12',
  star: '#9b59b6',
  whot: '#1a1a2e',
};

export function WhotScene({ room, state, mySeat }: Props) {
  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  const [suitPicker, setSuitPicker] = useState(false);

  const isMyTurn = state.phase === 'playing' && state.turn === mySeat;

  const handleCardTap = useCallback(
    (index: number) => {
      if (!isMyTurn) return;
      const card = state.hand[index];
      if (!card) return;

      // Whot card (value 20) needs a suit request
      if (card.value === 20) {
        setSelectedCard(index);
        setSuitPicker(true);
        return;
      }

      sendAction(room, { type: 'play', cardIndex: index });
      setSelectedCard(null);
    },
    [isMyTurn, state.hand, room],
  );

  const handleSuitPick = useCallback(
    (suit: string) => {
      if (selectedCard === null) return;
      sendAction(room, { type: 'play', cardIndex: selectedCard, requestSuit: suit });
      setSelectedCard(null);
      setSuitPicker(false);
    },
    [selectedCard, room],
  );

  const handleDraw = useCallback(() => {
    if (!isMyTurn) return;
    sendAction(room, { type: 'draw' });
  }, [isMyTurn, room]);

  if (state.phase === 'finished') {
    return (
      <WhotFinishedOverlay
        winner={state.winner}
        mySeat={mySeat}
        myScore={state.myScore}
        onPlayAgain={() => globalThis.location.reload()}
      />
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      {/* Top info bar */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '12px 16px',
          background: 'rgba(0,0,0,0.6)',
          zIndex: 60,
          pointerEvents: 'none',
        }}
      >
        <div style={{ color: '#fff', fontSize: 13 }}>
          {state.seats.filter((s) => s.connected).length} players
        </div>
        <div style={{ color: isMyTurn ? '#2ecc71' : '#fff', fontSize: 15, fontWeight: 700 }}>
          {isMyTurn ? '🎯 Your turn' : `Seat ${state.turn}'s turn`}
        </div>
        <div style={{ color: '#fff', fontSize: 13 }}>
          Market: {state.marketCount}
        </div>
      </div>

      {/* Top card (centre) */}
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 60,
          pointerEvents: 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {state.topCard && (
          <CardUI
            suit={state.topCard.suit}
            value={state.topCard.value}
            size="lg"
            faceUp
          />
        )}
        {state.requested && (
          <div
            style={{
              background: 'rgba(0,0,0,0.7)',
              color: '#fff',
              padding: '4px 12px',
              borderRadius: 20,
              fontSize: 13,
            }}
          >
            Requested: {SUIT_SYMBOLS[state.requested] ?? state.requested}
          </div>
        )}
      </div>

      {/* Player hand — bottom tray */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: '0 12px 20px',
          pointerEvents: 'all',
          background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)',
        }}
      >
        {/* Draw button */}
        {isMyTurn && (
          <button
            onClick={handleDraw}
            style={{
              alignSelf: 'center',
              padding: '10px 28px',
              background: '#3498db',
              color: '#fff',
              border: 'none',
              borderRadius: 20,
              fontSize: 15,
              fontWeight: 600,
              cursor: 'pointer',
              minHeight: 42,
            }}
          >
            Draw card
          </button>
        )}

        {/* Hand cards */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 4,
            justifyContent: state.hand.length <= 5 ? 'center' : 'flex-start',
          }}
        >
          {state.hand.map((card, i) => (
            <CardUI
              key={i}
              suit={card.suit}
              value={card.value}
              size="sm"
              faceUp
              selected={selectedCard === i}
              clickable={isMyTurn}
              onClick={() => handleCardTap(i)}
            />
          ))}
        </div>

        <div
          style={{
            textAlign: 'center',
            color: 'rgba(255,255,255,0.5)',
            fontSize: 12,
            pointerEvents: 'none',
          }}
        >
          {state.hand.length} card{state.hand.length !== 1 ? 's' : ''} in hand
        </div>
      </div>

      {/* Suit picker modal */}
      {suitPicker && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.75)',
            zIndex: 70,
            gap: 16,
            pointerEvents: 'all',
          }}
        >
          <div style={{ color: '#fff', fontSize: 18, fontWeight: 700 }}>Pick a suit</div>
          <div style={{ display: 'flex', gap: 12 }}>
            {Object.entries(SUIT_SYMBOLS).map(([suit, sym]) => (
              <button
                key={suit}
                onClick={() => handleSuitPick(suit)}
                style={{
                  width: 64,
                  height: 64,
                  background: SUIT_COLORS[suit] ?? '#333',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 12,
                  fontSize: 24,
                  cursor: 'pointer',
                }}
              >
                {sym}
              </button>
            ))}
          </div>
          <button
            onClick={() => { setSuitPicker(false); setSelectedCard(null); }}
            style={{
              padding: '8px 20px',
              background: 'transparent',
              color: 'rgba(255,255,255,0.6)',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: 20,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

// --- Card UI component ---
type CardUIProps = {
  suit: string;
  value: number;
  size: 'sm' | 'lg';
  faceUp: boolean;
  selected?: boolean;
  clickable?: boolean;
  onClick?: () => void;
};

function CardUI({ suit, value, size, faceUp, selected, clickable, onClick }: CardUIProps) {
  const w = size === 'lg' ? 72 : 52;
  const h = size === 'lg' ? 100 : 72;
  const fs = size === 'lg' ? 28 : 20;
  const bg = faceUp ? (SUIT_COLORS[suit] ?? '#fff') : '#1a1a2e';
  const border = selected ? '2px solid #fff' : '2px solid transparent';
  const lift = selected ? -12 : 0;

  return (
    <div
      onClick={clickable ? onClick : undefined}
      style={{
        width: w,
        height: h,
        background: bg,
        borderRadius: 10,
        border,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: clickable ? 'pointer' : 'default',
        transform: `translateY(${lift}px)`,
        transition: 'transform 0.15s',
        flexShrink: 0,
        boxShadow: selected ? '0 4px 12px rgba(255,255,255,0.3)' : '0 2px 6px rgba(0,0,0,0.5)',
        userSelect: 'none',
      }}
    >
      {faceUp && (
        <>
          <span style={{ color: '#fff', fontSize: fs, lineHeight: 1 }}>
            {SUIT_SYMBOLS[suit] ?? suit}
          </span>
          <span style={{ color: 'rgba(255,255,255,0.9)', fontSize: size === 'lg' ? 20 : 15, fontWeight: 700 }}>
            {value === 20 ? 'W' : value}
          </span>
        </>
      )}
    </div>
  );
}

// --- Finished overlay ---
function WhotFinishedOverlay({
  winner,
  mySeat,
  myScore,
  onPlayAgain,
}: {
  winner: number | null;
  mySeat: number;
  myScore: number;
  onPlayAgain: () => void;
}) {
  const iWon = winner === mySeat;
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.88)',
        zIndex: 200,
        gap: 16,
      }}
    >
      <div style={{ fontSize: 48 }}>{iWon ? '🏆' : '😔'}</div>
      <div style={{ color: '#fff', fontSize: 28, fontWeight: 800 }}>
        {iWon ? 'You won!' : `Seat ${winner ?? '?'} won`}
      </div>
      <div style={{ color: '#ffd700', fontSize: 22 }}>Score: {myScore}</div>
      <button
        onClick={onPlayAgain}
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
  );
}
