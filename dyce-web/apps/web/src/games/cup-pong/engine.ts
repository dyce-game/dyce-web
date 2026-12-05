/**
 * Cup Pong physics engine — pure deterministic simulation, no Three.js dependency.
 * All positions are in metres (AR world space).
 */

export type Vec3 = { x: number; y: number; z: number };

export type Cup = {
  id: number;
  position: Vec3;
  filled: boolean; // true = cup still in play
};

export type ThrowResult =
  | { kind: 'miss' }
  | { kind: 'bounce' }
  | { kind: 'sink'; cupId: number };

export type GameState = {
  cups: Cup[];
  throwsLeft: number;
  score: number; // cups sunk
};

const BALL_RADIUS = 0.02; // 2 cm
const CUP_RADIUS = 0.045; // 4.5 cm opening
const CUP_HEIGHT = 0.12; // 12 cm
const GRAVITY = 9.81; // m/s²
const SIM_DT = 0.005; // 5 ms simulation step

/** Build the starting triangle of 6 cups centred at `origin`. */
export function buildCups(origin: Vec3 = { x: 0, y: 0, z: 0 }): Cup[] {
  const spacing = 0.12; // 12 cm between cup centres
  // Rows: 1, 2, 3 cups (pointing away from player along +z)
  const positions: Vec3[] = [
    // Row 3 (back)
    { x: -spacing, y: 0, z: spacing * 2 },
    { x: 0, y: 0, z: spacing * 2 },
    { x: spacing, y: 0, z: spacing * 2 },
    // Row 2
    { x: -spacing / 2, y: 0, z: spacing },
    { x: spacing / 2, y: 0, z: spacing },
    // Row 1 (front)
    { x: 0, y: 0, z: 0 },
  ];

  return positions.map((p, i) => ({
    id: i,
    position: { x: p.x + origin.x, y: p.y + origin.y, z: p.z + origin.z },
    filled: true,
  }));
}

/**
 * Simulate a ball throw and return the outcome.
 *
 * @param launchPos  3-D launch position (metres, AR world)
 * @param velocity   Initial velocity vector (m/s)
 * @param cups       Current cup array (only filled cups are tested)
 */
export function simulateThrow(
  launchPos: Vec3,
  velocity: Vec3,
  cups: Cup[],
): { result: ThrowResult; trajectory: Vec3[] } {
  const trajectory: Vec3[] = [];
  let pos = { ...launchPos };
  const vel = { ...velocity };
  let t = 0;
  const maxT = 3; // 3 seconds max flight

  while (t < maxT) {
    t += SIM_DT;
    vel.y -= GRAVITY * SIM_DT;
    pos = {
      x: pos.x + vel.x * SIM_DT,
      y: pos.y + vel.y * SIM_DT,
      z: pos.z + vel.z * SIM_DT,
    };

    // Record trajectory every 20 steps (~100 ms)
    if (Math.round(t / SIM_DT) % 20 === 0) {
      trajectory.push({ ...pos });
    }

    // Check cup sinks (ball centre within cup mouth cylinder)
    for (const cup of cups) {
      if (!cup.filled) continue;
      const dx = pos.x - cup.position.x;
      const dz = pos.z - cup.position.z;
      const dy = pos.y - (cup.position.y + CUP_HEIGHT);
      const radialDist = Math.sqrt(dx * dx + dz * dz);

      // Ball is at the rim height and within the cup opening
      if (Math.abs(dy) < 0.03 && radialDist + BALL_RADIUS < CUP_RADIUS) {
        return { result: { kind: 'sink', cupId: cup.id }, trajectory };
      }

      // Rim bounce: ball hits the rim of a cup
      if (Math.abs(dy) < 0.02 && Math.abs(radialDist - CUP_RADIUS) < BALL_RADIUS) {
        return { result: { kind: 'bounce' }, trajectory };
      }
    }

    // Ball hit the table surface
    if (pos.y < 0 && vel.y < 0) {
      return { result: { kind: 'miss' }, trajectory };
    }
  }

  return { result: { kind: 'miss' }, trajectory };
}

/** Apply a throw result to game state (immutable — returns new state). */
export function applyThrow(state: GameState, result: ThrowResult): GameState {
  const throwsLeft = state.throwsLeft - 1;
  if (result.kind !== 'sink') {
    return { ...state, throwsLeft };
  }

  const cups = state.cups.map((c) =>
    c.id === result.cupId ? { ...c, filled: false } : c,
  );
  return { cups, throwsLeft, score: state.score + 1 };
}

export function isGameOver(state: GameState): boolean {
  return state.throwsLeft <= 0 || state.cups.every((c) => !c.filled);
}

export function initialState(throws = 10): GameState {
  return { cups: buildCups(), throwsLeft: throws, score: 0 };
}
