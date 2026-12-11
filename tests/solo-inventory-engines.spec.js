import { test, expect } from '@playwright/test';
import * as lights from '../src/games/lights-out/engine.js';
import * as nonograms from '../src/games/nonograms/engine.js';
import * as mines from '../src/games/minesweeper/engine.js';
import * as fifteen from '../src/games/fifteen-puzzle/engine.js';

test('Lights Out verifies its shortest-solution tiers, including Hard seed 332 and forced fallback', () => {
  for (const [id, k] of Object.entries({ easy: 4, medium: 7, hard: 11 })) {
    for (const random of [() => 0, lights.makePrng(332), lights.makePrng(1), lights.makePrng(99)]) {
      const { board } = lights.generate(id, random);
      const solution = lights.solve(board);
      expect(solution).toHaveLength(k);
      expect(lights.isSolved(lights.applyPresses(board, solution))).toBe(true);
      expect(lights.getHint(board).remainingOptimal).toBe(k);
    }
  }
});

test('solo puzzle rules reject invalid layouts and keep intended solvability', () => {
  for (const size of [5, 10, 15]) {
    for (let index = 0; index < 3; index++) {
      expect(nonograms.verifyUnique(nonograms.getPuzzle(size, index).solution).unique).toBe(true);
    }
  }
  const opening = mines.reveal(mines.createEmpty(), 0, () => 0.42).state;
  expect(opening.mines[0]).toBeFalsy();
  expect(opening.revealed[0]).toBeTruthy();
  expect(opening.mines.filter(Boolean)).toHaveLength(10);
  const impossible = fifteen.SOLVED.slice();
  [impossible[13], impossible[14]] = [impossible[14], impossible[13]];
  expect(fifteen.isSolvable(impossible)).toBe(false);
  for (const id of ['standard', 'warmup']) {
    const dealt = fifteen.shuffle(id, fifteen.makePrng(1));
    expect(fifteen.isSolvable(dealt)).toBe(true);
    expect(fifteen.isSolved(dealt)).toBe(false);
  }
});
