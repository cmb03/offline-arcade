// Pure Fifteen Puzzle rule engine — zero DOM, zero browser globals, import-free.
// Enforces 4x4 solvability parity invariant: (inversions + blankRowFromBottom) % 2 === 1.

export const SIZE = 4;
export const TILE_COUNT = SIZE * SIZE;
export const SOLVED = Object.freeze([
  1, 2, 3, 4,
  5, 6, 7, 8,
  9, 10, 11, 12,
  13, 14, 15, 0,
]);

export const PRESETS = Object.freeze({
  standard: Object.freeze({ id: 'standard', label: 'Standard Shuffle', mode: 'uniform' }),
  warmup: Object.freeze({ id: 'warmup', label: 'Warm-Up (20 moves)', mode: 'walk', steps: 20 }),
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

export function isValidPermutation(tiles) {
  if (!Array.isArray(tiles) || tiles.length !== TILE_COUNT) return false;
  const seen = new Uint8Array(TILE_COUNT);
  for (let i = 0; i < TILE_COUNT; i++) {
    const v = tiles[i];
    if (!Number.isInteger(v) || v < 0 || v >= TILE_COUNT || seen[v]) return false;
    seen[v] = 1;
  }
  return true;
}

export function countInversions(tiles) {
  let inv = 0;
  for (let i = 0; i < TILE_COUNT; i++) {
    const a = tiles[i];
    if (a === 0) continue;
    for (let j = i + 1; j < TILE_COUNT; j++) {
      const b = tiles[j];
      if (b !== 0 && a > b) inv++;
    }
  }
  return inv;
}

export function blankIndex(tiles) {
  return tiles.indexOf(0);
}

// 1-indexed row from the bottom (bottom row = 1, top row = 4).
export function blankRowFromBottom(tiles) {
  const b = blankIndex(tiles);
  if (b < 0) return 0;
  return SIZE - Math.floor(b / SIZE);
}

// On an even-width (4x4) board, a state is solvable iff
// (inversions + blankRowFromBottom) is odd (matching solved: 0 + 1 = 1).
export function isSolvable(tiles) {
  if (!isValidPermutation(tiles)) return false;
  return (countInversions(tiles) + blankRowFromBottom(tiles)) % 2 === 1;
}

export function validateBoard(tiles) {
  if (!isValidPermutation(tiles)) {
    return { ok: false, reason: 'malformed' };
  }
  if (!isSolvable(tiles)) {
    return { ok: false, reason: 'unsolvable' };
  }
  return { ok: true, reason: 'ok' };
}

export function isSolved(tiles) {
  if (!Array.isArray(tiles) || tiles.length !== TILE_COUNT) return false;
  for (let i = 0; i < TILE_COUNT; i++) {
    if (tiles[i] !== SOLVED[i]) return false;
  }
  return true;
}

export function inPlaceCount(tiles) {
  let count = 0;
  for (let i = 0; i < TILE_COUNT - 1; i++) {
    if (tiles[i] === i + 1) count++;
  }
  return count;
}

export function adjacentIndices(tiles) {
  const b = blankIndex(tiles);
  if (b < 0) return [];
  const r = Math.floor(b / SIZE);
  const c = b % SIZE;
  const out = [];
  if (r > 0) out.push((r - 1) * SIZE + c);
  if (r < SIZE - 1) out.push((r + 1) * SIZE + c);
  if (c > 0) out.push(r * SIZE + (c - 1));
  if (c < SIZE - 1) out.push(r * SIZE + (c + 1));
  return out;
}

export function canSlide(tiles, tileIdx) {
  if (!Number.isInteger(tileIdx) || tileIdx < 0 || tileIdx >= TILE_COUNT) return false;
  const b = blankIndex(tiles);
  if (b < 0 || tileIdx === b) return false;
  const r1 = Math.floor(tileIdx / SIZE);
  const c1 = tileIdx % SIZE;
  const r2 = Math.floor(b / SIZE);
  const c2 = b % SIZE;
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

export function slide(tiles, tileIdx) {
  if (!canSlide(tiles, tileIdx)) return null;
  const b = blankIndex(tiles);
  const next = tiles.slice();
  next[b] = next[tileIdx];
  next[tileIdx] = 0;
  return {
    tiles: next,
    movedTile: tiles[tileIdx],
    from: tileIdx,
    to: b,
    solved: isSolved(next),
  };
}

// Slide a tile in the arrow direction into the blank space.
// e.g. 'up' slides the tile below the blank upward into the blank.
export function slideDirection(tiles, dir) {
  const b = blankIndex(tiles);
  if (b < 0) return null;
  const r = Math.floor(b / SIZE);
  const c = b % SIZE;
  let tr = r;
  let tc = c;
  if (dir === 'up') tr = r + 1;
  else if (dir === 'down') tr = r - 1;
  else if (dir === 'left') tc = c + 1;
  else if (dir === 'right') tc = c - 1;
  else return null;

  if (tr < 0 || tr >= SIZE || tc < 0 || tc >= SIZE) return null;
  return slide(tiles, tr * SIZE + tc);
}

// Generate a guaranteed solvable, non-solved 4x4 state.
export function shuffle(presetId = 'standard', rand = Math.random) {
  const preset = PRESETS[presetId] || PRESETS.standard;

  if (preset.mode === 'walk') {
    let cur = SOLVED.slice();
    let prevBlank = -1;
    const steps = preset.steps || 20;
    for (let s = 0; s < steps; s++) {
      const adj = adjacentIndices(cur).filter((idx) => idx !== prevBlank);
      const pick = adj[Math.floor(rand() * adj.length)];
      prevBlank = blankIndex(cur);
      const res = slide(cur, pick);
      if (res) cur = res.tiles;
    }
    if (isSolved(cur)) {
      cur = slide(cur, 14).tiles;
      cur = slide(cur, 10).tiles;
    }
    return cur;
  }

  const arr = SOLVED.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }

  if (!isSolvable(arr)) {
    // Swap the first two non-blank tiles to flip permutation parity by 1.
    const a = arr[0] === 0 ? 1 : 0;
    const b = arr[a + 1] === 0 ? a + 2 : a + 1;
    const tmp = arr[a];
    arr[a] = arr[b];
    arr[b] = tmp;
  }

  if (isSolved(arr)) {
    const s1 = slide(arr, 14);
    const s2 = slide(s1.tiles, 10);
    return s2.tiles;
  }

  return arr;
}
