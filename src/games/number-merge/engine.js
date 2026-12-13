// Pure, import-free Number Merge (4x4 2048-style) rules engine.
// Zero browser globals, zero top-level mutable state.

export const SIZE = 4;
export const CELL_COUNT = 16;
export const TARGET_TILE = 2048;

export function nextRand(prngState) {
  const next = (Math.imul(prngState >>> 0, 1664525) + 1013904223) >>> 0;
  return { state: next, value: next / 4294967296 };
}

export function maxTile(board) {
  let max = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] > max) max = board[i];
  }
  return max;
}

export function emptyCells(board) {
  const out = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    if (board[i] === 0) out.push(i);
  }
  return out;
}

export function spawnTile(board, prngState) {
  const empty = emptyCells(board);
  if (empty.length === 0) {
    return { board: board.slice(), spawnedIdx: -1, spawnedValue: 0, prngState };
  }
  const r1 = nextRand(prngState);
  const idx = empty[Math.floor(r1.value * empty.length)];
  const r2 = nextRand(r1.state);
  const val = r2.value < 0.9 ? 2 : 4;
  const nextBoard = board.slice();
  nextBoard[idx] = val;
  return { board: nextBoard, spawnedIdx: idx, spawnedValue: val, prngState: r2.state };
}

/**
 * Slides a 4-element line toward index 0, merging equal adjacent tiles at most ONCE per tile per move.
 */
export function slideLine(line) {
  const compact = [];
  for (let i = 0; i < SIZE; i++) {
    if (line[i] !== 0) compact.push(line[i]);
  }
  const out = [0, 0, 0, 0];
  const mergedPositions = [];
  let gained = 0;
  let write = 0;
  let read = 0;

  while (read < compact.length) {
    if (read + 1 < compact.length && compact[read] === compact[read + 1]) {
      const merged = compact[read] * 2;
      out[write] = merged;
      gained += merged;
      mergedPositions.push(write);
      read += 2;
      write += 1;
    } else {
      out[write] = compact[read];
      read += 1;
      write += 1;
    }
  }

  let changed = false;
  for (let i = 0; i < SIZE; i++) {
    if (out[i] !== line[i]) {
      changed = true;
      break;
    }
  }

  return { line: out, gained, mergedPositions, changed };
}

export function hasLegalMoves(board) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const val = board[r * SIZE + c];
      if (val === 0) return true;
      if (c + 1 < SIZE && board[r * SIZE + c + 1] === val) return true;
      if (r + 1 < SIZE && board[(r + 1) * SIZE + c] === val) return true;
    }
  }
  return false;
}

export function createInitialState(config = {}) {
  const seed = (Number(config.seed) >>> 0) || 20482026;
  let prngState = seed;
  let board;
  let spawnedIdx = -1;

  if (Array.isArray(config.board) && config.board.length === CELL_COUNT) {
    board = config.board.map((n) => (Number.isInteger(n) && n >= 0 ? n : 0));
  } else {
    board = new Array(CELL_COUNT).fill(0);
    const s1 = spawnTile(board, prngState);
    const s2 = spawnTile(s1.board, s1.prngState);
    board = s2.board;
    prngState = s2.prngState;
    spawnedIdx = s2.spawnedIdx;
  }

  const score = Number.isInteger(config.score) && config.score >= 0 ? config.score : 0;
  const reached = maxTile(board) >= TARGET_TILE;
  const won2048 = Boolean(config.won2048 ?? reached);
  const continued = Boolean(config.continued);
  const over = !hasLegalMoves(board);

  return {
    board,
    score,
    moves: Number.isInteger(config.moves) && config.moves >= 0 ? config.moves : 0,
    seed,
    prngState,
    won2048,
    continued,
    over,
    prevSnapshot: null,
    lastSpawned: spawnedIdx,
    lastMerged: [],
  };
}

export function move(state, dir) {
  if (state.over) {
    return { moved: false, gained: 0, justReached2048: false, state };
  }
  if (dir !== 'left' && dir !== 'right' && dir !== 'up' && dir !== 'down') {
    return { moved: false, gained: 0, justReached2048: false, state };
  }

  const nextBoard = new Array(CELL_COUNT).fill(0);
  const mergedIndices = [];
  let totalGained = 0;
  let anyChanged = false;

  for (let outer = 0; outer < SIZE; outer++) {
    const coords = [];
    for (let inner = 0; inner < SIZE; inner++) {
      if (dir === 'left') coords.push(outer * SIZE + inner);
      else if (dir === 'right') coords.push(outer * SIZE + (SIZE - 1 - inner));
      else if (dir === 'up') coords.push(inner * SIZE + outer);
      else coords.push((SIZE - 1 - inner) * SIZE + outer);
    }

    const line = coords.map((idx) => state.board[idx]);
    const res = slideLine(line);
    if (res.changed) anyChanged = true;
    totalGained += res.gained;

    for (let i = 0; i < SIZE; i++) {
      nextBoard[coords[i]] = res.line[i];
    }
    for (let i = 0; i < res.mergedPositions.length; i++) {
      mergedIndices.push(coords[res.mergedPositions[i]]);
    }
  }

  // Illegal / no-op move: never spawn a tile, never overwrite undo snapshot.
  if (!anyChanged) {
    return { moved: false, gained: 0, justReached2048: false, state };
  }

  const prevSnapshot = {
    board: state.board.slice(),
    score: state.score,
    moves: state.moves,
    won2048: state.won2048,
    continued: state.continued,
    prngState: state.prngState,
  };

  const spawned = spawnTile(nextBoard, state.prngState);
  const score = state.score + totalGained;
  const reachedNow = maxTile(spawned.board) >= TARGET_TILE;
  const justReached2048 = !state.won2048 && reachedNow;
  const won2048 = state.won2048 || reachedNow;
  const over = !hasLegalMoves(spawned.board);

  return {
    moved: true,
    gained: totalGained,
    justReached2048,
    state: {
      ...state,
      board: spawned.board,
      score,
      moves: state.moves + 1,
      prngState: spawned.prngState,
      won2048,
      over,
      prevSnapshot,
      lastSpawned: spawned.spawnedIdx,
      lastMerged: mergedIndices,
    },
  };
}

export function canUndoState(state) {
  return Boolean(state && state.prevSnapshot && !state.over);
}

export function undo(state) {
  if (!canUndoState(state)) {
    return { undone: false, state };
  }
  const snap = state.prevSnapshot;
  return {
    undone: true,
    state: {
      ...state,
      board: snap.board.slice(),
      score: snap.score,
      moves: snap.moves,
      won2048: snap.won2048,
      continued: snap.continued,
      prngState: snap.prngState,
      over: false,
      prevSnapshot: null,
      lastSpawned: -1,
      lastMerged: [],
    },
  };
}

export function continueAfter2048(state) {
  if (!state.won2048) return state;
  return { ...state, continued: true };
}

export function validateBoard(board) {
  if (!Array.isArray(board) || board.length !== CELL_COUNT) return false;
  for (let i = 0; i < CELL_COUNT; i++) {
    const v = board[i];
    if (!Number.isInteger(v) || v < 0) return false;
    if (v > 0 && (v & (v - 1)) !== 0) return false;
  }
  return true;
}

export function validateSavedState(saved) {
  if (!saved || typeof saved !== 'object') return false;
  if (!validateBoard(saved.board)) return false;
  if (typeof saved.score !== 'number' || saved.score < 0) return false;
  if (saved.prevSnapshot !== null && saved.prevSnapshot !== undefined) {
    if (!validateBoard(saved.prevSnapshot.board)) return false;
    if (typeof saved.prevSnapshot.score !== 'number' || saved.prevSnapshot.score < 0) return false;
  }
  return true;
}
