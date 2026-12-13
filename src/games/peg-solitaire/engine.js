// Pure, import-free 33-hole English Cross Peg Solitaire rules engine.
// Zero browser globals, zero top-level mutable state.

export const SIZE = 7;
export const GRID_LEN = 49;
export const CENTER_IDX = 24; // row 3, col 3 (D4)
export const HOLE_COUNT = 33;

export const INVALID = -1;
export const EMPTY = 0;
export const PEG = 1;

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const JUMP_DIRS = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
];

export function isHole(r, c) {
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return false;
  return (r >= 2 && r <= 4) || (c >= 2 && c <= 4);
}

export function isValidIdx(idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= GRID_LEN) return false;
  return isHole(Math.floor(idx / SIZE), idx % SIZE);
}

export function coordLabel(idx) {
  const r = Math.floor(idx / SIZE);
  const c = idx % SIZE;
  return `${COL_LABELS[c] ?? '?'}${r + 1}`;
}

export function createEnglishBoard() {
  const board = new Array(GRID_LEN).fill(INVALID);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (isHole(r, c)) {
        board[r * SIZE + c] = r === 3 && c === 3 ? EMPTY : PEG;
      }
    }
  }
  return board;
}

export function countPegs(board) {
  let count = 0;
  for (let i = 0; i < GRID_LEN; i++) {
    if (board[i] === PEG) count += 1;
  }
  return count;
}

export function getLegalJumpsFrom(board, from) {
  if (!isValidIdx(from) || board[from] !== PEG) return [];
  const r = Math.floor(from / SIZE);
  const c = from % SIZE;
  const out = [];
  for (let i = 0; i < JUMP_DIRS.length; i++) {
    const dr = JUMP_DIRS[i][0];
    const dc = JUMP_DIRS[i][1];
    const nr = r + dr;
    const nc = c + dc;
    if (!isHole(nr, nc)) continue;
    const mr = r + dr / 2;
    const mc = c + dc / 2;
    const over = mr * SIZE + mc;
    const to = nr * SIZE + nc;
    if (board[over] === PEG && board[to] === EMPTY) {
      out.push({ from, over, to });
    }
  }
  return out;
}

export function getAllLegalJumps(board) {
  const jumps = [];
  for (let i = 0; i < GRID_LEN; i++) {
    if (board[i] === PEG) {
      const fromJumps = getLegalJumpsFrom(board, i);
      for (let j = 0; j < fromJumps.length; j++) {
        jumps.push(fromJumps[j]);
      }
    }
  }
  return jumps;
}

export function evaluateBoard(board) {
  const pegsLeft = countPegs(board);
  const legalJumps = getAllLegalJumps(board);
  const legalCount = legalJumps.length;
  const centerPeg = board[CENTER_IDX] === PEG;

  if (pegsLeft === 1 && centerPeg) {
    return {
      status: 'center-win',
      over: true,
      won: true,
      centerFinish: true,
      pegsLeft,
      legalCount,
    };
  }
  if (pegsLeft === 1) {
    return {
      status: 'win',
      over: true,
      won: true,
      centerFinish: false,
      pegsLeft,
      legalCount,
    };
  }
  if (legalCount === 0) {
    return {
      status: 'stuck',
      over: true,
      won: false,
      centerFinish: false,
      pegsLeft,
      legalCount,
    };
  }
  return {
    status: 'playing',
    over: false,
    won: false,
    centerFinish: false,
    pegsLeft,
    legalCount,
  };
}

/**
 * Diagnoses whether jumping from `from` to `to` is legal, and if blocked returns
 * a specific, human-readable explanation of why the move cannot be played.
 */
export function diagnoseMove(board, from, to) {
  if (!isValidIdx(from) || board[from] !== PEG) {
    return {
      ok: false,
      reason: 'no-peg',
      message: 'Select a peg first to see its legal landing holes.',
    };
  }
  if (!isValidIdx(to)) {
    return {
      ok: false,
      reason: 'invalid-hole',
      message: 'That square is outside the 33-hole cross.',
    };
  }
  if (from === to) {
    return {
      ok: false,
      reason: 'same-hole',
      message: `Deselected ${coordLabel(from)}.`,
    };
  }
  const fr = Math.floor(from / SIZE);
  const fc = from % SIZE;
  const tr = Math.floor(to / SIZE);
  const tc = to % SIZE;
  const dr = tr - fr;
  const dc = tc - fc;

  if (board[to] === PEG) {
    return {
      ok: false,
      reason: 'occupied',
      message: `Blocked: ${coordLabel(to)} already holds a peg. Jump into an empty hole.`,
    };
  }
  if (dr !== 0 && dc !== 0) {
    return {
      ok: false,
      reason: 'not-orthogonal',
      message: `Blocked: ${coordLabel(from)} to ${coordLabel(to)} is diagonal. Jumps must be horizontal or vertical.`,
    };
  }
  if (Math.abs(dr) !== 2 && Math.abs(dc) !== 2) {
    return {
      ok: false,
      reason: 'wrong-distance',
      message: `Blocked: ${coordLabel(to)} must be exactly 2 holes away from ${coordLabel(from)}.`,
    };
  }
  const over = (fr + dr / 2) * SIZE + (fc + dc / 2);
  if (board[over] !== PEG) {
    return {
      ok: false,
      reason: 'no-peg-to-jump',
      message: `Blocked: ${coordLabel(over)} is empty — there is no adjacent peg to jump over.`,
    };
  }
  return {
    ok: true,
    jump: { from, over, to },
    message: `Jumped ${coordLabel(from)} over ${coordLabel(over)} to ${coordLabel(to)}.`,
  };
}

export function createInitialState(config = {}) {
  let board;
  if (Array.isArray(config.board) && config.board.length === GRID_LEN) {
    board = config.board.slice();
  } else {
    board = createEnglishBoard();
  }
  const history = Array.isArray(config.history)
    ? config.history.map((m) => ({ from: m.from, over: m.over, to: m.to }))
    : [];
  const evalRes = evaluateBoard(board);
  return {
    board,
    history,
    lastMove: history.length > 0 ? history[history.length - 1] : null,
    ...evalRes,
  };
}

export function applyJump(state, from, to) {
  const check = diagnoseMove(state.board, from, to);
  if (!check.ok) {
    return { ok: false, reason: check.reason, message: check.message, state };
  }
  const { jump } = check;
  const nextBoard = state.board.slice();
  nextBoard[jump.from] = EMPTY;
  nextBoard[jump.over] = EMPTY;
  nextBoard[jump.to] = PEG;
  const nextHistory = state.history.concat([jump]);
  const evalRes = evaluateBoard(nextBoard);
  return {
    ok: true,
    jump,
    message: check.message,
    state: {
      board: nextBoard,
      history: nextHistory,
      lastMove: jump,
      ...evalRes,
    },
  };
}

export function undo(state) {
  if (!state.history || state.history.length === 0) {
    return { undone: false, state };
  }
  const nextHistory = state.history.slice(0, -1);
  const popped = state.history[state.history.length - 1];
  const nextBoard = state.board.slice();
  nextBoard[popped.from] = PEG;
  nextBoard[popped.over] = PEG;
  nextBoard[popped.to] = EMPTY;
  const evalRes = evaluateBoard(nextBoard);
  return {
    undone: true,
    undoneMove: popped,
    state: {
      board: nextBoard,
      history: nextHistory,
      lastMove: nextHistory.length > 0 ? nextHistory[nextHistory.length - 1] : null,
      ...evalRes,
    },
  };
}

/**
 * Moves a keyboard cursor across the 33 valid holes of the English cross without getting stuck in corners.
 */
export function moveCursor(idx, dir) {
  const r = Math.floor(idx / SIZE);
  const c = idx % SIZE;
  const dr = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  const dc = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;

  // First try stepping directly in the chosen direction.
  let nr = r + dr;
  let nc = c + dc;
  while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
    if (isHole(nr, nc)) return nr * SIZE + nc;
    nr += dr;
    nc += dc;
  }

  // If blocked by corner cutout, clamp toward the cross arm in that direction if valid.
  if (dr !== 0) {
    const tr = r + dr;
    if (tr >= 0 && tr < SIZE) {
      const clampedC = Math.min(4, Math.max(2, c));
      if (isHole(tr, clampedC)) return tr * SIZE + clampedC;
    }
  } else if (dc !== 0) {
    const tc = c + dc;
    if (tc >= 0 && tc < SIZE) {
      const clampedR = Math.min(4, Math.max(2, r));
      if (isHole(clampedR, tc)) return clampedR * SIZE + tc;
    }
  }
  return idx;
}

export function validateBoard(board) {
  if (!Array.isArray(board) || board.length !== GRID_LEN) return false;
  let holeTotal = 0;
  for (let i = 0; i < GRID_LEN; i++) {
    const valid = isValidIdx(i);
    if (!valid && board[i] !== INVALID) return false;
    if (valid) {
      if (board[i] !== EMPTY && board[i] !== PEG) return false;
      holeTotal += 1;
    }
  }
  return holeTotal === HOLE_COUNT;
}

export function validateSavedState(saved) {
  if (!saved || typeof saved !== 'object') return false;
  if (!validateBoard(saved.board)) return false;
  if (!Array.isArray(saved.history)) return false;
  for (let i = 0; i < saved.history.length; i++) {
    const m = saved.history[i];
    if (!m || !isValidIdx(m.from) || !isValidIdx(m.over) || !isValidIdx(m.to)) {
      return false;
    }
  }
  return true;
}
