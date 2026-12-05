/**
 * Ludo engine — pure deterministic logic, no rendering dependency.
 *
 * Board layout (0-indexed):
 *   Main track: 52 squares (positions 0–51), shared by all players.
 *   Home columns: 6 squares per colour (positions 52–57 red, 58–63 blue,
 *                 64–69 green, 70–75 yellow).
 *   Finished:  position 76 (token is home).
 *   Yard:      position -1 (token hasn't entered the track yet).
 *
 * Each colour's entry square (where a 6 brings a token from yard):
 *   Red=0, Blue=13, Green=26, Yellow=39
 *
 * Each colour's home-column entry square (last main-track square before
 * branching off):
 *   Red=51, Blue=12, Green=25, Yellow=38
 *
 * Safe squares (no capture): 0,8,13,21,26,34,39,47
 */

export type Color = 'red' | 'blue' | 'green' | 'yellow';
export const COLORS: Color[] = ['red', 'blue', 'green', 'yellow'];

export const ENTRY: Record<Color, number> = { red: 0, blue: 13, green: 26, yellow: 39 };
export const HOME_ENTRY: Record<Color, number> = { red: 51, blue: 12, green: 25, yellow: 38 };
export const HOME_COL_START: Record<Color, number> = { red: 52, blue: 58, green: 64, yellow: 70 };
export const SAFE_SQUARES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const MAIN_TRACK_LEN = 52;
const HOME_COL_LEN = 6;
export const FINISHED = 76;
export const YARD = -1;
const TOKENS_PER_PLAYER = 4;

export type Token = {
  color: Color;
  id: number; // 0–3 within the colour
  pos: number; // YARD | 0–51 (main) | 52–75 (home col) | FINISHED
};

export type LudoState = {
  tokens: Token[];
  turn: Color; // whose turn it is
  dice: number; // last rolled value (0 = not yet rolled this turn)
  phase: 'rolling' | 'moving' | 'finished';
  winner: Color | null;
  consecutiveSixes: number; // 3 sixes in a row = forfeit turn
  humanPlayers: Color[]; // colours controlled by a human (rest = bots)
  seed: number; // LCG state for deterministic dice
};

// --- LCG RNG ---
function nextSeed(s: number): number {
  return (Math.imul(s, 1664525) + 1013904223) >>> 0;
}
function rollDie(seed: number): { value: number; seed: number } {
  const s = nextSeed(seed);
  return { value: (s % 6) + 1, seed: s };
}

// --- Position helpers ---

/** Convert a colour's local track index (0–51) to the shared main-track pos. */
function localToGlobal(color: Color, local: number): number {
  return (ENTRY[color] + local) % MAIN_TRACK_LEN;
}

/** Convert a main-track pos to a colour's local index (0–51). */
function globalToLocal(color: Color, pos: number): number {
  return (pos - ENTRY[color] + MAIN_TRACK_LEN) % MAIN_TRACK_LEN;
}

/** Is `pos` a home-column square for `color`? */
function isHomeCol(color: Color, pos: number): boolean {
  const start = HOME_COL_START[color];
  return pos >= start && pos < start + HOME_COL_LEN;
}

/**
 * Compute the destination position after moving `steps` from `token.pos`.
 * Returns `null` if the move would overshoot the home finish square.
 */
export function destination(token: Token, steps: number): number | null {
  if (token.pos === FINISHED) return null;

  // Token in yard — needs a 6 to enter
  if (token.pos === YARD) {
    if (steps !== 6) return null;
    return ENTRY[token.color];
  }

  // Token in home column
  if (isHomeCol(token.color, token.pos)) {
    const homeIdx = token.pos - HOME_COL_START[token.color]; // 0–5
    const newIdx = homeIdx + steps;
    if (newIdx === HOME_COL_LEN) return FINISHED; // exact entry
    if (newIdx > HOME_COL_LEN) return null; // overshoot
    return HOME_COL_START[token.color] + newIdx;
  }

  // Token on main track
  const local = globalToLocal(token.color, token.pos);
  const newLocal = local + steps;

  if (newLocal < MAIN_TRACK_LEN) {
    // Check if we pass or reach the home-column entry
    const homeEntryLocal = globalToLocal(token.color, HOME_ENTRY[token.color]);
    if (local <= homeEntryLocal && newLocal > homeEntryLocal) {
      // Enter home column
      const colSteps = newLocal - homeEntryLocal - 1;
      if (colSteps >= HOME_COL_LEN) return null; // overshoot
      return HOME_COL_START[token.color] + colSteps;
    }
    return localToGlobal(token.color, newLocal % MAIN_TRACK_LEN);
  }

  // Wraps around main track — also check home column entry
  const homeEntryLocal = globalToLocal(token.color, HOME_ENTRY[token.color]);
  if (newLocal > homeEntryLocal) {
    const colSteps = newLocal - homeEntryLocal - 1;
    if (colSteps >= HOME_COL_LEN) return null;
    return HOME_COL_START[token.color] + colSteps;
  }
  return localToGlobal(token.color, newLocal % MAIN_TRACK_LEN);
}

/** List all tokens of `color` that can legally move given `dice`. */
export function validMoves(state: LudoState, color: Color): Token[] {
  const { dice, tokens } = state;
  if (dice === 0) return [];

  return tokens.filter((t) => {
    if (t.color !== color) return false;
    if (t.pos === FINISHED) return false;
    return destination(t, dice) !== null;
  });
}

/** Check if any token of `color` can move. */
function canMove(state: LudoState, color: Color): boolean {
  return validMoves(state, color).length > 0;
}

// --- Capture ---

function isSafe(pos: number): boolean {
  return SAFE_SQUARES.has(pos) || pos >= MAIN_TRACK_LEN; // home cols are safe
}

/**
 * After placing a token at `pos`, send any opponent tokens on that square
 * back to their yard (unless the square is safe).
 */
function applyCaptures(tokens: Token[], moved: Token): Token[] {
  if (isSafe(moved.pos)) return tokens;
  return tokens.map((t) => {
    if (t.color === moved.color) return t;
    if (t.pos === moved.pos) return { ...t, pos: YARD };
    return t;
  });
}

// --- Win check ---
function checkWinner(tokens: Token[]): Color | null {
  for (const color of COLORS) {
    if (tokens.filter((t) => t.color === color).every((t) => t.pos === FINISHED)) {
      return color;
    }
  }
  return null;
}

// --- Next turn ---
function nextTurn(current: Color, dice: number): Color {
  if (dice === 6) return current; // extra turn on 6
  const idx = COLORS.indexOf(current);
  return COLORS[(idx + 1) % COLORS.length];
}

// --- Public API ---

export function initialState(humanPlayers: Color[] = ['red'], seed = Date.now()): LudoState {
  const tokens: Token[] = COLORS.flatMap((color) =>
    Array.from({ length: TOKENS_PER_PLAYER }, (_, id) => ({
      color,
      id,
      pos: YARD,
    })),
  );
  return {
    tokens,
    turn: 'red',
    dice: 0,
    phase: 'rolling',
    winner: null,
    consecutiveSixes: 0,
    humanPlayers,
    seed,
  };
}

/** Roll the dice. Returns new state. */
export function roll(state: LudoState): LudoState {
  if (state.phase !== 'rolling') return state;
  const { value, seed } = rollDie(state.seed);

  // Three 6s in a row = forfeit turn
  const consecutive = value === 6 ? state.consecutiveSixes + 1 : 0;
  if (consecutive >= 3) {
    return {
      ...state,
      dice: value,
      seed,
      consecutiveSixes: 0,
      turn: nextTurn(state.turn, 1), // 1 to advance (not a 6)
      phase: 'rolling',
    };
  }

  const nextState: LudoState = { ...state, dice: value, seed, consecutiveSixes: consecutive };

  // If no valid moves, skip to next player
  if (!canMove(nextState, state.turn)) {
    return {
      ...nextState,
      turn: nextTurn(state.turn, value),
      dice: 0,
      phase: 'rolling',
      consecutiveSixes: value === 6 ? 0 : consecutive,
    };
  }

  return { ...nextState, phase: 'moving' };
}

/** Move a specific token. Returns new state. */
export function move(state: LudoState, tokenId: number): LudoState {
  if (state.phase !== 'moving') return state;

  const token = state.tokens.find(
    (t) => t.color === state.turn && t.id === tokenId,
  );
  if (!token) return state;

  const dest = destination(token, state.dice);
  if (dest === null) return state; // invalid

  const movedToken: Token = { ...token, pos: dest };
  let tokens = state.tokens.map((t) =>
    t.color === token.color && t.id === token.id ? movedToken : t,
  );
  tokens = applyCaptures(tokens, movedToken);

  const winner = checkWinner(tokens);
  if (winner) {
    return { ...state, tokens, winner, phase: 'finished', dice: 0 };
  }

  return {
    ...state,
    tokens,
    turn: nextTurn(state.turn, state.dice),
    dice: 0,
    phase: 'rolling',
  };
}

/** Simple bot: picks the best move heuristically. */
export function botMove(state: LudoState): LudoState {
  const moves = validMoves(state, state.turn);
  if (moves.length === 0) return state;

  // Priority: 1) capture opponent, 2) advance furthest from home, 3) enter from yard
  const scored = moves.map((t) => {
    const dest = destination(t, state.dice)!;
    const captureScore = !isSafe(dest) && state.tokens.some(
      (ot) => ot.color !== t.color && ot.pos === dest,
    ) ? 1000 : 0;
    const progressScore = t.pos === YARD ? 1 : globalToLocal(t.color, t.pos);
    return { token: t, score: captureScore + progressScore };
  });

  scored.sort((a, b) => b.score - a.score);
  return move(state, scored[0].token.id);
}
