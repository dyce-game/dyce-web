'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  initialState,
  applyShot,
  simulateShot,
  dragToVelocity,
  tick,
  BALL_START,
  HOOP_POS,
  HOOP_RADIUS,
  BALL_RADIUS,
  type BasketballState,
  type Vec2,
} from './engine';

type Props = {
  onGameOver?: (score: number) => void;
};

// --- Canvas layout ---
const CW = 340;
const CH = 260;
// Map world metres to canvas pixels
const WORLD_W = 7.0;  // metres visible
const WORLD_H = 5.0;
const SX = CW / WORLD_W;
const SY = CH / WORLD_H;

function wx(x: number) { return x * SX; }
function wy(y: number) { return CH - y * SY; } // flip Y

function drawScene(
  ctx: CanvasRenderingContext2D,
  state: BasketballState,
  animBall: Vec2 | null,
  trajectory: Vec2[] | null,
  swipeGuide: { startX: number; startY: number; curX: number; curY: number } | null,
) {
  // Background (court)
  ctx.fillStyle = '#c68642';
  ctx.fillRect(0, 0, CW, CH);

  // Floor line
  ctx.strokeStyle = '#a0622a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, wy(0));
  ctx.lineTo(CW, wy(0));
  ctx.stroke();

  // Backboard
  const bx = wx(HOOP_POS.x + HOOP_RADIUS * 2 + 0.1);
  ctx.fillStyle = '#ddd';
  ctx.fillRect(bx, wy(HOOP_POS.y + 0.5), 6, CH * 0.22);

  // Hoop (orange arc)
  ctx.strokeStyle = '#e67e22';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(wx(HOOP_POS.x), wy(HOOP_POS.y), HOOP_RADIUS * SX, 0, Math.PI);
  ctx.stroke();

  // Net (simple lines)
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;
  const netTop = wy(HOOP_POS.y);
  const netBot = netTop + 28;
  for (let i = 0; i <= 4; i++) {
    const nx = wx(HOOP_POS.x - HOOP_RADIUS) + i * (HOOP_RADIUS * 2 * SX) / 4;
    ctx.beginPath();
    ctx.moveTo(nx, netTop);
    ctx.lineTo(wx(HOOP_POS.x - HOOP_RADIUS * 0.4) + i * (HOOP_RADIUS * 0.8 * 2 * SX) / 4, netBot);
    ctx.stroke();
  }

  // Trajectory ghost
  if (trajectory && trajectory.length > 1) {
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.moveTo(wx(trajectory[0]!.x), wy(trajectory[0]!.y));
    for (let i = 1; i < trajectory.length; i++) {
      ctx.lineTo(wx(trajectory[i]!.x), wy(trajectory[i]!.y));
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Ball
  const ballPos = animBall ?? BALL_START;
  ctx.beginPath();
  ctx.arc(wx(ballPos.x), wy(ballPos.y), BALL_RADIUS * SX, 0, Math.PI * 2);
  ctx.fillStyle = '#e67e22';
  ctx.fill();
  ctx.strokeStyle = '#a04010';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Ball seam
  ctx.beginPath();
  ctx.arc(wx(ballPos.x), wy(ballPos.y), BALL_RADIUS * SX * 0.6, 0.3, Math.PI - 0.3);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Swipe guide arrow
  if (swipeGuide && state.phase === 'playing') {
    const { startX, startY, curX, curY } = swipeGuide;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(curX, curY);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export default function BasketballScene({ onGameOver }: Props) {
  const [state, setState] = useState<BasketballState>(() => initialState());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const swipeRef = useRef<{ startX: number; startY: number; active: boolean } | null>(null);
  const [swipeGuide, setSwipeGuide] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);

  // Animated ball state
  const [animBall, setAnimBall] = useState<Vec2 | null>(null);
  const [trajectory, setTrajectory] = useState<Vec2[] | null>(null);
  const animRef = useRef<{ points: Vec2[]; idx: number; timer: ReturnType<typeof setTimeout> | null }>({ points: [], idx: 0, timer: null });

  // Timer
  useEffect(() => {
    if (state.phase !== 'playing') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    lastTimeRef.current = performance.now();
    function loop(now: number) {
      const delta = now - lastTimeRef.current;
      lastTimeRef.current = now;
      setState((prev) => {
        const next = tick(prev, delta);
        if (next.phase === 'finished') onGameOver?.(next.score);
        return next;
      });
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [state.phase, onGameOver]);

  // Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawScene(ctx, state, animBall, trajectory, swipeGuide);
  });

  const getCanvasPos = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0]!.clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0]!.clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (CW / rect.width),
      y: (clientY - rect.top) * (CH / rect.height),
    };
  }, []);

  const handleStart = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (state.phase !== 'playing' || animBall !== null) return;
    const { x, y } = getCanvasPos(e);
    swipeRef.current = { startX: x, startY: y, active: true };
    setSwipeGuide({ startX: x, startY: y, curX: x, curY: y });
  }, [state.phase, animBall, getCanvasPos]);

  const handleMove = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (!swipeRef.current?.active) return;
    const { x, y } = getCanvasPos(e);
    setSwipeGuide({ startX: swipeRef.current.startX, startY: swipeRef.current.startY, curX: x, curY: y });
  }, [getCanvasPos]);

  const handleEnd = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (!swipeRef.current?.active || state.phase !== 'playing') return;
    swipeRef.current.active = false;
    setSwipeGuide(null);

    const { x, y } = getCanvasPos(e);
    const dx = x - swipeRef.current.startX;
    const dy = y - swipeRef.current.startY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 8) return; // too small a swipe

    const vel = dragToVelocity(dx, dy);
    if (vel.y <= 0) return; // must swipe upward (y decreases = up)

    const result = simulateShot(vel);

    // Animate ball along trajectory
    const pts = result.trajectory;
    animRef.current = { points: pts, idx: 0, timer: null };
    setTrajectory(null);

    function animStep() {
      const { idx, points } = animRef.current;
      if (idx >= points.length) {
        setAnimBall(null);
        setTrajectory(result.trajectory);
        setState((prev) => applyShot(prev, result));
        // Clear trajectory after a beat
        animRef.current.timer = setTimeout(() => setTrajectory(null), 1200);
        return;
      }
      setAnimBall(points[idx]!);
      animRef.current.idx = idx + 1;
      animRef.current.timer = setTimeout(animStep, 12);
    }
    animStep();
  }, [state.phase, getCanvasPos]);

  const { score, streak, shotsMade, shotsTaken, timeLeftMs, lastResult } = state;
  const pct = shotsTaken > 0 ? Math.round((shotsMade / shotsTaken) * 100) : 0;
  const secs = Math.ceil(timeLeftMs / 1000);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 16, fontFamily: 'sans-serif' }}>
      {/* HUD */}
      <div style={{ display: 'flex', gap: 16, color: '#fff' }}>
        <div style={hudCell}>
          <div style={hudVal}>{score}</div>
          <div style={hudLabel}>pts</div>
        </div>
        <div style={{ ...hudCell, border: `2px solid ${secs <= 10 ? '#e74c3c' : 'rgba(255,255,255,0.15)'}` }}>
          <div style={{ ...hudVal, color: secs <= 10 ? '#e74c3c' : '#fff' }}>{secs}</div>
          <div style={hudLabel}>sec</div>
        </div>
        <div style={hudCell}>
          <div style={hudVal}>{streak > 0 ? `×${streak}` : pct + '%'}</div>
          <div style={hudLabel}>{streak > 0 ? 'streak' : 'FG%'}</div>
        </div>
      </div>

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        width={CW}
        height={CH}
        style={{
          borderRadius: 10,
          border: '3px solid #8B4513',
          touchAction: 'none',
          cursor: state.phase === 'playing' ? 'pointer' : 'default',
          maxWidth: '100%',
        }}
        onMouseDown={handleStart}
        onMouseMove={handleMove}
        onMouseUp={handleEnd}
        onTouchStart={handleStart}
        onTouchMove={handleMove}
        onTouchEnd={handleEnd}
      />

      {/* Last result flash */}
      <div style={{ minHeight: 24, color: '#fff', fontSize: 15, fontWeight: 700, textAlign: 'center' }}>
        {lastResult?.kind === 'make' && (
          <span style={{ color: '#f1c40f' }}>
            +{lastResult.points} {lastResult.swish ? '🌀 Swish!' : '🏀'}
            {streak >= 3 && ` · ${streak}× streak!`}
          </span>
        )}
        {lastResult?.kind === 'miss' && <span style={{ color: 'rgba(255,255,255,0.4)' }}>Miss</span>}
        {state.phase === 'playing' && !lastResult && (
          <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13 }}>Swipe up to shoot</span>
        )}
      </div>
    </div>
  );
}

const hudCell: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '8px 18px',
  borderRadius: 10,
  background: 'rgba(255,255,255,0.08)',
  border: '2px solid rgba(255,255,255,0.15)',
  minWidth: 64,
};
const hudVal: React.CSSProperties = { fontSize: 24, fontWeight: 800, lineHeight: 1 };
const hudLabel: React.CSSProperties = { fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 2 };
