// Pure Lights Out rule engine — zero DOM, zero browser globals, import-free.
// 5x5 orthogonal toggle puzzle with exact GF(2) Gaussian elimination solver
// so hints are mathematically guaranteed sound from any reachable state.

export const SIZE = 5;
export const CELL_COUNT = SIZE * SIZE;

export const PRESETS = Object.freeze({
  easy: Object.freeze({ id: 'easy', label: 'Easy (4 minimum)', presses: 4 }),
  medium: Object.freeze({ id: 'medium', label: 'Medium (7 minimum)', presses: 7 }),
  hard: Object.freeze({ id: 'hard', label: 'Hard (11 minimum)', presses: 11 }),
});

export function makePrng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSolvedBoard() {
  return new Array(CELL_COUNT).fill(0);
}

// Orthogonal neighbors + self, strictly bounded (no row/column wrap).
export function neighbors(idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= CELL_COUNT) return [];
  const r = Math.floor(idx / SIZE);
  const c = idx % SIZE;
  const out = [idx];
  if (r > 0) out.push((r - 1) * SIZE + c);
  if (r < SIZE - 1) out.push((r + 1) * SIZE + c);
  if (c > 0) out.push(r * SIZE + (c - 1));
  if (c < SIZE - 1) out.push(r * SIZE + (c + 1));
  return out;
}

export function press(board, idx) {
  const next = board.slice();
  const affected = neighbors(idx);
  for (let i = 0; i < affected.length; i++) {
    const k = affected[i];
    next[k] = next[k] ? 0 : 1;
  }
  return next;
}

export function applyPresses(board, indices) {
  let cur = board.slice();
  for (let i = 0; i < indices.length; i++) {
    cur = press(cur, indices[i]);
  }
  return cur;
}

export function litCount(board) {
  let n = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (board[i]) n++;
  }
  return n;
}

export function isSolved(board) {
  for (let i = 0; i < CELL_COUNT; i++) {
    if (board[i]) return false;
  }
  return true;
}

// Generate a guaranteed reachable, non-solved puzzle by applying legal presses from solved.
export function generate(presetId = 'medium', rand = Math.random) {
  const preset = PRESETS[presetId] || PRESETS.medium;
  const k = preset.presses;

  for (let attempt = 0; attempt < 32; attempt++) {
    const pool = Array.from({ length: CELL_COUNT }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const chosen = pool.slice(0, k);
    const board = applyPresses(createSolvedBoard(), chosen);
    if (solve(board)?.length === k) {
      return {
        presetId: preset.id,
        board,
        seedPresses: chosen,
      };
    }
  }

  // The prefixes of this checked sequence are minimal at 4, 7 and 11.
  // Bounded rejection sampling above never needs to keep retrying a bad RNG.
  const fallbackPresses = [19, 13, 3, 16, 9, 8, 10, 23, 18, 17, 2].slice(0, k);
  return {
    presetId: preset.id,
    board: applyPresses(createSolvedBoard(), fallbackPresses),
    seedPresses: fallbackPresses,
  };
}

// Exact GF(2) Gaussian elimination on the 25x25 Lights Out system.
// Returns the shortest array of cell indices whose presses turn off all lights,
// or null if the board is mathematically unreachable.
export function solve(board) {
  if (!Array.isArray(board) || board.length !== CELL_COUNT) return null;
  if (isSolved(board)) return [];

  // Bit-packed augmented rows: bits 0..24 = toggle matrix A, bit 25 = target board[r].
  const rows = new Uint32Array(CELL_COUNT);
  for (let r = 0; r < CELL_COUNT; r++) {
    let mask = 0;
    const adj = neighbors(r);
    for (let i = 0; i < adj.length; i++) {
      mask |= 1 << adj[i];
    }
    if (board[r]) mask |= 1 << CELL_COUNT;
    rows[r] = mask >>> 0;
  }

  const pivotCols = [];
  const freeCols = [];
  let pivotRow = 0;

  for (let col = 0; col < CELL_COUNT; col++) {
    let found = -1;
    for (let r = pivotRow; r < CELL_COUNT; r++) {
      if ((rows[r] >>> col) & 1) {
        found = r;
        break;
      }
    }
    if (found === -1) {
      freeCols.push(col);
      continue;
    }
    if (found !== pivotRow) {
      const tmp = rows[pivotRow];
      rows[pivotRow] = rows[found];
      rows[found] = tmp;
    }
    const pMask = rows[pivotRow];
    for (let r = 0; r < CELL_COUNT; r++) {
      if (r !== pivotRow && ((rows[r] >>> col) & 1)) {
        rows[r] = (rows[r] ^ pMask) >>> 0;
      }
    }
    pivotCols.push({ col, row: pivotRow });
    pivotRow++;
  }

  // Inconsistency check: row of all zeros in A with RHS = 1 means unreachable.
  for (let r = pivotRow; r < CELL_COUNT; r++) {
    if ((rows[r] >>> CELL_COUNT) & 1) {
      return null;
    }
  }

  // Enumerate all nullspace assignments (2^2 = 4 on 5x5) to pick minimum-press solution.
  const combos = 1 << freeCols.length;
  let best = null;

  for (let fMask = 0; fMask < combos; fMask++) {
    const x = new Uint8Array(CELL_COUNT);
    for (let j = 0; j < freeCols.length; j++) {
      x[freeCols[j]] = (fMask >>> j) & 1;
    }
    for (let i = 0; i < pivotCols.length; i++) {
      const { col, row } = pivotCols[i];
      let val = (rows[row] >>> CELL_COUNT) & 1;
      const rMask = rows[row];
      for (let j = 0; j < freeCols.length; j++) {
        const fc = freeCols[j];
        if ((rMask >>> fc) & 1) {
          val ^= x[fc];
        }
      }
      x[col] = val;
    }
    const moves = [];
    for (let i = 0; i < CELL_COUNT; i++) {
      if (x[i]) moves.push(i);
    }
    if (best === null || moves.length < best.length) {
      best = moves;
    }
  }

  return best;
}

export function getHint(board) {
  const sol = solve(board);
  if (!sol || sol.length === 0) return null;
  return { cell: sol[0], remainingOptimal: sol.length };
}
