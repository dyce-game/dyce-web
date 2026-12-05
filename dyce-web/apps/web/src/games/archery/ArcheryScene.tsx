'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  initialState,
  releaseArrow,
  RINGS,
  TOTAL_ARROWS,
  scoreRating,
  type ArcheryState,
  type Vec2,
} from './engine';

type Props = {
  onGameOver?: (score: number) => void;
};

const CS = 300; // canvas size (square)
const CR = CS / 2; // centre
const FACE_R = CS * 0.44; // target face radius in px

function faceToCanvas(v: Vec2): { cx: number; cy: number } {
  return { cx: CR + v.x * FACE_R, cy: CR + v.y * FACE_R };
}

function canvasToFace(cx: number, cy: number): Vec2 {
  return { x: (cx - CR) / FACE_R, y: (cy - CR) / FACE_R };
}

function drawTarget(
  ctx: CanvasRenderingContext2D,
  arrows: ArcheryState['arrows'],
  aimPos: Vec2 | null,
  windDx: number,
) {
  ctx.clearRect(0, 0, CS, CS);

  // Background
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, CS, CS);

  // Target rings (draw from outside in)
  for (let i = RINGS.length - 1; i >= 0; i--) {
    const ring = RINGS[i]!;
    ctx.beginPath();
    ctx.arc(CR, CR, ring.outerR * FACE_R, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
    // Ring boundary line
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // Cross hairs on target
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(CR - FACE_R, CR);
  ctx.lineTo(CR + FACE_R, CR);
  ctx.moveTo(CR, CR - FACE_R);
  ctx.lineTo(CR, CR + FACE_R);
  ctx.stroke();

  // Wind drift indicator (arrow showing wind direction/strength on target edge)
  if (Math.abs(windDx) > 0.01) {
    const wScale = windDx * FACE_R * 3;
    const y = CR;
    ctx.beginPath();
    ctx.moveTo(CR - wScale - 20, y);
    ctx.lineTo(CR - wScale + 20, y);
    ctx.strokeStyle = 'rgba(173,216,230,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // arrowhead
    ctx.beginPath();
    const dir = wScale > 0 ? 1 : -1;
    ctx.moveTo(CR - wScale + dir * 20, y);
    ctx.lineTo(CR - wScale + dir * 12, y - 5);
    ctx.lineTo(CR - wScale + dir * 12, y + 5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(173,216,230,0.6)';
    ctx.fill();
  }

  // Aim crosshair
  if (aimPos) {
    const { cx, cy } = faceToCanvas(aimPos);
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy); ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy + 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Arrow holes
  for (const arrow of arrows) {
    const { cx, cy } = faceToCanvas(arrow.actual);
    // Shaft
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy);
    ctx.strokeStyle = '#8B4513';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Nock (top)
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx - 2, cy - 16, 4, 4);
    // Tip dot
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#555';
    ctx.fill();
    // Score label
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(arrow.label, cx, cy - 17);
  }
}

export default function ArcheryScene({ onGameOver }: Props) {
  const [state, setState] = useState<ArcheryState>(() => initialState());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number } | null>(null);
  const [aimPos, setAimPos] = useState<Vec2 | null>(null);
  const [lastArrow, setLastArrow] = useState<ArcheryState['arrows'][number] | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawTarget(ctx, state.arrows, aimPos, state.wind.dx);
  });

  const getPos = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0]!.clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0]!.clientY : e.clientY;
    const cx = (clientX - rect.left) * (CS / rect.width);
    const cy = (clientY - rect.top) * (CS / rect.height);
    return canvasToFace(cx, cy);
  }, []);

  const handleStart = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (state.phase !== 'aiming') return;
    const pos = getPos(e);
    dragRef.current = { active: true, startX: pos.x, startY: pos.y };
    setAimPos(pos);
  }, [state.phase, getPos]);

  const handleMove = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (!dragRef.current?.active) return;
    setAimPos(getPos(e));
  }, [getPos]);

  const handleEnd = useCallback(() => {
    if (!dragRef.current?.active || state.phase !== 'aiming') return;
    dragRef.current.active = false;
    if (!aimPos) return;
    setAimPos(null);
    setState((prev) => {
      const next = releaseArrow(prev, aimPos);
      const arrow = next.arrows[next.arrows.length - 1] ?? null;
      setLastArrow(arrow);
      if (next.phase === 'finished') onGameOver?.(next.totalScore);
      return next;
    });
  }, [state.phase, aimPos, onGameOver]);

  const { totalScore, arrowsLeft, wind, phase } = state;
  const arrowsFired = TOTAL_ARROWS - arrowsLeft;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 16, fontFamily: 'sans-serif' }}>
      {/* HUD */}
      <div style={{ display: 'flex', gap: 12, color: '#fff' }}>
        <div style={hudCell}>
          <div style={hudVal}>{totalScore}</div>
          <div style={hudLabel}>score</div>
        </div>
        <div style={hudCell}>
          <div style={hudVal}>{arrowsLeft}</div>
          <div style={hudLabel}>arrows</div>
        </div>
        <div style={{ ...hudCell, minWidth: 90 }}>
          <div style={{ fontSize: 11, color: '#add8e6', fontWeight: 700 }}>💨 {wind.label}</div>
          <div style={hudLabel}>wind</div>
        </div>
      </div>

      {/* Target canvas */}
      <canvas
        ref={canvasRef}
        width={CS}
        height={CS}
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

      {/* Last shot result */}
      <div style={{ minHeight: 24, textAlign: 'center' }}>
        {lastArrow && phase === 'aiming' && (
          <span style={{ color: lastArrow.score >= 9 ? '#f1c40f' : lastArrow.score >= 7 ? '#e74c3c' : '#fff', fontWeight: 700, fontSize: 15 }}>
            {lastArrow.label === 'X' ? '🎯 X — perfect!' : lastArrow.score === 0 ? '💨 Miss' : `${lastArrow.label} — ${lastArrow.score} pts`}
          </span>
        )}
        {phase === 'aiming' && !lastArrow && (
          <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>Tap the target to aim, release to shoot</span>
        )}
        {phase === 'finished' && (
          <span style={{ color: '#f1c40f', fontWeight: 800, fontSize: 16 }}>
            {totalScore}/100 — {scoreRating(totalScore)}
          </span>
        )}
      </div>

      {/* Arrow score strip */}
      {state.arrows.length > 0 && (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
          {state.arrows.map((a, i) => (
            <div
              key={i}
              style={{
                width: 26,
                height: 26,
                borderRadius: 6,
                background: a.score >= 9 ? '#f1c40f33' : a.score >= 7 ? '#e74c3c33' : 'rgba(255,255,255,0.08)',
                border: `1.5px solid ${a.score >= 9 ? '#f1c40f' : a.score >= 7 ? '#e74c3c' : 'rgba(255,255,255,0.15)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              {a.label}
            </div>
          ))}
          {/* Empty slots */}
          {Array.from({ length: arrowsLeft }).map((_, i) => (
            <div
              key={`empty-${i}`}
              style={{
                width: 26, height: 26, borderRadius: 6,
                background: 'transparent',
                border: '1.5px dashed rgba(255,255,255,0.15)',
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const hudCell: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 16px', borderRadius: 10, background: 'rgba(255,255,255,0.08)', border: '2px solid rgba(255,255,255,0.15)', minWidth: 60 };
const hudVal: React.CSSProperties = { fontSize: 24, fontWeight: 800, lineHeight: 1, color: '#fff' };
const hudLabel: React.CSSProperties = { fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 2 };
