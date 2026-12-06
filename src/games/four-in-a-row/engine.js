// The rules of Four in a Row and its computer player.
//
// A board is 42 numbers, row by row from the top: 0 for empty, 1 and 2 for
// the two players. `heights` counts the discs in each of the 7 columns.
// Nothing here touches the page, so Node can run it. tests/engines.spec.js does.
//
// The search still stops on a clock and still calls Math.random. Both go in
// step 5, when searches get a node budget and a seed.

/** The columns in the order worth trying: the middle first. */
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** Every way to line up four: 69 lists of four cells. */
export const LINES = [];
for (let row = 0; row < 6; row++) {
  for (let col = 0; col < 7; col++) {
    for (const [dr, dc] of DIRECTIONS) {
      const endRow = row + 3 * dr;
      const endCol = col + 3 * dc;
      if (endRow >= 0 && endRow < 6 && endCol >= 0 && endCol < 7) LINES.push([0, 1, 2, 3].map((k) => (row + k * dr) * 7 + col + k * dc));
    }
  }
}

/** Drops a disc into a column that has room. Returns the row it lands on. */
export function drop(board, heights, col, player) {
  const row = 5 - heights[col];
  board[row * 7 + col] = player;
  heights[col]++;
  return row;
}

/** Takes the top disc out of a column. */
export function undrop(board, heights, col) {
  heights[col]--;
  board[(5 - heights[col]) * 7 + col] = 0;
}

/** The cells of a line of four or more through the disc at (row, col), or null. */
export function lineAt(board, row, col, player) {
  for (const [dr, dc] of DIRECTIONS) {
    const cells = [row * 7 + col];
    for (const step of [1, -1]) {
      let r = row + dr * step;
      let c = col + dc * step;
      while (r >= 0 && r < 6 && c >= 0 && c < 7 && board[r * 7 + c] === player) {
        cells.push(r * 7 + c);
        r += dr * step;
        c += dc * step;
      }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}

/** How good the board looks for a player: discs in the middle column, and open twos and threes. */
function score(board, player) {
  const other = 3 - player;
  let total = 0;
  for (let row = 0; row < 6; row++) {
    const disc = board[row * 7 + 3];
    if (disc === player) total += 6;
    else if (disc === other) total -= 6;
  }
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const cell of line) {
      if (board[cell] === player) mine++;
      else if (board[cell] === other) theirs++;
    }
    if (!theirs) {
      if (mine === 3) total += 50;
      else if (mine === 2) total += 10;
    } else if (!mine) {
      if (theirs === 3) total -= 60;
      else if (theirs === 2) total -= 10;
    }
  }
  return total;
}

/**
 * The column the computer plays. `level` is 0 (easy), 1 (medium) or 2 (hard).
 * The board and heights are not changed.
 */
export function choose(position, columnHeights, player, level) {
  const board = position.slice();
  const heights = columnHeights.slice();
  const open = ORDER.filter((col) => heights[col] < 6);
  const wins = (col, who) => {
    const row = drop(board, heights, col, who);
    const line = lineAt(board, row, col, who);
    undrop(board, heights, col);
    return !!line;
  };

  // Easy sometimes misses a win, sometimes misses a block, and sometimes plays anywhere.
  if (level === 0) {
    if (Math.random() < 0.7) {
      const win = open.find((col) => wins(col, player));
      if (win != null) return win;
    }
    if (Math.random() < 0.5) {
      const block = open.find((col) => wins(col, 3 - player));
      if (block != null) return block;
    }
    if (Math.random() < 0.35) return open[(Math.random() * open.length) | 0];
  }

  const maxDepth = [2, 5, 14][level];
  const noise = [40, 4, 0.5][level];
  const deadline = Date.now() + [300, 500, 1300][level];
  let nodes = 0;
  let stopped = false;

  // Negamax with alpha-beta pruning. A win is worth more the sooner it comes.
  const search = (who, depth, alpha, beta, ply) => {
    if ((++nodes & 2047) === 0 && Date.now() > deadline) stopped = true;
    if (stopped) return 0;
    for (const col of ORDER) {
      if (heights[col] < 6 && wins(col, who)) return 100000 - ply;
    }
    if (!depth) return score(board, who);
    let best = -1e9;
    let any = false;
    for (const col of ORDER) {
      if (heights[col] >= 6) continue;
      any = true;
      drop(board, heights, col, who);
      const value = -search(3 - who, depth - 1, -beta, -alpha, ply + 1);
      undrop(board, heights, col);
      if (stopped) return 0;
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
    return any ? best : 0;
  };

  // Look one move deeper each time round, trying the best move so far first,
  // until the depth for this level is reached or the time is up.
  let best = open[0];
  for (let depth = 1; depth <= maxDepth; depth++) {
    let alpha = -1e9;
    let bestValue = -1e9;
    let bestCol = null;
    for (const col of [best, ...open.filter((other) => other !== best)]) {
      const row = drop(board, heights, col, player);
      const value = (lineAt(board, row, col, player) ? 100000 : -search(3 - player, depth - 1, -1e9, -alpha, 1)) + Math.random() * noise;
      undrop(board, heights, col);
      if (stopped) break;
      if (value > bestValue) {
        bestValue = value;
        bestCol = col;
      }
      if (value > alpha) alpha = value;
    }
    if (stopped) break;
    best = bestCol;
    if (bestValue > 50000 || Date.now() > deadline) break;
  }
  return best;
}
