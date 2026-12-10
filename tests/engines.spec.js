// The rules of the games, run in Node with no browser. A game's engine.js
// imports nothing and never touches the page, so a test can import it
// straight from src/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { LINES, choose, drop, lineAt, undrop } from '../src/games/four-in-a-row/engine.js';

const games = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'games');

test.describe('Four in a Row', () => {
  /** A position from a picture: six rows of seven, top row first, "1", "2" or "." */
  const position = (...rows) => {
    const board = rows.join('').split('').map((ch) => (ch === '.' ? 0 : Number(ch)));
    const heights = Array.from({ length: 7 }, (_, col) => rows.filter((row) => row[col] !== '.').length);
    return { board, heights };
  };
  const EMPTY = ['.......', '.......', '.......', '.......', '.......', '.......'];

  /** Drops a disc and says whether it made a line. */
  const play = ({ board, heights }, col, player) => lineAt(board, drop(board, heights, col, player), col, player);

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'four-in-a-row', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  test('there are 69 ways to line up four', () => {
    expect(LINES).toHaveLength(69);
    for (const line of LINES) expect(new Set(line).size).toBe(4);
    // 24 across, 21 up and down, 12 on each diagonal.
    const step = (line) => line[1] - line[0];
    expect([1, 7, 8, 6].map((d) => LINES.filter((line) => step(line) === d).length)).toEqual([24, 21, 12, 12]);
  });

  test('a disc falls to the lowest empty spot, and can be taken back', () => {
    const at = position(...EMPTY);
    expect(drop(at.board, at.heights, 3, 1)).toBe(5);
    expect(drop(at.board, at.heights, 3, 2)).toBe(4);
    expect(at.board[38]).toBe(1);
    expect(at.board[31]).toBe(2);
    undrop(at.board, at.heights, 3);
    undrop(at.board, at.heights, 3);
    expect(at).toEqual(position(...EMPTY));
  });

  test('four in a line wins: across, up and down, and on both diagonals', () => {
    expect(play(position('.......', '.......', '.......', '.......', '.......', '111....'), 3, 1).sort()).toEqual([35, 36, 37, 38]);
    expect(play(position('.......', '.......', '.......', '2......', '2......', '2......'), 0, 2).sort()).toEqual([14, 21, 28, 35]);
    // Rising to the right, completed at the top.
    expect(play(position('.......', '.......', '.......', '..12...', '.121...', '1212...'), 3, 1)).toHaveLength(4);
    // Falling to the right, completed at the bottom.
    expect(play(position('.......', '.......', '1......', '21.....', '121....', '212....'), 3, 1)).toHaveLength(4);
    // The last disc may land in the middle of the line, and five in a line counts too.
    expect(play(position(...EMPTY.slice(1), '11.11..'), 2, 1)).toHaveLength(5);
  });

  test('three in a line is not a win, and the other colour breaks a line', () => {
    expect(play(position(...EMPTY.slice(1), '11.....'), 2, 1)).toBeNull();
    expect(play(position(...EMPTY.slice(1), '112.1..'), 5, 1)).toBeNull();
    // A line does not wrap round the edge of the board: three at the right
    // end of one row and one at the left end of the next are not four.
    expect(play(position(...EMPTY.slice(3), '....111', '....222', '2...212'), 0, 1)).toBeNull();
  });

  for (const [level, name] of [
    [1, 'Medium'],
    [2, 'Hard'],
  ]) {
    test(`${name} takes a win when it has one, and blocks one when it must`, () => {
      const winning = position(...EMPTY.slice(2), '.22....', '.111.2.');
      expect([0, 4]).toContain(choose(winning.board, winning.heights, 1, level));
      // Player 2 has three in column 6. Player 1 has no win of its own, so it must go on top.
      const threatened = position(...EMPTY.slice(3), '......2', '.1....2', '.11...2');
      expect(choose(threatened.board, threatened.heights, 1, level)).toBe(6);
    });
  }

  test('with one column left, that column is the move', () => {
    const at = position('112211.', '221122.', '112211.', '221122.', '112211.', '221122.');
    // Nobody has won on this board, so the game is still on.
    expect(LINES.filter((line) => at.board[line[0]] && line.every((cell) => at.board[cell] === at.board[line[0]]))).toEqual([]);
    for (const level of [0, 1, 2]) expect(choose(at.board, at.heights, 1, level)).toBe(6);
  });

  test('choosing a move leaves the position alone', () => {
    const at = position(...EMPTY.slice(2), '..21...', '.1122..');
    const before = JSON.stringify(at);
    for (const level of [0, 1]) choose(at.board, at.heights, 2, level);
    expect(JSON.stringify(at)).toBe(before);
  });

  test('the computer against itself always plays a legal move, and the game ends', () => {
    for (let game = 0; game < 12; game++) {
      const at = position(...EMPTY);
      let player = 1;
      let moves = 0;
      for (let line = null; !line && moves < 42; moves++, player = 3 - player) {
        const col = choose(at.board, at.heights, player, game % 2);
        expect(at.heights[col], `column ${col} has room`).toBeLessThan(6);
        line = play(at, col, player);
      }
      // A win needs at least seven discs. A full board is a draw.
      expect(moves).toBeGreaterThanOrEqual(7);
      expect(at.heights.reduce((a, b) => a + b)).toBe(moves);
    }
  });
});
