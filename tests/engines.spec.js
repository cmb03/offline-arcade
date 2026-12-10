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
import * as dominoes from '../src/games/dominoes/engine.js';
import * as hockey from '../src/games/air-hockey/engine.js';
import * as checkers from '../src/games/checkers/engine.js';
import * as chess from '../src/games/chess/engine.js';
import { diceFor } from './support/dominoes-deck.js';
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

test.describe('Dominoes', () => {
  const { deal, opener, sides, canPlay, openAfter, lay, dots, settle, choose } = dominoes;
  /** Tiles from text: "66 34" is the double six and the 3–4. */
  const tiles = (text) => text.split(' ').filter(Boolean).map((tile) => [Number(tile[0]), Number(tile[1])]);
  const name = (tile) => [...tile].sort().join('');
  /** True when each tile in a line touches the next on equal numbers. */
  const matched = (line) => line.every((tile, i) => i === 0 || line[i - 1][1] === tile[0]);
  /** Runs fn with Math.random giving these numbers in turn. */
  const withDice = (dice, fn) => {
    const real = Math.random;
    Math.random = () => dice.shift();
    try {
      return fn();
    } finally {
      Math.random = real;
    }
  };

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'dominoes', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  test('a deal is the 28 tiles of a double-six set: seven each, and fourteen in the boneyard', () => {
    const orders = new Set();
    for (let n = 0; n < 50; n++) {
      const { hands, bone } = deal();
      expect([hands[0].length, hands[1].length, bone.length]).toEqual([7, 7, 14]);
      const all = [...hands[0], ...hands[1], ...bone];
      for (const [a, b] of all) expect(a >= 0 && a <= b && b <= 6).toBe(true);
      expect(new Set(all.map(name)).size).toBe(28);
      orders.add(all.map(name).join(' '));
    }
    // It is shuffled.
    expect(orders.size).toBe(50);
  });

  test('the shuffle follows the dice, so a test can choose a deal', () => {
    const hands = { first: '66 46 01 02 03 04 05', second: '36 34 12 13 14 15 11', boneyard: '00 56' };
    const dealt = withDice(diceFor(hands), deal);
    expect(dealt.hands.map((hand) => hand.map(name).join(' '))).toEqual([hands.first, hands.second]);
    // The boneyard is drawn from its end.
    expect([dealt.bone.pop(), dealt.bone.pop()].map(name)).toEqual(['00', '56']);
  });

  test('the highest double starts. With no double, the heaviest tile does', () => {
    expect(opener([tiles('66 01'), tiles('55 56')])).toBe(0);
    expect(opener([tiles('56 46'), tiles('00 01')])).toBe(1);
    expect(opener([tiles('11 56'), tiles('22 01')])).toBe(1);
    // No doubles: 5 and 6 make 11, which beats 4 and 6.
    expect(opener([tiles('56 01'), tiles('46 36')])).toBe(0);
    expect(opener([tiles('46 36'), tiles('56 01')])).toBe(1);
  });

  test('a tile fits an end that shows one of its numbers, and any tile starts an empty line', () => {
    const line = tiles('36 66 64'); // open ends: 3 and 4
    expect(sides([], [1, 2])).toEqual(['R']);
    // Either number of the tile may be the one that matches.
    expect(sides(line, [3, 5])).toEqual(['L']);
    expect(sides(line, [1, 3])).toEqual(['L']);
    expect(sides(line, [0, 4])).toEqual(['R']);
    expect(sides(line, [4, 5])).toEqual(['R']);
    expect(sides(line, [3, 4])).toEqual(['L', 'R']);
    expect(sides(line, [3, 3])).toEqual(['L']);
    expect(sides(line, [6, 6])).toEqual([]);
    expect(sides(line, [1, 2])).toEqual([]);
    // Both ends show a 5: there is nothing to choose between, so one end is offered.
    expect(sides(tiles('56 65'), [5, 2])).toEqual(['L']);
    expect(sides(tiles('55'), [5, 5])).toEqual(['L']);

    expect(canPlay(line, tiles('12 66 05'))).toBe(false);
    expect(canPlay(line, tiles('12 66 04'))).toBe(true);
    expect(canPlay([], tiles('12'))).toBe(true);
    expect(canPlay(line, [])).toBe(false);
  });

  test('a tile is turned to match the end it goes on', () => {
    const line = [];
    expect(lay(line, [2, 6], 'R')).toEqual([2, 6]);
    expect(lay(line, [6, 4], 'R')).toEqual([6, 4]);
    expect(lay(line, [1, 4], 'R')).toEqual([4, 1]);
    expect(lay(line, [2, 5], 'L')).toEqual([5, 2]);
    expect(lay(line, [5, 5], 'L')).toEqual([5, 5]);
    expect(lay(line, [5, 0], 'L')).toEqual([0, 5]);
    expect(line).toEqual(tiles('05 55 52 26 64 41'));
    expect(matched(line)).toBe(true);
  });

  test('the number a tile will leave open is known before it is played', () => {
    const line = tiles('36 66 64');
    expect(openAfter([], [2, 5], 'R')).toBe(5);
    expect(openAfter(line, [3, 5], 'L')).toBe(5);
    expect(openAfter(line, [5, 3], 'L')).toBe(5);
    expect(openAfter(line, [0, 4], 'R')).toBe(0);
    expect(openAfter(line, [3, 4], 'L')).toBe(4);
    expect(openAfter(line, [3, 4], 'R')).toBe(3);
    expect(openAfter(line, [4, 4], 'R')).toBe(4);
  });

  test('going out scores the dots in the other hand', () => {
    expect(dots(tiles('66 01 35'))).toBe(21);
    expect(dots([])).toBe(0);
    expect(settle([[], tiles('66 01')], 0)).toEqual({ winner: 0, points: 13 });
    expect(settle([tiles('12 34'), []], 1)).toEqual({ winner: 1, points: 10 });
    // The last tile wins even against a hand of blanks.
    expect(settle([[], tiles('00')], 0)).toEqual({ winner: 0, points: 0 });
  });

  test('a blocked round goes to the hand with fewer dots, and equal hands tie', () => {
    expect(settle([tiles('01 02'), tiles('66')], -1)).toEqual({ winner: 0, points: 12 });
    expect(settle([tiles('66 65'), tiles('12 13 14')], -1)).toEqual({ winner: 1, points: 23 });
    expect(settle([tiles('34'), tiles('16')], -1)).toEqual({ winner: -1, points: 0 });
  });

  test('the computer plays only tiles that fit, and says so when none does', () => {
    const line = tiles('36 66 64');
    expect(choose(line, tiles('12 66 05'), 0)).toBeNull();
    expect(choose(line, tiles('12 66 05'), 1)).toBeNull();
    expect(choose(line, [], 1)).toBeNull();
    for (const level of [0, 1]) {
      for (let n = 0; n < 40; n++) {
        const hand = tiles('12 35 66 04 34');
        const pick = choose(line, hand, level);
        expect(sides(line, hand[pick.index])).toContain(pick.side);
        expect(hand).toEqual(tiles('12 35 66 04 34'));
        expect(line).toEqual(tiles('36 66 64'));
      }
    }
    // Easy takes any of them: over many tries, each of the four ways to play turns up.
    const seen = new Set();
    for (let n = 0; n < 300; n++) {
      const pick = choose(line, tiles('12 35 66 04 34'), 0);
      seen.add(`${pick.index}${pick.side}`);
    }
    expect([...seen].sort()).toEqual(['1L', '3R', '4L', '4R']);
  });

  test('Smart gets rid of heavy tiles and doubles, and likes an end it can follow', () => {
    const line = tiles('34'); // open ends: 3 and 4
    for (let n = 0; n < 40; n++) {
      // The 4–6 and the double four each leave a number the hand can follow. The 4–6 is heavier by two dots, but a double counts four more.
      expect(choose(line, tiles('46 44 06'), 1)).toEqual({ index: 1, side: 'R' });
      // With no double to shed, the heavier tile goes.
      expect(choose(line, tiles('46 45 01'), 1)).toEqual({ index: 0, side: 'R' });
      // The 4–5 is heavier, but the 4–2 leaves a 2, and two more tiles in the hand have one.
      expect(choose(line, tiles('45 24 22 26'), 1)).toEqual({ index: 1, side: 'R' });
      // The 3–4 goes on the end that leaves the number it can follow: play it on the 4, and the 3 it leaves fits the 3–1.
      expect(choose(line.concat([[4, 4]]), tiles('34 13'), 1)).toEqual({ index: 0, side: 'R' });
    }
  });

  test('the computer against itself plays whole rounds by the rules', () => {
    let blocked = 0;
    for (let game = 0; game < 300; game++) {
      const { hands, bone } = deal();
      const line = [];
      let turn = opener(hands);
      let passes = 0;
      let out = -2;
      for (let step = 0; step < 300 && out === -2; step++) {
        const pick = choose(line, hands[turn], game % 2);
        expect(!!pick).toBe(canPlay(line, hands[turn]));
        if (pick) {
          const [tile] = hands[turn].splice(pick.index, 1);
          const open = openAfter(line, tile, pick.side);
          lay(line, tile, pick.side);
          expect(pick.side === 'L' ? line[0][0] : line[line.length - 1][1]).toBe(open);
          expect(matched(line)).toBe(true);
          passes = 0;
          if (!hands[turn].length) out = turn;
          else turn = 1 - turn;
        } else if (bone.length) {
          hands[turn].push(bone.pop());
        } else if (++passes === 2) {
          out = -1;
        } else {
          turn = 1 - turn;
        }
        // No tile is lost or made.
        expect(new Set([...hands[0], ...hands[1], ...bone, ...line].map(name)).size).toBe(28);
      }
      expect(out).toBeGreaterThan(-2);
      const { winner, points } = settle(hands, out);
      if (out >= 0) expect(winner).toBe(out);
      else blocked++;
      expect(points).toBe(winner < 0 ? 0 : dots(hands[1 - winner]));
      if (out < 0 && winner >= 0) expect(dots(hands[winner])).toBeLessThan(dots(hands[1 - winner]));
      if (out < 0) expect(bone).toHaveLength(0);
    }
    // Some rounds end blocked.
    expect(blocked).toBeGreaterThan(0);
  });
});

test.describe('Air Hockey', () => {
  const H = 1200;
  const BLUE = '#1f6fff';
  const RED = '#ff2d55';
  // Every number the table asks for is the same one, so a match can be set up
  // exactly. Just under a half serves the first puck to player 1, on the
  // centre line. A half serves it to player 2.
  let dice = 0.4999;
  let realRandom;
  test.beforeEach(() => {
    realRandom = Math.random;
    dice = 0.4999;
    Math.random = () => dice;
  });
  test.afterEach(() => {
    Math.random = realRandom;
  });

  /** A match. Two people and no power-ups unless the test says otherwise. Sounds and the end of the match are written down. */
  const match = (options = {}) => {
    const heard = [];
    const ended = [];
    const table = hockey.createTable({ height: H, solo: false, powers: false, tone: (pitch) => heard.push(pitch), over: (winner) => ended.push(winner), ...options });
    return Object.assign(table, { heard, ended });
  };
  /** Moves the table on, a sixtieth of a second at a time. */
  const run = (table, seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) table.step(1 / 60);
  };
  /** Puts the puck somewhere, moving or not. */
  const place = (table, puck) => Object.assign(table.pucks[0], { vx: 0, vy: 0, last: 0, ...puck });
  /** Sends a paddle to a corner of its half, out of the way. */
  const aside = (table) => {
    table.aim(1, 0, H);
    table.aim(2, 0, 0);
    run(table, 0.5);
  };
  /** Fires the puck into the far goal (player 1 scores) or the near one (player 2 scores). */
  const shoot = (table, scorer) => {
    place(table, { x: 300, y: scorer === 1 ? 100 : H - 100, vy: scorer === 1 ? -1500 : 1500 });
    run(table, 0.3);
  };
  /** Drops a power-up on the table and rolls a puck over it that `by` hit last. */
  const grab = (table, type, by) => {
    table.pows.push({ x: 300, y: 600, type, t: 0 });
    place(table, { x: 300, y: 600, last: by });
    table.step(1 / 60);
  };

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'air-hockey', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  test('a table is as long as the screen lets it be, whichever way the screen is turned', () => {
    expect(hockey.tableLength(390, 844)).toBe(1200); // a tall phone: twice as long as it is wide, and no longer
    expect(hockey.tableLength(844, 390)).toBe(1200);
    expect(hockey.tableLength(768, 1024)).toBeCloseTo((1024 / 768) * 644 - 44, 9);
    expect(hockey.tableLength(600, 600)).toBe(780); // a square screen: never shorter than this
  });

  test('the puck is served to one half, at rest, and waits there', () => {
    const near = match();
    expect(near.pucks).toHaveLength(1);
    expect(near.pucks[0].x).toBeCloseTo(300, 1);
    expect(near.pucks[0].y).toBeCloseTo(0.66 * H, 9);
    run(near, 3);
    expect(near.pucks[0].y).toBeCloseTo(0.66 * H, 9);
    expect(near.score).toEqual({ 1: 0, 2: 0 });

    dice = 0.5;
    expect(match().pucks[0].y).toBeCloseTo(0.34 * H, 9);
  });

  test('a paddle goes where its player points, but never leaves its half or the table', () => {
    const table = match();
    table.aim(1, 200, 900);
    table.aim(2, 450, 250);
    run(table, 0.5);
    expect([table.pads[1].x, table.pads[1].y]).toEqual([200, 900]);
    expect([table.pads[2].x, table.pads[2].y]).toEqual([450, 250]);

    // Each player is sent deep into the other's half, then off the table.
    table.aim(1, 300, 100);
    table.aim(2, 300, 1100);
    run(table, 0.5);
    expect(table.pads[1].y).toBe(H / 2 + 6);
    expect(table.pads[2].y).toBe(H / 2 - 6);
    table.aim(1, -500, 5000);
    table.aim(2, 5000, -500);
    run(table, 0.5);
    expect(table.pads[1].x).toBeCloseTo(40, 9);
    expect(table.pads[1].y).toBeCloseTo(H - 40, 9);
    expect(table.pads[2].x).toBeCloseTo(560, 9);
    expect(table.pads[2].y).toBeCloseTo(40, 9);
  });

  test('a paddle knocks the puck away, the puck remembers who hit it, and it never goes faster than the table allows', () => {
    const table = match();
    table.aim(1, 300, 650); // straight up through the puck
    run(table, 0.1);
    const [puck] = table.pucks;
    expect(puck.last).toBe(1);
    expect(puck.vy).toBeLessThan(-1500);
    expect(Math.hypot(puck.vx, puck.vy)).toBeLessThanOrEqual(2300);
    expect(table.heard.length).toBeGreaterThan(0);
  });

  test('a puck through a goal mouth scores for the other player, who is told, and the one who let it in gets the next puck', () => {
    const table = match();
    aside(table);
    shoot(table, 1);
    expect(table.score).toEqual({ 1: 1, 2: 0 });
    expect(table.pucks).toHaveLength(0);
    expect(table.heard.slice(-4)).toEqual([523, 659, 784, 1046]);
    expect(table.banners.at(-1)).toMatchObject({ text: 'GOAL!', sub: 'Blue scores', col: BLUE });
    // The next puck comes a little over a second after the goal, to player 2.
    run(table, 0.8);
    expect(table.pucks).toHaveLength(0);
    run(table, 0.3);
    expect(table.pucks).toHaveLength(1);
    expect(table.pucks[0].y).toBeCloseTo(0.34 * H, 9);

    shoot(table, 2);
    expect(table.score).toEqual({ 1: 1, 2: 1 });
    expect(table.banners.at(-1)).toMatchObject({ text: 'GOAL!', sub: 'Red scores', col: RED });
    run(table, 1.3);
    expect(table.pucks[0].y).toBeCloseTo(0.66 * H, 9);
  });

  test('one person is told about a goal in their own words', () => {
    const table = match({ solo: true, level: 0, names: { 1: 'You', 2: 'CPU' } });
    table.aim(1, 0, H);
    run(table, 0.5);
    shoot(table, 2);
    expect(table.banners.at(-1)).toMatchObject({ text: 'GOAL!', sub: 'CPU scores' });
    run(table, 1.3);
    // The computer's paddle is frozen out of the way for this one.
    table.pads[2].x = 40;
    table.pads[2].frozen = 4;
    shoot(table, 1);
    expect(table.score).toEqual({ 1: 1, 2: 1 });
    expect(table.banners.at(-1)).toMatchObject({ text: 'GOAL!', sub: 'Nice shot' });
  });

  test('a puck that misses the mouth comes back off the end, and off the sides', () => {
    const table = match();
    aside(table);
    place(table, { x: 500, y: 100, vy: -1500 });
    run(table, 0.2);
    expect(table.pucks[0].vy).toBeGreaterThan(0);
    place(table, { x: 500, y: H - 100, vy: 1500 });
    run(table, 0.2);
    expect(table.pucks[0].vy).toBeLessThan(0);
    place(table, { x: 100, y: 600, vx: -1500 });
    run(table, 0.2);
    expect(table.pucks[0].vx).toBeGreaterThan(0);
    place(table, { x: 500, y: 600, vx: 1500 });
    run(table, 0.2);
    expect(table.pucks[0].vx).toBeLessThan(0);
    expect(table.score).toEqual({ 1: 0, 2: 0 });

    // The mouth is 210 wide, in the middle of a table 600 wide. A puck's centre must be inside it.
    place(table, { x: 410, y: 100, vy: -1500 });
    run(table, 0.2);
    expect(table.score).toEqual({ 1: 0, 2: 0 });
    place(table, { x: 380, y: 100, vy: -1500 });
    run(table, 0.2);
    expect(table.score).toEqual({ 1: 1, 2: 0 });
  });

  test('the felt slows a puck, a wall or a paddle takes a little of its speed, and two pucks swap theirs', () => {
    // The table moves in 480 small steps a second. Each takes this much off a puck's speed.
    const felt = 1 - 0.28 / 480;

    const table = match();
    aside(table);
    place(table, { x: 100, y: 600, vx: 600 });
    run(table, 0.5);
    expect(table.pucks[0].vx).toBeCloseTo(600 * felt ** 240, 6);
    expect(table.pucks[0].vy).toBe(0);

    // A wall is reached in the first small step of eight, and gives back 92% of the speed.
    place(table, { x: 22.5, y: 600, vx: -600 });
    table.step(1 / 60);
    expect(table.pucks[0].vx).toBeCloseTo(600 * 0.92 * felt ** 8, 6);
    place(table, { x: 577.5, y: 600, vx: 600 });
    table.step(1 / 60);
    expect(table.pucks[0].vx).toBeCloseTo(-600 * 0.92 * felt ** 8, 6);
    place(table, { x: 500, y: 22.5, vy: -600 });
    table.step(1 / 60);
    expect(table.pucks[0].vy).toBeCloseTo(600 * 0.92 * felt ** 8, 6);
    place(table, { x: 500, y: H - 22.5, vy: 600 });
    table.step(1 / 60);
    expect(table.pucks[0].vy).toBeCloseTo(-600 * 0.92 * felt ** 8, 6);

    // A paddle that is standing still gives back 90%.
    const still = match();
    place(still, { x: 300, y: 0.84 * H - 62.5, vy: 600 });
    still.step(1 / 60);
    expect(still.pucks[0].vy).toBeCloseTo(-600 * 0.9 * felt ** 8, 6);
    expect(still.pucks[0].last).toBe(1);

    // A puck that runs into one lying still stops, and the other goes on with its speed.
    const two = match();
    aside(two);
    place(two, { x: 300, y: 600 });
    two.pucks.push({ ...two.pucks[0], trail: [], y: 644.5, vy: -480 });
    two.step(1 / 60);
    expect(two.pucks[0].vy).toBeCloseTo(-480 * felt ** 8, 6);
    expect(two.pucks[1].vy).toBeCloseTo(0, 6);
  });

  test('the first to the target wins: the last goal sinks in for a second and a half, and nothing after it counts', () => {
    const table = match({ target: 2 });
    expect(table.banners[0]).toMatchObject({ text: 'FACE OFF!', sub: 'First to 2' });
    aside(table);
    shoot(table, 1);
    run(table, 1.3);
    expect(table.state).toBe('play');
    // A second puck is on its way in when the winning goal is scored.
    table.pucks.push({ ...table.pucks[0], trail: [], x: 250, y: 400, vx: 0, vy: -500 });
    shoot(table, 1);
    expect(table.score).toEqual({ 1: 2, 2: 0 });
    expect(table.state).toBe('ending');
    expect(table.ended).toEqual([]);
    run(table, 1);
    expect(table.pucks).toHaveLength(0);
    expect(table.score).toEqual({ 1: 2, 2: 0 });
    expect(table.ended).toEqual([]);
    run(table, 0.3);
    expect(table.state).toBe('over');
    expect(table.ended).toEqual([1]);
    // The table stands still after that, and says so only once. A paddle no longer follows its player.
    const { x, y } = table.pads[1];
    table.aim(1, 300, 700);
    run(table, 5);
    expect(table.ended).toEqual([1]);
    expect(table.pucks).toHaveLength(0);
    expect([table.pads[1].x, table.pads[1].y]).toEqual([x, y]);

    // The other player wins the same way. One goal short of the target is not a win.
    const other = match({ target: 3 });
    aside(other);
    for (let goals = 1; goals <= 3; goals++) {
      expect(other.state).toBe('play');
      shoot(other, 2);
      run(other, 1.3);
    }
    run(other, 0.5);
    expect(other.score).toEqual({ 1: 0, 2: 3 });
    expect(other.ended).toEqual([2]);
  });

  test('a demo is played by the computer at both ends, announces nothing and never ends', () => {
    const demo = match({ demo: true, target: 1 });
    expect(demo.banners).toEqual([]);
    const before = [demo.pads[1].y, demo.pads[2].y];
    run(demo, 1);
    expect(demo.pads[1].y).not.toBe(before[0]);
    expect(demo.pads[2].y).not.toBe(before[1]);
    shoot(demo, 1);
    expect(demo.score[1]).toBeGreaterThan(0);
    run(demo, 3);
    expect(demo.state).not.toBe('over');
    expect(demo.ended).toEqual([]);
    expect(demo.banners).toEqual([]);
    // Its score has two digits to be drawn in: after 99 it starts again.
    demo.score[1] = 98;
    demo.score[2] = 40;
    demo.pucks.length = 0;
    demo.pucks.push({ x: 300, y: -30, vx: 0, vy: -100, r: 22, last: 0, trail: [], hc: 0, dead: false, stuck: 0 });
    demo.step(1 / 60);
    expect(demo.score).toEqual({ 1: 0, 2: 0 });

    // Two people: neither paddle moves by itself. One person: only the far one does.
    const duo = match();
    run(duo, 1);
    expect([duo.pads[1].y, duo.pads[2].y]).toEqual([0.84 * H, 0.16 * H]);
    const solo = match({ solo: true });
    run(solo, 1);
    expect(solo.pads[1].y).toBe(0.84 * H);
    expect(solo.pads[2].y).not.toBe(0.16 * H);
  });

  test('the computer is quicker at each level, and a demo is played at the second', () => {
    /** How far the computer's paddle goes in its first sixtieth of a second, chasing a puck far to one side. */
    const firstStep = (options) => {
      dice = 0.5;
      const table = match({ solo: true, ...options });
      place(table, { x: 60, y: 420 });
      const { x, y } = table.pads[2];
      table.step(1 / 60);
      return Math.hypot(table.pads[2].x - x, table.pads[2].y - y) * 60;
    };
    expect([0, 1, 2, 3].map((level) => Math.round(firstStep({ level })))).toEqual([480, 800, 1150, 1650]);
    expect(Math.round(firstStep({ demo: true, level: 3 }))).toBe(800);
  });

  test('power-ups appear only when they are on, one at a time, and each goes after ten seconds', () => {
    const off = match();
    run(off, 30);
    expect(off.pows).toEqual([]);

    const on = match({ powers: true });
    run(on, 6.4);
    expect(on.pows).toEqual([]);
    run(on, 0.2);
    expect(on.pows).toHaveLength(1);
    expect(on.pows[0]).toMatchObject({ type: 'multi' });
    const first = on.pows[0];
    for (let i = 0; i < 9.8 * 60; i++) {
      on.step(1 / 60);
      expect(on.pows.length).toBeLessThanOrEqual(1);
    }
    expect(on.pows[0]).toBe(first);
    run(on, 0.5);
    expect(on.pows[0]).not.toBe(first);
  });

  test('a puck takes a power-up for whoever hit it last, and a puck nobody has hit takes nothing', () => {
    const table = match();
    grab(table, 'giant', 0);
    expect(table.pows).toHaveLength(1);
    // Nor does a puck that only passes close by. A puck is 22 across the middle and a power-up 26.
    place(table, { x: 300, y: 650, last: 1 });
    table.step(1 / 60);
    expect(table.pows).toHaveLength(1);
    place(table, { x: 300, y: 646, last: 1 });
    table.step(1 / 60);
    expect(table.pows).toHaveLength(0);
    expect(table.pads[1].giant).toBeGreaterThan(0);
    place(table, { x: 100, y: 300 });
    run(table, 9);

    // Giant: the paddle grows, and shrinks again after eight seconds.
    grab(table, 'giant', 1);
    expect(table.pows).toHaveLength(0);
    expect(table.banners.at(-1)).toMatchObject({ text: 'GIANT!', sub: 'Blue got paddle' });
    place(table, { x: 100, y: 300 });
    run(table, 1);
    expect(table.pads[1].R).toBeCloseTo(66, 1);
    expect(table.pads[2].R).toBe(40);
    run(table, 6.9);
    expect(table.pads[1].R).toBeCloseTo(66, 1);
    run(table, 1.1);
    expect(table.pads[1].R).toBeCloseTo(40, 1);

    // Freeze: the other paddle crawls for four seconds.
    grab(table, 'freeze', 2);
    expect(table.banners.at(-1)).toMatchObject({ text: 'FREEZE!', sub: 'Red froze Blue' });
    place(table, { x: 100, y: 300 });
    const from = table.pads[1].x;
    table.aim(1, 560, table.pads[1].y);
    run(table, 0.5);
    expect(table.pads[1].x - from).toBeCloseTo(165, 0); // 330 a second
    expect(table.pads[2].x).toBe(300);
    // Still crawling a little under four seconds on, and free a moment later.
    table.aim(1, table.pads[1].x, table.pads[1].y);
    run(table, 3.2);
    const later = table.pads[1].x;
    table.aim(1, 40, table.pads[1].y);
    run(table, 0.2);
    expect(later - table.pads[1].x).toBeCloseTo(66, 0);
    run(table, 0.3);
    expect(table.pads[1].x).toBeCloseTo(40, 9);

    // Multi-puck: two more pucks, sent at the other player.
    grab(table, 'multi', 2);
    expect(table.banners.at(-1)).toMatchObject({ text: 'MULTI-PUCK!', sub: 'Red got chaos' });
    expect(table.pucks).toHaveLength(3);
    expect(table.pucks.slice(1).map((puck) => [puck.last, puck.vy > 0])).toEqual([
      [2, true],
      [2, true],
    ]);
    // Player 1's go the other way. There are never more than five pucks on the table.
    grab(table, 'multi', 1);
    expect(table.pucks).toHaveLength(5);
    expect(table.pucks.slice(3).map((puck) => [puck.last, puck.vy < 0])).toEqual([
      [1, true],
      [1, true],
    ]);
    grab(table, 'multi', 1);
    expect(table.pucks).toHaveLength(5);
  });

  test('a goal shield locks the goal of whoever took it, for seven seconds', () => {
    const table = match();
    aside(table);
    grab(table, 'shield', 2);
    expect(table.banners.at(-1)).toMatchObject({ text: 'SHIELD!', sub: 'Red got goal locked' });
    shoot(table, 1);
    expect(table.score).toEqual({ 1: 0, 2: 0 });
    expect(table.pucks[0].vy).toBeGreaterThan(0);
    // It is still locked a little under seven seconds on, and open after that.
    place(table, { x: 100, y: 600 });
    run(table, 6.3);
    shoot(table, 1);
    expect(table.score).toEqual({ 1: 0, 2: 0 });
    place(table, { x: 100, y: 600 });
    run(table, 0.5);
    shoot(table, 1);
    expect(table.score).toEqual({ 1: 1, 2: 0 });

    // Only the goal of the player who took it is locked.
    const other = match();
    aside(other);
    grab(other, 'shield', 2);
    shoot(other, 2);
    expect(other.score).toEqual({ 1: 0, 2: 1 });
  });

  test('one person reads about a power-up in their own words', () => {
    const table = match({ solo: true, level: 0, names: { 1: 'You', 2: 'CPU' } });
    grab(table, 'freeze', 1);
    expect(table.banners.at(-1).sub).toBe('You froze the CPU');
    grab(table, 'freeze', 2);
    expect(table.banners.at(-1).sub).toBe('CPU froze you');
    grab(table, 'giant', 1);
    expect(table.banners.at(-1).sub).toBe('You got paddle');
  });

  test('a slow puck in a corner, where no paddle can reach it, is kicked out', () => {
    const table = match();
    /** Leaves the puck in a corner, and gives how it is moving in the instant it is kicked. */
    const kick = (x, y) => {
      place(table, { x, y });
      run(table, 0.5);
      expect(Math.hypot(table.pucks[0].vx, table.pucks[0].vy)).toBe(0);
      for (let i = 0; i < 12 && !table.pucks[0].vx; i++) table.step(1 / 60);
      return [table.pucks[0].vx, table.pucks[0].vy];
    };
    // Out of the corner, towards the middle of the table.
    expect(kick(30, 30)).toEqual([650, 450].map((v) => expect.closeTo(v, 1)));
    expect(kick(570, H - 30)).toEqual([-650, -450].map((v) => expect.closeTo(v, 1)));
    // A puck lying still in the open is left alone.
    place(table, { x: 300, y: 300 });
    run(table, 2);
    expect(table.pucks[0]).toMatchObject({ x: 300, y: 300, vx: 0, vy: 0 });
  });

  test('when the screen turns, everything keeps its place along the table', () => {
    const table = match({ powers: true });
    table.aim(1, 200, 900);
    run(table, 7);
    table.setHeight(780);
    expect(table.height).toBe(780);
    expect(table.pucks[0].y).toBeCloseTo(0.66 * 780, 9);
    expect(table.pads[1].y).toBeCloseTo(0.75 * 780, 9);
    expect(table.pads[2].y).toBeCloseTo(0.16 * 780, 9);
    expect(table.pows[0].y).toBeCloseTo(0.5 * 780, 0);
    // The paddle is still where its player left it, not sliding to a stale target.
    run(table, 0.5);
    expect(table.pads[1].y).toBeCloseTo(0.75 * 780, 9);
  });

  test('the card at the end names the winner, and one person is spoken to as You', () => {
    const score = { 1: 7, 2: 4 };
    expect(hockey.verdict(1, score, true, { 1: 'You', 2: 'CPU' })).toEqual({ title: 'You win!', color: BLUE, figure: '7 – 4' });
    expect(hockey.verdict(2, score, true, { 1: 'You', 2: 'CPU' })).toEqual({ title: 'CPU wins!', color: RED, figure: '7 – 4' });
    expect(hockey.verdict(1, score, false, { 1: 'Blue', 2: 'Red' })).toMatchObject({ title: 'Blue wins!', color: BLUE });
    expect(hockey.verdict(2, score, false, { 1: 'Blue', 2: 'Red' })).toMatchObject({ title: 'Red wins!', color: RED });
  });

  test('the record against the computer counts wins and losses, and says nothing before the first match', () => {
    expect(hockey.recordLine(undefined)).toBe('');
    expect(hockey.tally(undefined, true)).toEqual({ w: 1, l: 0 });
    expect(hockey.tally({ w: 2, l: 3 }, false)).toEqual({ w: 2, l: 4 });
    expect(hockey.tally({ w: 2, l: 3 }, true)).toEqual({ w: 3, l: 3 });
    expect(hockey.recordLine({ w: 1, l: 1 })).toBe('Your record vs CPU: 1 win, 1 loss');
    expect(hockey.recordLine({ w: 0, l: 2 })).toBe('Your record vs CPU: 0 wins, 2 losses');
    expect(hockey.recordLine({ w: 3, l: 0 })).toBe('Your record vs CPU: 3 wins, 0 losses');
  });
});

test.describe('Checkers', () => {
  const { start, count, moves, apply, choose } = checkers;
  /**
   * A board from a picture: eight rows of eight, top row first. "b" is a
   * blue man and "B" a blue king, "r" and "R" are red, "." is empty. Squares
   * are numbered row by row from the top left, 0 to 63. Blue moves up.
   */
  const at = (...rows) => rows.join('').split('').map((ch) => ({ b: 1, B: 2, r: -1, R: -2 })[ch] ?? 0);
  const EMPTY = Array(8).fill('........');
  /** A board with the pieces named: { 44: 'b', 35: 'r' }. */
  const put = (pieces) => {
    const board = at(...EMPTY);
    for (const [square, ch] of Object.entries(pieces)) board[square] = { b: 1, B: 2, r: -1, R: -2 }[ch];
    return board;
  };
  /** A list of moves as text, in order: "44-35" for a step, "44x26x12" for a run of jumps, "+" when it ends in a crown. */
  const told = (list) => list.map((move) => move.path.join(move.caps.length ? 'x' : '-') + (move.crown ? '+' : ''));

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'checkers', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  test('each side starts with twelve men on the dark squares of its own three rows', () => {
    expect(start()).toEqual(at('.r.r.r.r', 'r.r.r.r.', '.r.r.r.r', '........', '........', 'b.b.b.b.', '.b.b.b.b', 'b.b.b.b.'));
    expect(count(start(), 1)).toBe(12);
    expect(count(start(), -1)).toBe(12);
    // Each side has seven first moves, all of them plain steps.
    expect(told(moves(start(), 1, true))).toEqual(['40-33', '42-33', '42-35', '44-35', '44-37', '46-37', '46-39']);
    expect(told(moves(start(), -1, true))).toEqual(['17-24', '17-26', '19-26', '19-28', '21-28', '21-30', '23-30']);
  });

  test('a man steps forward only, a king steps every way, and nobody leaves the board or lands on a piece', () => {
    expect(told(moves(put({ 28: 'b' }), 1, true))).toEqual(['28-19', '28-21']);
    expect(told(moves(put({ 28: 'r' }), -1, true))).toEqual(['28-35', '28-37']);
    expect(told(moves(put({ 28: 'B' }), 1, true))).toEqual(['28-19', '28-21', '28-35', '28-37']);
    expect(told(moves(put({ 28: 'R' }), -1, true))).toEqual(['28-19', '28-21', '28-35', '28-37']);
    // At the edge there is one way to go. A square with a piece on it, of either colour, is closed.
    expect(told(moves(put({ 24: 'b' }), 1, true))).toEqual(['24-17']);
    expect(told(moves(put({ 28: 'b', 19: 'b', 21: 'r', 14: 'r' }), 1, true))).toEqual(['19-10', '19-12']);
    // Only the side asked for moves.
    expect(told(moves(put({ 28: 'b', 3: 'r' }), -1, true))).toEqual(['3-10', '3-12']);
  });

  test('a piece jumps a piece of the other colour onto the empty square behind it', () => {
    expect(moves(put({ 33: 'b', 26: 'r' }), 1, true)).toEqual([{ path: [33, 19], caps: [26], crown: false }]);
    expect(told(moves(put({ 30: 'r', 37: 'b' }), -1, true))).toEqual(['30x44']);
    // Not over its own colour, not when the square behind is taken, and not off the board.
    expect(told(moves(put({ 33: 'b', 26: 'b' }), 1, true))).toEqual(['26-17', '26-19', '33-24']);
    expect(told(moves(put({ 33: 'b', 26: 'r', 19: 'r' }), 1, true))).toEqual(['33-24']);
    expect(told(moves(put({ 25: 'b', 16: 'r' }), 1, true))).toEqual(['25-18']);
    // A man does not jump backward. A king does.
    expect(told(moves(put({ 19: 'b', 26: 'r' }), 1, true))).toEqual(['19-10', '19-12']);
    expect(told(moves(put({ 19: 'B', 26: 'r' }), 1, true))).toEqual(['19x33']);
  });

  test('with Must jump a side that can take has to; without it, it may step past', () => {
    const board = put({ 33: 'b', 26: 'r', 46: 'b' });
    expect(told(moves(board, 1, true))).toEqual(['33x19']);
    expect(told(moves(board, 1, false))).toEqual(['33x19', '33-24', '46-37', '46-39']);
    // With nothing to take, the rule changes nothing.
    expect(moves(start(), 1, false)).toEqual(moves(start(), 1, true));
  });

  test('a jump that lands where another is possible carries on, and the whole run is one move', () => {
    expect(moves(put({ 44: 'b', 35: 'r', 19: 'r' }), 1, true)).toEqual([{ path: [44, 26, 12], caps: [35, 19], crown: false }]);
    // Where the run can go two ways, each way is a move. Stopping half way is not.
    expect(told(moves(put({ 44: 'b', 35: 'r', 19: 'r', 17: 'r' }), 1, true))).toEqual(['44x26x8', '44x26x12']);
    // Three in a row, by red.
    expect(told(moves(put({ 3: 'r', 12: 'b', 28: 'b', 44: 'b' }), -1, true))).toEqual(['3x21x35x53']);
  });

  test('a man that reaches the far row is crowned, and that ends its move', () => {
    expect(told(moves(put({ 10: 'b' }), 1, true))).toEqual(['10-1+', '10-3+']);
    expect(told(moves(put({ 49: 'r' }), -1, true))).toEqual(['49-56+', '49-58+']);
    // Crowned by a jump. As a king it could take the piece on 12 next, but the move is over.
    expect(moves(put({ 17: 'b', 10: 'r', 12: 'r' }), 1, true)).toEqual([{ path: [17, 3], caps: [10], crown: true }]);
    // A king on the far row is a king already.
    expect(told(moves(put({ 10: 'B' }), 1, true))).toEqual(['10-1', '10-3', '10-17', '10-19']);
  });

  test("a king's run may come back to where it began, and takes no piece twice", () => {
    const list = moves(put({ 44: 'B', 35: 'r', 19: 'r', 21: 'r', 37: 'r' }), 1, true);
    expect(told(list)).toEqual(['44x26x12x30x44', '44x30x12x26x44']);
    expect(list[0].caps).toEqual([35, 19, 21, 37]);
    expect(list[1].caps).toEqual([37, 21, 19, 35]);
    // With one piece in the ring only, the king takes it and stops: it does not jump it again on the way back.
    expect(told(moves(put({ 44: 'B', 35: 'r' }), 1, true))).toEqual(['44x26']);
  });

  test('a move lifts the piece, removes what it took and crowns it, and leaves the board it was given alone', () => {
    const board = put({ 44: 'b', 35: 'r', 19: 'r', 60: 'b' });
    const before = board.slice();
    const [run] = moves(board, 1, true);
    expect(apply(board, run)).toEqual(put({ 12: 'b', 60: 'b' }));
    expect(board).toEqual(before);
    const [crowning] = moves(put({ 17: 'b', 10: 'r' }), 1, true);
    expect(apply(put({ 17: 'b', 10: 'r' }), crowning)).toEqual(put({ 3: 'B' }));
    const [down] = moves(put({ 49: 'r' }), -1, true);
    expect(apply(put({ 49: 'r' }), down)).toEqual(put({ 56: 'R' }));
    // A king that moves stays a king.
    expect(apply(put({ 28: 'R' }), { path: [28, 19], caps: [], crown: false })).toEqual(put({ 19: 'R' }));
  });

  test('a side with no pieces, or with none that can move, has no moves', () => {
    expect(moves(put({ 28: 'r' }), 1, true)).toEqual([]);
    // Blue's man is at the edge. The square ahead is taken and so is the one behind that.
    const stuck = put({ 24: 'b', 17: 'r', 10: 'r' });
    expect(moves(stuck, 1, true)).toEqual([]);
    expect(moves(stuck, 1, false)).toEqual([]);
    expect(count(stuck, 1)).toBe(1);
    expect(count(stuck, -1)).toBe(2);
    expect(choose(stuck, 1, 2, true)).toBeNull();
  });

  for (const [level, name] of ['Easy', 'Medium', 'Hard'].entries()) {
    test(`${name} takes the last piece when it can, whatever the dice say`, () => {
      // Must jump is off, so stepping away is allowed. Taking wins the game.
      const board = put({ 33: 'b', 26: 'r', 46: 'b', 60: 'b' });
      for (const dice of [0, 0.5, 0.999]) expect(told([choose(board, 1, level, false, () => dice)])).toEqual(['33x19']);
      // The same for red.
      expect(told([choose(put({ 30: 'r', 37: 'b', 1: 'r' }), -1, level, false, () => 0.999)])).toEqual(['30x44']);
    });
  }

  test('Medium and Hard do not step where they will be taken for nothing; Easy does not look that far', () => {
    // Blue's one man may step to 35, where red takes it, or to 37, where red cannot.
    const board = put({ 44: 'b', 26: 'r' });
    expect(told(moves(board, 1, true))).toEqual(['44-35', '44-37']);
    for (const level of [1, 2]) for (const dice of [0, 0.999]) expect(told([choose(board, 1, level, true, () => dice)])).toEqual(['44-37']);
    // To Easy the two steps look the same, so the dice choose: one roll for each move, in order.
    const rolls = (...list) => () => list.shift();
    expect(told([choose(board, 1, 0, true, rolls(0.9, 0.1))])).toEqual(['44-35']);
    expect(told([choose(board, 1, 0, true, rolls(0.1, 0.9))])).toEqual(['44-37']);
  });

  test('a king that lands on the far row in a run of jumps is not crowned again and goes on jumping', () => {
    // The blue king jumps up to the top row at 3, then back down to 21.
    expect(told(moves(put({ 35: 'B', 26: 'r', 10: 'r', 12: 'r' }), 1, true))).toEqual(['35x17x3x21']);
    // A man on the same run is crowned at 3, and that ends its move.
    expect(told(moves(put({ 21: 'b', 12: 'r', 10: 'r' }), 1, true))).toEqual(['21x3+']);
  });

  // Positions met in play, and the move the released file's computer chose in each, with the dice at nothing.
  // Between them they tell apart a search that looks too far or not far enough at either level, that judges
  // the board for one side only, that forgets Must jump, or that mixes up what each part of a position is worth.
  const CHOSEN = [
    ['.....................b....B.............b.b..........R.R........', -1, 2, true, '55-46', true],
    ['.r.r.r.rb.r...r........bb.....r....b.r......b....b.b...b..b.b.b.', -1, 2, true, '14-21', true],
    ['.B...r...............r....r...r........rb........b...b..b.b.....', -1, 1, true, '21-28', false],
    ['.B..........b.............b........b.............R......b.......', -1, 1, false, '49-40', false],
    ['..........B.............b...b.r...........b.b......b...b....b...', -1, 1, true, '30-39', false],
    ['...r...r..r...r...........r.................r....r...b.r......R.', -1, 2, true, '10-17', false],
  ];

  test('the computer chooses the move the released file chose, in positions from real play', () => {
    for (const [picture, side, level, must, move] of CHOSEN) {
      const board = at(...picture.match(/.{8}/g));
      expect(`${picture} ${told([choose(board, side, level, must, () => 0)])}`).toBe(`${picture} ${move}`);
    }
  });

  test('at Hard the dice can hardly move the choice: even when they favour every other move', () => {
    for (const [picture, side, level, must, move, steady] of CHOSEN) {
      if (!steady) continue;
      const board = at(...picture.match(/.{8}/g));
      // One roll for each move, in the order they are listed: nothing for the chosen move, nearly all for the rest.
      const best = told(moves(board, side, must)).indexOf(move);
      let roll = 0;
      const against = () => (roll++ === best ? 0 : 0.999);
      expect(told([choose(board, side, level, must, against)])).toEqual([move]);
    }
  });

  test('the computer against itself plays whole games by the rules', () => {
    let seed = 7;
    const dice = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const faults = [];
    let finished = 0;
    let taken = 0;
    let crowned = 0;
    for (let game = 0; game < 32; game++) {
      const must = game % 2 === 0;
      // Mostly Easy against Easy, which is quick. Two games are Medium's.
      const level = game < 2 ? 1 : 0;
      let board = start();
      let side = 1;
      for (let ply = 0; ply < 300; ply++) {
        const list = moves(board, side, must);
        if (!list.length) {
          finished++;
          break;
        }
        const move = choose(board, side, level, must, dice);
        const next = apply(board, move);
        const fault = (what) => faults.push(`game ${game}, move ${ply}: ${what}`);
        if (!list.some((other) => other.path.join() === move.path.join())) fault('not a legal move');
        // The other side lost exactly what was taken, and the mover lost nothing.
        if (count(next, -side) !== count(board, -side) - move.caps.length) fault('the wrong number of pieces went');
        if (count(next, side) !== count(board, side)) fault('the mover lost a piece');
        // Pieces stand on dark squares only, and no man is left standing on the far row.
        if (next.some((piece, i) => piece && ((i >> 3) + (i & 7)) % 2 === 0)) fault('a piece on a light square');
        if (next.slice(0, 8).includes(1) || next.slice(56).includes(-1)) fault('a man on the far row');
        // A move that takes passes over each piece it takes, and each was the other side's.
        move.caps.forEach((square, k) => {
          if (board[square] * side >= 0 || square !== (move.path[k] + move.path[k + 1]) / 2) fault('took a piece it did not jump');
        });
        if (must && !move.caps.length && list.some((other) => other.caps.length)) fault('stepped when it had to jump');
        taken += move.caps.length;
        if (move.crown) crowned++;
        board = next;
        side = -side;
      }
    }
    expect(faults).toEqual([]);
    // Most games reach an end, and the games had jumps and kings in them.
    expect(finished).toBeGreaterThan(16);
    expect(taken).toBeGreaterThan(300);
    expect(crowned).toBeGreaterThan(30);
  });
});

test.describe('Chess', () => {
  const { start, fromFen, legal, make, inCheck, attacked, choose, key, lowMaterial, squareName } = chess;
  // Move generation is checked against published counts in rules.spec.js. These tests name the rules one by one.
  /** A square's number from its name: a8 is 0, h1 is 63. */
  const sq = (name) => 'abcdefgh'.indexOf(name[0]) + (8 - Number(name[1])) * 8;
  /** A move as text: from, to, and what a pawn becomes, such as "e7e8q". */
  const said = (m) => (m ? squareName(m.f) + squareName(m.t) + m.pr.toLowerCase() : 'none');
  /** Every legal move in a position, as text, sorted. */
  const moves = (fen) => legal(fromFen(fen)).map(said).sort();
  const from = (fen, square) => moves(fen).filter((m) => m.startsWith(square));
  /** Plays moves given as text, from a position given as FEN or the start. */
  const after = (list, st = start()) => list.reduce((s, text) => make(s, legal(s).find((m) => said(m) === text) ?? assert.fail(text)), st);
  const assert = { fail: (text) => { throw new Error(`not a legal move: ${text}`); } };
  // The clock never runs out, so the computer always looks as far as its level lets it.
  const still = { random: () => 0, now: () => 0 };

  test('the engine imports nothing', () => {
    expect(fs.readFileSync(path.join(games, 'chess', 'engine.js'), 'utf8')).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
  });

  test('the game starts from the usual position, White to move, with twenty first moves', () => {
    const st = start();
    expect(st).toEqual(fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'));
    expect(st.hm).toBe(0);
    expect(legal(st).map(said).sort()).toEqual(
      ['a2a3', 'a2a4', 'b1a3', 'b1c3', 'b2b3', 'b2b4', 'c2c3', 'c2c4', 'd2d3', 'd2d4', 'e2e3', 'e2e4', 'f2f3', 'f2f4', 'g1f3', 'g1h3', 'g2g3', 'g2g4', 'h2h3', 'h2h4'],
    );
    expect(inCheck(st)).toBe(false);
  });

  test('each piece moves its own way, and none lands on its own side', () => {
    expect(from('4k3/8/8/8/3N4/8/8/4K3 w - -', 'd4')).toEqual(['d4b3', 'd4b5', 'd4c2', 'd4c6', 'd4e2', 'd4e6', 'd4f3', 'd4f5']);
    expect(from('4k3/8/8/8/8/8/8/R3K3 w - -', 'a1')).toEqual(['a1a2', 'a1a3', 'a1a4', 'a1a5', 'a1a6', 'a1a7', 'a1a8', 'a1b1', 'a1c1', 'a1d1']);
    expect(from('4k3/8/8/8/8/8/1P6/B3K3 w - -', 'a1')).toEqual([]);
    expect(from('4k3/8/8/8/3Q4/8/8/4K3 w - -', 'd4')).toHaveLength(27);
    // A bishop stops at the first piece in its way, and takes it if it is the other side's.
    expect(from('4k3/8/5p2/8/3B4/8/8/4K3 w - -', 'd4')).toEqual(['d4a1', 'd4a7', 'd4b2', 'd4b6', 'd4c3', 'd4c5', 'd4e3', 'd4e5', 'd4f2', 'd4f6', 'd4g1']);
  });

  test('a pawn steps forward, two from its first row, takes on the diagonal, and is blocked by anything in front', () => {
    expect(from('4k3/8/8/8/8/8/4P3/4K3 w - -', 'e2')).toEqual(['e2e3', 'e2e4']);
    expect(from('4k3/8/8/8/8/4P3/8/4K3 w - -', 'e3')).toEqual(['e3e4']);
    expect(from('4k3/8/8/8/4n3/8/4P3/4K3 w - -', 'e2')).toEqual(['e2e3']);
    expect(from('4k3/8/8/8/8/4n3/4P3/4K3 w - -', 'e2')).toEqual([]);
    expect(from('4k3/8/8/8/8/3b1N2/4P3/4K3 w - -', 'e2')).toEqual(['e2d3', 'e2e3', 'e2e4']);
    // Black's pawns go the other way.
    expect(from('4k3/4p3/8/8/8/8/8/4K3 b - -', 'e7')).toEqual(['e7e5', 'e7e6']);
  });

  test('a pawn that reaches the far row may become a queen, rook, bishop or knight, and nothing else', () => {
    expect(from('4k3/1P6/8/8/8/8/8/4K3 w - -', 'b7')).toEqual(['b7b8b', 'b7b8n', 'b7b8q', 'b7b8r']);
    expect(from('1r2k3/P7/8/8/8/8/8/4K3 w - -', 'a7')).toEqual(['a7a8b', 'a7a8n', 'a7a8q', 'a7a8r', 'a7b8b', 'a7b8n', 'a7b8q', 'a7b8r']);
    expect(after(['a7b8n'], fromFen('1r2k3/P7/8/8/8/8/8/4K3 w - -')).b[sq('b8')]).toBe('N');
    expect(after(['b2b1q'], fromFen('4k3/8/8/8/8/8/1p6/4K3 b - -')).b[sq('b1')]).toBe('q');
  });

  test('en passant takes a pawn that has just jumped two, and only on the very next move', () => {
    const jumped = after(['e2e4', 'a7a6', 'e4e5', 'd7d5']);
    expect(squareName(jumped.ep)).toBe('d6');
    expect(legal(jumped).map(said)).toContain('e5d6');
    const taken = after(['e5d6'], jumped);
    expect(taken.b[sq('d5')]).toBe('');
    expect(taken.b[sq('d6')]).toBe('P');
    // A move elsewhere lets the chance go.
    expect(legal(after(['a2a3', 'a6a5'], jumped)).map(said)).not.toContain('e5d6');
    // A pawn that steps one leaves no chance at all.
    expect(after(['e2e4', 'd7d6']).ep).toBe(-1);
    // A position written down with its en passant square offers the same capture.
    expect(squareName(fromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6').ep)).toBe('d6');
    expect(moves('4k3/8/8/3pP3/8/8/8/4K3 w - d6')).toContain('e5d6');
    expect(moves('4k3/8/8/3pP3/8/8/8/4K3 w - -')).not.toContain('e5d6');
  });

  test('a king may castle either way across empty squares, and the rook comes round', () => {
    const open = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq -';
    expect(from(open, 'e1')).toEqual(['e1c1', 'e1d1', 'e1d2', 'e1e2', 'e1f1', 'e1f2', 'e1g1']);
    const short = after(['e1g1'], fromFen(open));
    expect([short.b[sq('g1')], short.b[sq('f1')], short.b[sq('h1')], short.cs]).toEqual(['K', 'R', '', 'kq']);
    const long = after(['e8c8'], fromFen('r3k2r/8/8/8/8/8/8/R3K2R b KQkq -'));
    expect([long.b[sq('c8')], long.b[sq('d8')], long.b[sq('a8')], long.cs]).toEqual(['k', 'r', '', 'KQ']);
    // Not with a piece in the way.
    expect(from('r3k2r/8/8/8/8/8/8/RN2K1NR w KQkq -', 'e1')).not.toEqual(expect.arrayContaining(['e1c1']));
    expect(from('r3k2r/8/8/8/8/8/8/RN2K1NR w KQkq -', 'e1')).not.toEqual(expect.arrayContaining(['e1g1']));
  });

  test('no castling out of check, through an attacked square, into check, or once the right is gone', () => {
    const castles = (fen) => from(fen, 'e1').filter((m) => m === 'e1g1' || m === 'e1c1');
    expect(castles('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -')).toEqual(['e1c1', 'e1g1']);
    expect(castles('r3k2r/8/8/8/4q3/8/8/R3K2R w KQkq -')).toEqual([]);
    expect(castles('r3kr2/8/8/8/8/8/8/R3K2R w KQq -')).toEqual(['e1c1']);
    expect(castles('r3k1r1/8/8/8/8/8/8/R3K2R w KQq -')).toEqual(['e1c1']);
    expect(castles('r2rk3/8/8/8/8/8/8/R3K2R w KQk -')).toEqual(['e1g1']);
    // The square next to the rook on the long side may be attacked: only the king's path counts.
    expect(castles('rr2k3/8/8/8/8/8/8/R3K2R w KQ -')).toEqual(['e1c1', 'e1g1']);
    expect(castles('r3k2r/8/8/8/8/8/8/R3K2R w Q -')).toEqual(['e1c1']);
    // A king that moves loses both rights; a rook that moves, or is taken, loses its own.
    expect(after(['e1e2'], fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -')).cs).toBe('kq');
    expect(after(['h1h2'], fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -')).cs).toBe('Qkq');
    expect(after(['a1a8'], fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -')).cs).toBe('Kk');
  });

  test('no move may leave the mover in check: a pinned piece stays, and a king in check must be helped', () => {
    expect(from('4r2k/8/8/8/8/8/4B3/4K3 w - -', 'e2')).toEqual([]);
    // A pinned rook may still move along the line of the pin.
    expect(from('4r2k/8/8/8/8/8/4R3/4K3 w - -', 'e2')).toEqual(['e2e3', 'e2e4', 'e2e5', 'e2e6', 'e2e7', 'e2e8']);
    expect(moves('7k/8/8/8/8/8/8/r3K3 w - -')).toEqual(['e1d2', 'e1e2', 'e1f2']);
    // Block, take, or step away.
    expect(moves('7k/8/8/8/8/8/2B5/r3K3 w - -')).toEqual(['c2b1', 'c2d1', 'e1d2', 'e1e2', 'e1f2']);
    // A queen pinned along the first row may slide along it, and take the rook, but go nowhere else.
    expect(moves('7k/8/8/8/8/8/8/r2QK3 w - -')).toEqual(['d1a1', 'd1b1', 'd1c1', 'e1d2', 'e1e2', 'e1f1', 'e1f2']);
    expect(inCheck(fromFen('7k/8/8/8/8/8/8/r3K3 w - -'))).toBe(true);
    // The rook's line stops at the king: it reaches b1 but not h1.
    expect(attacked(fromFen('7k/8/8/8/8/8/8/r3K3 w - -').b, sq('b1'), 'b')).toBe(true);
    expect(attacked(fromFen('7k/8/8/8/8/8/8/r3K3 w - -').b, sq('h1'), 'b')).toBe(false);
  });

  test('a side with no legal move is mated if in check, and stalemated if not', () => {
    const mate = after(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect([legal(mate).length, inCheck(mate)]).toEqual([0, true]);
    const stale = fromFen('7k/5Q2/6K1/8/8/8/8/8 b - -');
    expect([legal(stale).length, inCheck(stale)]).toEqual([0, false]);
  });

  test('a move leaves the position it was given alone, and counts the moves since a capture or a pawn move', () => {
    const st = start();
    const copy = structuredClone(st);
    const next = after(['g1f3'], st);
    expect(st).toEqual(copy);
    expect([next.t, next.hm]).toEqual(['b', 1]);
    expect(after(['b8c6'], next).hm).toBe(2);
    expect(after(['b8c6', 'e2e4'], next).hm).toBe(0);
    expect(after(['e2e4', 'd7d5', 'e4d5']).hm).toBe(0);
    // A capture by a piece resets the count too.
    expect(after(['e2e4', 'e7e5', 'g1f3', 'b8c6']).hm).toBe(2);
    expect(after(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f3e5']).hm).toBe(0);
    expect(after(['g1f3', 'g8f6', 'f3g1', 'f6g8']).hm).toBe(4);
  });

  test('the key tells positions apart by board, side to move, castling and en passant, and nothing else', () => {
    const back = after(['g1f3', 'g8f6', 'f3g1', 'f6g8']);
    expect(key(back)).toBe(key(start()));
    expect(key(after(['g1f3']))).not.toBe(key(start()));
    expect(key(fromFen('4k3/8/8/8/8/8/8/4K3 w - -'))).not.toBe(key(fromFen('4k3/8/8/8/8/8/8/4K3 b - -')));
    expect(key(fromFen('r3k3/8/8/8/8/8/8/4K3 b q -'))).not.toBe(key(fromFen('r3k3/8/8/8/8/8/8/4K3 b - -')));
    expect(key(fromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6'))).not.toBe(key(fromFen('4k3/8/8/3pP3/8/8/8/4K3 w - -')));
  });

  test('too little left to mate: kings alone, or with one knight or one bishop between them', () => {
    const b = (fen) => fromFen(fen).b;
    expect(lowMaterial(b('4k3/8/8/8/8/8/8/4K3 w - -'))).toBe(true);
    expect(lowMaterial(b('4k3/8/8/8/8/8/8/4KN2 w - -'))).toBe(true);
    expect(lowMaterial(b('4kb2/8/8/8/8/8/8/4K3 w - -'))).toBe(true);
    expect(lowMaterial(b('4k3/8/8/8/8/8/8/4KNN1 w - -'))).toBe(false);
    expect(lowMaterial(b('4kb2/8/8/8/8/8/8/4KB2 w - -'))).toBe(false);
    expect(lowMaterial(b('4k3/8/8/8/8/8/4P3/4K3 w - -'))).toBe(false);
    expect(lowMaterial(b('4k3/8/8/8/8/8/8/4KR2 w - -'))).toBe(false);
  });

  test('Medium and Hard take a mate in one and stop one; Easy looks only at what it can take, so it misses it', () => {
    // White mates on the back row with the rook.
    for (const level of [1, 2]) expect(said(choose(fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - -'), level, still))).toBe('a1a8');
    expect(said(choose(fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - -'), 0, still))).not.toBe('a1a8');
    // Black must answer that threat: only Rd8 or a hole for the king keeps it alive. Medium and Hard see it coming.
    for (const level of [1, 2]) {
      const reply = choose(fromFen('3r2k1/5ppp/8/8/8/8/8/R5K1 b - -'), level, still);
      const next = make(fromFen('3r2k1/5ppp/8/8/8/8/8/R5K1 b - -'), reply);
      expect(legal(next).filter((m) => !legal(make(next, m)).length && inCheck(make(next, m)))).toEqual([]);
    }
  });

  test('the computer takes a piece left hanging, and has nothing to say with no move or one', () => {
    for (const level of [0, 1, 2]) expect(said(choose(fromFen('4k3/8/8/3q4/8/8/8/3RK3 w - -'), level, still))).toBe('d1d5');
    expect(choose(after(['f2f3', 'e7e5', 'g2g4', 'd8h4']), 2, still)).toBeUndefined();
    // With one move it does not think at all, so the clock is never read.
    let read = 0;
    expect(moves('7k/8/8/8/8/pp6/P4q2/7K w - -')).toEqual(['a2b3']);
    expect(said(choose(fromFen('7k/8/8/8/8/pp6/P4q2/7K w - -'), 2, { random: () => 0, now: () => read++ }))).toBe('a2b3');
    expect(read).toBe(0);
  });

  // Positions from real play, with the move the released file's computer chose in each, its dice at 0 and
  // time to spare. Between them they tell apart a search that is broken in any of fifteen ways: the worst
  // move picked, no look at captures at the end, a judgement made for White only or without where pieces
  // stand, a window mixed up, Medium or Hard too shallow, no mate seen, a knight worth a bishop, a cheap
  // queen, a promotion ignored. In the last, Black is a queen up, and a search that counts a stalemate
  // as a win steers towards giving White one.
  const CHOSEN = [
    ['3rr1k1/p7/4b2p/1p1pBpp1/3P4/P4N2/2P4P/3R2K1 w - -', 2, 'h2h3'],
    ['r1b2rk1/pppp3p/3b2p1/3pNp2/8/P2P2B1/1PP1K2P/2R5 b - -', 0, 'f5f4'],
    ['2k5/1R6/2p1P1p1/6p1/1P1b4/6PP/2r5/5K2 w - -', 0, 'e6e7'],
    ['2r5/1pQp1p2/p3k3/8/4P3/BP6/P1P3B1/5K2 w - -', 1, 'c7d6'],
    ['8/k1p5/8/6q1/8/8/7K/8 b - -', 2, 'a7b8'],
  ];

  test('the computer chooses the move the released file chose, in positions from real play', () => {
    for (const [fen, level, move] of CHOSEN) expect(`${fen} ${level} ${said(choose(fromFen(fen), level, still))}`).toBe(`${fen} ${level} ${move}`);
  });

  test("Easy's dice count for a lot, Medium's and Hard's hardly at all", () => {
    // A pawn hangs on d5, and the knight can take it. The dice favour every move but that one.
    const st = fromFen('4k3/8/8/3p4/8/2N5/8/4K3 w - -');
    const count = legal(st).length;
    const against = () => {
      let roll = 0;
      // The computer rolls once for each move, each time it looks. The taking move is always first: it looks at
      // captures first, and then at the best move so far.
      return { random: () => (roll++ % count === 0 ? 0 : 0.999), now: () => 0 };
    };
    for (const level of [0, 1, 2]) expect(said(choose(st, level, still))).toBe('c3d5');
    expect(said(choose(st, 0, against()))).not.toBe('c3d5');
    expect(said(choose(st, 1, against()))).toBe('c3d5');
    expect(said(choose(st, 2, against()))).toBe('c3d5');

    // Two positions from games the computer played, with more to weigh. With the same dice against it, each
    // level still plays the move it plays on steady dice.
    for (const [fen, level, move] of [
      ['2k1rb1r/1pp1p1p1/p7/4p2p/8/3B4/PPPK1PPP/R1B4R w - -', 1, 'h1e1'],
      ['4rb1r/1ppk1p1p/p1n4p/4p3/P3P3/3B1N1P/1PP2PP1/4RRK1 w - -', 2, 'd3c4'],
    ]) {
      const busy = fromFen(fen);
      const moves = legal(busy).length;
      let roll = 0;
      const dice = { random: () => (roll++ % moves === 0 ? 0 : 0.999), now: () => 0 };
      expect(said(choose(busy, level, still))).toBe(move);
      expect(said(choose(busy, level, dice))).toBe(move);
    }
  });

  test('the computer thinks until its time is up, and plays the best move it had finished looking at', () => {
    // A clock that is already past the time after the first look: Hard plays what one move ahead found.
    const st = fromFen('6k1/5ppp/8/8/8/8/8/R5K1 w - -');
    let reads = 0;
    const late = { random: () => 0, now: () => (reads++ === 0 ? 0 : 1e9) };
    const quick = choose(st, 2, late);
    expect(legal(st).map(said)).toContain(said(quick));
    expect(reads).toBeGreaterThan(1);
    // One move ahead it does not see the mate, which it finds with time to spare.
    expect(said(quick)).not.toBe('a1a8');
    expect(said(choose(st, 2, still))).toBe('a1a8');

    // Here a clock that runs out after the computer has looked at it 18 times stops it part way through its
    // deepest look. It plays the best move of the last look it finished, not the best of the half-finished one.
    const busy = fromFen('3rr1k1/p7/4b2p/1p1pBpp1/3P4/P4N2/2P4P/3R2K1 w - -');
    let looks = 0;
    expect(said(choose(busy, 2, { random: () => 0, now: () => (looks++ < 18 ? 0 : 1e9) }))).toBe('e5f6');
    expect(said(choose(busy, 2, still))).toBe('h2h3');
  });

  test('the computer against itself plays whole games by the rules', () => {
    let seed = 3;
    const dice = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const faults = [];
    const ends = { mate: 0, stalemate: 0, other: 0 };
    let taken = 0;
    let castled = 0;
    let promoted = 0;
    for (let game = 0; game < 12; game++) {
      let st = start();
      for (let ply = 0; ply < 200; ply++) {
        const list = legal(st);
        if (!list.length) {
          ends[inCheck(st) ? 'mate' : 'stalemate']++;
          break;
        }
        if (lowMaterial(st.b) || st.hm >= 100) {
          ends.other++;
          break;
        }
        // Easy against Easy, which is quick, with a Medium move now and then.
        const move = choose(st, ply % 10 === 9 ? 1 : 0, { random: dice, now: () => 0 });
        const next = make(st, move);
        const fault = (what) => faults.push(`game ${game}, move ${ply} ${said(move)}: ${what}`);
        if (!list.some((m) => said(m) === said(move))) fault('not a legal move');
        const pieces = (s) => s.b.filter(Boolean).length;
        if (pieces(next) !== pieces(st) - (move.cap ? 1 : 0)) fault('the wrong number of pieces left');
        if (next.b.filter((p) => p === 'K').length !== 1 || next.b.filter((p) => p === 'k').length !== 1) fault('a king went missing');
        if (attacked(next.b, next.b.indexOf(st.t === 'w' ? 'K' : 'k'), next.t)) fault('left its own king in check');
        if ([...next.b.slice(0, 8), ...next.b.slice(56)].some((p) => p === 'P' || p === 'p')) fault('a pawn on an end row');
        taken += move.cap ? 1 : 0;
        castled += move.cs ? 1 : 0;
        promoted += move.pr ? 1 : 0;
        st = next;
      }
    }
    expect(faults).toEqual([]);
    expect(taken).toBeGreaterThan(150);
    expect(castled + promoted).toBeGreaterThan(0);
    expect(ends.mate + ends.stalemate + ends.other).toBeGreaterThan(3);
  });
});
