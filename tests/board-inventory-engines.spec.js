import { test, expect } from '@playwright/test';
import * as gomoku from '../src/games/gomoku/engine.js';
import * as mancala from '../src/games/mancala/engine.js';
import * as dots from '../src/games/dots-and-boxes/engine.js';

test('new game engines keep their distinctive rules and legal CPU play', () => {
  let board = gomoku.start();
  for (let n = 0; n < 5; n++) board = gomoku.apply(board, gomoku.CENTER + n, 1);
  expect(gomoku.findWinningLine(board, gomoku.CENTER + 4)).toHaveLength(5);
  expect(gomoku.isLegal(board, gomoku.choose(board, -1, 2))).toBe(true);
  const kalah = mancala.start();
  const bonus = mancala.apply(kalah, 2, 0);
  expect(bonus.board[mancala.SOUTH_STORE]).toBe(1);
  expect(bonus.board.reduce((a, b) => a + b)).toBe(48);
  expect(mancala.isLegal(kalah, mancala.choose(kalah, 0, 2), 0)).toBe(true);
  let game = dots.start(5);
  expect(dots.moves(game)).toHaveLength(60);
  const shared = dots.vEdge(5, 0, 1);
  const edges = new Set([...dots.boxEdges(5, 0), ...dots.boxEdges(5, 1)]);
  edges.delete(shared);
  for (const edge of edges) game = dots.apply(game, edge, 1).state;
  const scored = dots.apply(game, shared, -1);
  expect(dots.scores(scored.state).p2).toBe(2);
  expect(dots.isLegal(scored.state, dots.choose(scored.state, 1, 2))).toBe(true);
});
