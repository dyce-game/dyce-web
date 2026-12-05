/**
 * Basketball engine — 60-second free-throw session.
 *
 * Coordinate system: 2D side view.
 *   X: horizontal (ball starts left, hoop is right)
 *   Y: vertical (positive up)
 *
 * The player swipes upward on the screen; the swipe vector determines
 * launch angle and power. Physics: projectile with gravity, Gaussian
 * accuracy noise. The hoop is a fixed target; the engine checks whether
 * the ball arc passes through the scoring window.
 *
 * Scoring:
 *   Make:            +2 pts
 *   Combo ×2 (3+):   +1 bonus
 *   Combo ×3 (5+):   +2 bonus
 *   Clean swish (perfect angle ±2°): extra +1
 */

export type Vec2 = { x: number; y: number };

// --- Court constants (metres, side-view) ---
export const BALL_START: Vec2 = { x: 1.0, y: 1.0 }; // shooter position
export const HOOP_POS: Vec2 = { x: 4.5, y: 3.05 };  // regulation hoop height
export const HOOP_RADIUS = 0.23;                       // inner hoop radius
export const BALL_RADIUS = 0.12;
const GRAVITY = 9.81; // m/s²
const SIM_DT = 1 / 240;
const SIM_MAX_STEPS = 2000;

// Gaussian RNG (Box-Muller)
function gauss(): number {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export type ShotResult =
  | { kind: 'make'; points: number; swish: boolean; trajectory: Vec2[] }
  | { kind: 'miss'; trajectory: Vec2[] };

/** Simulate a shot given launch velocity (m/s) and noise fraction (0=perfect). */
export function simulateShot(
  launchVel: Vec2,
  noise = 0.04,
): ShotResult {
  // Apply noise to angle
  const speed = Math.sqrt(launchVel.x ** 2 + launchVel.y ** 2);
  const angle = Math.atan2(launchVel.y, launchVel.x);
  const noisyAngle = angle + gauss() * noise;
  const vx = speed * Math.cos(noisyAngle);
  let vy = speed * Math.sin(noisyAngle);

  let x = BALL_START.x;
  let y = BALL_START.y;
  const trajectory: Vec2[] = [{ x, y }];

  let closestR = Infinity;
  let swish = false;

  for (let i = 0; i < SIM_MAX_STEPS; i++) {
    x += vx * SIM_DT;
    vy -= GRAVITY * SIM_DT;
    y += vy * SIM_DT;

    if (i % 8 === 0) trajectory.push({ x, y });

    // Check hoop: ball centre must pass within hoop radius while moving downward
    if (vy < 0) {
      const dx = x - HOOP_POS.x;
      const dy = y - HOOP_POS.y;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r < closestR) closestR = r;

      if (r < HOOP_RADIUS - BALL_RADIUS * 0.5) {
        // Check swish: angle within ±5° of vertical
        swish = Math.abs(angle - Math.PI / 2) < (5 * Math.PI / 180);
        return { kind: 'make', points: 2, swish, trajectory };
      }
    }

    // Stop once ball hits floor or flies far past hoop
    if (y < 0 || x > HOOP_POS.x + 3) break;
  }

  return { kind: 'miss', trajectory };
}

// --- Game state ---
export type BasketballState = {
  score: number;
  streak: number;        // consecutive makes
  bestStreak: number;
  shotsTaken: number;
  shotsMade: number;
  timeLeftMs: number;
  phase: 'playing' | 'finished';
  lastResult: ShotResult | null;
  seed: number;
};

export function initialState(timeMs = 60_000): BasketballState {
  return {
    score: 0,
    streak: 0,
    bestStreak: 0,
    shotsTaken: 0,
    shotsMade: 0,
    timeLeftMs: timeMs,
    phase: 'playing',
    lastResult: null,
    seed: Date.now(),
  };
}

export function applyShot(state: BasketballState, result: ShotResult): BasketballState {
  if (state.phase !== 'playing') return state;

  if (result.kind === 'miss') {
    return {
      ...state,
      shotsTaken: state.shotsTaken + 1,
      streak: 0,
      lastResult: result,
    };
  }

  const newStreak = state.streak + 1;
  let bonus = 0;
  if (newStreak >= 5) bonus = 2;
  else if (newStreak >= 3) bonus = 1;

  const pts = result.points + bonus + (result.swish ? 1 : 0);

  return {
    ...state,
    score: state.score + pts,
    streak: newStreak,
    bestStreak: Math.max(state.bestStreak, newStreak),
    shotsTaken: state.shotsTaken + 1,
    shotsMade: state.shotsMade + 1,
    lastResult: result,
  };
}

export function tick(state: BasketballState, deltaMs: number): BasketballState {
  if (state.phase !== 'playing') return state;
  const left = state.timeLeftMs - deltaMs;
  if (left <= 0) return { ...state, timeLeftMs: 0, phase: 'finished' };
  return { ...state, timeLeftMs: left };
}

/** Convert a swipe drag (pixels) into a launch velocity (m/s). */
export function dragToVelocity(dx: number, dy: number, scale = 0.045): Vec2 {
  // Swipe up = positive dy on screen → positive vy in physics (flip Y)
  const MAX_SPEED = 12;
  const vx = Math.min(Math.abs(dx * scale), MAX_SPEED) * Math.sign(dx);
  const vy = Math.min(Math.abs(dy * scale), MAX_SPEED) * Math.sign(-dy); // flip
  return { x: vx, y: vy };
}
