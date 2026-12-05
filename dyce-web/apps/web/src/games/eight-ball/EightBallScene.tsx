'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  initialState,
  shoot,
  tick,
  ballColor,
  ballGroup,
  POCKETS,
  TABLE_W,
  TABLE_H,
  BALL_R,
  type EightBallState,
  type Vec2,
} from './engine';

type Props = {
  onGameOver?: (winner: 0 | 1) => void;
};

// Canvas scale: fit table into ~360 px wide
const SCALE = 340 / TABLE_W; // px per metre

function toCanvas(p: Vec2): { cx: number; cy: number } {
  return { cx: p.x * SCALE, cy: p.y * SCALE };
}

const CW = TABLE_W * SCALE;
const CH = TABLE_H * SCALE;
const BR = BALL_R * SCALE;

export default function EightBallScene({ onGameOver }: Props) {
  const [state, setState] = useState<EightBallState>(initialState);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Aim state
  const aimRef = useRef<{ active: boolean; startX: number; startY: number; angle: number; power: number }>({
    active: false, startX: 0, startY: 0, angle: 0, power: 0,
  });
  const [aimDisplay, setAimDisplay] = useState<{ angle: number; power: number } | null>(null);

  // Run physics loop while rolling
  useEffect(() => {
    if (state.phase !== 'rolling') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (state.phase === 'finished') onGameOver?.(state.winner!);
      return;
    }
    function loop() {
      setState((prev) => {
        if (prev.phase !== 'rolling') return prev;
        return tick(prev, 4);
      });
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [state.phase, onGameOver, state.winner]);

  // Draw on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Table
    ctx.fillStyle = '#1a7a40';
    ctx.fillRect(0, 0, CW, CH);

    // Rail
    ctx.strokeStyle = '#8B4513';
    ctx.lineWidth = 6;
    ctx.strokeRect(0, 0, CW, CH);

    // Pockets
    for (const p of POCKETS) {
      const { cx, cy } = toCanvas(p);
      ctx.beginPath();
      ctx.arc(cx, cy, BR * 1.4, 0, Math.PI * 2);
      ctx.fillStyle = '#000';
      ctx.fill();
    }

    // Aim line
    if (aimDisplay && state.phase === 'aiming') {
      const cue = state.balls.find((b) => b.id === 0 && !b.pocketed);
      if (cue) {
        const { cx, cy } = toCanvas(cue.pos);
        ctx.save();
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = `rgba(255,255,255,${0.3 + aimDisplay.power * 0.5})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(
          cx + Math.cos(aimDisplay.angle) * aimDisplay.power * 80,
          cy + Math.sin(aimDisplay.angle) * aimDisplay.power * 80,
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    // Balls
    for (const ball of state.balls) {
      if (ball.pocketed) continue;
      const { cx, cy } = toCanvas(ball.pos);
      ctx.beginPath();
      ctx.arc(cx, cy, BR, 0, Math.PI * 2);
      ctx.fillStyle = ballColor(ball.id);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Stripe overlay for balls 9–15
      if (ball.id >= 9) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, BR, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = '#f5f5f5';
        ctx.fillRect(cx - BR, cy - BR * 0.45, BR * 2, BR * 0.9);
        ctx.restore();
      }

      // Ball number
      ctx.fillStyle = ball.id === 0 ? '#999' : '#fff';
      ctx.font = `bold ${BR * 0.9}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (ball.id > 0) ctx.fillText(String(ball.id), cx, cy + 0.5);
    }
  }, [state, aimDisplay]);

  // Touch/mouse input for aiming
  const getCanvasPos = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0]!.clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0]!.clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const handleStart = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (state.phase !== 'aiming') return;
    const { x, y } = getCanvasPos(e);
    aimRef.current = { active: true, startX: x, startY: y, angle: 0, power: 0 };
  }, [state.phase, getCanvasPos]);

  const handleMove = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (!aimRef.current.active || state.phase !== 'aiming') return;
    const { x, y } = getCanvasPos(e);
    const dx = x - aimRef.current.startX;
    const dy = y - aimRef.current.startY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    // Shoot in opposite direction of drag (slingshot)
    const angle = Math.atan2(-dy, -dx);
    const power = Math.min(dist / 60, 1);
    aimRef.current.angle = angle;
    aimRef.current.power = power;
    setAimDisplay({ angle, power });
  }, [state.phase, getCanvasPos]);

  const handleEnd = useCallback(() => {
    if (!aimRef.current.active) return;
    aimRef.current.active = false;
    if (state.phase !== 'aiming') return;
    const { angle, power } = aimRef.current;
    if (power < 0.05) { setAimDisplay(null); return; }
    setState((prev) => shoot(prev, angle, power));
    setAimDisplay(null);
  }, [state.phase]);

  const { groups, turn } = state;
  const myGroup = groups[turn];
  const oppGroup = groups[turn === 0 ? 1 : 0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 16 }}>
      {/* HUD */}
      <div style={{ display: 'flex', gap: 16, color: '#fff', fontSize: 13, fontWeight: 600 }}>
        {([0, 1] as const).map((p) => (
          <div
            key={p}
            style={{
              padding: '6px 14px',
              borderRadius: 20,
              background: turn === p ? 'rgba(255,255,255,0.15)' : 'transparent',
              border: `1.5px solid ${turn === p ? '#fff' : 'rgba(255,255,255,0.2)'}`,
            }}
          >
            P{p + 1} {groups[p] ? `· ${groups[p]}` : ''}
          </div>
        ))}
      </div>

      {/* Canvas table */}
      <canvas
        ref={canvasRef}
        width={CW}
        height={CH}
        style={{
          borderRadius: 6,
          border: '3px solid #5D3A1A',
          touchAction: 'none',
          cursor: state.phase === 'aiming' ? 'crosshair' : 'default',
          maxWidth: '100%',
        }}
        onMouseDown={handleStart}
        onMouseMove={handleMove}
        onMouseUp={handleEnd}
        onTouchStart={handleStart}
        onTouchMove={handleMove}
        onTouchEnd={handleEnd}
      />

      {/* Status */}
      <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13, textAlign: 'center' }}>
        {state.phase === 'rolling' && 'Rolling…'}
        {state.phase === 'aiming' && (
          state.scratched
            ? '⚠️ Scratch — ball in hand. Drag to aim.'
            : myGroup
            ? `Your balls: ${myGroup}. Drag to aim.`
            : 'Pocket any ball to claim a group. Drag to aim.'
        )}
        {state.phase === 'finished' && `Player ${(state.winner ?? 0) + 1} wins! 🎱`}
      </div>

      {/* Ball tracker */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
        {state.balls
          .filter((b) => b.id !== 0)
          .map((b) => (
            <div
              key={b.id}
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: b.pocketed ? 'rgba(255,255,255,0.1)' : ballColor(b.id),
                border: `1.5px solid ${b.pocketed ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.3)'}`,
                opacity: b.pocketed ? 0.3 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 9,
                fontWeight: 800,
                color: '#fff',
              }}
            >
              {b.id}
            </div>
          ))}
      </div>
    </div>
  );
}
