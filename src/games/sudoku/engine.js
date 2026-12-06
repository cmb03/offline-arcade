// The rules of Sudoku: a solver that counts solutions, and a generator that
// uses it to make puzzles with exactly one.
//
// A grid is 81 numbers, row by row: 0 for empty, or a digit from 1 to 9.
// A set of digits is a bit mask: bit d is on when digit d is in the set.
// Nothing here touches the page, so Node can run it. tests/engines.spec.js does.
//
// The generator still calls Math.random. That goes in step 5, when games get a seed.

const ALL = 0x3fe; // the digits 1 to 9
const row = (i) => (i / 9) | 0;
const column = (i) => i % 9;
const box = (i) => ((row(i) / 3) | 0) * 3 + ((column(i) / 3) | 0);

/** For each square, the 20 others that share its row, column or box. */
export const PEERS = Array.from({ length: 81 }, (_, i) => {
  const peers = [];
  for (let j = 0; j < 81; j++) {
    if (j !== i && (row(j) === row(i) || column(j) === column(i) || box(j) === box(i))) peers.push(j);
  }
  return peers;
});

const count = (mask) => {
  let n = 0;
  for (; mask; mask &= mask - 1) n++;
  return n;
};

/** Puts a list in a random order, in place. */
const shuffle = (list) => {
  for (let k = list.length - 1; k > 0; k--) {
    const j = (Math.random() * (k + 1)) | 0;
    [list[k], list[j]] = [list[j], list[k]];
  }
  return list;
};

/**
 * Counts the ways to finish a grid, stopping at `limit`. The grid is filled
 * in as it goes: when the count stops at the limit, it holds the last
 * solution found. With `random`, digits are tried in a random order, which
 * is how a fresh full grid is made.
 */
export function solve(grid, limit, random) {
  const rows = Array(9).fill(0);
  const columns = Array(9).fill(0);
  const boxes = Array(9).fill(0);
  const empty = [];
  for (let i = 0; i < 81; i++) {
    const digit = grid[i];
    if (!digit) {
      empty.push(i);
      continue;
    }
    const bit = 1 << digit;
    if ((rows[row(i)] | columns[column(i)] | boxes[box(i)]) & bit) return 0; // the grid breaks the rules as it stands
    rows[row(i)] |= bit;
    columns[column(i)] |= bit;
    boxes[box(i)] |= bit;
  }

  let found = 0;
  const search = () => {
    // The empty square with the fewest digits still possible.
    let best = -1;
    let bestMask = 0;
    let fewest = 10;
    for (const i of empty) {
      if (grid[i]) continue;
      const mask = ~(rows[row(i)] | columns[column(i)] | boxes[box(i)]) & ALL;
      const n = count(mask);
      if (n < fewest) {
        fewest = n;
        best = i;
        bestMask = mask;
        if (n < 2) break;
      }
    }
    if (best < 0) {
      found++;
      return;
    }
    if (!fewest) return;

    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    if (random) shuffle(digits);
    for (const digit of digits) {
      const bit = 1 << digit;
      if (!(bestMask & bit)) continue;
      grid[best] = digit;
      rows[row(best)] |= bit;
      columns[column(best)] |= bit;
      boxes[box(best)] |= bit;
      search();
      if (found >= limit) return;
      grid[best] = 0;
      rows[row(best)] &= ~bit;
      columns[column(best)] &= ~bit;
      boxes[box(best)] &= ~bit;
    }
  };
  search();
  return found;
}

/** How many squares a puzzle starts with at most, by level: easy, medium, hard. */
const GIVENS = [40, 32, 25];

/**
 * A new puzzle: { given, solution }. Squares are taken away from a full
 * grid one at a time, in a random order, and each stays away only if the
 * puzzle still has exactly one solution.
 */
export function makePuzzle(level) {
  const solution = Array(81).fill(0);
  solve(solution, 1, true);
  const given = solution.slice();
  let left = 81;
  for (const i of shuffle([...Array(81).keys()])) {
    if (left <= GIVENS[level]) break;
    const digit = given[i];
    given[i] = 0;
    if (solve(given.slice(), 2, false) === 1) left--;
    else given[i] = digit;
  }
  return { given, solution };
}

/** The digits that could go in a square, as a bit mask: those none of its peers holds. */
export function candidates(values, i) {
  let mask = ALL;
  for (const j of PEERS[i]) if (values[j]) mask &= ~(1 << values[j]);
  return mask;
}
