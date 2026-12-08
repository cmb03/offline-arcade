// Checkers: the rules and the computer player. This file imports nothing
// and touches nothing outside itself, so Node can test it without a browser.
//
// The board is 64 numbers, row by row from the top: 0 for an empty square,
// 1 for a blue man, 2 for a blue king, and -1 and -2 for red. Blue is side 1
// and moves up the board; red is side -1 and moves down. A move is
// { path, caps, crown }: the squares the piece stands on in turn, the
// squares of the pieces it takes, and whether it is crowned at the end.

const onBoard = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
/** The ways a piece may go: a king every diagonal, a man only forward. */
const directions = (piece) =>
  Math.abs(piece) === 2
    ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
    : piece > 0
      ? [[-1, -1], [-1, 1]]
      : [[1, -1], [1, 1]];
const crownRow = (piece) => (piece > 0 ? 0 : 7);

/** The board at the start: twelve men a side on the dark squares. */
export function start() {
  const board = Array(64).fill(0);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if ((row + col) % 2 === 1) {
        if (row < 3) board[row * 8 + col] = -1;
        else if (row > 4) board[row * 8 + col] = 1;
      }
    }
  }
  return board;
}

/** How many pieces a side has left. */
export const count = (board, side) => board.filter((piece) => piece * side > 0).length;

/**
 * Adds to `out` every run of jumps the piece can make from the end of
 * `path`. A run carries on for as long as there is something to take, and
 * stops when a man reaches the far row. Returns whether there was a jump.
 */
function jumps(board, piece, out, path, caps) {
  const at = path[path.length - 1];
  const row = at >> 3;
  const col = at & 7;
  let any = false;
  for (const [dr, dc] of directions(piece)) {
    const landRow = row + 2 * dr;
    const landCol = col + 2 * dc;
    if (!onBoard(landRow, landCol)) continue;
    const over = (row + dr) * 8 + col + dc;
    const land = landRow * 8 + landCol;
    if (board[over] * piece < 0 && !caps.includes(over) && board[land] === 0) {
      any = true;
      const nextPath = path.concat(land);
      const nextCaps = caps.concat(over);
      if (Math.abs(piece) === 1 && landRow === crownRow(piece)) out.push({ path: nextPath, caps: nextCaps, crown: true });
      else if (!jumps(board, piece, out, nextPath, nextCaps)) out.push({ path: nextPath, caps: nextCaps, crown: false });
    }
  }
  return any;
}

/**
 * Every move a side may make. With `must`, a side that can take a piece has
 * to: only its jumps are returned. An empty list means the side has lost.
 */
export function moves(board, side, must) {
  const taking = [];
  const steps = [];
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (piece * side <= 0) continue;
    const lifted = board.slice();
    lifted[from] = 0;
    jumps(lifted, piece, taking, [from], []);
    const row = from >> 3;
    const col = from & 7;
    for (const [dr, dc] of directions(piece)) {
      const toRow = row + dr;
      const toCol = col + dc;
      if (onBoard(toRow, toCol) && board[toRow * 8 + toCol] === 0) {
        steps.push({ path: [from, toRow * 8 + toCol], caps: [], crown: Math.abs(piece) === 1 && toRow === crownRow(piece) });
      }
    }
  }
  return taking.length && must ? taking : taking.concat(steps);
}

/** The board after a move. The board given is left as it was. */
export function apply(board, move) {
  const next = board.slice();
  const from = move.path[0];
  const to = move.path[move.path.length - 1];
  let piece = next[from];
  next[from] = 0;
  for (const taken of move.caps) next[taken] = 0;
  if (move.crown) piece = piece > 0 ? 2 : -2;
  next[to] = piece;
  return next;
}

/** How good the board looks to a side: pieces, kings, men well advanced, and the middle. */
function worth(board, side) {
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (!piece) continue;
    const row = i >> 3;
    const col = i & 7;
    const man = Math.abs(piece) === 1;
    let value = man ? 100 : 175;
    if (man) {
      value += (piece > 0 ? 7 - row : row) * 4;
      if (row === (piece > 0 ? 7 : 0)) value += 8;
    }
    if (col > 1 && col < 6 && row > 1 && row < 6) value += 6;
    total += piece > 0 ? value : -value;
  }
  return total * side;
}

/** Looks `depth` moves ahead and returns the best the side to move can be sure of. */
function search(board, side, depth, alpha, beta, must) {
  const list = moves(board, side, must);
  if (!list.length) return -10000 - depth;
  if (!depth) return worth(board, side);
  list.sort((a, b) => b.caps.length - a.caps.length);
  let best = -1e9;
  for (const move of list) {
    const value = -search(apply(board, move), -side, depth - 1, -beta, -alpha, must);
    if (value > best) best = value;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return best;
}

const DEPTH = [1, 4, 6];
const NOISE = [70, 10, 2];

/**
 * The computer's move for a side, or null if it has none. `level` is 0 for
 * Easy, 1 for Medium and 2 for Hard: a higher level looks further ahead and
 * is less often led astray by chance. `random` stands in for the dice.
 */
export function choose(board, side, level, must, random = Math.random) {
  const list = moves(board, side, must);
  if (!list.length) return null;
  let best = null;
  let bestValue = -1e9;
  for (const move of list) {
    const value = -search(apply(board, move), -side, DEPTH[level] - 1, -1e9, 1e9, must) + random() * NOISE[level];
    if (value > bestValue) {
      bestValue = value;
      best = move;
    }
  }
  return best;
}
