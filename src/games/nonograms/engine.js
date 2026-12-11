// Nonograms pure rules, curated uniquely-solvable puzzles (5x5, 10x10, 15x15),
// and exact uniqueness verifier (constraint propagation + MRV backtracking).
// Zero imports, zero browser globals, zero top-level mutable state.

export const SIZES = [5, 10, 15];

// Cell states: 0 = empty, 1 = filled, 2 = crossed out
export const EMPTY = 0;
export const FILL = 1;
export const CROSS = 2;

export const parsePattern = (rows) =>
  rows.map((line) => [...line].map((ch) => (ch === '#' ? 1 : 0)));

export const lineClues = (bits) => {
  const runs = [];
  let cur = 0;
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === 1) cur += 1;
    else if (cur > 0) {
      runs.push(cur);
      cur = 0;
    }
  }
  if (cur > 0) runs.push(cur);
  return runs.length ? runs : [0];
};

export const extractClues = (solutionGrid) => {
  const size = solutionGrid.length;
  const rows = solutionGrid.map((r) => lineClues(r));
  const cols = [];
  for (let c = 0; c < size; c++) {
    const col = [];
    for (let r = 0; r < size; r++) col.push(solutionGrid[r][c]);
    cols.push(lineClues(col));
  }
  return { rows, cols };
};

export const cluesMatch = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

// Curated recognizable pixel pictures proved to have exactly 1 solution via countSolutions().
export const PUZZLES = {
  5: [
    {
      id: 'heart-5',
      title: 'Heart',
      pattern: [
        '.#.#.',
        '#####',
        '#####',
        '.###.',
        '..#..',
      ],
    },
    {
      id: 'house-5',
      title: 'House',
      pattern: [
        '..#..',
        '.###.',
        '#####',
        '#.#.#',
        '#####',
      ],
    },
    {
      id: 'anchor-5',
      title: 'Anchor',
      pattern: [
        '..#..',
        '.###.',
        '..#..',
        '#.#.#',
        '.###.',
      ],
    },
  ],
  10: [
    {
      id: 'sailboat-10',
      title: 'Sailboat',
      pattern: [
        '....#.....',
        '...##.....',
        '..###.....',
        '.####.....',
        '#####.....',
        '....#.....',
        '##########',
        '.########.',
        '..######..',
        '...####...',
      ],
    },
    {
      id: 'crown-10',
      title: 'Crown',
      pattern: [
        '#...##...#',
        '##..##..##',
        '###.##.###',
        '##########',
        '##########',
        '.########.',
        '.########.',
        '..######..',
        '.########.',
        '##########',
      ],
    },
    {
      id: 'rocket-10',
      title: 'Rocket',
      pattern: [
        '....##....',
        '...####...',
        '..######..',
        '..##..##..',
        '..######..',
        '..######..',
        '.########.',
        '###.##.###',
        '##..##..##',
        '#...##...#',
      ],
    },
  ],
  15: [
    {
      id: 'lighthouse-15',
      title: 'Lighthouse',
      pattern: [
        '......###......',
        '.....#####.....',
        '....#######....',
        '.....#.#.#.....',
        '.....#####.....',
        '.....#####.....',
        '....#######....',
        '....##...##....',
        '....#######....',
        '...#########...',
        '...#########...',
        '..###########..',
        '..###########..',
        '.#############.',
        '###############',
      ],
    },
    {
      id: 'pine-15',
      title: 'Pine Tree',
      pattern: [
        '.......#.......',
        '......###......',
        '.....#####.....',
        '....#######....',
        '.....#####.....',
        '....#######....',
        '...#########...',
        '..###########..',
        '....#######....',
        '...#########...',
        '..###########..',
        '.#############.',
        '######...######',
        '......###......',
        '....#######....',
      ],
    },
    {
      id: 'castle-15',
      title: 'Castle',
      pattern: [
        '#.#.#.....#.#.#',
        '#####.....#####',
        '#####.###.#####',
        '###############',
        '###############',
        '.#############.',
        '.#############.',
        '.#####...#####.',
        '.#####...#####.',
        '.#####...#####.',
        '.#####...#####.',
        '.#####...#####.',
        '######...######',
        '###############',
        '###############',
      ],
    },
  ],
};

export const getPuzzle = (size, index = 0) => {
  const list = PUZZLES[size] || PUZZLES[5];
  const entry = list[((index % list.length) + list.length) % list.length];
  const solution = parsePattern(entry.pattern);
  const clues = extractClues(solution);
  return {
    id: entry.id,
    title: entry.title,
    size: solution.length,
    index: ((index % list.length) + list.length) % list.length,
    totalInSize: list.length,
    solution,
    rowClues: clues.rows,
    colClues: clues.cols,
  };
};

// Exact DP line propagator: computes forced 0/1 cells for a single row or column.
// line entries: -1 = unknown, 0 = empty, 1 = filled.
const propagateLine = (clues, line) => {
  const L = line.length;
  const blocks = clues.length === 1 && clues[0] === 0 ? [] : clues;
  const K = blocks.length;

  // memo[pos][k] = 1 if blocks[k..] can validly fit in line[pos..L-1]
  const memo = Array.from({ length: L + 1 }, () => new Int8Array(K + 1));
  memo[L][K] = 1;
  for (let pos = L - 1; pos >= 0; pos--) {
    memo[pos][K] = line[pos] !== 1 && memo[pos + 1][K] === 1 ? 1 : 0;
  }

  for (let k = K - 1; k >= 0; k--) {
    const len = blocks[k];
    for (let pos = L - 1; pos >= 0; pos--) {
      let ok = 0;
      // Option 1: place 0 at pos
      if (line[pos] !== 1 && memo[pos + 1][k] === 1) {
        ok = 1;
      }
      // Option 2: place block k starting at pos
      if (!ok && pos + len <= L) {
        let fit = true;
        for (let i = 0; i < len; i++) {
          if (line[pos + i] === 0) {
            fit = false;
            break;
          }
        }
        if (fit) {
          if (pos + len === L) {
            if (memo[L][k + 1] === 1) ok = 1;
          } else if (line[pos + len] !== 1 && memo[pos + len + 1][k + 1] === 1) {
            ok = 1;
          }
        }
      }
      memo[pos][k] = ok;
    }
  }

  if (memo[0][0] === 0) return { ok: false, changed: false, line };

  // Forward reachability pass to mark which cells can be 0 and/or 1 across all valid completions.
  const reach = Array.from({ length: L + 1 }, () => new Uint8Array(K + 1));
  reach[0][0] = 1;
  const canZero = new Uint8Array(L);
  const canOne = new Uint8Array(L);

  for (let pos = 0; pos < L; pos++) {
    for (let k = 0; k <= K; k++) {
      if (!reach[pos][k]) continue;
      if (line[pos] !== 1 && memo[pos + 1][k] === 1) {
        canZero[pos] = 1;
        reach[pos + 1][k] = 1;
      }
      if (k < K) {
        const len = blocks[k];
        if (pos + len <= L) {
          let fit = true;
          for (let i = 0; i < len; i++) {
            if (line[pos + i] === 0) {
              fit = false;
              break;
            }
          }
          if (fit) {
            if (pos + len === L && memo[L][k + 1] === 1) {
              for (let i = 0; i < len; i++) canOne[pos + i] = 1;
              reach[L][k + 1] = 1;
            } else if (
              pos + len < L &&
              line[pos + len] !== 1 &&
              memo[pos + len + 1][k + 1] === 1
            ) {
              for (let i = 0; i < len; i++) canOne[pos + i] = 1;
              canZero[pos + len] = 1;
              reach[pos + len + 1][k + 1] = 1;
            }
          }
        }
      }
    }
  }

  const out = line.slice();
  let changed = false;
  for (let i = 0; i < L; i++) {
    if (out[i] === -1) {
      if (canOne[i] && !canZero[i]) {
        out[i] = 1;
        changed = true;
      } else if (canZero[i] && !canOne[i]) {
        out[i] = 0;
        changed = true;
      }
    }
  }
  return { ok: true, changed, line: out };
};

// Counts solutions up to `limit` (default 2) to prove exact uniqueness or reject ambiguous boards.
export const countSolutions = (rowClues, colClues, limit = 2) => {
  const R = rowClues.length;
  const C = colClues.length;
  const init = Array.from({ length: R }, () => Array(C).fill(-1));
  const state = { found: 0 };

  const solveRec = (grid) => {
    if (state.found >= limit) return;

    const g = grid.map((r) => r.slice());
    let progress = true;
    while (progress) {
      progress = false;
      for (let r = 0; r < R; r++) {
        const res = propagateLine(rowClues[r], g[r]);
        if (!res.ok) return;
        if (res.changed) {
          g[r] = res.line;
          progress = true;
        }
      }
      for (let c = 0; c < C; c++) {
        const col = Array.from({ length: R }, (_, r) => g[r][c]);
        const res = propagateLine(colClues[c], col);
        if (!res.ok) return;
        if (res.changed) {
          for (let r = 0; r < R; r++) g[r][c] = res.line[r];
          progress = true;
        }
      }
    }

    // Pick first unknown cell in the row with fewest remaining unknowns (MRV).
    let pickR = -1;
    let pickC = -1;
    let bestUnknowns = Infinity;
    for (let r = 0; r < R; r++) {
      let unk = 0;
      let firstC = -1;
      for (let c = 0; c < C; c++) {
        if (g[r][c] === -1) {
          unk++;
          if (firstC < 0) firstC = c;
        }
      }
      if (unk > 0 && unk < bestUnknowns) {
        bestUnknowns = unk;
        pickR = r;
        pickC = firstC;
      }
    }

    if (pickR < 0) {
      state.found += 1;
      return;
    }

    g[pickR][pickC] = 1;
    solveRec(g);
    if (state.found >= limit) return;
    g[pickR][pickC] = 0;
    solveRec(g);
  };

  solveRec(init);
  return state.found;
};

export const verifyUnique = (solutionGrid) => {
  const { rows, cols } = extractClues(solutionGrid);
  const solutions = countSolutions(rows, cols, 2);
  return {
    unique: solutions === 1,
    solutions,
    rowClues: rows,
    colClues: cols,
  };
};

export const start = (size = 5, puzzleIndex = 0) => {
  const puzzle = getPuzzle(size, puzzleIndex);
  return {
    puzzle,
    cells: Array(puzzle.size * puzzle.size).fill(EMPTY),
  };
};

export const setCell = (state, idx, value) => {
  if (
    !Number.isInteger(idx) ||
    idx < 0 ||
    idx >= state.cells.length ||
    (value !== EMPTY && value !== FILL && value !== CROSS)
  ) {
    return { state, changed: false };
  }
  if (state.cells[idx] === value) {
    return { state, changed: false };
  }
  const cells = state.cells.slice();
  cells[idx] = value;
  return { state: { ...state, cells }, changed: true };
};

export const evaluateBoard = (state) => {
  const { puzzle, cells } = state;
  const N = puzzle.size;

  const rowDone = [];
  for (let r = 0; r < N; r++) {
    const bits = [];
    for (let c = 0; c < N; c++) bits.push(cells[r * N + c] === FILL ? 1 : 0);
    rowDone.push(cluesMatch(lineClues(bits), puzzle.rowClues[r]));
  }

  const colDone = [];
  for (let c = 0; c < N; c++) {
    const bits = [];
    for (let r = 0; r < N; r++) bits.push(cells[r * N + c] === FILL ? 1 : 0);
    colDone.push(cluesMatch(lineClues(bits), puzzle.colClues[c]));
  }

  const mistakes = [];
  let filledCount = 0;
  let targetCount = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const idx = r * N + c;
      const sol = puzzle.solution[r][c];
      if (sol === 1) targetCount += 1;
      if (cells[idx] === FILL) {
        filledCount += 1;
        if (sol === 0) mistakes.push(idx);
      }
    }
  }

  const solved = rowDone.every(Boolean) && colDone.every(Boolean);
  return {
    rowDone,
    colDone,
    mistakes,
    filledCount,
    targetCount,
    solved,
  };
};
