/**
 * 8-Ball pool engine — 2D top-down physics, no rendering dependency.
 *
 * Table: 2.24 m × 1.12 m (standard 8-ball table proportions).
 * Origin at top-left corner. X right, Y down.
 * Pockets: 6 — four corners + two mid-rail.
 *
 * Ball numbering:
 *   0  = cue ball (white)
 *   1–7  = solids (yellow group)
 *   8  = eight ball
 *   9–15 = stripes (red group)
 */

export type Vec2 = { x: number; y: number };

export type BallId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export type Ball = {
  id: BallId;
  pos: Vec2;
  vel: Vec2;
  pocketed: boolean;
};

export type Group = 'solids' | 'stripes' | null;

export type EightBallState = {
  balls: Ball[];
  turn: 0 | 1; // player index
  groups: [Group, Group]; // group assigned to player 0, player 1
  phase: 'aiming' | 'rolling' | 'finished';
  winner: 0 | 1 | null;
  fouls: number; // scratch / foul count this turn
  lastPocketedGroup: Group; // used to assign groups after first legal pocket
  scratched: boolean; // cue ball pocketed this shot
};

// --- Constants ---
export const TABLE_W = 2.24;
export const TABLE_H = 1.12;
export const BALL_R = 0.028; // 57 mm diameter / 2
const POCKET_R = 0.057; // pocket opening radius
const FRICTION = 0.985; // per physics step (~60 Hz)
const STOP_SPEED = 0.002; // m/s — treat as stopped below this
const RESTITUTION = 0.92; // ball–ball
const WALL_RESTITUTION = 0.75;
const MAX_CUE_POWER = 3.5; // m/s max cue impulse

// Six pocket positions
export const POCKETS: Vec2[] = [
  { x: 0, y: 0 },
  { x: TABLE_W / 2, y: 0 },
  { x: TABLE_W, y: 0 },
  { x: 0, y: TABLE_H },
  { x: TABLE_W / 2, y: TABLE_H },
  { x: TABLE_W, y: TABLE_H },
];

// --- Math helpers ---
function len(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.y * v.y);
}
function norm(v: Vec2): Vec2 {
  const l = len(v) || 1;
  return { x: v.x / l, y: v.y / l };
}
function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}
function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}
function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}
function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}
function dist(a: Vec2, b: Vec2): number {
  return len(sub(a, b));
}

// --- Rack setup ---
// Triangle rack: 15 balls, tip at (1.68, 0.56), rows expand left.
function rackPositions(): Vec2[] {
  const tip: Vec2 = { x: TABLE_W * 0.75, y: TABLE_H / 2 };
  const dx = BALL_R * 2.02; // slight gap to avoid overlap
  const dy = BALL_R * Math.sqrt(3) * 1.01;
  const positions: Vec2[] = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      positions.push({
        x: tip.x + row * dx,
        y: tip.y - (row * dy) / 2 + col * dy,
      });
    }
  }
  return positions; // 15 positions
}

// Standard 8-ball rack order: 8-ball at center (position 4), corners stripes/solids
const RACK_ORDER: BallId[] = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];

export function initialState(): EightBallState {
  const rackPos = rackPositions();
  const balls: Ball[] = [];

  // Cue ball
  balls.push({ id: 0, pos: { x: TABLE_W * 0.25, y: TABLE_H / 2 }, vel: { x: 0, y: 0 }, pocketed: false });

  // Rack balls
  RACK_ORDER.forEach((id, i) => {
    balls.push({ id, pos: rackPos[i]!, vel: { x: 0, y: 0 }, pocketed: false });
  });

  return {
    balls,
    turn: 0,
    groups: [null, null],
    phase: 'aiming',
    winner: null,
    fouls: 0,
    lastPocketedGroup: null,
    scratched: false,
  };
}

// --- Shoot cue ---
export function shoot(state: EightBallState, angle: number, power: number): EightBallState {
  if (state.phase !== 'aiming') return state;
  const speed = Math.min(power, 1) * MAX_CUE_POWER;
  const balls = state.balls.map((b) =>
    b.id === 0
      ? { ...b, vel: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed } }
      : b,
  );
  return { ...state, balls, phase: 'rolling', scratched: false, fouls: 0 };
}

// --- Physics step ---
function stepPhysics(balls: Ball[], dt: number): Ball[] {
  let updated = balls.map((b) => {
    if (b.pocketed) return b;
    // Friction
    const speed = len(b.vel);
    const newVel = speed > STOP_SPEED ? scale(b.vel, FRICTION) : { x: 0, y: 0 };
    const newPos = add(b.pos, scale(newVel, dt));
    return { ...b, pos: newPos, vel: newVel };
  });

  // Wall collisions
  updated = updated.map((b) => {
    if (b.pocketed) return b;
    let { pos, vel } = b;
    if (pos.x - BALL_R < 0) { pos = { ...pos, x: BALL_R }; vel = { ...vel, x: Math.abs(vel.x) * WALL_RESTITUTION }; }
    if (pos.x + BALL_R > TABLE_W) { pos = { ...pos, x: TABLE_W - BALL_R }; vel = { ...vel, x: -Math.abs(vel.x) * WALL_RESTITUTION }; }
    if (pos.y - BALL_R < 0) { pos = { ...pos, y: BALL_R }; vel = { ...vel, y: Math.abs(vel.y) * WALL_RESTITUTION }; }
    if (pos.y + BALL_R > TABLE_H) { pos = { ...pos, y: TABLE_H - BALL_R }; vel = { ...vel, y: -Math.abs(vel.y) * WALL_RESTITUTION }; }
    return { ...b, pos, vel };
  });

  // Ball–ball collisions
  for (let i = 0; i < updated.length; i++) {
    for (let j = i + 1; j < updated.length; j++) {
      const a = updated[i]!;
      const b = updated[j]!;
      if (a.pocketed || b.pocketed) continue;
      const d = dist(a.pos, b.pos);
      if (d < BALL_R * 2 && d > 0) {
        const n = norm(sub(b.pos, a.pos));
        // Separate
        const overlap = BALL_R * 2 - d;
        updated[i] = { ...a, pos: sub(a.pos, scale(n, overlap / 2)) };
        updated[j] = { ...b, pos: add(b.pos, scale(n, overlap / 2)) };
        // Elastic collision impulse
        const relVel = sub(a.vel, b.vel);
        const impulse = dot(relVel, n) * RESTITUTION;
        if (impulse > 0) {
          updated[i] = { ...updated[i]!, vel: sub(a.vel, scale(n, impulse)) };
          updated[j] = { ...updated[j]!, vel: add(b.vel, scale(n, impulse)) };
        }
      }
    }
  }

  // Pocket detection
  updated = updated.map((b) => {
    if (b.pocketed) return b;
    for (const pocket of POCKETS) {
      if (dist(b.pos, pocket) < POCKET_R) {
        return { ...b, pocketed: true, vel: { x: 0, y: 0 } };
      }
    }
    return b;
  });

  return updated;
}

function allStopped(balls: Ball[]): boolean {
  return balls.every((b) => b.pocketed || (Math.abs(b.vel.x) < STOP_SPEED && Math.abs(b.vel.y) < STOP_SPEED));
}

// --- Advance simulation (call repeatedly until phase === 'aiming') ---
const STEP_DT = 1 / 120;

export function tick(state: EightBallState, steps = 4): EightBallState {
  if (state.phase !== 'rolling') return state;

  let balls = state.balls;
  for (let i = 0; i < steps; i++) {
    balls = stepPhysics(balls, STEP_DT);
  }

  if (!allStopped(balls)) {
    return { ...state, balls };
  }

  // --- Resolve turn outcome ---
  const prevBalls = state.balls;
  const justPocketed = balls
    .filter((b) => !prevBalls.find((p) => p.id === b.id)?.pocketed && b.pocketed)
    .map((b) => b.id as BallId);

  const scratched = justPocketed.includes(0);
  const eightPocketed = justPocketed.includes(8);

  // Determine groups
  let groups = state.groups as [Group, Group];
  const solidsPocketed = justPocketed.filter((id) => id >= 1 && id <= 7).length;
  const stripesPocketed = justPocketed.filter((id) => id >= 9 && id <= 15).length;

  if (groups[0] === null && groups[1] === null) {
    if (solidsPocketed > 0 && stripesPocketed === 0) {
      groups = [state.turn === 0 ? 'solids' : 'stripes', state.turn === 0 ? 'stripes' : 'solids'];
    } else if (stripesPocketed > 0 && solidsPocketed === 0) {
      groups = [state.turn === 0 ? 'stripes' : 'solids', state.turn === 0 ? 'solids' : 'stripes'];
    }
  }

  const myGroup = groups[state.turn];
  const myBalls = balls.filter((b) => !b.pocketed && (myGroup === 'solids' ? b.id >= 1 && b.id <= 7 : myGroup === 'stripes' ? b.id >= 9 && b.id <= 15 : false));
  const myGroupClear = myGroup !== null && myBalls.length === 0;

  // 8-ball win/loss
  if (eightPocketed) {
    // Win if my group is cleared and no scratch; else lose
    const winner: 0 | 1 = (!scratched && myGroupClear) ? state.turn : (state.turn === 0 ? 1 : 0);
    return { ...state, balls, groups, phase: 'finished', winner, scratched };
  }

  // Scratch: opponent gets ball-in-hand
  const myLegalPocket = myGroup === null
    ? justPocketed.some((id) => id !== 0 && id !== 8)
    : justPocketed.some((id) => myGroup === 'solids' ? id >= 1 && id <= 7 : id >= 9 && id <= 15);

  const nextTurn: 0 | 1 = scratched || !myLegalPocket ? (state.turn === 0 ? 1 : 0) : state.turn;

  // Respawn cue if scratched
  let finalBalls = balls;
  if (scratched) {
    finalBalls = balls.map((b) =>
      b.id === 0 ? { ...b, pocketed: false, pos: { x: TABLE_W * 0.25, y: TABLE_H / 2 }, vel: { x: 0, y: 0 } } : b,
    );
  }

  return {
    ...state,
    balls: finalBalls,
    turn: nextTurn,
    groups,
    phase: 'aiming',
    winner: null,
    scratched,
    fouls: scratched ? state.fouls + 1 : 0,
    lastPocketedGroup: null,
  };
}

// --- Helpers for UI ---
export function ballGroup(id: BallId): Group {
  if (id === 0 || id === 8) return null;
  return id >= 1 && id <= 7 ? 'solids' : 'stripes';
}

export function ballColor(id: BallId): string {
  const colors: Record<number, string> = {
    0: '#f5f5f5',
    1: '#f1c40f', 2: '#3498db', 3: '#e74c3c', 4: '#8e44ad',
    5: '#e67e22', 6: '#16a085', 7: '#8B0000', 8: '#1a1a1a',
    9: '#f1c40f', 10: '#3498db', 11: '#e74c3c', 12: '#8e44ad',
    13: '#e67e22', 14: '#16a085', 15: '#8B0000',
  };
  return colors[id] ?? '#888';
}
