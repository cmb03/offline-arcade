// Engine correctness, checked against references the game did not produce.
import { test, expect } from './support/arcade.js';
import { solve, isConsistent } from './support/sudoku-solver.js';

// Standard perft positions and node counts from the chess programming literature.
// Each count is the number of legal move sequences of that length from the position.
const PERFT = [
  { name: 'starting position', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', counts: [20, 400, 8902, 197281] },
  { name: 'castling, pins and en passant', fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', counts: [48, 2039, 97862] },
  { name: 'rook endgame with en passant pins', fen: '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', counts: [14, 191, 2812, 43238] },
  { name: 'promotions under check', fen: 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', counts: [6, 264, 9467] },
  { name: 'promotion with capture and castling', fen: 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', counts: [44, 1486, 62379] },
];

test.describe('chess move generation', () => {
  test.describe.configure({ timeout: 120_000 });
  for (const { name, fen, counts } of PERFT) {
    test(`perft: ${name}`, async ({ page, arcade }) => {
      const got = await page.evaluate(
        ({ fen, depth }) => Array.from({ length: depth }, (_, i) => window.__chessPerft(i + 1, window.__chessFen(fen))),
        { fen, depth: counts.length },
      );
      expect(got).toEqual(counts);
    });
  }
});

test.describe('sudoku generator', () => {
  const LEVELS = ['Easy', 'Medium', 'Hard'];
  const PER_LEVEL = 20;

  for (const [level, label] of LEVELS.entries()) {
    test(`${label}: every puzzle has exactly one solution`, async ({ page, arcade }) => {
      const puzzles = await page.evaluate(
        ({ level, n }) => Array.from({ length: n }, () => window.__sudoku.makePuzzle(level)),
        { level, n: PER_LEVEL },
      );
      for (const { p: given, sol } of puzzles) {
        expect(given).toHaveLength(81);
        expect(isConsistent(sol) && sol.every((d) => d >= 1 && d <= 9), 'stored solution is a valid grid').toBe(true);
        expect(given.every((d, i) => d === 0 || d === sol[i]), 'givens agree with the solution').toBe(true);
        const { count, first } = solve(given, 2);
        expect(count, 'exactly one solution').toBe(1);
        expect(first).toEqual(sol);
      }
      // Harder levels give away fewer cells on average.
      const givens = puzzles.map(({ p }) => p.filter(Boolean).length);
      expect(Math.max(...givens)).toBeLessThanOrEqual([40, 36, 33][level]);
    });
  }
});
