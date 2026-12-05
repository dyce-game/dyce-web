'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  initialState,
  throwDart,
  dismissBust,
  segmentLabel,
  SECTORS,
  R_BULL_INNER,
  R_BULL_OUTER,
  R_TRIPLE_INNER,
  R_TRIPLE_OUTER,
  R_DOUBLE_INNER,
  R_DOUBLE_OUTER,
  R_SINGLE_INNER,
  type DartsState,
  type Throw,
} from './engine';

type Props = {
  onGameOver?: (winner: 0 | 1) => void;
};

const CANVAS_SIZE = 320; // px
const CR = CANVAS_SIZE / 2; // centre
const BOARD_R = CANVAS_SIZE * 0.46; // board radius in px

function toXY(r: number, theta: number) {
  return { x: CR + r * BOARD_R * Math.cos(theta), y: CR + r * BOARD_R * Math.sin(theta) };
}

// Sector wedge colors — alternating black/cream for singles, red/green for scoring rings
const WEDGE_COLORS = ['#2c2c2c', '#f5f0e8'] as const;
const TREBLE_COLORS = ['#c0392b', '#27ae60'] as const;
const DOUBLE_COLORS = ['#c0392b', '#27ae60'] as const;

function drawBoard(ctx: CanvasRenderingContext2D, darts: Array<{ x: number; y: number; color: string }>) {
  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Outer surround
  ctx.beginPath();
  ctx.arc(CR, CR, BOARD_R * 1.07, 0, Math.PI * 2);
  ctx.fillStyle = '#1a0a0a';
  ctx.fill();

  const sectorAngle = (2 * Math.PI) / 20;

  // Draw each sector: single (inner), treble, outer single, double
  for (let i = 0; i < 20; i++) {
    const startAngle = i * sectorAngle - Math.PI / 2 - sectorAngle / 2;
    const endAngle = startAngle + sectorAngle;
    const ci = i % 2;

    // Inner single
    drawWedge(ctx, startAngle, endAngle, R_SINGLE_INNER * BOARD_R, R_TRIPLE_INNER * BOARD_R, WEDGE_COLORS[ci]);
    // Treble ring
    drawWedge(ctx, startAngle, endAngle, R_TRIPLE_INNER * BOARD_R, R_TRIPLE_OUTER * BOARD_R, TREBLE_COLORS[ci]);
    // Outer single
    drawWedge(ctx, startAngle, endAngle, R_TRIPLE_OUTER * BOARD_R, R_DOUBLE_INNER * BOARD_R, WEDGE_COLORS[ci]);
    // Double ring
    drawWedge(ctx, startAngle, endAngle, R_DOUBLE_INNER * BOARD_R, R_DOUBLE_OUTER * BOARD_R, DOUBLE_COLORS[ci]);
  }

  // Gap between bull and singles (non-scoring)
  ctx.beginPath();
  ctx.arc(CR, CR, R_SINGLE_INNER * BOARD_R, 0, Math.PI * 2);
  ctx.fillStyle = '#1a0a0a';
  ctx.fill();

  // Outer bull
  ctx.beginPath();
  ctx.arc(CR, CR, R_BULL_OUTER * BOARD_R, 0, Math.PI * 2);
  ctx.fillStyle = '#27ae60';
  ctx.fill();

  // Inner bull
  ctx.beginPath();
  ctx.arc(CR, CR, R_BULL_INNER * BOARD_R, 0, Math.PI * 2);
  ctx.fillStyle = '#c0392b';
  ctx.fill();

  // Sector numbers
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${BOARD_R * 0.09}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numR = R_DOUBLE_OUTER * BOARD_R * 1.055;
  for (let i = 0; i < 20; i++) {
    const angle = i * sectorAngle - Math.PI / 2;
    ctx.fillText(String(SECTORS[i]!), CR + numR * Math.cos(angle), CR + numR * Math.sin(angle));
  }

  // Dart markers
  for (const dart of darts) {
    ctx.beginPath();
    ctx.arc(dart.x, dart.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = dart.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawWedge(
  ctx: CanvasRenderingContext2D,
  startAngle: number,
  endAngle: number,
  innerR: number,
  outerR: number,
  color: string,
) {
  ctx.beginPath();
  ctx.arc(CR, CR, outerR, startAngle, endAngle);
  ctx.arc(CR, CR, innerR, endAngle, startAngle, true);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const PLAYER_COLORS = ['#e74c3c', '#3498db'] as const;

export default function DartsScene({ onGameOver }: Props) {
  const [state, setState] = useState<DartsState>(initialState);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const aimRef = useRef<{ active: boolean; x: number; y: number } | null>(null);
  const [aimPos, setAimPos] = useState<{ x: number; y: number } | null>(null);

  // Collect all dart hit positions for drawing
  const dartMarkers = state.currentVisit.map((t, i) => {
    const { x, y } = toXY(t.actual.r, t.actual.theta);
    return { x, y, color: PLAYER_COLORS[state.turn] };
  });

  // Draw board on every state/aim change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawBoard(ctx, dartMarkers);

    // Aim crosshair
    if (aimPos && state.phase === 'aiming') {
      ctx.beginPath();
      ctx.arc(aimPos.x, aimPos.y, 10, 0, Math.PI * 2);
      ctx.strokeStyle = `${PLAYER_COLORS[state.turn]}cc`;
      ctx.lineWidth = 2;
      ctx.stroke();
      // crosshair lines
      ctx.beginPath();
      ctx.moveTo(aimPos.x - 14, aimPos.y);
      ctx.lineTo(aimPos.x + 14, aimPos.y);
      ctx.moveTo(aimPos.x, aimPos.y - 14);
      ctx.lineTo(aimPos.x, aimPos.y + 14);
      ctx.strokeStyle = `${PLAYER_COLORS[state.turn]}88`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });

  const getCanvasPos = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0]!.clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0]!.clientY : e.clientY;
    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  }, []);

  const handleStart = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (state.phase !== 'aiming') return;
    const pos = getCanvasPos(e);
    aimRef.current = { active: true, x: pos.x, y: pos.y };
    setAimPos(pos);
  }, [state.phase, getCanvasPos]);

  const handleMove = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (!aimRef.current?.active) return;
    const pos = getCanvasPos(e);
    aimRef.current.x = pos.x;
    aimRef.current.y = pos.y;
    setAimPos(pos);
  }, [getCanvasPos]);

  const handleEnd = useCallback(() => {
    if (!aimRef.current?.active || state.phase !== 'aiming') return;
    aimRef.current.active = false;
    const { x, y } = aimRef.current;
    // Convert canvas pos to polar board coords
    const dx = x - CR;
    const dy = y - CR;
    const r = Math.sqrt(dx * dx + dy * dy) / BOARD_R;
    const theta = Math.atan2(dy, dx);
    setAimPos(null);
    setState((prev) => {
      const next = throwDart(prev, Math.min(r, 1.1), theta, 0.07);
      if (next.phase === 'finished') onGameOver?.(next.winner!);
      return next;
    });
  }, [state.phase, onGameOver]);

  const handleDismissBust = useCallback(() => {
    setState((prev) => dismissBust(prev));
  }, []);

  const { players, turn, dartsInHand, currentVisit, phase, bustMessage } = state;

  const visitScore = currentVisit.reduce((s, t) => s + t.points, 0);
  const lastThrow = currentVisit[currentVisit.length - 1];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: 16, fontFamily: 'sans-serif' }}>
      {/* Scoreboard */}
      <div style={{ display: 'flex', gap: 12, width: '100%', maxWidth: 340 }}>
        {([0, 1] as const).map((p) => (
          <div
            key={p}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 12,
              background: turn === p ? `${PLAYER_COLORS[p]}22` : 'rgba(255,255,255,0.05)',
              border: `2px solid ${turn === p ? PLAYER_COLORS[p] : 'transparent'}`,
              textAlign: 'center',
            }}
          >
            <div style={{ color: PLAYER_COLORS[p], fontSize: 11, fontWeight: 700, marginBottom: 2 }}>P{p + 1}</div>
            <div style={{ color: '#fff', fontSize: 32, fontWeight: 800, lineHeight: 1 }}>{players[p].score}</div>
            <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 10, marginTop: 2 }}>
              {players[p].dartsThrown} darts
            </div>
          </div>
        ))}
      </div>

      {/* Board */}
      <canvas
        ref={canvasRef}
        width={CANVAS_SIZE}
        height={CANVAS_SIZE}
        style={{
          borderRadius: '50%',
          border: '4px solid #5D3A1A',
          touchAction: 'none',
          cursor: phase === 'aiming' ? 'crosshair' : 'default',
          maxWidth: '90vw',
          maxHeight: '90vw',
        }}
        onMouseDown={handleStart}
        onMouseMove={handleMove}
        onMouseUp={handleEnd}
        onTouchStart={handleStart}
        onTouchMove={handleMove}
        onTouchEnd={handleEnd}
      />

      {/* Status bar */}
      <div style={{ color: '#fff', fontSize: 14, textAlign: 'center', minHeight: 20 }}>
        {phase === 'aiming' && (
          <>
            <span style={{ color: PLAYER_COLORS[turn], fontWeight: 700 }}>P{turn + 1}</span>
            {' — '}{dartsInHand} dart{dartsInHand !== 1 ? 's' : ''} left
            {visitScore > 0 && <span style={{ color: 'rgba(255,255,255,0.5)' }}> · +{visitScore} this visit</span>}
          </>
        )}
        {phase === 'bust' && (
          <button
            onClick={handleDismissBust}
            style={{ padding: '8px 24px', background: '#c0392b', color: '#fff', border: 'none', borderRadius: 20, fontWeight: 700, cursor: 'pointer' }}
          >
            {bustMessage} — Next player
          </button>
        )}
        {phase === 'finished' && (
          <span style={{ color: PLAYER_COLORS[state.winner!], fontWeight: 800, fontSize: 18 }}>
            Player {(state.winner ?? 0) + 1} wins! 🎯
          </span>
        )}
      </div>

      {/* Last throw label */}
      {lastThrow && phase === 'aiming' && (
        <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>
          Last: <strong style={{ color: '#fff' }}>{segmentLabel(lastThrow.segment)}</strong> ({lastThrow.points} pts)
        </div>
      )}

      {/* Visit history — last 2 visits */}
      <div style={{ width: '100%', maxWidth: 340 }}>
        {players.map((pl, p) => {
          const last = pl.history[pl.history.length - 1];
          if (!last) return null;
          return (
            <div key={p} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
              <span style={{ color: PLAYER_COLORS[p as 0 | 1], fontSize: 11, fontWeight: 700, minWidth: 20 }}>P{p + 1}</span>
              {last.map((t, i) => (
                <span key={i} style={{
                  padding: '2px 7px',
                  background: 'rgba(255,255,255,0.08)',
                  borderRadius: 6,
                  color: '#fff',
                  fontSize: 12,
                }}>
                  {segmentLabel(t.segment)}
                </span>
              ))}
              <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>
                = {last.reduce((s, t) => s + t.points, 0)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
