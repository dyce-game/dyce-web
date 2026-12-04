/**
 * Mini Golf physics engine — 2D top-down simulation in metres.
 * X/Z are the table plane; Y is ignored (flat surface).
 * All distances in metres (table scale: 1 m × 0.6 m playfield).
 */

export type Vec2 = { x: number; z: number };

export type Wall = {
  /** Two endpoints defining the wall segment */
  a: Vec2;
  b: Vec2;
};

export type Hole = {
  id: number;
  par: number;
  teePos: Vec2;
  holePos: Vec2;
  walls: Wall[];
  /** Optional circular bumpers */
  bumpers: Array<{ pos: Vec2; radius: number }>;
};

export type BallState = {
  pos: Vec2;
  vel: Vec2;
};

export type HoleResult = {
  holeId: number;
  strokes: number;
  par: number;
};

export type GameState = {
  holes: Hole[];
  currentHole: number;
  ball: BallState;
  strokes: number; // strokes on current hole
  maxStrokes: number; // forfeit after this many
  results: HoleResult[];
  phase: 'aiming' | 'rolling' | 'holed' | 'forfeit' | 'finished';
};

const BALL_RADIUS = 0.012; // 1.2 cm
const HOLE_RADIUS = 0.022; // 2.2 cm
const FRICTION = 0.985; // per-step velocity multiplier
const STOP_SPEED = 0.001; // m/s — ball considered stopped
const SIM_DT = 0.008; // 8 ms simulation step
const MAX_STROKES = 7;

// --- Hole definitions (9 holes, increasing complexity) ---
export function buildCourse(): Hole[] {
  const W = 0.5; // half-width of playfield
  const D = 0.28; // half-depth

  return [
    // Hole 1 — straight shot (par 2)
    {
      id: 1, par: 2,
      teePos: { x: 0, z: D - 0.03 },
      holePos: { x: 0, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
      ],
      bumpers: [],
    },
    // Hole 2 — dogleg left (par 3)
    {
      id: 2, par: 3,
      teePos: { x: W - 0.05, z: D - 0.03 },
      holePos: { x: -W + 0.05, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
        // diagonal wall creating the dogleg
        { a: { x: 0, z: 0.05 }, b: { x: W - 0.02, z: 0.05 } },
      ],
      bumpers: [],
    },
    // Hole 3 — central bumper (par 3)
    {
      id: 3, par: 3,
      teePos: { x: 0, z: D - 0.03 },
      holePos: { x: 0, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
      ],
      bumpers: [
        { pos: { x: -0.1, z: 0 }, radius: 0.035 },
        { pos: { x: 0.1, z: 0 }, radius: 0.035 },
      ],
    },
    // Hole 4 — narrow corridor (par 2)
    {
      id: 4, par: 2,
      teePos: { x: 0, z: D - 0.03 },
      holePos: { x: 0, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
        // walls narrowing to 0.08 m corridor
        { a: { x: -W, z: 0.06 }, b: { x: -0.04, z: 0.06 } },
        { a: { x: 0.04, z: 0.06 }, b: { x: W, z: 0.06 } },
        { a: { x: -W, z: -0.06 }, b: { x: -0.04, z: -0.06 } },
        { a: { x: 0.04, z: -0.06 }, b: { x: W, z: -0.06 } },
      ],
      bumpers: [],
    },
    // Hole 5 — zigzag (par 4)
    {
      id: 5, par: 4,
      teePos: { x: W - 0.05, z: D - 0.03 },
      holePos: { x: -W + 0.05, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
        { a: { x: -0.15, z: 0.1 }, b: { x: W, z: 0.1 } },
        { a: { x: -W, z: -0.1 }, b: { x: 0.15, z: -0.1 } },
      ],
      bumpers: [],
    },
    // Hole 6 — bumper maze (par 4)
    {
      id: 6, par: 4,
      teePos: { x: 0, z: D - 0.03 },
      holePos: { x: 0, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
      ],
      bumpers: [
        { pos: { x: -0.18, z: 0.12 }, radius: 0.03 },
        { pos: { x: 0.18, z: 0.12 }, radius: 0.03 },
        { pos: { x: 0, z: 0 }, radius: 0.04 },
        { pos: { x: -0.18, z: -0.12 }, radius: 0.03 },
        { pos: { x: 0.18, z: -0.12 }, radius: 0.03 },
      ],
    },
    // Hole 7 — island green (par 3)
    {
      id: 7, par: 3,
      teePos: { x: 0, z: D - 0.03 },
      holePos: { x: 0, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
        // channel walls — only centre strip is passable
        { a: { x: -W, z: 0.08 }, b: { x: -0.07, z: 0.08 } },
        { a: { x: 0.07, z: 0.08 }, b: { x: W, z: 0.08 } },
        { a: { x: -W, z: -0.08 }, b: { x: -0.07, z: -0.08 } },
        { a: { x: 0.07, z: -0.08 }, b: { x: W, z: -0.08 } },
      ],
      bumpers: [],
    },
    // Hole 8 — corner bounce (par 3)
    {
      id: 8, par: 3,
      teePos: { x: W - 0.05, z: D - 0.03 },
      holePos: { x: W - 0.05, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
        { a: { x: -W, z: 0 }, b: { x: 0.1, z: 0 } },
      ],
      bumpers: [{ pos: { x: -0.1, z: 0.1 }, radius: 0.03 }],
    },
    // Hole 9 — final gauntlet (par 5)
    {
      id: 9, par: 5,
      teePos: { x: 0, z: D - 0.03 },
      holePos: { x: 0, z: -D + 0.03 },
      walls: [
        { a: { x: -W, z: D }, b: { x: -W, z: -D } },
        { a: { x: W, z: D }, b: { x: W, z: -D } },
        { a: { x: -W, z: 0.14 }, b: { x: -0.05, z: 0.14 } },
        { a: { x: 0.05, z: 0.14 }, b: { x: W, z: 0.14 } },
        { a: { x: -W, z: -0.14 }, b: { x: -0.05, z: -0.14 } },
        { a: { x: 0.05, z: -0.14 }, b: { x: W, z: -0.14 } },
      ],
      bumpers: [
        { pos: { x: -0.2, z: 0 }, radius: 0.028 },
        { pos: { x: 0.2, z: 0 }, radius: 0.028 },
      ],
    },
  ];
}

// --- Physics helpers ---

function dot2(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.z * b.z;
}

function sub2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, z: a.z - b.z };
}

function add2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, z: a.z + b.z };
}

function scale2(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, z: v.z * s };
}

function len2(v: Vec2): number {
  return Math.sqrt(v.x * v.x + v.z * v.z);
}

function norm2(v: Vec2): Vec2 {
  const l = len2(v);
  return l < 1e-9 ? { x: 0, z: 0 } : scale2(v, 1 / l);
}

/** Reflect velocity off a wall defined by unit normal `n`. */
function reflect(vel: Vec2, n: Vec2): Vec2 {
  const d = 2 * dot2(vel, n);
  return { x: vel.x - d * n.x, z: vel.z - d * n.z };
}

/** Closest point on segment AB to point P; returns parameter t ∈ [0,1]. */
function closestOnSeg(a: Vec2, b: Vec2, p: Vec2): { pt: Vec2; t: number } {
  const ab = sub2(b, a);
  const lenSq = dot2(ab, ab);
  if (lenSq < 1e-12) return { pt: a, t: 0 };
  const t = Math.max(0, Math.min(1, dot2(sub2(p, a), ab) / lenSq));
  return { pt: add2(a, scale2(ab, t)), t };
}

function resolveWalls(ball: BallState, walls: Wall[]): BallState {
  let { pos, vel } = ball;
  for (const wall of walls) {
    const { pt } = closestOnSeg(wall.a, wall.b, pos);
    const diff = sub2(pos, pt);
    const dist = len2(diff);
    if (dist < BALL_RADIUS && dist > 1e-9) {
      const n = norm2(diff);
      // Push ball out of wall
      pos = add2(pos, scale2(n, BALL_RADIUS - dist + 0.001));
      // Reflect velocity (0.65 restitution)
      vel = scale2(reflect(vel, n), 0.65);
    }
  }
  return { pos, vel };
}

function resolveBumpers(
  ball: BallState,
  bumpers: Array<{ pos: Vec2; radius: number }>,
): BallState {
  let { pos, vel } = ball;
  for (const b of bumpers) {
    const diff = sub2(pos, b.pos);
    const dist = len2(diff);
    const minDist = BALL_RADIUS + b.radius;
    if (dist < minDist && dist > 1e-9) {
      const n = norm2(diff);
      pos = add2(b.pos, scale2(n, minDist + 0.001));
      vel = scale2(reflect(vel, n), 0.75);
    }
  }
  return { pos, vel };
}

/** Step ball physics for one SIM_DT tick. */
function stepBall(ball: BallState, hole: Hole): BallState {
  let { pos, vel } = ball;

  // Integrate position
  pos = { x: pos.x + vel.x * SIM_DT, z: pos.z + vel.z * SIM_DT };

  // Apply friction
  vel = scale2(vel, FRICTION);

  let next = { pos, vel };
  next = resolveWalls(next, hole.walls);
  next = resolveBumpers(next, hole.bumpers);

  return next;
}

/** Check if ball has sunk into the hole. */
function checkHoled(ball: BallState, hole: Hole): boolean {
  const dist = len2(sub2(ball.pos, hole.holePos));
  return dist < HOLE_RADIUS;
}

/** Simulate a putt. Returns trajectory (sampled every 50 ms) and final ball state. */
export function simulatePutt(
  ball: BallState,
  velocity: Vec2,
  hole: Hole,
): { trajectory: Vec2[]; finalBall: BallState; holed: boolean } {
  const trajectory: Vec2[] = [{ ...ball.pos }];
  let state: BallState = { pos: { ...ball.pos }, vel: { ...velocity } };
  let holed = false;
  let steps = 0;
  const maxSteps = 3000; // 24 seconds max
  let sampleCounter = 0;

  while (steps < maxSteps) {
    state = stepBall(state, hole);
    steps++;
    sampleCounter++;

    if (sampleCounter >= 6) { // sample every ~50 ms
      trajectory.push({ ...state.pos });
      sampleCounter = 0;
    }

    if (checkHoled(state, hole)) {
      holed = true;
      break;
    }

    if (len2(state.vel) < STOP_SPEED) break;
  }

  return { trajectory, finalBall: { pos: state.pos, vel: { x: 0, z: 0 } }, holed };
}

// --- Game state mutations ---

export function initialState(): GameState {
  const holes = buildCourse();
  const first = holes[0];
  return {
    holes,
    currentHole: 0,
    ball: { pos: { ...first.teePos }, vel: { x: 0, z: 0 } },
    strokes: 0,
    maxStrokes: MAX_STROKES,
    results: [],
    phase: 'aiming',
  };
}

export function putt(state: GameState, velocity: Vec2): {
  state: GameState;
  trajectory: Vec2[];
  holed: boolean;
} {
  const hole = state.holes[state.currentHole];
  const { trajectory, finalBall, holed } = simulatePutt(state.ball, velocity, hole);
  const strokes = state.strokes + 1;

  if (holed) {
    const results = [
      ...state.results,
      { holeId: hole.id, strokes, par: hole.par },
    ];
    const nextHole = state.currentHole + 1;
    const finished = nextHole >= state.holes.length;

    return {
      state: {
        ...state,
        ball: finalBall,
        strokes,
        results,
        phase: finished ? 'finished' : 'holed',
        currentHole: state.currentHole,
      },
      trajectory,
      holed: true,
    };
  }

  const forfeit = strokes >= state.maxStrokes;
  if (forfeit) {
    const results = [
      ...state.results,
      { holeId: hole.id, strokes, par: hole.par },
    ];
    const nextHole = state.currentHole + 1;
    return {
      state: {
        ...state,
        ball: finalBall,
        strokes,
        results,
        phase: nextHole >= state.holes.length ? 'finished' : 'forfeit',
      },
      trajectory,
      holed: false,
    };
  }

  return {
    state: { ...state, ball: finalBall, strokes, phase: 'aiming' },
    trajectory,
    holed: false,
  };
}

/** Advance to the next hole after 'holed' or 'forfeit' phase. */
export function nextHole(state: GameState): GameState {
  const next = state.currentHole + 1;
  if (next >= state.holes.length) {
    return { ...state, phase: 'finished' };
  }
  const hole = state.holes[next];
  return {
    ...state,
    currentHole: next,
    ball: { pos: { ...hole.teePos }, vel: { x: 0, z: 0 } },
    strokes: 0,
    phase: 'aiming',
  };
}

export function totalScore(state: GameState): number {
  return state.results.reduce((sum, r) => sum + r.strokes, 0);
}

export function totalPar(state: GameState): number {
  return state.results.reduce((sum, r) => sum + r.par, 0);
}
