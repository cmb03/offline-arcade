// Minesweeper pure rules engine.
// Zero imports, zero browser globals, zero top-level mutable state.

export const PRESETS = [
  { key: 'small', label: '8×8 (10)', rows: 8, cols: 8, mines: 10 },
  { key: 'classic', label: '9×9 (10)', rows: 9, cols: 9, mines: 10 },
  { key: 'dense', label: '10×10 (20)', rows: 10, cols: 10, mines: 20 },
];

export const makePrng = (seed = 1337) => {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
};

export const neighbors = (rows, cols, idx) => {
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        out.push(nr * cols + nc);
      }
    }
  }
  return out;
};

export const computeAdj = (rows, cols, mines) => {
  const total = rows * cols;
  const adj = Array(total).fill(0);
  for (let i = 0; i < total; i++) {
    if (!mines[i]) continue;
    const nbs = neighbors(rows, cols, i);
    for (let k = 0; k < nbs.length; k++) {
      adj[nbs[k]] += 1;
    }
  }
  return adj;
};

export const createEmpty = (rows = 8, cols = 8, mineCount = 10) => {
  const total = rows * cols;
  return {
    rows,
    cols,
    mineCount,
    placed: false,
    mines: Array(total).fill(false),
    adj: Array(total).fill(0),
    revealed: Array(total).fill(false),
    flagged: Array(total).fill(false),
    over: false,
    won: false,
    exploded: -1,
  };
};

// Creates a deterministic fixture board with explicit mine indices (already placed).
export const fromMines = (rows, cols, mineIndices) => {
  const total = rows * cols;
  const mines = Array(total).fill(false);
  let count = 0;
  for (let i = 0; i < mineIndices.length; i++) {
    const idx = mineIndices[i];
    if (Number.isInteger(idx) && idx >= 0 && idx < total && !mines[idx]) {
      mines[idx] = true;
      count += 1;
    }
  }
  return {
    rows,
    cols,
    mineCount: count,
    placed: true,
    mines,
    adj: computeAdj(rows, cols, mines),
    revealed: Array(total).fill(false),
    flagged: Array(total).fill(false),
    over: false,
    won: false,
    exploded: -1,
  };
};

// Places mines excluding firstIdx (and its neighbors if board has room) so first tap is always safe.
export const placeMines = (state, firstIdx, rand = Math.random) => {
  const { rows, cols, mineCount } = state;
  const total = rows * cols;
  const safeZone = new Set([firstIdx]);
  const nbs = neighbors(rows, cols, firstIdx);
  if (total - (1 + nbs.length) >= mineCount) {
    for (let i = 0; i < nbs.length; i++) safeZone.add(nbs[i]);
  }

  const pool = [];
  for (let i = 0; i < total; i++) {
    if (!safeZone.has(i)) pool.push(i);
  }
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const mines = Array(total).fill(false);
  const actualCount = Math.min(mineCount, pool.length);
  for (let i = 0; i < actualCount; i++) {
    mines[pool[i]] = true;
  }

  return {
    ...state,
    placed: true,
    mineCount: actualCount,
    mines,
    adj: computeAdj(rows, cols, mines),
  };
};

export const counts = (state) => {
  let revealed = 0;
  let flagged = 0;
  for (let i = 0; i < state.revealed.length; i++) {
    if (state.revealed[i]) revealed += 1;
    if (state.flagged[i]) flagged += 1;
  }
  return {
    revealed,
    flagged,
    minesLeft: state.mineCount - flagged,
    safeRemaining: state.rows * state.cols - state.mineCount - revealed,
  };
};

const checkWin = (next) => {
  const total = next.rows * next.cols;
  let rev = 0;
  for (let i = 0; i < total; i++) {
    if (next.revealed[i]) rev += 1;
  }
  if (rev === total - next.mineCount) {
    next.over = true;
    next.won = true;
    // Auto-flag remaining mines on win for clear board summary.
    for (let i = 0; i < total; i++) {
      if (next.mines[i]) next.flagged[i] = true;
    }
  }
};

export const reveal = (state, idx, rand = Math.random) => {
  const total = state.rows * state.cols;
  if (state.over || !Number.isInteger(idx) || idx < 0 || idx >= total) {
    return { state, changed: false, opened: [], hitMine: false };
  }
  if (state.revealed[idx] || state.flagged[idx]) {
    return { state, changed: false, opened: [], hitMine: false };
  }

  let cur = state.placed ? state : placeMines(state, idx, rand);
  const next = {
    ...cur,
    revealed: cur.revealed.slice(),
    flagged: cur.flagged.slice(),
  };

  if (next.mines[idx]) {
    next.revealed[idx] = true;
    next.over = true;
    next.won = false;
    next.exploded = idx;
    return { state: next, changed: true, opened: [idx], hitMine: true };
  }

  const opened = [];
  const queue = [idx];
  next.revealed[idx] = true;
  let head = 0;

  while (head < queue.length) {
    const cell = queue[head++];
    opened.push(cell);
    if (next.adj[cell] === 0) {
      const nbs = neighbors(next.rows, next.cols, cell);
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (!next.revealed[nb] && !next.flagged[nb] && !next.mines[nb]) {
          next.revealed[nb] = true;
          queue.push(nb);
        }
      }
    }
  }

  checkWin(next);
  return { state: next, changed: true, opened, hitMine: false };
};

export const toggleFlag = (state, idx) => {
  const total = state.rows * state.cols;
  if (state.over || !Number.isInteger(idx) || idx < 0 || idx >= total) {
    return { state, changed: false };
  }
  if (state.revealed[idx]) {
    return { state, changed: false };
  }
  const flagged = state.flagged.slice();
  flagged[idx] = !flagged[idx];
  return { state: { ...state, flagged }, changed: true };
};

// Numbered-cell chord: if adjacent flags equal cell number, reveal all unflagged neighbors.
export const chord = (state, idx) => {
  const total = state.rows * state.cols;
  if (
    state.over ||
    !state.placed ||
    !Number.isInteger(idx) ||
    idx < 0 ||
    idx >= total ||
    !state.revealed[idx]
  ) {
    return { state, changed: false, opened: [], hitMine: false, flagCount: 0 };
  }

  const needed = state.adj[idx];
  if (needed <= 0) {
    return { state, changed: false, opened: [], hitMine: false, flagCount: 0 };
  }

  const nbs = neighbors(state.rows, state.cols, idx);
  let flagCount = 0;
  const targets = [];
  for (let i = 0; i < nbs.length; i++) {
    const nb = nbs[i];
    if (state.flagged[nb]) flagCount += 1;
    else if (!state.revealed[nb]) targets.push(nb);
  }

  if (flagCount !== needed || targets.length === 0) {
    return { state, changed: false, opened: [], hitMine: false, flagCount };
  }

  let cur = state;
  const opened = [];
  let hitMine = false;
  let exploded = -1;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (cur.revealed[t] || cur.flagged[t]) continue;
    if (cur.mines[t]) {
      hitMine = true;
      if (exploded < 0) exploded = t;
    }
  }

  if (hitMine) {
    const revealed = cur.revealed.slice();
    for (let i = 0; i < targets.length; i++) {
      if (cur.mines[targets[i]]) {
        revealed[targets[i]] = true;
        opened.push(targets[i]);
      }
    }
    return {
      state: {
        ...cur,
        revealed,
        over: true,
        won: false,
        exploded,
      },
      changed: true,
      opened,
      hitMine: true,
      flagCount,
    };
  }

  for (let i = 0; i < targets.length; i++) {
    const res = reveal(cur, targets[i]);
    if (res.changed) {
      cur = res.state;
      for (let k = 0; k < res.opened.length; k++) opened.push(res.opened[k]);
    }
  }

  return { state: cur, changed: opened.length > 0, opened, hitMine: false, flagCount };
};
