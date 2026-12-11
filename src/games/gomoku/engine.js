// Gomoku: freestyle rules (five or more in a row wins, no Renju restrictions)
// and threat-scoring CPU on a 15x15 board. Imports nothing and touches nothing
// outside itself so Node can test it without a browser.
//
// Board is 225 numbers (row-major 15x15): 0 = empty, 1 = seat 0 (Dark/Blue),
// -1 = seat 1 (Light/Red). Side 1 moves first.

export const SIZE = 15;
export const CELLS = SIZE * SIZE;
export const CENTER = 7 * SIZE + 7; // 112 (H8)

const AXES = [
  [0, 1],  // horizontal
  [1, 0],  // vertical
  [1, 1],  // main diagonal
  [1, -1], // anti-diagonal
];

const onBoard = (row, col) => row >= 0 && row < SIZE && col >= 0 && col < SIZE;

/** Empty 15x15 board. */
export function start() {
  return Array(CELLS).fill(0);
}

/** Counts stones placed by `side` (1 or -1). */
export function count(board, side) {
  let total = 0;
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === side) total++;
  }
  return total;
}

/** True when `index` is inside 0..224 and currently empty. */
export function isLegal(board, index) {
  return Number.isInteger(index) && index >= 0 && index < CELLS && board[index] === 0;
}

/** Every empty intersection index on the board. */
export function moves(board) {
  const list = [];
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === 0) list.push(i);
  }
  return list;
}

/** Places a stone for `side` at `index` and returns a new board copy. Throws if illegal. */
export function apply(board, index, side) {
  if (!isLegal(board, index)) {
    throw new Error(`Illegal Gomoku move at index ${index}`);
  }
  const next = board.slice();
  next[index] = side;
  return next;
}

/**
 * Checks whether the stone at `index` completes a freestyle line of 5 or more
 * in any direction (horizontal, vertical, or either diagonal). Overlines win.
 * Returns the winning array of indices, or an empty array if no win.
 */
export function findWinningLine(board, index) {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) return [];
  const side = board[index];
  if (side === 0) return [];

  const row = Math.floor(index / SIZE);
  const col = index % SIZE;

  for (let a = 0; a < AXES.length; a++) {
    const dr = AXES[a][0];
    const dc = AXES[a][1];
    const line = [index];

    let r = row - dr;
    let c = col - dc;
    while (onBoard(r, c) && board[r * SIZE + c] === side) {
      line.unshift(r * SIZE + c);
      r -= dr;
      c -= dc;
    }

    r = row + dr;
    c = col + dc;
    while (onBoard(r, c) && board[r * SIZE + c] === side) {
      line.push(r * SIZE + c);
      r += dr;
      c += dc;
    }

    if (line.length >= 5) return line;
  }

  return [];
}

/** True when all 225 intersections are occupied. */
export function isFull(board) {
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === 0) return false;
  }
  return true;
}

/**
 * Evaluates board outcome after a stone is placed at `lastIndex`.
 * Returns `{ over, winner, line }` where winner is 1, -1, or 0 (draw/ongoing).
 */
export function evaluateOutcome(board, lastIndex) {
  if (lastIndex >= 0) {
    const line = findWinningLine(board, lastIndex);
    if (line.length >= 5) {
      return { over: true, winner: board[lastIndex], line };
    }
  }
  if (isFull(board)) {
    return { over: true, winner: 0, line: [] };
  }
  return { over: false, winner: 0, line: [] };
}

/**
 * Inspects one axis passing through (row, col) assuming `side` places at (row, col).
 * Counts contiguous stones plus one-gap extensions (broken four / broken three)
 * and open ends so threats like open fours and open threes are scored accurately.
 */
function inspectAxis(board, row, col, dr, dc, side) {
  let back = 0;
  let r = row - dr;
  let c = col - dc;
  while (onBoard(r, c) && board[r * SIZE + c] === side) {
    back++;
    r -= dr;
    c -= dc;
  }
  const backOpen = onBoard(r, c) && board[r * SIZE + c] === 0;
  let backJump = 0;
  let backJumpOpen = false;
  if (backOpen) {
    let r2 = r - dr;
    let c2 = c - dc;
    while (onBoard(r2, c2) && board[r2 * SIZE + c2] === side) {
      backJump++;
      r2 -= dr;
      c2 -= dc;
    }
    backJumpOpen = onBoard(r2, c2) && board[r2 * SIZE + c2] === 0;
  }

  let fwd = 0;
  r = row + dr;
  c = col + dc;
  while (onBoard(r, c) && board[r * SIZE + c] === side) {
    fwd++;
    r += dr;
    c += dc;
  }
  const fwdOpen = onBoard(r, c) && board[r * SIZE + c] === 0;
  let fwdJump = 0;
  let fwdJumpOpen = false;
  if (fwdOpen) {
    let r2 = r + dr;
    let c2 = c + dc;
    while (onBoard(r2, c2) && board[r2 * SIZE + c2] === side) {
      fwdJump++;
      r2 += dr;
      c2 += dc;
    }
    fwdJumpOpen = onBoard(r2, c2) && board[r2 * SIZE + c2] === 0;
  }

  const run = 1 + back + fwd;
  const openEnds = (backOpen ? 1 : 0) + (fwdOpen ? 1 : 0);

  // Compute maximum usable span (empty or friendly) along this axis so
  // dead patterns that cannot reach 5 are not over-valued.
  let span = run;
  for (let step = 1; step <= 4; step++) {
    const rr = row - dr * (back + step);
    const cc = col - dc * (back + step);
    if (!onBoard(rr, cc) || board[rr * SIZE + cc] === -side) break;
    span++;
  }
  for (let step = 1; step <= 4; step++) {
    const rr = row + dr * (fwd + step);
    const cc = col + dc * (fwd + step);
    if (!onBoard(rr, cc) || board[rr * SIZE + cc] === -side) break;
    span++;
  }

  // Detect one-gap broken four (e.g., X X _ X X) and broken open three (X _ X X).
  const brokenFour =
    (backJump > 0 && run + backJump >= 4) ||
    (fwdJump > 0 && run + fwdJump >= 4);
  const brokenOpenThree =
    (backJump > 0 && run + backJump === 3 && backJumpOpen && fwdOpen) ||
    (fwdJump > 0 && run + fwdJump === 3 && fwdJumpOpen && backOpen);

  return { run, openEnds, span, brokenFour, brokenOpenThree };
}

/** Scores tactical value of `side` playing at `index` on `board`. */
export function scorePoint(board, index, side) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;

  let score = 0;
  let openThrees = 0;
  let fours = 0;

  for (let a = 0; a < AXES.length; a++) {
    const info = inspectAxis(board, row, col, AXES[a][0], AXES[a][1], side);
    if (info.run >= 5) return 1000000;
    if (info.span < 5) continue;

    if (info.run === 4) {
      if (info.openEnds === 2) {
        score += 140000;
        fours += 2;
      } else if (info.openEnds === 1) {
        score += 18000;
        fours += 1;
      }
    } else if (info.brokenFour) {
      score += 15000;
      fours += 1;
    } else if (info.run === 3) {
      if (info.openEnds === 2) {
        score += 14000;
        openThrees += 1;
      } else if (info.openEnds === 1) {
        score += 1200;
      }
    } else if (info.brokenOpenThree) {
      score += 10500;
      openThrees += 1;
    } else if (info.run === 2) {
      if (info.openEnds === 2) score += 750;
      else if (info.openEnds === 1) score += 140;
    } else if (info.run === 1 && info.openEnds === 2) {
      score += 24;
    }
  }

  // Reward forcing double threats (double open-three, four + open-three, double four).
  if (fours >= 2) score += 90000;
  else if (fours >= 1 && openThrees >= 1) score += 75000;
  else if (openThrees >= 2) score += 55000;

  // Mild center preference to keep openings cohesive.
  const dist = Math.abs(row - 7) + Math.abs(col - 7);
  score += Math.max(0, 14 - dist) * 3;

  return score;
}

/** Empty cells within Chebyshev distance `radius` of any placed stone. */
function candidateMoves(board, radius = 2) {
  const seen = new Uint8Array(CELLS);
  const out = [];
  let hasStones = false;

  for (let i = 0; i < CELLS; i++) {
    if (board[i] === 0) continue;
    hasStones = true;
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    const rMin = Math.max(0, row - radius);
    const rMax = Math.min(SIZE - 1, row + radius);
    const cMin = Math.max(0, col - radius);
    const cMax = Math.min(SIZE - 1, col + radius);

    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const idx = r * SIZE + c;
        if (board[idx] === 0 && !seen[idx]) {
          seen[idx] = 1;
          out.push(idx);
        }
      }
    }
  }

  if (!hasStones) return [CENTER];
  return out;
}

function rankCandidates(board, side) {
  const cands = candidateMoves(board, 2);
  const ranked = [];

  for (let i = 0; i < cands.length; i++) {
    const idx = cands[i];
    const attack = scorePoint(board, idx, side);
    const defend = scorePoint(board, idx, -side);
    // Prioritize immediate win, then immediate block, then strongest combined threat.
    const combined =
      attack >= 1000000
        ? 10000000
        : defend >= 1000000
          ? 9000000 + attack
          : attack >= 140000
            ? 4000000 + attack + defend * 0.5
            : defend >= 140000
              ? 3500000 + defend + attack * 0.5
              : attack * 1.12 + defend;
    ranked.push({ index: idx, attack, defend, combined });
  }

  ranked.sort((a, b) => b.combined - a.combined);
  return ranked;
}

/**
 * Selects a legal intersection for `side` at difficulty `level` (0=Easy, 1=Medium, 2=Hard).
 * Returns null if the board is full.
 */
export function choose(board, side, level = 1, random = Math.random) {
  const ranked = rankCandidates(board, side);
  if (ranked.length === 0) return null;

  const clamped = level < 0 ? 0 : level > 2 ? 2 : level;

  // Always take an immediate winning 5-in-a-row.
  if (ranked[0].attack >= 1000000) return ranked[0].index;

  // Easy: blocks immediate winning 4s most of the time, otherwise picks loosely among top threats.
  if (clamped === 0) {
    if (ranked[0].defend >= 1000000 && random() < 0.85) return ranked[0].index;
    const pool = ranked.slice(0, Math.min(5, ranked.length));
    let pick = pool[0];
    let best = -1e9;
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i].combined + (random() - 0.5) * 28000;
      if (v > best) {
        best = v;
        pick = pool[i];
      }
    }
    return pick.index;
  }

  // Medium & Hard: always block an opponent's immediate win.
  if (ranked[0].defend >= 1000000) return ranked[0].index;

  // Medium: strong 1-ply threat & block selection (blocks open fours and open threes).
  if (clamped === 1) {
    const top = ranked.slice(0, Math.min(4, ranked.length));
    let pick = top[0];
    let best = -1e9;
    for (let i = 0; i < top.length; i++) {
      const v = top[i].combined + (random() - 0.5) * 600;
      if (v > best) {
        best = v;
        pick = top[i];
      }
    }
    return pick.index;
  }

  // Hard: 2-ply tactical lookahead over top threat candidates to spot forks & counter-threats.
  const limit = Math.min(10, ranked.length);
  let bestIndex = ranked[0].index;
  let bestScore = -1e12;

  for (let i = 0; i < limit; i++) {
    const cand = ranked[i];
    const nextBoard = apply(board, cand.index, side);
    const oppRanked = rankCandidates(nextBoard, -side);

    let oppBestThreat = 0;
    if (oppRanked.length > 0) {
      const oppTop = oppRanked[0];
      if (oppTop.attack >= 1000000) {
        oppBestThreat = 8500000;
      } else if (oppTop.attack >= 140000) {
        oppBestThreat = 3200000;
      } else {
        oppBestThreat = oppTop.attack * 0.95;
      }
    }

    const total = cand.combined - oppBestThreat + (random() - 0.5) * 40;
    if (total > bestScore) {
      bestScore = total;
      bestIndex = cand.index;
    }
  }

  return bestIndex;
}

/** Formats index `0..224` as standard board coordinate (`A15` .. `O1`, center `H8`). */
export function formatCoord(index) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const letter = String.fromCharCode(65 + col);
  const number = SIZE - row;
  return `${letter}${number}`;
}
