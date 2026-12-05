/**
 * Darts engine — 501 double-out rules.
 *
 * Scoring regions (standard clock layout):
 *   Bullseye (inner bull): 50 pts
 *   Bull (outer bull):     25 pts
 *   Single, Double, Triple rings per sector (1–20)
 *
 * Throw accuracy is modelled as a Gaussian scatter around
 * the aimed point, scaled by a skill-noise level (0 = perfect,
 * 1 = very noisy). The caller passes an aiming coordinate
 * (normalised 0–1 on the board face) + per-axis noise radii,
 * and the engine resolves the actual hit position.
 */

export type Segment = { sector: number; multiplier: 1 | 2 | 3 } | { sector: 'bull'; multiplier: 1 | 2 };

export type Throw = {
  segment: Segment;
  points: number;
  aimed: { r: number; theta: number }; // polar, r in [0,1]
  actual: { r: number; theta: number };
};

export type PlayerState = {
  score: number; // remaining (starts at 501)
  dartsThrown: number;
  history: Throw[][]; // per-visit (3 darts)
};

export type DartsState = {
  players: [PlayerState, PlayerState];
  turn: 0 | 1;
  dartsInHand: number; // 0–3 remaining this visit
  currentVisit: Throw[];
  phase: 'aiming' | 'bust' | 'finished';
  winner: 0 | 1 | null;
  bustMessage: string;
};

// --- Board geometry (r in fraction of board radius, 0=centre) ---
const R_BULL_INNER = 0.034;  // inner bull (double bull / 50)
const R_BULL_OUTER = 0.080;  // outer bull (single bull / 25)
const R_SINGLE_INNER = 0.335; // start of single ring (inner edge)
const R_TRIPLE_INNER = 0.542; // treble inner edge
const R_TRIPLE_OUTER = 0.613; // treble outer edge
const R_SINGLE_OUTER = 0.900; // outer single edge
const R_DOUBLE_INNER = 0.939; // double inner edge
const R_DOUBLE_OUTER = 1.000; // board edge (double outer)

// Standard clock sectors, clockwise from top
const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

// --- Box-Muller Gaussian ---
function gaussian(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Resolve which segment a polar coordinate (r, theta) hits. */
function resolveSegment(r: number, theta: number): Segment | null {
  if (r > R_DOUBLE_OUTER) return null; // miss board entirely

  if (r <= R_BULL_INNER) return { sector: 'bull', multiplier: 2 }; // double bull
  if (r <= R_BULL_OUTER) return { sector: 'bull', multiplier: 1 }; // outer bull

  // Which sector? Each sector spans 18°. Sector 20 is centred at top (θ=0).
  // Normalise theta to [0, 2π)
  const t = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const sectorIndex = Math.floor(((t + Math.PI / 20) / (2 * Math.PI)) * 20) % 20;
  const sector = SECTORS[sectorIndex]!;

  if (r < R_SINGLE_INNER) return null; // between bull and singles (non-scoring gap)
  if (r < R_TRIPLE_INNER) return { sector, multiplier: 1 };  // inner single
  if (r <= R_TRIPLE_OUTER) return { sector, multiplier: 3 }; // treble
  if (r <= R_SINGLE_OUTER) return { sector, multiplier: 1 }; // outer single
  if (r <= R_DOUBLE_OUTER) return { sector, multiplier: 2 }; // double

  return null;
}

function segmentPoints(seg: Segment): number {
  if (seg.sector === 'bull') return seg.multiplier === 2 ? 50 : 25;
  return seg.sector * seg.multiplier;
}

/** Throw a dart aimed at (aimR, aimTheta) with noise radius noiseR. */
export function throwDart(
  state: DartsState,
  aimR: number,
  aimTheta: number,
  noiseR = 0.08, // board-radius fraction — typical recreational player
): DartsState {
  if (state.phase !== 'aiming') return state;
  if (state.dartsInHand === 0) return state;

  // Convert polar aim to cartesian, add Gaussian noise, convert back
  const ax = aimR * Math.cos(aimTheta);
  const ay = aimR * Math.sin(aimTheta);
  const nx = ax + gaussian() * noiseR;
  const ny = ay + gaussian() * noiseR;
  const actualR = Math.sqrt(nx * nx + ny * ny);
  const actualTheta = Math.atan2(ny, nx);

  const segment = resolveSegment(actualR, actualTheta) ?? { sector: 1 as number, multiplier: 1 as 1 };
  const points = resolveSegment(actualR, actualTheta) ? segmentPoints(segment as Segment) : 0;

  const thrown: Throw = {
    segment: segment as Segment,
    points,
    aimed: { r: aimR, theta: aimTheta },
    actual: { r: Math.min(actualR, 1), theta: actualTheta },
  };

  const visitSoFar = [...state.currentVisit, thrown];
  const dartsLeft = state.dartsInHand - 1;
  const player = state.players[state.turn];
  const visitTotal = visitSoFar.reduce((s, t) => s + t.points, 0);
  const remaining = player.score - visitTotal;

  // --- Bust check ---
  // Bust: remaining < 0, or remaining === 1, or remaining === 0 without double finish
  const lastThrow = thrown;
  const isDouble = lastThrow.segment.sector !== 'bull'
    ? (lastThrow.segment as { sector: number; multiplier: number }).multiplier === 2
    : (lastThrow.segment as { sector: 'bull'; multiplier: number }).multiplier === 2;

  const bust =
    remaining < 0 ||
    remaining === 1 ||
    (remaining === 0 && !isDouble);

  if (bust) {
    // Cancel visit score, still consume remaining darts
    if (dartsLeft === 0) {
      // End of visit with bust — restore score, switch turn
      const updatedPlayer: PlayerState = {
        ...player,
        dartsThrown: player.dartsThrown + visitSoFar.length,
        history: [...player.history, visitSoFar],
      };
      const players: [PlayerState, PlayerState] = [...state.players] as [PlayerState, PlayerState];
      players[state.turn] = updatedPlayer;
      return {
        ...state,
        players,
        turn: (state.turn === 0 ? 1 : 0) as 0 | 1,
        dartsInHand: 3,
        currentVisit: [],
        phase: 'aiming',
        bustMessage: `Bust! Score stays at ${player.score}`,
      };
    }
    return {
      ...state,
      currentVisit: visitSoFar,
      dartsInHand: dartsLeft,
      phase: 'bust', // show bust temporarily, still let remaining darts go (or just end visit)
      bustMessage: `Bust! Score stays at ${player.score}`,
    };
  }

  // Win
  if (remaining === 0 && isDouble) {
    const updatedPlayer: PlayerState = {
      ...player,
      score: 0,
      dartsThrown: player.dartsThrown + visitSoFar.length,
      history: [...player.history, visitSoFar],
    };
    const players: [PlayerState, PlayerState] = [...state.players] as [PlayerState, PlayerState];
    players[state.turn] = updatedPlayer;
    return { ...state, players, phase: 'finished', winner: state.turn, currentVisit: visitSoFar, dartsInHand: 0, bustMessage: '' };
  }

  // Normal throw — end visit if 3 darts used
  if (dartsLeft === 0) {
    const updatedPlayer: PlayerState = {
      ...player,
      score: remaining,
      dartsThrown: player.dartsThrown + visitSoFar.length,
      history: [...player.history, visitSoFar],
    };
    const players: [PlayerState, PlayerState] = [...state.players] as [PlayerState, PlayerState];
    players[state.turn] = updatedPlayer;
    return {
      ...state,
      players,
      turn: (state.turn === 0 ? 1 : 0) as 0 | 1,
      dartsInHand: 3,
      currentVisit: [],
      phase: 'aiming',
      bustMessage: '',
    };
  }

  const updatedPlayer: PlayerState = { ...player, score: player.score }; // score updated at end of visit
  return {
    ...state,
    currentVisit: visitSoFar,
    dartsInHand: dartsLeft,
    bustMessage: '',
  };
}

/** Dismiss bust and move to next player. */
export function dismissBust(state: DartsState): DartsState {
  if (state.phase !== 'bust') return state;
  const player = state.players[state.turn];
  const updatedPlayer: PlayerState = {
    ...player,
    dartsThrown: player.dartsThrown + state.currentVisit.length,
    history: [...player.history, state.currentVisit],
  };
  const players: [PlayerState, PlayerState] = [...state.players] as [PlayerState, PlayerState];
  players[state.turn] = updatedPlayer;
  return {
    ...state,
    players,
    turn: (state.turn === 0 ? 1 : 0) as 0 | 1,
    dartsInHand: 3,
    currentVisit: [],
    phase: 'aiming',
  };
}

export function initialState(): DartsState {
  const p = (): PlayerState => ({ score: 501, dartsThrown: 0, history: [] });
  return {
    players: [p(), p()],
    turn: 0,
    dartsInHand: 3,
    currentVisit: [],
    phase: 'aiming',
    winner: null,
    bustMessage: '',
  };
}

// --- Helpers ---
export { SECTORS, R_BULL_INNER, R_BULL_OUTER, R_TRIPLE_INNER, R_TRIPLE_OUTER, R_DOUBLE_INNER, R_DOUBLE_OUTER, R_SINGLE_INNER, R_SINGLE_OUTER };

export function segmentLabel(seg: Segment): string {
  if (seg.sector === 'bull') return seg.multiplier === 2 ? 'Bull 50' : 'Bull 25';
  const prefix = seg.multiplier === 2 ? 'D' : seg.multiplier === 3 ? 'T' : '';
  return `${prefix}${seg.sector}`;
}
