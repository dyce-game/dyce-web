/**
 * Archery engine — 10 arrows, standard FITA 10-ring scoring.
 *
 * The target face is a unit circle (radius 1.0).
 * Ring radii (fraction of face radius, outer edge of each ring):
 *   10 (yellow inner X): 0.08
 *   10 (yellow outer):   0.16
 *    9 (yellow):         0.24
 *    8 (red inner):      0.32
 *    7 (red outer):      0.40
 *    6 (blue inner):     0.48
 *    5 (blue outer):     0.56
 *    4 (black inner):    0.64
 *    3 (black outer):    0.72
 *    2 (white inner):    0.80
 *    1 (white outer):    0.88
 *   miss (outside):       > 0.88 → 0
 *
 * Wind: each end (10 arrows) has a constant wind vector that shifts
 * the actual hit position by windStrength * gauss() in X and Y.
 *
 * The player sets an aim point (normalised coordinates on the target
 * face), then releases. Gaussian scatter + wind gives the actual hit.
 */

export type Vec2 = { x: number; y: number };

// Ring definitions: { outerR, score, color }
export const RINGS = [
  { outerR: 0.08, score: 10, label: 'X', color: '#f7dc6f' },
  { outerR: 0.16, score: 10, label: '10', color: '#f1c40f' },
  { outerR: 0.24, score: 9,  label: '9',  color: '#f1c40f' },
  { outerR: 0.32, score: 8,  label: '8',  color: '#e74c3c' },
  { outerR: 0.40, score: 7,  label: '7',  color: '#e74c3c' },
  { outerR: 0.48, score: 6,  label: '6',  color: '#3498db' },
  { outerR: 0.56, score: 5,  label: '5',  color: '#3498db' },
  { outerR: 0.64, score: 4,  label: '4',  color: '#1a1a1a' },
  { outerR: 0.72, score: 3,  label: '3',  color: '#1a1a1a' },
  { outerR: 0.80, score: 2,  label: '2',  color: '#ecf0f1' },
  { outerR: 0.88, score: 1,  label: '1',  color: '#ecf0f1' },
];

export const TOTAL_ARROWS = 10;
export const MAX_SCORE = 100; // 10 × 10

// --- Gaussian RNG ---
function gauss(): number {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// --- Wind generator (LCG-seeded) ---
function nextLCG(s: number): number {
  return (Math.imul(s, 1664525) + 1013904223) >>> 0;
}

export type Wind = { dx: number; dy: number; label: string };

function makeWind(seed: number): Wind {
  const s1 = nextLCG(seed);
  const s2 = nextLCG(s1);
  const strength = ((s1 % 100) / 100) * 0.12; // 0–0.12 face-radii
  const angle = ((s2 % 628) / 100); // 0–2π approx
  const dx = strength * Math.cos(angle);
  const dy = strength * Math.sin(angle) * 0.3; // less vertical
  const beaufort = strength < 0.03 ? 'Calm' : strength < 0.07 ? 'Light breeze' : 'Moderate wind';
  const dir = ['N','NE','E','SE','S','SW','W','NW'][Math.floor(angle / (Math.PI / 4)) % 8]!;
  return { dx, dy, label: strength < 0.03 ? beaufort : `${beaufort} ${dir}` };
}

// --- Score resolver ---
export function resolveScore(hit: Vec2): number {
  const r = Math.sqrt(hit.x * hit.x + hit.y * hit.y);
  for (const ring of RINGS) {
    if (r <= ring.outerR) return ring.score;
  }
  return 0;
}

export function ringLabel(hit: Vec2): string {
  const r = Math.sqrt(hit.x * hit.x + hit.y * hit.y);
  for (const ring of RINGS) {
    if (r <= ring.outerR) return ring.label;
  }
  return 'M';
}

// --- Shot simulation ---
export type Arrow = {
  aimed: Vec2;
  actual: Vec2;
  score: number;
  label: string;
};

export function shoot(
  aimed: Vec2,
  wind: Wind,
  scatter = 0.06, // face-radius std dev — casual player accuracy
): Arrow {
  const actual: Vec2 = {
    x: aimed.x + wind.dx + gauss() * scatter,
    y: aimed.y + wind.dy + gauss() * scatter,
  };
  // Clamp to board + slight miss zone
  const r = Math.sqrt(actual.x ** 2 + actual.y ** 2);
  const clamped = r > 1.1
    ? { x: actual.x / r * 1.08, y: actual.y / r * 1.08 }
    : actual;
  return {
    aimed,
    actual: clamped,
    score: resolveScore(clamped),
    label: ringLabel(clamped),
  };
}

// --- Game state ---
export type ArcheryState = {
  arrows: Arrow[];
  wind: Wind;
  totalScore: number;
  arrowsLeft: number;
  phase: 'aiming' | 'finished';
  seed: number;
};

export function initialState(seed = Date.now()): ArcheryState {
  return {
    arrows: [],
    wind: makeWind(seed),
    totalScore: 0,
    arrowsLeft: TOTAL_ARROWS,
    phase: 'aiming',
    seed,
  };
}

export function releaseArrow(state: ArcheryState, aimed: Vec2): ArcheryState {
  if (state.phase !== 'aiming') return state;

  const arrow = shoot(aimed, state.wind);
  const arrows = [...state.arrows, arrow];
  const totalScore = state.totalScore + arrow.score;
  const arrowsLeft = state.arrowsLeft - 1;
  const newSeed = nextLCG(state.seed);

  if (arrowsLeft === 0) {
    return { ...state, arrows, totalScore, arrowsLeft, phase: 'finished', seed: newSeed };
  }

  // Refresh wind every 5 arrows (at arrow 5)
  const wind = arrows.length === 5 ? makeWind(newSeed) : state.wind;

  return { ...state, arrows, wind, totalScore, arrowsLeft, phase: 'aiming', seed: newSeed };
}

export function scoreRating(total: number): string {
  if (total >= 95) return 'Grand Master 🏹';
  if (total >= 85) return 'Master';
  if (total >= 70) return 'Expert';
  if (total >= 55) return 'Intermediate';
  if (total >= 40) return 'Beginner';
  return 'Keep practising!';
}
