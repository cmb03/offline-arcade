// The rules of Tic Tac Toe and its computer player.
//
// A board is nine squares: '' for empty, or the mark in it, 'X' or 'O'.
// In Vanish mode a player keeps only their three newest marks, so a position
// is the board and, for each player, the squares they hold, oldest first:
//   { board, queue: { X: [...], O: [...] } }
// Nothing here touches the page, so Node can run it. tests/engines.spec.js does.
//
// The computer still calls Math.random. That goes in step 5, when games get a seed.

export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** The squares in the order worth trying: the centre, the corners, the edges. */
const ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7];

export const other = (mark) => (mark === 'X' ? 'O' : 'X');

/** An empty board. */
export const start = () => ({ board: Array(9).fill(''), queue: { X: [], O: [] } });

/** { mark, line } when a line of three is on the board, or null. */
export function winner(board) {
  for (const line of LINES) {
    const mark = board[line[0]];
    if (mark && mark === board[line[1]] && mark === board[line[2]]) return { mark, line };
  }
  return null;
}

/**
 * The position after a mark goes down. In Vanish mode a fourth mark takes
 * the player's oldest one off the board. Returns { board, queue, gone },
 * where gone is the square that was emptied, or -1. The position given is
 * not changed.
 */
export function play(position, square, mark, vanish) {
  const board = position.board.slice();
  const queue = { X: position.queue.X.slice(), O: position.queue.O.slice() };
  board[square] = mark;
  queue[mark].push(square);
  let gone = -1;
  if (vanish && queue[mark].length > 3) {
    gone = queue[mark].shift();
    board[gone] = '';
  }
  return { board, queue, gone };
}

/** How good a board looks for a player: lines only they are on, against lines only the other is on. */
function score(board, mark) {
  const them = other(mark);
  let total = 0;
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const square of line) {
      if (board[square] === mark) mine++;
      else if (board[square] === them) theirs++;
    }
    if (!theirs) total += mine * mine;
    if (!mine) total -= theirs * theirs;
  }
  return total;
}

/** Negamax with alpha-beta pruning. A win is worth more the sooner it comes. */
function search(position, mark, depth, alpha, beta, vanish) {
  const won = winner(position.board);
  if (won) return won.mark === mark ? 1000 + depth : -1000 - depth;
  const empty = ORDER.filter((square) => !position.board[square]);
  if (!empty.length) return 0;
  if (!depth) return score(position.board, mark);
  let best = -1e9;
  for (const square of empty) {
    const value = -search(play(position, square, mark, vanish), other(mark), depth - 1, -beta, -alpha, vanish);
    if (value > best) best = value;
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return best;
}

/** The best square found by looking `depth` moves ahead. Equal squares are picked between at random. */
function bestSquare(position, mark, depth, vanish) {
  let bestValue = -1e9;
  let squares = [];
  for (const square of ORDER) {
    if (position.board[square]) continue;
    const value = -search(play(position, square, mark, vanish), other(mark), depth - 1, -1e9, 1e9, vanish);
    if (value > bestValue) {
      bestValue = value;
      squares = [square];
    } else if (value === bestValue) {
      squares.push(square);
    }
  }
  return squares[(Math.random() * squares.length) | 0];
}

/** A square that wins at once for a player, or -1. */
function winningSquare(position, mark, vanish) {
  for (const square of ORDER) {
    if (position.board[square]) continue;
    const won = winner(play(position, square, mark, vanish).board);
    if (won && won.mark === mark) return square;
  }
  return -1;
}

/**
 * The square the computer plays. `level` is 0 (easy), 1 (smart) or
 * 2 (unbeatable). Vanish games never fill the board, so they are searched
 * to a fixed depth instead of to the end.
 */
export function choose(position, mark, level, vanish) {
  const empty = ORDER.filter((square) => !position.board[square]);
  const anywhere = () => empty[(Math.random() * empty.length) | 0];
  const dice = Math.random();
  // Easy often misses a win and usually misses a block.
  if (level === 0) {
    if (dice < 0.45) {
      const win = winningSquare(position, mark, vanish);
      if (win >= 0) return win;
    }
    if (dice < 0.3) {
      const block = winningSquare(position, other(mark), vanish);
      if (block >= 0) return block;
    }
    return anywhere();
  }
  // Smart never misses a win or a block, but does not always look ahead.
  if (level === 1) {
    const win = winningSquare(position, mark, vanish);
    if (win >= 0) return win;
    const block = winningSquare(position, other(mark), vanish);
    if (block >= 0) return block;
    return dice < 0.7 ? bestSquare(position, mark, vanish ? 4 : 3, vanish) : anywhere();
  }
  return bestSquare(position, mark, vanish ? 7 : 9, vanish);
}
