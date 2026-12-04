'use client';

import type { Room } from 'colyseus.js';
import type { WhotRoomState } from '@/lib/colyseus-client';
import { sendAction } from '@/lib/colyseus-client';

type Props = {
  room: Room<WhotRoomState>;
  state: WhotRoomState;
  mySeat: number;
  roomCode: string;
};

export function WhotLobby({ room, state, mySeat, roomCode }: Props) {
  const isHost = mySeat === state.hostSeat;
  const connectedCount = state.seats.filter((s) => s.connected).length;
  const canStart = isHost && connectedCount >= 2;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.85)',
        zIndex: 100,
        gap: 24,
        padding: '0 24px',
      }}
    >
      {/* Room code */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, marginBottom: 6 }}>
          Room code
        </div>
        <div
          style={{
            color: '#fff',
            fontSize: 42,
            fontWeight: 900,
            letterSpacing: 8,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {roomCode}
        </div>
        <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, marginTop: 4 }}>
          Scan the same QR to join
        </div>
      </div>

      {/* Seat list */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          width: '100%',
          maxWidth: 280,
        }}
      >
        {state.seats.map((seat) => (
          <div
            key={seat.seat}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '12px 16px',
              background: 'rgba(255,255,255,0.08)',
              borderRadius: 12,
              border:
                seat.seat === mySeat
                  ? '1.5px solid rgba(108,99,255,0.7)'
                  : '1.5px solid transparent',
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: seat.connected ? '#2ecc71' : 'rgba(255,255,255,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
                color: '#fff',
                fontWeight: 700,
              }}
            >
              {seat.seat + 1}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ color: '#fff', fontSize: 14, fontWeight: 600 }}>
                {seat.seat === mySeat ? 'You' : seat.connected ? `Player ${seat.seat + 1}` : 'Waiting…'}
              </div>
              <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>
                {seat.seat === state.hostSeat ? 'Host' : 'Guest'}
              </div>
            </div>
            {seat.connected && (
              <div style={{ color: '#2ecc71', fontSize: 11 }}>● Ready</div>
            )}
          </div>
        ))}
      </div>

      {/* Start / waiting message */}
      {isHost ? (
        <button
          onClick={() => sendAction(room, { type: 'start' })}
          disabled={!canStart}
          style={{
            padding: '14px 48px',
            background: canStart ? '#6c63ff' : 'rgba(255,255,255,0.15)',
            color: canStart ? '#fff' : 'rgba(255,255,255,0.4)',
            border: 'none',
            borderRadius: 28,
            fontSize: 17,
            fontWeight: 700,
            cursor: canStart ? 'pointer' : 'default',
            minHeight: 48,
            transition: 'background 0.2s',
          }}
        >
          {canStart ? 'Start game' : `Need ${2 - connectedCount} more player${2 - connectedCount !== 1 ? 's' : ''}`}
        </button>
      ) : (
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14 }}>
          Waiting for host to start…
        </div>
      )}
    </div>
  );
}
