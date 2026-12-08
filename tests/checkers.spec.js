// Checkers, beyond what the smoke test asks of every game: picking a piece
// up, jumps and runs of jumps, Must jump, kings, how a game ends, and a game
// that is left and picked up. The rules themselves are tested in Node, in
// engines.spec.js. Here the longer games are played by the test: it reads
// the board from the screen and chooses each move with the game's own rules.
import { test, expect } from './support/arcade.js';
import game from './drivers/checkers.js';
import home from './drivers/home.js';
import * as rules from '../src/games/checkers/engine.js';

const START = '-r-r-r-rr-r-r-r--r-r-r-r----------------b-b-b-b--b-b-b-bb-b-b-b-';
const BLUE = 'rgb(31, 111, 255)';
const RED = 'rgb(255, 45, 85)';
const ORANGE = 'rgb(255, 106, 19)';
const FORCED = 'A jump is available, so you have to take it.';
const OVER = 'Undo takes back the last move, or tap Menu for a new game.';

/** The board the rules work on, from the text the driver reads off the screen, and back. */
const boardOf = (text) => [...text].map((ch) => ({ b: 1, B: 2, r: -1, R: -2 })[ch] ?? 0);
const textOf = (board) => board.map((piece) => ({ 1: 'b', 2: 'B', '-1': 'r', '-2': 'R' })[piece] ?? '-').join('');

/** Taps squares one after another. */
const tap = async (press, ...squares) => {
  for (const square of squares) await press(game.square(square));
};
/** Plays moves written as "42-33 19-26 33x19": each is the piece's square, then every square it lands on. */
const play = async (press, line) => {
  for (const move of line.split(' ')) await tap(press, ...move.split(/[-x]/).map(Number));
};

const holdTime = async (page) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
};

/** Opens the game and starts it. `must` and `level` are positions on the menu's rows. */
const begin = async (page, press, people, { must = 0, level = 1 } = {}) => {
  await press(game.tile);
  await press(game.option('must', must));
  await press(game.option('level', level));
  await press(game.start[people]);
  await expect(page.locator(game.status)).toHaveText(people === 1 ? 'Your turn' : "Blue's turn");
};

// Blue lets a man be taken, and red's reply is a run of two jumps: 12 over 19 to 26, then over 35 to 44.
const TO_THE_RUN = '40-33 17-24 44-35 19-26 33x19';

test('a demo plays behind the menu until it ends, and starts again', async ({ page, arcade, press }) => {
  await holdTime(page);
  await game.fixDice(page);
  await press(game.tile);
  expect(await game.position(page)).toBe(START);
  expect([(await game.seat(page, 1)).name, (await game.seat(page, 2)).name]).toEqual(['Blue', 'Red']);
  await page.clock.runFor(700);
  expect(await game.position(page)).not.toBe(START);
  // Nobody is waited for in a demo, so the line names the side and does not say it is thinking.
  await expect(page.locator(game.status)).toHaveText(/^(Blue|Red)'s turn$/);

  // The demo ends, or is stopped after 160 moves, and a new one begins. No card comes up, and there is nothing to resume.
  let moves = 1;
  for (; moves < 220 && (await game.position(page)) !== START; moves++) await page.clock.runFor(700);
  expect(await game.position(page)).toBe(START);
  expect(moves).toBeGreaterThan(20);
  await expect(page.locator(game.result.card)).toBeHidden();
  await expect(page.locator(game.resume)).toBeHidden();
  // The new game carries nothing over: no trail on the board.
  expect(await game.trail(page)).toEqual([]);
  await page.clock.runFor(700);
  expect(await game.position(page)).not.toBe(START);

  // With the dice fixed, the second game is the first played again, so it lasts just as long.
  let again = 1;
  for (; again < 220 && (await game.position(page)) !== START; again++) await page.clock.runFor(700);
  expect(again).toBe(moves);
});

test('the computer takes a jump when Must jump is on, even where it would rather step', async ({ page, arcade, press }) => {
  await press(game.tile);
  await game.fixDice(page);
  await press(game.option('must', 0));
  await press(game.option('level', 1));
  await press(game.start[1]);
  await holdTime(page);
  // Each pair is the player's move and the computer's reply. The last reply is a jump the computer would not choose if it were free to.
  let board = boardOf(START);
  for (const [mine, reply] of [['46-39', '21-30'], ['39x21', '12x30'], ['44-37', '30x44']]) {
    for (const move of [mine, reply]) {
      const path = move.split(/[-x]/).map(Number);
      const found = rules.moves(board, board[path[0]] > 0 ? 1 : -1, true).find((m) => m.path.join() === path.join());
      board = rules.apply(board, found);
    }
    await tap(press, ...mine.split(/[-x]/).map(Number));
    await page.clock.runFor(500);
    expect(await game.position(page)).toBe(textOf(board));
    await expect(page.locator(game.status)).toHaveText('Your turn');
  }
  expect((await game.seat(page, 1)).left).toBe('10');
});

test('a tap picks a piece up and shows where it can go, and a piece that cannot move says so', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  expect(await game.position(page)).toBe(START);
  expect(await game.seat(page, 1)).toEqual({ name: 'Blue', left: '12' });
  expect(await game.seat(page, 2)).toEqual({ name: 'Red', left: '12' });
  expect(await game.toPlay(page)).toBe(1);
  // Nobody plays on the light squares.
  await expect(page.locator(game.square(0))).toBeDisabled();
  await expect(page.locator(game.square(1))).toBeEnabled();

  await tap(press, 42);
  expect(await game.picked(page)).toBe(42);
  expect(await game.targets(page)).toEqual([33, 35]);
  // A second tap puts it down. Another piece takes its place in the hand.
  await tap(press, 42);
  expect(await game.picked(page)).toBe(-1);
  expect(await game.targets(page)).toEqual([]);
  await tap(press, 42, 44);
  expect(await game.picked(page)).toBe(44);
  expect(await game.targets(page)).toEqual([35, 37]);
  // A tap on a square it cannot reach puts it down too.
  await tap(press, 28);
  expect(await game.picked(page)).toBe(-1);

  // A man in the back row is hemmed in. The other side's pieces are not yours to move.
  await tap(press, 56);
  expect(await game.picked(page)).toBe(-1);
  await expect(page.locator(game.hint)).toHaveText("That piece can't move right now.");
  await tap(press, 17);
  expect(await game.picked(page)).toBe(-1);
  expect(await game.position(page)).toBe(START);

  await tap(press, 42, 33);
  expect(await game.position(page)).toBe(textOf(rules.apply(boardOf(START), { path: [42, 33], caps: [] })));
  expect(await game.trail(page)).toEqual([33, 42]);
  expect(await game.toPlay(page)).toBe(2);
  await expect(page.locator(game.status)).toHaveText("Red's turn");
  await expect(page.locator(game.status)).toHaveCSS('background-color', RED);
  await expect(page.locator(game.hint)).toHaveText('');
  // It is red's turn now, so blue's pieces stay put.
  await tap(press, 44);
  expect(await game.picked(page)).toBe(-1);
});

test('one person plays as You against CPU', async ({ page, arcade, press }) => {
  await begin(page, press, 1);
  expect(await game.seat(page, 1)).toEqual({ name: 'You', left: '12' });
  expect(await game.seat(page, 2)).toEqual({ name: 'CPU', left: '12' });
  await tap(press, 42, 33);
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  // While the computer thinks, a tap does nothing.
  await tap(press, 44);
  expect(await game.picked(page)).toBe(-1);
  await expect(page.locator(game.status)).toHaveText('Your turn');

  // Left for home while the computer is thinking, the game comes back and the computer still replies.
  await holdTime(page);
  await tap(press, ...rules.moves(boardOf(await game.position(page)), 1, true)[0].path);
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  const mine = await game.position(page);
  await game.toMenu(page, press);
  await press(game.home);
  await press(home.again(game));
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  expect(await game.position(page)).toBe(mine);
  await page.clock.runFor(500);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  expect(await game.position(page)).not.toBe(mine);
  expect([(await game.seat(page, 1)).name, (await game.seat(page, 2)).name]).toEqual(['You', 'CPU']);
});

test('with Must jump on, the piece that can take glows and no other piece will move', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, '42-33 19-26');
  expect(await game.glowing(page)).toEqual([33]);
  await expect(page.locator(game.hint)).toHaveText(FORCED);

  // Any other piece stays put, and the line goes on saying why.
  await tap(press, 40);
  expect(await game.picked(page)).toBe(-1);
  expect(await game.targets(page)).toEqual([]);
  await expect(page.locator(game.hint)).toHaveText(FORCED);
  await tap(press, 33);
  expect(await game.targets(page)).toEqual([19]);
  await expect(page.locator(game.hint)).toHaveText('');
  await tap(press, 19);
  expect((await game.position(page))[26]).toBe('-');
  expect((await game.position(page))[19]).toBe('b');
  expect((await game.seat(page, 2)).left).toBe('11');
  expect(await game.trail(page)).toEqual([19, 33]);

  // Red has to take back, with either of two men.
  expect(await game.glowing(page)).toEqual([10, 12]);
  await expect(page.locator(game.hint)).toHaveText(FORCED);
  await tap(press, 12, 26);
  expect((await game.seat(page, 1)).left).toBe('11');
  // Blue has nothing to take, so the line says what just happened.
  expect(await game.glowing(page)).toEqual([]);
  await expect(page.locator(game.hint)).toHaveText('Red captured 1 piece');
});

test('with Must jump off, a player may step past a jump or take it', async ({ page, arcade, press }) => {
  await begin(page, press, 2, { must: 1 });
  await play(press, '42-33 19-26');
  expect(await game.glowing(page)).toEqual([]);
  await expect(page.locator(game.hint)).toHaveText('');
  await tap(press, 33);
  expect(await game.targets(page)).toEqual([19, 24]);
  await tap(press, 46);
  expect(await game.targets(page)).toEqual([37, 39]);
  await tap(press, 39);
  expect((await game.position(page))[26]).toBe('r');
  expect(await game.toPlay(page)).toBe(2);
});

test('Must jump is fixed when a game starts: switching it on the menu keeps the game and its rule', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, '42-33 19-26');
  const left = await game.position(page);
  expect(await game.glowing(page)).toEqual([33]);

  await game.toMenu(page, press);
  await press(game.option('must', 1));
  await expect(page.locator(game.resume)).toBeVisible();
  await press(game.resume);
  expect(await game.position(page)).toBe(left);
  expect(await game.glowing(page)).toEqual([33]);
  await tap(press, 46);
  expect(await game.picked(page)).toBe(-1);

  // The next game is played by the rule the menu shows.
  await game.toMenu(page, press);
  await press(game.start[2]);
  expect(await game.position(page)).toBe(START);
  await play(press, '42-33 19-26');
  expect(await game.glowing(page)).toEqual([]);
  await tap(press, 46);
  expect(await game.picked(page)).toBe(46);
});

test('a run of jumps is made tap by tap, and Undo takes back a run half made', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, TO_THE_RUN);
  const before = await game.position(page);
  // Two red men can take the man on 19. Only the one on 12 can go on to take a second.
  expect(await game.glowing(page)).toEqual([10, 12]);
  expect(await game.seat(page, 1)).toMatchObject({ left: '12' });

  // The first jump: the man stands where it landed, and the piece it took is faded, not gone.
  await tap(press, 12);
  expect(await game.targets(page)).toEqual([26]);
  await tap(press, 26);
  await expect(page.locator(game.status)).toHaveText('Keep jumping!');
  await expect(page.locator(game.hint)).toHaveText('Tap the next landing square.');
  const half = await game.position(page);
  expect([half[12], half[26], half[19], half[35]]).toEqual(['-', 'r', 'b', 'b']);
  expect(await game.fading(page)).toEqual([19]);
  expect(await game.picked(page)).toBe(26);
  expect(await game.targets(page)).toEqual([44]);
  expect((await game.seat(page, 1)).left).toBe('12');
  // Only the next landing square will do.
  await tap(press, 10, 24, 12);
  expect(await game.position(page)).toBe(half);
  await expect(page.locator(game.status)).toHaveText('Keep jumping!');

  // Undo puts the man back where it began, and the turn is still red's.
  await expect(page.locator(game.undo)).toBeEnabled();
  await press(game.undo);
  expect(await game.position(page)).toBe(before);
  expect(await game.fading(page)).toEqual([]);
  await expect(page.locator(game.status)).toHaveText("Red's turn");
  expect(await game.toPlay(page)).toBe(2);

  // The whole run: two pieces go, and the trail shows every square.
  await tap(press, 12, 26, 44);
  const after = await game.position(page);
  expect([after[12], after[26], after[19], after[35], after[44]]).toEqual(['-', '-', '-', '-', 'r']);
  expect((await game.seat(page, 1)).left).toBe('10');
  expect(await game.trail(page)).toEqual([12, 26, 44]);
  expect(await game.toPlay(page)).toBe(1);

  // One Undo takes the whole run back, and the trail is the one of the move before it.
  await press(game.undo);
  expect(await game.position(page)).toBe(before);
  expect((await game.seat(page, 1)).left).toBe('12');
  expect(await game.toPlay(page)).toBe(2);
  expect(await game.trail(page)).toEqual([19, 33]);
});

test('two people play a whole game: every move is told, men are crowned, and the last piece taken ends it', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await expect(page.locator(game.undo)).toBeDisabled();
  let crowned = 0;
  let runs = 0;
  let moves = 0;
  // Blue plays well and red plays the first move it has.
  for (; moves < 200; moves++) {
    const turn = await game.toPlay(page);
    if (!turn) break;
    const side = turn === 1 ? 1 : -1;
    const board = boardOf(await game.position(page));
    const list = rules.moves(board, side, true);
    const move = side === 1 ? rules.choose(board, 1, 2, true, () => 0) : list[0];
    await tap(press, ...move.path);
    const after = rules.apply(board, move);
    expect(await game.position(page)).toBe(textOf(after));
    expect(await game.trail(page)).toEqual([...new Set(move.path)].sort((a, b) => a - b));
    expect((await game.seat(page, 1)).left).toBe(String(rules.count(after, 1)));
    expect((await game.seat(page, 2)).left).toBe(String(rules.count(after, -1)));

    // The line under the board: the game is over, or the next player has to jump, or what the move did.
    const name = side === 1 ? 'Blue' : 'Red';
    const took = move.caps.length;
    const told = took ? `${name} captured ${took} piece${took > 1 ? 's' : ''}${move.crown ? ' and got crowned' : ''}` : move.crown ? `${name} got a king!` : '';
    const reply = rules.moves(after, -side, true);
    await expect(page.locator(game.hint)).toHaveText(!reply.length ? OVER : reply[0].caps.length ? FORCED : told);
    if (move.crown) {
      crowned++;
      expect((await game.position(page))[move.path.at(-1)]).toBe(side === 1 ? 'B' : 'R');
    }
    if (took > 1) runs++;
  }
  expect(moves).toBeGreaterThan(20);
  expect(crowned).toBeGreaterThan(0);
  expect(runs).toBeGreaterThan(0);

  await expect(page.locator(game.result.card)).toBeVisible();
  await expect(page.locator(game.result.title)).toHaveText('Blue wins!');
  await expect(page.locator(game.result.title)).toHaveCSS('color', BLUE);
  await expect(page.locator(game.result.text)).toHaveText('Red has no pieces left.');
  await expect(page.locator(game.result.again)).toHaveText('New game');
  await expect(page.locator(game.result.look)).toHaveText('See the board');
  expect((await game.seat(page, 2)).left).toBe('0');
  await expect(page.locator(game.status)).toHaveText('Blue wins!');
  await expect(page.locator(game.status)).toHaveCSS('background-color', BLUE);
  expect(await game.toPlay(page)).toBe(0);

  // A finished game is not one to come back to.
  await press(game.result.menu);
  await expect(page.locator(game.menu)).toBeVisible();
  await expect(page.locator(game.resume)).toBeHidden();
  await press(game.home);
  await expect(page.locator(home.unfinished)).toBeHidden();
});

/** Plays a one-player game to its end with the clock held. `mine(board, list)` chooses the player's move. Returns the board before the last move. */
const playAlone = async (page, press, must, mine) => {
  let before = null;
  for (let step = 0; step < 300; step++) {
    const turn = await game.toPlay(page);
    if (!turn) return before;
    if (turn === 2) {
      // The computer thinks for a moment, then moves.
      await page.clock.runFor(500);
      continue;
    }
    before = await game.position(page);
    const board = boardOf(before);
    await tap(press, ...mine(board, rules.moves(board, 1, must)).path);
  }
  throw new Error('the game did not end');
};

test('one person beats the computer, looks at the board, takes the last move back and wins again', async ({ page, arcade, press }) => {
  await press(game.tile);
  await game.fixDice(page);
  await press(game.option('must', 0));
  await press(game.option('level', 0));
  await press(game.start[1]);
  await holdTime(page);
  const before = await playAlone(page, press, true, (board) => rules.choose(board, 1, 1, true, () => 0));

  await expect(page.locator(game.result.title)).toHaveText('You win!');
  await expect(page.locator(game.result.title)).toHaveCSS('color', BLUE);
  await expect(page.locator(game.result.text)).toHaveText('CPU has no pieces left.');
  await expect(page.locator(game.status)).toHaveText('You win!');

  // See the board: the card goes and the game stays as it ended.
  const ended = await game.position(page);
  await press(game.result.look);
  await expect(page.locator(game.result.card)).toBeHidden();
  await expect(page.locator(game.screen)).toBeVisible();
  expect(await game.position(page)).toBe(ended);
  await expect(page.locator(game.hint)).toHaveText(OVER);
  // The game is over, so a tap moves nothing.
  await tap(press, ended.indexOf('b') >= 0 ? ended.indexOf('b') : ended.indexOf('B'));
  expect(await game.picked(page)).toBe(-1);

  // Undo takes back the winning move, and the game is on again.
  await expect(page.locator(game.undo)).toBeEnabled();
  await press(game.undo);
  expect(await game.position(page)).toBe(before);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  await expect(page.locator(game.result.card)).toBeHidden();
  expect(await game.toPlay(page)).toBe(1);

  // It can be left for the menu and picked up, like any game in play.
  await game.toMenu(page, press);
  await expect(page.locator(game.resume)).toBeVisible();
  await press(game.resume);
  expect(await game.position(page)).toBe(before);

  // The same move wins again, and the card comes back.
  await playAlone(page, press, true, (board) => rules.choose(board, 1, 1, true, () => 0));
  await expect(page.locator(game.result.title)).toHaveText('You win!');
  expect(await game.position(page)).toBe(ended);
  await press(game.result.menu);
  await expect(page.locator(game.resume)).toBeHidden();
});

test('one person loses to the computer with no move left, and New game starts again', async ({ page, arcade, press }) => {
  await press(game.tile);
  await game.fixDice(page);
  await press(game.option('must', 1));
  await press(game.option('level', 2));
  await press(game.start[1]);
  await holdTime(page);
  // The player makes the last move on offer every time, and is soon hemmed in.
  await playAlone(page, press, false, (board, list) => list.at(-1));

  await expect(page.locator(game.result.title)).toHaveText('CPU wins');
  await expect(page.locator(game.result.title)).toHaveCSS('color', RED);
  await expect(page.locator(game.result.text)).toHaveText('You have no legal moves left.');
  await expect(page.locator(game.status)).toHaveText('CPU wins');
  expect(Number((await game.seat(page, 1)).left)).toBeGreaterThan(0);

  await press(game.result.again);
  await expect(page.locator(game.result.card)).toBeHidden();
  expect(await game.position(page)).toBe(START);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  expect(await game.seat(page, 2)).toEqual({ name: 'CPU', left: '12' });
  await expect(page.locator(game.undo)).toBeDisabled();
});

test('80 moves in a row with nothing taken is a draw, counted from the last capture', async ({ page, arcade, press }) => {
  await begin(page, press, 2, { must: 1 });
  // Two quiet moves, then each side takes a man. The count of quiet moves starts again from there.
  await play(press, '42-33 19-26 33x19 12x26');
  let board = boardOf(await game.position(page));
  expect([rules.count(board, 1), rules.count(board, -1)]).toEqual([11, 11]);

  // From here both sides step past every jump. The moves are chosen by a fixed run of dice that is known to last.
  let seed = 3;
  const dice = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let side = 1;
  for (let made = 1; made <= 80; made++) {
    const list = rules.moves(board, side, false).filter((move) => !move.caps.length);
    const good = list.filter((move) => rules.moves(rules.apply(board, move), -side, false).some((reply) => !reply.caps.length));
    const pool = good.length ? good : list;
    const kings = pool.filter((move) => Math.abs(board[move.path[0]]) === 2);
    const from = kings.length && dice() < 0.7 ? kings : pool;
    const move = from[Math.floor(dice() * from.length)];
    await tap(press, ...move.path);
    board = rules.apply(board, move);
    side = -side;
    if (made === 79) {
      // One short of eighty, the game is still on. A move taken back and made again is counted once.
      expect(await game.position(page)).toBe(textOf(board));
      expect(await game.toPlay(page)).toBe(side === 1 ? 1 : 2);
      await press(game.undo);
      await tap(press, ...move.path);
      expect(await game.position(page)).toBe(textOf(board));
      expect(await game.toPlay(page)).toBe(side === 1 ? 1 : 2);
      await expect(page.locator(game.result.card)).toBeHidden();
    }
  }
  expect(await game.position(page)).toBe(textOf(board));
  expect(await game.seat(page, 1)).toMatchObject({ left: '11' });
  expect(await game.seat(page, 2)).toMatchObject({ left: '11' });
  await expect(page.locator(game.result.title)).toHaveText('Draw');
  await expect(page.locator(game.result.title)).toHaveCSS('color', ORANGE);
  await expect(page.locator(game.result.text)).toHaveText('80 moves in a row with no capture.');
  await expect(page.locator(game.status)).toHaveText('Draw');
  await expect(page.locator(game.status)).toHaveCSS('background-color', 'rgb(255, 122, 26)');
  expect(await game.toPlay(page)).toBe(0);

  // Both sides could still move, but the game is over: a tap picks nothing up.
  await press(game.result.look);
  const mover = rules.moves(board, side, false)[0].path[0];
  await tap(press, mover);
  expect(await game.picked(page)).toBe(-1);
  expect(await game.targets(page)).toEqual([]);

  // A new game counts from nothing, and shows no trail from the old one.
  await game.toMenu(page, press);
  await press(game.start[2]);
  expect(await game.position(page)).toBe(START);
  expect(await game.trail(page)).toEqual([]);
  await tap(press, 42, 33);
  expect(await game.toPlay(page)).toBe(2);
  await expect(page.locator(game.result.card)).toBeHidden();
});

test('a game comes back after a trip home as it was left: a piece in hand, or a run of jumps half made', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, TO_THE_RUN);
  await tap(press, 12, 26);
  const half = await game.position(page);

  await game.toMenu(page, press);
  await press(game.home);
  await expect(page.locator(home.waiting)).toHaveText([game.name]);
  await press(home.again(game));
  await expect(page.locator(game.screen)).toBeVisible();
  expect(await game.position(page)).toBe(half);
  await expect(page.locator(game.status)).toHaveText('Keep jumping!');
  expect(await game.fading(page)).toEqual([19]);
  expect(await game.targets(page)).toEqual([44]);
  expect([(await game.seat(page, 1)).name, (await game.seat(page, 2)).name]).toEqual(['Blue', 'Red']);
  await tap(press, 44);
  expect((await game.seat(page, 1)).left).toBe('10');
  // Blue has to take back, and may pick up either man that can.
  expect(await game.glowing(page)).toEqual([51, 53]);
  await tap(press, 53);
  expect(await game.picked(page)).toBe(53);

  await page.goBack();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await press(home.again(game));
  expect(await game.picked(page)).toBe(53);
  expect(await game.targets(page)).toEqual([35]);
  // Undo still reaches back through the moves made before the trip.
  await press(game.undo);
  expect([(await game.seat(page, 1)).left, (await game.seat(page, 2)).left]).toEqual(['12', '11']);
  expect(await game.toPlay(page)).toBe(2);
  await press(game.undo);
  expect([(await game.seat(page, 1)).left, (await game.seat(page, 2)).left]).toEqual(['12', '12']);
  expect(await game.toPlay(page)).toBe(1);
});

test('a game against the computer follows a change of CPU level and keeps its moves', async ({ page, arcade, press }) => {
  await begin(page, press, 1);
  await tap(press, 42, 33);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  const left = await game.position(page);
  expect(left).not.toBe(START);

  await game.toMenu(page, press);
  await press(game.option('level', 2));
  await press(game.resume);
  expect(await game.position(page)).toBe(left);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  expect(await game.seat(page, 2)).toEqual({ name: 'CPU', left: '12' });
  // Undo takes back the player's move and the reply to it.
  await press(game.undo);
  expect(await game.position(page)).toBe(START);
  await expect(page.locator(game.undo)).toBeDisabled();
});

test("the game's own Rules button opens the rules, and the keyboard plays a move without losing its place", async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await press(game.ownRules);
  await expect(page.locator(game.rules.overlay)).toBeVisible();
  await expect(page.locator(`${game.rules.overlay} li`)).toHaveCount(6);
  await press(game.rules.close);

  const focused = () => page.evaluate((root) => [...document.querySelectorAll(`${root} .sq`)].indexOf(document.activeElement), game.root);
  await page.locator(game.square(42)).focus();
  await page.keyboard.press('Enter');
  expect(await game.picked(page)).toBe(42);
  expect(await focused()).toBe(42);
  await page.locator(game.square(33)).focus();
  await page.keyboard.press('Enter');
  expect((await game.position(page))[33]).toBe('b');
  expect(await focused()).toBe(33);
});
