// The rules of the games, run in Node with no browser. A game's engine.js
// imports nothing and never touches the page, so a test can import it
// straight from src/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { LINES, choose, drop, lineAt, undrop } from '../src/games/four-in-a-row/engine.js';
import * as ticTacToe from '../src/games/tic-tac-toe/engine.js';
import * as sudoku from '../src/games/sudoku/engine.js';
import { solve as judge, isConsistent } from './support/sudoku-solver.js';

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

test.describe('Tic Tac Toe', () => {
  const { LINES: THREES, choose: pick, other, play, start, winner } = ticTacToe;

  /** A position from a picture of nine squares, "X", "O" or ".", with the marks put down in reading order. */
  const position = (picture) => {
    const board = picture.replace(/\s/g, '').split('').map((ch) => (ch === '.' ? '' : ch));
    const held = (mark) => board.flatMap((v, i) => (v === mark ? [i] : []));
    return { board, queue: { X: held('X'), O: held('O') } };
  };

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'tic-tac-toe', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  test('three in a line wins: three rows, three columns, two diagonals', () => {
    expect(THREES).toHaveLength(8);
    for (const line of THREES) {
      const board = Array(9).fill('');
      for (const square of line) board[square] = 'O';
      expect(winner(board)).toEqual({ mark: 'O', line });
    }
    expect(winner(position('XXO OOX XOX').board)).toBeNull();
    expect(winner(position('XX. ... ...').board)).toBeNull();
  });

  test('a mark goes down without changing the position it was played on', () => {
    const before = position('X.. .O. ...');
    const copy = JSON.stringify(before);
    const after = play(before, 8, 'X', false);
    expect(after.board.join('')).toBe('XOX');
    expect(after.queue).toEqual({ X: [0, 8], O: [4] });
    expect(after.gone).toBe(-1);
    expect(JSON.stringify(before)).toBe(copy);
  });

  test('Vanish: a fourth mark takes the oldest one off, and a line that needs it is not a win', () => {
    // X holds 0, 1 and 5, oldest first. Square 2 would make the top row, but 0 goes as it lands.
    const before = { board: ['X', 'X', '', 'O', 'O', 'X', '', '', 'O'], queue: { X: [0, 1, 5], O: [3, 4, 8] } };
    const after = play(before, 2, 'X', true);
    expect(after.gone).toBe(0);
    expect(after.board[0]).toBe('');
    expect(after.queue.X).toEqual([1, 5, 2]);
    expect(winner(after.board)).toBeNull();
    // Without Vanish the same move wins.
    expect(winner(play(before, 2, 'X', false).board)).toEqual({ mark: 'X', line: [0, 1, 2] });
  });

  test('Smart and Unbeatable take a win, and block one when they cannot win', () => {
    // Smart rolls a dice for the moves that are not forced, so ask it many times.
    for (let n = 0; n < 40; n++) {
      const level = 1 + (n % 2);
      const vanish = n % 4 > 1;
      expect(pick(position('OO. X.. X..'), 'O', level, vanish)).toBe(2);
      expect(pick(position('XX. O.. ...'), 'O', level, vanish)).toBe(2);
    }
  });

  test('every level plays an empty square', () => {
    for (let game = 0; game < 60; game++) {
      const vanish = game % 2 === 1;
      let at = start();
      let mark = 'X';
      for (let moves = 0; moves < 30 && !winner(at.board) && at.board.includes(''); moves++, mark = other(mark)) {
        const square = pick(at, mark, game % 3, vanish);
        expect(at.board[square], `square ${square} is empty`).toBe('');
        at = play(at, square, mark, vanish);
      }
    }
  });

  test('Unbeatable never loses, whoever starts and whatever the other player does', () => {
    // Try every move the other player could ever make. The computer is O.
    let games = 0;
    const explore = (at, mark) => {
      const won = winner(at.board);
      if (won) expect(won.mark, at.board.map((v) => v || '.').join('')).toBe('O');
      if (won || !at.board.includes('')) return void games++;
      if (mark === 'O') return explore(play(at, pick(at, 'O', 2, false), 'O', false), 'X');
      at.board.forEach((v, square) => v || explore(play(at, square, 'X', false), 'O'));
    };
    explore(start(), 'X');
    explore(start(), 'O');
    expect(games).toBeGreaterThan(100);
  });
});

test.describe('Sudoku', () => {
  const { PEERS, candidates, makePuzzle, solve } = sudoku;
  const LEVELS = ['Easy', 'Medium', 'Hard'];
  const PER_LEVEL = 20;

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'sudoku', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  // The judge is a second solver, written separately, in tests/support.
  for (const [level, label] of LEVELS.entries()) {
    test(`${label}: every puzzle has exactly one solution`, () => {
      const puzzles = Array.from({ length: PER_LEVEL }, () => makePuzzle(level));
      for (const { given, solution } of puzzles) {
        expect(given).toHaveLength(81);
        expect(isConsistent(solution) && solution.every((d) => d >= 1 && d <= 9), 'stored solution is a valid grid').toBe(true);
        expect(given.every((d, i) => d === 0 || d === solution[i]), 'givens agree with the solution').toBe(true);
        const { count, first } = judge(given, 2);
        expect(count, 'exactly one solution').toBe(1);
        expect(first).toEqual(solution);
      }
      // Harder levels give away fewer cells on average.
      const givens = puzzles.map(({ given }) => given.filter(Boolean).length);
      expect(Math.max(...givens)).toBeLessThanOrEqual([40, 36, 33][level]);
    });
  }

  test('the solver counts solutions as the judge does, and stops at its limit', () => {
    for (let n = 0; n < 30; n++) {
      // Take three more givens away from a puzzle. It may now have several solutions.
      const { given } = makePuzzle(n % 3);
      for (let taken = 0; taken < 3; ) {
        const i = (Math.random() * 81) | 0;
        if (given[i]) {
          given[i] = 0;
          taken++;
        }
      }
      expect(solve(given.slice(), 4, false)).toBe(judge(given, 4).count);
    }
    expect(solve(Array(81).fill(0), 5, false)).toBe(5);
  });

  test('a grid that already breaks the rules has no solution', () => {
    const { solution } = makePuzzle(0);
    const grid = Array(81).fill(0);
    grid[0] = grid[8] = solution[0]; // the same digit twice in the top row
    expect(solve(grid, 2, false)).toBe(0);
  });

  test('counting leaves a puzzle solved when it stops at its limit', () => {
    const { given, solution } = makePuzzle(1);
    const grid = given.slice();
    expect(solve(grid, 1, false)).toBe(1);
    expect(grid).toEqual(solution);
  });

  test('every square has 20 peers: its row, its column and its box', () => {
    expect(PEERS).toHaveLength(81);
    for (const [i, peers] of PEERS.entries()) {
      expect(new Set(peers).size).toBe(20);
      expect(peers).not.toContain(i);
      for (const j of peers) expect(PEERS[j]).toContain(i);
    }
    // The corner square: the rest of its row and column, and the four other squares of its box.
    expect([...PEERS[0]].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 27, 36, 45, 54, 63, 72]);
  });

  test('the digits that could go in a square are those none of its peers holds', () => {
    const grid = Array(81).fill(0);
    grid[1] = 5; // same row
    grid[27] = 7; // same column
    grid[10] = 9; // same box
    grid[40] = 1; // not a peer
    const digits = (mask) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => mask & (1 << d));
    expect(digits(candidates(grid, 0))).toEqual([1, 2, 3, 4, 6, 8]);
  });
});
