'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Matrix4 } from 'three';
import type { Room } from 'colyseus.js';
import { ARCanvas } from '@/components/ARCanvas';
import { WhotLobby } from '@/games/whot/WhotLobby';
import { WhotScene } from '@/games/whot/WhotScene';
import { track } from '@/lib/analytics';
import type { ARMode, ARSession } from '@/ar/index';
import type { WhotRoomState } from '@/lib/colyseus-client';

type AppPhase = 'detecting' | 'scanning' | 'lobby' | 'playing' | 'finished' | 'error';

export default function WhotPage() {
  const params = useParams();
  const venue = (params['venueSlug'] as string) ?? 'unknown';
  const spot = (params['spotSlug'] as string) ?? 'unknown';

  const [mode, setMode] = useState<ARMode | null>(null);
  const [session, setSession] = useState<ARSession | null>(null);
  const [anchorPose, setAnchorPose] = useState<Matrix4 | null>(null);
  const [phase, setPhase] = useState<AppPhase>('detecting');
  const [errorMsg, setErrorMsg] = useState('');

  const [room, setRoom] = useState<Room<WhotRoomState> | null>(null);
  const [roomState, setRoomState] = useState<WhotRoomState | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [mySeat, setMySeat] = useState(0);
  const isHost = useRef(true);

  // Determine host vs guest from URL ?join=ROOMID&seat=N&token=TOKEN
  const searchParams = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search)
    : new URLSearchParams();
  const joinRoomId = searchParams.get('join');
  const joinSeat = searchParams.get('seat');
  const joinToken = searchParams.get('token');
  isHost.current = !joinRoomId;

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

      track('game_opened', { venue, spot, game: 'whot', ar_mode: detected });
      setSession(s);
    }
    void init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePlaced(pose: Matrix4, placementMs: number) {
    setAnchorPose(pose);
    track('ar_placed', { venue, spot, game: 'whot', ar_mode: mode, placement_ms: placementMs });

    try {
      let colyseusRoom: Room<WhotRoomState>;
      const { createWhotRoom, joinWhotRoom } = await import('@/lib/colyseus-client');

      if (isHost.current) {
        // Create room via our API proxy
        const res = await fetch('/api/rooms/ar-whot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ venueSlug: venue, spotSlug: spot }),
        });
        if (!res.ok) throw new Error(`Room creation failed: ${res.status}`);
        const data = (await res.json()) as {
          roomId: string;
          hostToken: string;
          roomCode: string;
        };
        setRoomCode(data.roomCode);
        setMySeat(0);
        colyseusRoom = await createWhotRoom(data.roomId, data.hostToken);
        track('lobby_joined', { venue, spot, game: 'whot', seat: 0 });
      } else {
        // Guest joining via QR deep-link params
        if (!joinRoomId || !joinToken || !joinSeat) {
          throw new Error('Missing join parameters in URL');
        }
        const seat = parseInt(joinSeat, 10);
        setMySeat(seat);
        colyseusRoom = await joinWhotRoom(joinRoomId, joinToken, seat);
        track('lobby_joined', { venue, spot, game: 'whot', seat });
      }

      // Listen for state changes
      colyseusRoom.onStateChange((s: WhotRoomState) => {
        setRoomState({ ...s });
        if (s.phase === 'playing' && phase !== 'playing') {
          setPhase('playing');
          track('game_started', { venue, spot, game: 'whot' });
        }
        if (s.phase === 'finished') setPhase('finished');
      });

      colyseusRoom.onError((code: number, msg?: string) => {
        setErrorMsg(`Room error ${code}: ${msg ?? ''}`);
        setPhase('error');
      });

      setRoom(colyseusRoom);
      setPhase('lobby');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setPhase('error');
    }
  }

  function handleFailed() {
    track('ar_failed', { venue, spot, game: 'whot', ar_mode: mode, fail_reason: 'timeout' });
  }

  if (!mode || !session) {
    return (
      <div style={centreStyle}>
        <div style={{ color: '#fff', fontSize: 16 }}>Loading AR…</div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div style={{ ...centreStyle, flexDirection: 'column', gap: 16, padding: 24 }}>
        <div style={{ color: '#e74c3c', fontSize: 18, fontWeight: 700 }}>Error</div>
        <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, textAlign: 'center' }}>
          {errorMsg}
        </div>
        <button
          onClick={() => globalThis.location.reload()}
          style={retryBtnStyle}
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <>
      <ARCanvas mode={mode} session={session} onPlaced={handlePlaced} onFailed={handleFailed}>
        {/* Scene is minimal — Whot UI is DOM overlay, not 3D */}
        {anchorPose && phase !== 'detecting' && phase !== 'scanning' && (
          <group matrixAutoUpdate={false} matrix={anchorPose}>
            <mesh position={[0, 0.76, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.6, 0.6]} />
              <meshStandardMaterial color="#1a1a2e" transparent opacity={0.4} />
            </mesh>
            <ambientLight intensity={0.7} />
          </group>
        )}
      </ARCanvas>

      {/* Lobby overlay */}
      {phase === 'lobby' && room && roomState && (
        <WhotLobby
          room={room}
          state={roomState}
          mySeat={mySeat}
          roomCode={roomCode}
        />
      )}

      {/* Game UI overlay */}
      {(phase === 'playing' || phase === 'finished') && room && roomState && anchorPose && (
        <WhotScene
          anchorPose={anchorPose}
          room={room}
          state={roomState}
          mySeat={mySeat}
        />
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

const retryBtnStyle: React.CSSProperties = {
  padding: '12px 32px',
  background: '#6c63ff',
  color: '#fff',
  border: 'none',
  borderRadius: 24,
  fontSize: 15,
  cursor: 'pointer',
};
