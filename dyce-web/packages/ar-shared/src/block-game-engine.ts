/**
 * Block Game engine — pure deterministic logic, no rendering dependency.
 * A 4×4 match-3 grid: swap adjacent blocks; clear runs of 3+ same colour.
 */

export type Color = 'red' | 'blue' | 'green' | 'yellow' | 'purple';
export const COLORS: Color[] = ['red', 'blue', 'green', 'yellow', 'purple'];

export type Cell = { color: Color } | null; // null = empty (falling gap)

export type Grid = Cell[][]; // [row][col], row 0 = top

export type Pos = { row: number; col: number };

export type BlockGameState = {
  grid: Grid;
  score: number;
  comboMultiplier: number;
  timeLeftMs: number;
  over: boolean;
  seed: number; // LCG state for deterministic refill
};

const COLS = 4;
const ROWS = 4;
const GAME_DURATION_MS = 60_000;

// --- Seeded RNG (simple LCG) ---
function nextSeed(s: number): number {
  return (s * 1664525 + 1013904223) & 0xffffffff;
}
function randColor(s: number): { color: Color; seed: number } {
  const next = nextSeed(s);
  return { color: COLORS[Math.abs(next) % COLORS.length], seed: next };
}

// --- Grid helpers ---
function emptyGrid(): Grid {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}

export function buildGrid(seed: number): { grid: Grid; seed: number } {
  const grid = emptyGrid();
  let s = seed;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const { color, seed: ns } = randColor(s);
      grid[r][c] = { color };
      s = ns;
    }
  }
  return { grid, seed: s };
}

export function initialState(seed = Date.now()): BlockGameState {
  const { grid, seed: nextS } = buildGrid(seed);
  return {
    grid,
    score: 0,
    comboMultiplier: 1,
    timeLeftMs: GAME_DURATION_MS,
    over: false,
    seed: nextS,
  };
}

// --- Adjacency check ---
export function areAdjacent(a: Pos, b: Pos): boolean {
  return (
    (Math.abs(a.row - b.row) === 1 && a.col === b.col) ||
    (Math.abs(a.col - b.col) === 1 && a.row === b.row)
  );
}

// --- Find matches (runs of 3+ same colour) ---
type Match = Pos[];

function findMatches(grid: Grid): Match[] {
  const matched: Set<string> = new Set();

  // Horizontal runs
  for (let r = 0; r < ROWS; r++) {
    let run: Pos[] = [];
    let cur: Color | null = null;
    for (let c = 0; c <= COLS; c++) {
      const cell = c < COLS ? grid[r][c] : null;
      if (cell && cell.color === cur) {
        run.push({ row: r, col: c });
      } else {
        if (run.length >= 3) run.forEach((p) => matched.add(`${p.row},${p.col}`));
        run = cell ? [{ row: r, col: c }] : [];
        cur = cell ? cell.color : null;
      }
    }
  }

  // Vertical runs
  for (let c = 0; c < COLS; c++) {
    let run: Pos[] = [];
    let cur: Color | null = null;
    for (let r = 0; r <= ROWS; r++) {
      const cell = r < ROWS ? grid[r][c] : null;
      if (cell && cell.color === cur) {
        run.push({ row: r, col: c });
      } else {
        if (run.length >= 3) run.forEach((p) => matched.add(`${p.row},${p.col}`));
        run = cell ? [{ row: r, col: c }] : [];
        cur = cell ? cell.color : null;
      }
    }
  }

  if (matched.size === 0) return [];
  return [
    Array.from(matched).map((k) => {
      const [r, c] = k.split(',').map(Number);
      return { row: r, col: c } as Pos;
    }),
  ];
}

// --- Gravity: cells fall down into empty slots ---
function applyGravity(grid: Grid): Grid {
  const next = emptyGrid();
  for (let c = 0; c < COLS; c++) {
    const cells = grid.map((row) => row[c]).filter((cell): cell is { color: Color } => cell !== null);
    for (let r = 0; r < ROWS; r++) {
      next[r][c] = cells[r - (ROWS - cells.length)] ?? null;
    }
  }
  return next;
}

// --- Refill empty cells from top ---
function refill(grid: Grid, seed: number): { grid: Grid; seed: number } {
  let s = seed;
  const next = grid.map((row) =>
    row.map((cell) => {
      if (cell !== null) return cell;
      const { color, seed: ns } = randColor(s);
      s = ns;
      return { color };
    }),
  );
  return { grid: next, seed: s };
}

/** Attempt to swap two adjacent cells. Returns null if not adjacent or swap creates no match. */
export function trySwap(
  state: BlockGameState,
  a: Pos,
  b: Pos,
): BlockGameState | null {
  if (!areAdjacent(a, b)) return null;

  // Perform swap
  const grid: Grid = state.grid.map((row) => [...row]);
  [grid[a.row][a.col], grid[b.row][b.col]] = [grid[b.row][b.col], grid[a.row][a.col]];

  const matches = findMatches(grid);
  if (matches.length === 0) return null; // no match — swap invalid

  return resolveMatches({ ...state, grid }, matches);
}

function resolveMatches(state: BlockGameState, matches: Match[]): BlockGameState {
  let { grid, score, comboMultiplier, seed } = state;

  const clearedCount = matches.reduce((n, m) => n + m.length, 0);
  score += clearedCount * comboMultiplier * 10;
  comboMultiplier = Math.min(comboMultiplier + 1, 5);

  // Clear matched cells
  for (const match of matches) {
    for (const { row, col } of match) {
      grid = grid.map((r, ri) => r.map((c, ci) => (ri === row && ci === col ? null : c)));
    }
  }

  // Apply gravity then refill
  grid = applyGravity(grid);
  const refilled = refill(grid, seed);
  grid = refilled.grid;
  seed = refilled.seed;

  // Check for chain matches
  const chainMatches = findMatches(grid);
  const next: BlockGameState = { ...state, grid, score, comboMultiplier, seed };
  if (chainMatches.length > 0) return resolveMatches(next, chainMatches);

  return next;
}

/** Tick the game clock. Returns new state; sets over=true when time runs out. */
export function tick(state: BlockGameState, deltaMs: number): BlockGameState {
  if (state.over) return state;
  const timeLeftMs = Math.max(0, state.timeLeftMs - deltaMs);
  return { ...state, timeLeftMs, over: timeLeftMs <= 0, comboMultiplier: 1 };
}
