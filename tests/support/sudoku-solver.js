// A small Sudoku solver that shares no code with the game, so the tests
// can judge the game's puzzles without trusting the game's own solver.

const UNITS = (() => {
  const peers = Array.from({ length: 81 }, () => new Set());
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    for (let k = 0; k < 9; k++) {
      peers[i].add(r * 9 + k);
      peers[i].add(k * 9 + c);
    }
    const br = r - (r % 3);
    const bc = c - (c % 3);
    for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) peers[i].add((br + dr) * 9 + bc + dc);
    peers[i].delete(i);
  }
  return peers.map((s) => [...s]);
})();

const allowed = (grid, i, d) => UNITS[i].every((j) => grid[j] !== d);

/** True if no filled cell conflicts with a peer. */
export function isConsistent(grid) {
  return grid.every((d, i) => d === 0 || allowed(grid, i, d));
}

/**
 * Finds solutions of a 81-cell grid (0 = empty), stopping at `limit`.
 * Returns { count, first } where `first` is the first solution found.
 */
export function solve(given, limit = 2) {
  const grid = given.slice();
  let count = 0;
  let first = null;
  if (!isConsistent(grid)) return { count, first };

  const search = () => {
    // Choose the empty cell with the fewest candidates.
    let best = -1;
    let bestOptions = null;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const options = [];
      for (let d = 1; d <= 9; d++) if (allowed(grid, i, d)) options.push(d);
      if (!bestOptions || options.length < bestOptions.length) {
        best = i;
        bestOptions = options;
        if (options.length <= 1) break;
      }
    }
    if (best < 0) {
      count++;
      first ??= grid.slice();
      return;
    }
    for (const d of bestOptions) {
      grid[best] = d;
      search();
      grid[best] = 0;
      if (count >= limit) return;
    }
  };
  search();
  return { count, first };
}
