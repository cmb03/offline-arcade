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
