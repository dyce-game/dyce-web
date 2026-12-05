'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  initialState,
  roll,
  move,
  botMove,
  validMoves,
  COLORS,
  HOME_COL_START,
  FINISHED,
  YARD,
  SAFE_SQUARES,
  type Color,
  type LudoState,
  type Token,
} from './engine';

// --- Board geometry helpers (flat 2D board rendered as CSS grid) ---

// Classic Ludo board: 15×15 cells.
// Column/row mapping for the main track, clockwise from top-left corner:
const BOARD_SIZE = 15;

// Map main-track position (0–51) to [col, row] on a 15×15 grid.
// Red starts at 0 (column 6, row 13), moves up the right side of the left column.
const TRACK_COORDS: [number, number][] = (() => {
  const coords: [number, number][] = new Array(52);
  // Bottom-left column going up (red home column side), positions 0–5
  for (let i = 0; i < 6; i++) coords[i] = [6, 13 - i]; // col 6, rows 13→8
  coords[6] = [6, 7]; // turning square left side
  // Left column going left, 7–11
  for (let i = 0; i < 5; i++) coords[7 + i] = [5 - i, 7]; // cols 5→1, row 7
  coords[12] = [0, 7]; // left-most col
  // Top-left corner going up, 13–14
  coords[13] = [0, 6]; // blue entry
  coords[14] = [0, 5];
  // Top row going right, 15–19
  for (let i = 0; i < 5; i++) coords[15 + i] = [1 + i, 5]; // rows 5, cols 1→5
  // turning square, 20
  coords[20] = [6, 5];
  coords[21] = [6, 0]; // shouldn't happen but guard
  // Top column going up, 21→26
  coords[21] = [6, 4];
  for (let i = 0; i < 5; i++) coords[22 + i] = [6, 3 - i]; // row 3→-1 — clamp:
  // redo top column properly
  coords[21] = [6, 4];
  coords[22] = [6, 3];
  coords[23] = [6, 2];
  coords[24] = [6, 1];
  coords[25] = [6, 0];
  coords[26] = [7, 0]; // green entry
  // Right side going down
  coords[27] = [8, 0];
  coords[28] = [8, 1];
  coords[29] = [8, 2];
  coords[30] = [8, 3];
  coords[31] = [8, 4];
  // turning
  coords[32] = [8, 5];
  // right column going right
  coords[33] = [9, 5];
  coords[34] = [10, 5];
  coords[35] = [11, 5];
  coords[36] = [12, 5];
  coords[37] = [13, 5];
  coords[38] = [14, 5]; // yellow entry
  // bottom of right col going down
  coords[39] = [14, 6];
  coords[40] = [14, 7];
  // right bottom going left
  coords[41] = [13, 7];
  coords[42] = [12, 7];
  coords[43] = [11, 7];
  coords[44] = [10, 7];
  coords[45] = [9, 7];
  // turning
  coords[46] = [8, 7];
  coords[47] = [8, 8];
  coords[48] = [8, 9];
  coords[49] = [8, 10];
  coords[50] = [8, 11];
  coords[51] = [8, 12];
  return coords;
})();

// Home column coords per color (positions 52–75 → 6 entries each)
const HOME_COL_COORDS: Record<Color, [number, number][]> = {
  red: [[6, 12], [6, 11], [6, 10], [6, 9], [6, 8], [6, 7]],
  blue: [[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  yellow: [[13, 8], [12, 8], [11, 8], [10, 8], [9, 8], [8, 8]],
};

// Yard positions (4 tokens per color, 2×2 within each quadrant)
const YARD_COORDS: Record<Color, [number, number][]> = {
  red: [[1, 10], [2, 10], [1, 11], [2, 11]],
  blue: [[1, 2], [2, 2], [1, 3], [2, 3]],
  green: [[10, 2], [11, 2], [10, 3], [11, 3]],
  yellow: [[10, 10], [11, 10], [10, 11], [11, 11]],
};

function tokenCoord(token: Token): [number, number] {
  if (token.pos === FINISHED) {
    // stack at center
    const ci = COLORS.indexOf(token.color);
    return ([[7, 7], [7, 7], [7, 7], [7, 7]] as [number, number][])[ci] ?? [7, 7];
  }
  if (token.pos === YARD) {
    return YARD_COORDS[token.color][token.id] ?? [0, 0];
  }
  const hcStart = HOME_COL_START[token.color];
  if (token.pos >= hcStart && token.pos < hcStart + 6) {
    return HOME_COL_COORDS[token.color][token.pos - hcStart] ?? [0, 0];
  }
  return TRACK_COORDS[token.pos] ?? [0, 0];
}

// --- Color styles ---
const COLOR_HEX: Record<Color, string> = {
  red: '#e74c3c',
  blue: '#3498db',
  green: '#2ecc71',
  yellow: '#f1c40f',
};
const COLOR_LIGHT: Record<Color, string> = {
  red: '#fde8e6',
  blue: '#d6eaf8',
  green: '#d5f5e3',
  yellow: '#fef9e7',
};

// --- Component ---

type Props = {
  numHumans?: number; // 1–4
  onGameOver?: (winner: Color) => void;
};

export default function LudoScene({ numHumans = 1, onGameOver }: Props) {
  const humanColors = COLORS.slice(0, numHumans) as Color[];
  const [state, setState] = useState<LudoState>(() => initialState(humanColors));
  const botTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isHumanTurn = state.humanPlayers.includes(state.turn);

  // Run bot turn after a short delay
  useEffect(() => {
    if (state.phase === 'finished') {
      onGameOver?.(state.winner!);
      return;
    }
    if (!isHumanTurn) {
      botTimer.current = setTimeout(() => {
        setState((prev) => {
          if (prev.phase === 'rolling') return roll(prev);
          if (prev.phase === 'moving') return botMove(prev);
          return prev;
        });
      }, 700);
    }
    return () => {
      if (botTimer.current) clearTimeout(botTimer.current);
    };
  }, [state.phase, state.turn, isHumanTurn, onGameOver, state.winner]);

  const handleRoll = useCallback(() => {
    if (!isHumanTurn || state.phase !== 'rolling') return;
    setState((prev) => roll(prev));
  }, [isHumanTurn, state.phase]);

  const handleTokenClick = useCallback(
    (token: Token) => {
      if (!isHumanTurn || state.phase !== 'moving') return;
      if (token.color !== state.turn) return;
      const moves = validMoves(state, state.turn);
      if (!moves.find((t) => t.id === token.id)) return;
      setState((prev) => move(prev, token.id));
    },
    [isHumanTurn, state],
  );

  const movable = state.phase === 'moving' ? validMoves(state, state.turn) : [];
  const movableIds = new Set(movable.map((t) => `${t.color}-${t.id}`));

  const cellSize = 40; // px

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16,
        padding: 16,
        userSelect: 'none',
        fontFamily: 'sans-serif',
      }}
    >
      {/* Turn indicator */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 20px',
          borderRadius: 24,
          background: 'rgba(255,255,255,0.08)',
          border: `2px solid ${COLOR_HEX[state.turn]}`,
          color: '#fff',
          fontSize: 15,
          fontWeight: 700,
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: COLOR_HEX[state.turn],
            display: 'inline-block',
          }}
        />
        {state.phase === 'finished'
          ? `${state.winner} wins! 🎉`
          : `${state.turn}'s turn${!isHumanTurn ? ' (bot)' : ''}`}
      </div>

      {/* Board */}
      <div
        style={{
          position: 'relative',
          width: BOARD_SIZE * cellSize,
          height: BOARD_SIZE * cellSize,
          background: '#1a1a2e',
          border: '2px solid rgba(255,255,255,0.15)',
          borderRadius: 8,
          flexShrink: 0,
        }}
      >
        {/* Quadrant backgrounds */}
        {(
          [
            { color: 'red' as Color, top: 9 * cellSize, left: 0, w: 6 * cellSize, h: 6 * cellSize },
            { color: 'blue' as Color, top: 0, left: 0, w: 6 * cellSize, h: 6 * cellSize },
            { color: 'green' as Color, top: 0, left: 9 * cellSize, w: 6 * cellSize, h: 6 * cellSize },
            { color: 'yellow' as Color, top: 9 * cellSize, left: 9 * cellSize, w: 6 * cellSize, h: 6 * cellSize },
          ] as const
        ).map(({ color, top, left, w, h }) => (
          <div
            key={color}
            style={{
              position: 'absolute',
              top,
              left,
              width: w,
              height: h,
              background: COLOR_LIGHT[color],
              opacity: 0.18,
              borderRadius: 4,
            }}
          />
        ))}

        {/* Safe squares */}
        {Array.from(SAFE_SQUARES).map((pos) => {
          const [col, row] = TRACK_COORDS[pos] ?? [-1, -1];
          if (col < 0) return null;
          return (
            <div
              key={`safe-${pos}`}
              style={{
                position: 'absolute',
                left: col * cellSize + 2,
                top: row * cellSize + 2,
                width: cellSize - 4,
                height: cellSize - 4,
                background: 'rgba(255,255,255,0.08)',
                borderRadius: 4,
                fontSize: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ★
            </div>
          );
        })}

        {/* Tokens */}
        {state.tokens.map((token) => {
          const [col, row] = tokenCoord(token);
          const key = `${token.color}-${token.id}`;
          const isMovable = movableIds.has(key) && isHumanTurn;
          return (
            <div
              key={key}
              onClick={() => handleTokenClick(token)}
              style={{
                position: 'absolute',
                left: col * cellSize + cellSize * 0.15,
                top: row * cellSize + cellSize * 0.15,
                width: cellSize * 0.7,
                height: cellSize * 0.7,
                borderRadius: '50%',
                background: COLOR_HEX[token.color],
                border: isMovable ? '3px solid #fff' : '2px solid rgba(0,0,0,0.3)',
                boxShadow: isMovable ? `0 0 10px ${COLOR_HEX[token.color]}` : 'none',
                cursor: isMovable ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                fontWeight: 800,
                color: '#fff',
                transition: 'left 0.2s, top 0.2s',
                zIndex: isMovable ? 10 : 5,
              }}
            >
              {token.id + 1}
            </div>
          );
        })}
      </div>

      {/* Dice + roll button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 10,
            background: 'rgba(255,255,255,0.1)',
            border: '2px solid rgba(255,255,255,0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 32,
            color: '#fff',
          }}
        >
          {state.dice > 0 ? ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'][state.dice - 1] : '🎲'}
        </div>

        {isHumanTurn && state.phase === 'rolling' && (
          <button
            onClick={handleRoll}
            style={{
              padding: '12px 28px',
              background: COLOR_HEX[state.turn],
              color: '#fff',
              border: 'none',
              borderRadius: 24,
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Roll
          </button>
        )}

        {isHumanTurn && state.phase === 'moving' && (
          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14 }}>
            Tap a highlighted token to move
          </div>
        )}

        {!isHumanTurn && state.phase !== 'finished' && (
          <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14 }}>Bot thinking…</div>
        )}
      </div>

      {/* Player legend */}
      <div style={{ display: 'flex', gap: 12 }}>
        {COLORS.map((color) => {
          const finished = state.tokens.filter((t) => t.color === color && t.pos === FINISHED).length;
          const isBot = !state.humanPlayers.includes(color);
          return (
            <div
              key={color}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 12,
                background: state.turn === color ? `${COLOR_HEX[color]}22` : 'transparent',
                border: `1px solid ${state.turn === color ? COLOR_HEX[color] : 'transparent'}`,
              }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: COLOR_HEX[color],
                  display: 'inline-block',
                }}
              />
              <span style={{ color: '#fff', fontSize: 12 }}>
                {color} {isBot ? '🤖' : '👤'} {finished}/4
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
