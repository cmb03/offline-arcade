// Chess, beyond what the smoke test asks of every game: picking a piece up,
// check, promotion and the trays of taken pieces, every way a game ends, and
// a game that is left and picked up. The rules themselves are tested in
// Node, in engines.spec.js and rules.spec.js. Here the longer games are
// played by the test: it follows the board with the game's own rules and
// chooses its moves with them.
import { test, expect } from './support/arcade.js';
import game from './drivers/chess.js';
import home from './drivers/home.js';
import * as rules from '../src/games/chess/engine.js';

const START = 'rnbqkbnrpppppppp--------------------------------PPPPPPPPRNBQKBNR';
const BLUE = 'rgb(31, 111, 255)';
const RED = 'rgb(255, 45, 85)';
const ORANGE = 'rgb(255, 106, 19)';
/** The line under the board when the game is over. */
const ENDED = 'rgb(255, 122, 26)';
const OVER = 'Undo takes back the last move, or tap Menu for a new game.';
const GLYPH = { K: '♚︎', Q: '♛︎', R: '♜︎', B: '♝︎', N: '♞︎', P: '♟︎' };
/** A tray's pieces as the game draws them, from letters such as "RBPP". */
const glyphs = (letters) => [...letters].map((U) => GLYPH[U]).join('');

/** The board as the driver reads it off the screen. */
const text = (st) => st.b.map((p) => p || '-').join('');
const said = (m) => rules.squareName(m.f) + rules.squareName(m.t) + m.pr.toLowerCase();

/** Taps squares by name, one after another. */
const tap = async (press, ...names) => {
  for (const name of names) await press(game.square(game.at(name)));
};
/** Plays moves written as "e2e4 e7e5", and "b7a8n" for a pawn that becomes a knight. */
const play = async (press, line) => {
  for (const move of line.split(' ')) {
    await tap(press, move.slice(0, 2), move.slice(2, 4));
    if (move[4]) await press(game.choose.item('qrbn'.indexOf(move[4])));
  }
};
/** The position after a line of moves, worked out by the rules. */
const after = (line, st = rules.start()) => line.split(' ').reduce((s, move) => rules.make(s, rules.legal(s).find((m) => said(m) === move)), st);

const holdTime = async (page) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
};
const fixDice = (page) =>
  page.evaluate(() => {
    Math.random = () => 0.5;
  });

/** Opens the game and starts it, at a CPU level given as a position on the menu's row. */
const begin = async (page, press, people, level = 1) => {
  await press(game.tile);
  await press(game.option('level', level));
  await press(game.start[people]);
  await expect(page.locator(game.status)).toHaveText(people === 1 ? 'Your move' : 'White to move');
};

/**
 * One person plays White against the computer until the game ends. The test
 * follows the board with the rules, and `mine` picks each of its moves.
 * Returns the board before the last move the person made.
 */
const playAlone = async (page, press, mine) => {
  let st = rules.start();
  let before = null;
  for (let step = 0; step < 400; step++) {
    const turn = await game.toPlay(page);
    if (!turn) return before;
    if (turn === 2) {
      // The computer thinks for a moment, then moves.
      await page.clock.runFor(400);
      continue;
    }
    const seen = await game.board(page);
    if (seen !== text(st)) st = rules.make(st, rules.legal(st).find((m) => text(rules.make(st, m)) === seen));
    before = seen;
    const move = mine(st, rules.legal(st));
    await play(press, said(move));
    st = rules.make(st, move);
  }
  throw new Error('the game did not end');
};

// Two lines that end in a draw the slow way, worked out with the rules so nothing else ends the game first.
/** 100 moves in a row with no capture and no pawn move: the knights wander, never give check and never come back a third time. */
const fiftyLine = () => {
  let st = rules.start();
  const keys = [rules.key(st)];
  const line = [];
  for (let ply = 0; ply < 100; ply++) {
    const next = (m) => rules.make(st, m);
    const ok = rules.legal(st).filter((m) => !m.cap && m.p.toUpperCase() !== 'P' && !rules.inCheck(next(m)) && keys.filter((k) => k === rules.key(next(m))).length < 2);
    const move = ok[(ply * 7) % ok.length];
    st = next(move);
    keys.push(rules.key(st));
    line.push(said(move));
  }
  return line;
};
/** A game where each side takes the biggest piece it can, or else offers one, until only the kings are left. */
const tradeLine = () => {
  let st = rules.start();
  const keys = [rules.key(st)];
  const line = [];
  while (!rules.lowMaterial(st.b)) {
    const list = rules.legal(st);
    const next = (m) => rules.make(st, m);
    const takes = list.filter((m) => m.cap).sort((a, b) => rules.VALUE[b.cap.toUpperCase()] - rules.VALUE[a.cap.toUpperCase()]);
    const quiet = list.filter((m) => !m.cap && !rules.inCheck(next(m)) && keys.filter((k) => k === rules.key(next(m))).length < 2);
    const offers = quiet.filter((m) => rules.legal(next(m)).some((reply) => reply.cap && reply.t === m.t));
    const move = takes[0] ?? offers[0] ?? quiet[(line.length * 5) % quiet.length];
    st = next(move);
    keys.push(rules.key(st));
    line.push(said(move));
  }
  return line;
};

test('a demo plays behind the menu until it ends, and starts again', async ({ page, arcade, press }) => {
  await holdTime(page);
  await fixDice(page);
  await press(game.tile);
  expect(await game.board(page)).toBe(START);
  expect([await game.seat(page, 1), await game.seat(page, 2)]).toEqual(['White', 'Black']);
  // The demo moves every 750 milliseconds. The test looks at the board after each.
  const step = () => page.clock.runFor(750);
  /** The boards of one demo game, from its first move until a new game is set up. */
  const watch = async () => {
    const seen = [];
    for (let n = 0; n < 300; n++) {
      await step();
      const now = await game.board(page);
      if (now === START) {
        if (seen.length) return seen;
      } else if (now !== seen.at(-1)) seen.push(now);
    }
    throw new Error('the demo did not start again');
  };

  // The demo ends, or is stopped after 160 moves, and a new one begins. No card comes up, and there is nothing to resume.
  const first = await watch();
  expect(first.length).toBeGreaterThan(10);
  await expect(page.locator(game.result.card)).toBeHidden();
  await expect(page.locator(game.choose.card)).toBeHidden();
  await expect(page.locator(game.resume)).toBeHidden();
  // The new game carries nothing over: no trail, and nothing in the trays.
  expect(await game.trail(page)).toEqual([]);
  expect(await game.tray(page, 1)).toEqual({ pieces: '', lead: '' });
  expect(await game.tray(page, 2)).toEqual({ pieces: '', lead: '' });

  // With the dice fixed, the second game is the first played again.
  expect(await watch()).toEqual(first);
  // Nobody is waited for in a demo, so the line names the side and does not say it is thinking.
  await step();
  await step();
  expect(await game.board(page)).not.toBe(START);
  await expect(page.locator(game.status)).toHaveText(/^(White|Black) to move$/);
});

test('a demo that goes on too long is stopped after 160 moves, and starts again', async ({ page, arcade, press }) => {
  await holdTime(page);
  // Seeded dice. With these, the demo's first game is still going after 160 moves.
  await page.evaluate(() => {
    let seed = 9;
    Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  });
  await press(game.tile);
  let moves = 0;
  let board = START;
  for (let n = 0; n < 400; n++) {
    await page.clock.runFor(750);
    const now = await game.board(page);
    if (now === START && moves) break;
    if (now !== board) moves++;
    board = now;
  }
  // Stopped where it stood, after the move that took it past 160, and set up again with no card.
  expect(moves).toBe(161);
  expect(await game.board(page)).toBe(START);
  await expect(page.locator(game.result.card)).toBeHidden();
});

test('a tap picks a piece up and shows its moves, and a piece that cannot move says so', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  expect(await game.board(page)).toBe(START);
  expect([await game.seat(page, 1), await game.seat(page, 2)]).toEqual(['White', 'Black']);
  expect(await game.toPlay(page)).toBe(1);
  await expect(page.locator(game.status)).toHaveCSS('background-color', 'rgb(255, 250, 240)');

  await tap(press, 'e2');
  expect(await game.picked(page)).toBe(game.at('e2'));
  expect(await game.targets(page)).toEqual([game.at('e4'), game.at('e3')]);
  await expect(page.locator(game.hint)).toHaveText('Dots are moves, rings are captures.');
  // A second tap puts it down. Another piece takes its place in the hand.
  await tap(press, 'e2');
  expect(await game.picked(page)).toBe(-1);
  expect(await game.targets(page)).toEqual([]);
  await tap(press, 'e2', 'g1');
  expect(await game.picked(page)).toBe(game.at('g1'));
  expect(await game.targets(page)).toEqual([game.at('f3'), game.at('h3')]);
  // A tap on a square it cannot reach puts it down too.
  await tap(press, 'e5');
  expect(await game.picked(page)).toBe(-1);

  // A rook in the corner is hemmed in. The other side's pieces are not yours to move.
  await tap(press, 'a1');
  expect(await game.picked(page)).toBe(-1);
  await expect(page.locator(game.hint)).toHaveText('That piece has no legal moves.');
  await tap(press, 'e7');
  expect(await game.picked(page)).toBe(-1);
  expect(await game.board(page)).toBe(START);

  await play(press, 'e2e4');
  expect(await game.board(page)).toBe(text(after('e2e4')));
  expect(await game.trail(page)).toEqual([game.at('e4'), game.at('e2')].sort((a, b) => a - b));
  expect(await game.toPlay(page)).toBe(2);
  await expect(page.locator(game.status)).toHaveText('Black to move');
  await expect(page.locator(game.status)).toHaveCSS('background-color', 'rgb(42, 26, 16)');
  await expect(page.locator(game.hint)).toHaveText('White: pawn e2 → e4');
  // It is Black's turn now, so White's pieces stay put.
  await tap(press, 'd2');
  expect(await game.picked(page)).toBe(-1);

  // A piece that can take shows a ring where it would.
  await play(press, 'd7d5');
  await expect(page.locator(game.hint)).toHaveText('Black: pawn d7 → d5');
  await tap(press, 'e4');
  expect(await game.takes(page)).toEqual([game.at('d5')]);
  expect(await game.targets(page)).toEqual([game.at('e5')]);
  await tap(press, 'd5');
  await expect(page.locator(game.hint)).toHaveText('White: pawn e4 → d5, took the pawn');
  expect(await game.tray(page, 1)).toEqual({ pieces: glyphs('P'), lead: '+1' });
  expect(await game.tray(page, 2)).toEqual({ pieces: '', lead: '' });
});

test('castling moves the king and the rook, and is told as castling', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  const short = 'e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 e1g1';
  await play(press, short);
  await expect(page.locator(game.hint)).toHaveText('White: castled kingside');
  const board = await game.board(page);
  expect(board).toBe(text(after(short)));
  expect([board[game.at('e1')], board[game.at('f1')], board[game.at('g1')], board[game.at('h1')]].join('')).toBe('-RK-');

  const long = `${short} c8g4 d2d3 d8d7 b1c3 e8c8`;
  await play(press, 'c8g4 d2d3 d8d7 b1c3 e8c8');
  await expect(page.locator(game.hint)).toHaveText('Black: castled queenside');
  const now = await game.board(page);
  expect(now).toBe(text(after(long)));
  expect([now[game.at('a8')], now[game.at('b8')], now[game.at('c8')], now[game.at('d8')], now[game.at('e8')]].join('')).toBe('--kr-');
});

test('one person plays as You against CPU, and Undo takes back the reply too', async ({ page, arcade, press }) => {
  await begin(page, press, 1);
  expect([await game.seat(page, 1), await game.seat(page, 2)]).toEqual(['You', 'CPU']);
  await expect(page.locator(game.undo)).toBeDisabled();
  await play(press, 'e2e4');
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  // While the computer thinks, a tap does nothing.
  await tap(press, 'd2');
  expect(await game.picked(page)).toBe(-1);
  await expect(page.locator(game.status)).toHaveText('Your move');
  await expect(page.locator(game.hint)).toHaveText(/^CPU: /);
  const replied = await game.board(page);
  expect(replied).not.toBe(text(after('e2e4')));

  // Left for home while the computer is thinking, the game comes back and the computer still replies.
  await holdTime(page);
  await play(press, 'g1f3');
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  const mine = await game.board(page);
  await game.toMenu(page, press);
  await press(game.home);
  await press(home.again(game));
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  expect(await game.board(page)).toBe(mine);
  await page.clock.runFor(400);
  await expect(page.locator(game.status)).toHaveText('Your move');
  expect(await game.board(page)).not.toBe(mine);

  // Undo takes back the computer's reply and the move before it, then the first pair.
  await press(game.undo);
  expect(await game.board(page)).toBe(replied);
  await press(game.undo);
  expect(await game.board(page)).toBe(START);
  await expect(page.locator(game.undo)).toBeDisabled();
});

test('a king in check is shown, and only a move that helps it will do', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, 'e2e4 f7f6 d1h5');
  await expect(page.locator(game.status)).toHaveText('Black to move: check!');
  expect(await game.checked(page)).toBe(game.at('e8'));
  await expect(page.locator(game.hint)).toHaveText('Check! Protect your king.');
  // A piece that cannot help stays put, and the hint stays.
  await tap(press, 'a7');
  expect(await game.picked(page)).toBe(-1);
  await expect(page.locator(game.hint)).toHaveText('Check! Protect your king.');
  // The pawn on g7 can block. Picked up, it offers just that square.
  await tap(press, 'g7');
  expect(await game.targets(page)).toEqual([game.at('g6')]);
  await tap(press, 'g6');
  expect(await game.checked(page)).toBe(-1);
  await expect(page.locator(game.status)).toHaveText('White to move');
});

test('two people: a mate ends the game, the board can be looked at, and Undo puts the game back in play', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, 'f2f3 e7e5 g2g4');
  const before = await game.board(page);
  await play(press, 'd8h4');

  await expect(page.locator(game.result.title)).toHaveText('Checkmate! Black wins');
  await expect(page.locator(game.result.title)).toHaveCSS('color', RED);
  await expect(page.locator(game.result.text)).toHaveText('The king is attacked and has no way out.');
  await expect(page.locator(game.status)).toHaveText('Black wins!');
  await expect(page.locator(game.status)).toHaveCSS('background-color', ENDED);
  expect(await game.toPlay(page)).toBe(0);

  // See the board: the card goes and the game stays as it ended.
  const ended = await game.board(page);
  await press(game.result.look);
  await expect(page.locator(game.result.card)).toBeHidden();
  expect(await game.board(page)).toBe(ended);
  expect(await game.checked(page)).toBe(game.at('e1'));
  await expect(page.locator(game.hint)).toHaveText(OVER);
  // The game is over, so a tap moves nothing.
  await tap(press, 'e1');
  expect(await game.picked(page)).toBe(-1);

  // Undo takes back the mate, and the game is on again with Black to move.
  await press(game.undo);
  expect(await game.board(page)).toBe(before);
  await expect(page.locator(game.status)).toHaveText('Black to move');
  expect(await game.toPlay(page)).toBe(2);
  await game.toMenu(page, press);
  await press(game.resume);
  expect(await game.board(page)).toBe(before);

  // The same move mates again, and the card comes back. From its Menu, there is nothing to resume.
  await play(press, 'd8h4');
  await expect(page.locator(game.result.title)).toHaveText('Checkmate! Black wins');
  await press(game.result.menu);
  await expect(page.locator(game.resume)).toBeHidden();
});

test('one person mates the computer, and New game starts again', async ({ page, arcade, press }) => {
  await press(game.tile);
  await fixDice(page);
  await press(game.option('level', 0));
  await press(game.start[1]);
  await holdTime(page);
  // The test plays White as the computer would at Medium. Easy does not see mates coming.
  const before = await playAlone(page, press, (st) => rules.choose(st, 1, { random: () => 0, now: () => 0 }));

  await expect(page.locator(game.result.title)).toHaveText('Checkmate! You win');
  await expect(page.locator(game.result.title)).toHaveCSS('color', BLUE);
  await expect(page.locator(game.result.text)).toHaveText('The king is attacked and has no way out.');
  await expect(page.locator(game.status)).toHaveText('You win!');

  // Undo takes back only the winning move: it is the person's turn before it.
  await press(game.result.look);
  await press(game.undo);
  expect(await game.board(page)).toBe(before);
  await expect(page.locator(game.status)).toHaveText(/^Your move/);
  await press(game.undo);
  expect(await game.board(page)).not.toBe(before);
  await expect(page.locator(game.status)).toHaveText(/^Your move/);

  await game.toMenu(page, press);
  await press(game.start[1]);
  expect(await game.board(page)).toBe(START);
  await expect(page.locator(game.status)).toHaveText('Your move');
  await expect(page.locator(game.undo)).toBeDisabled();
});

test('one person is mated by the computer: Undo goes back to their own move, and New game starts again', async ({ page, arcade, press }) => {
  await press(game.tile);
  await fixDice(page);
  await press(game.option('level', 1));
  await press(game.start[1]);
  await holdTime(page);
  // The person makes the last move on offer every time, and is soon mated.
  const before = await playAlone(page, press, (st, list) => list.at(-1));

  await expect(page.locator(game.result.title)).toHaveText('Checkmate. CPU wins');
  await expect(page.locator(game.result.title)).toHaveCSS('color', RED);
  await expect(page.locator(game.status)).toHaveText('CPU wins');

  // Undo takes back the computer's mate and the person's move before it.
  await press(game.result.look);
  await press(game.undo);
  expect(await game.board(page)).toBe(before);
  await expect(page.locator(game.status)).toHaveText(/^Your move/);

  await game.toMenu(page, press);
  await press(game.start[1]);
  await expect(page.locator(game.result.card)).toBeHidden();
  expect(await game.board(page)).toBe(START);
});

test('a pawn on the far row becomes the piece the player picks, and the trays count what each side took', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g8f6');
  const before = await game.board(page);
  expect(await game.tray(page, 1)).toEqual({ pieces: glyphs('BPP'), lead: '+5' });

  // The pawn on b7 can take the rook on a8. The player is asked what it becomes, and the game waits.
  await tap(press, 'b7', 'a8');
  await expect(page.locator(game.choose.card)).toBeVisible();
  await expect(page.locator(game.choose.title)).toHaveText('Promote your pawn');
  await expect(page.locator(game.choose.text)).toHaveText('Pick what it becomes.');
  await expect(page.locator(game.choose.items)).toHaveText([`${GLYPH.Q}queen`, `${GLYPH.R}rook`, `${GLYPH.B}bishop`, `${GLYPH.N}knight`]);
  expect(await game.board(page)).toBe(before);

  // Cancel leaves the pawn in hand.
  await press(game.choose.cancel);
  await expect(page.locator(game.choose.card)).toBeHidden();
  expect(await game.picked(page)).toBe(game.at('b7'));
  expect(await game.board(page)).toBe(before);

  await tap(press, 'a8');
  await press(game.choose.item(3));
  await expect(page.locator(game.choose.card)).toBeHidden();
  expect(await game.board(page)).toBe(text(after('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 g8f6 b7a8n')));
  await expect(page.locator(game.hint)).toHaveText('White: pawn b7 → a8, took the rook, promoted to knight');
  // White took a rook, a bishop and two pawns. Black took nothing: the pawn that became a knight was not taken.
  expect(await game.tray(page, 1)).toEqual({ pieces: glyphs('RBPP'), lead: '+12' });
  expect(await game.tray(page, 2)).toEqual({ pieces: '', lead: '' });

  // Undo puts the pawn back, and the rook.
  await press(game.undo);
  expect(await game.board(page)).toBe(before);
  expect(await game.tray(page, 1)).toEqual({ pieces: glyphs('BPP'), lead: '+5' });
  await play(press, 'b7a8q');
  expect((await game.board(page))[game.at('a8')]).toBe('Q');
  expect(await game.tray(page, 1)).toEqual({ pieces: glyphs('RBPP'), lead: '+18' });
  expect(await game.tray(page, 2)).toEqual({ pieces: '', lead: '' });
});

test('a draw: the same position three times', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
  await expect(page.locator(game.result.card)).toBeHidden();
  await play(press, 'f6g8');
  await expect(page.locator(game.result.title)).toHaveText('Draw');

  // Moves taken back no longer count. Back four moves, the last round is played again, and only its last move
  // makes a third time.
  await press(game.result.look);
  // A draw leaves pieces that could still move, but the game is over, so none can be picked up.
  await tap(press, 'g1');
  expect(await game.picked(page)).toBe(-1);
  expect(await game.targets(page)).toEqual([]);
  for (let n = 0; n < 4; n++) await press(game.undo);
  expect(await game.board(page)).toBe(START);
  await expect(page.locator(game.status)).toHaveText('White to move');
  await play(press, 'g1f3 g8f6 f3g1');
  await expect(page.locator(game.result.card)).toBeHidden();
  await expect(page.locator(game.status)).toHaveText('Black to move');
  await play(press, 'f6g8');
  await expect(page.locator(game.result.title)).toHaveText('Draw');
  await expect(page.locator(game.result.title)).toHaveCSS('color', ORANGE);
  await expect(page.locator(game.result.text)).toHaveText('The same position came up three times.');
  await expect(page.locator(game.status)).toHaveText('Draw');
});

test('a draw: no legal move, but the king is not in check', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  // The shortest stalemate known: ten moves each.
  await play(press, 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6');
  await expect(page.locator(game.result.card)).toBeHidden();
  await play(press, 'c8e6');
  await expect(page.locator(game.result.title)).toHaveText('Draw');
  await expect(page.locator(game.result.text)).toHaveText('Stalemate: no legal moves, but the king is not in check.');
});

test('a draw: fifty moves each with no capture and no pawn move', async ({ page, arcade, press }) => {
  test.setTimeout(90_000);
  await begin(page, press, 2);
  const line = fiftyLine();
  await play(press, line.slice(0, -1).join(' '));
  await expect(page.locator(game.result.card)).toBeHidden();
  await expect(page.locator(game.status)).toHaveText('Black to move');
  await play(press, line.at(-1));
  await expect(page.locator(game.result.title)).toHaveText('Draw');
  await expect(page.locator(game.result.text)).toHaveText('50 moves each with no capture or pawn move.');
});

test('a draw: too few pieces left for either side to mate', async ({ page, arcade, press }) => {
  test.setTimeout(90_000);
  await begin(page, press, 2);
  const line = tradeLine();
  await play(press, line.slice(0, -1).join(' '));
  await expect(page.locator(game.result.card)).toBeHidden();
  await play(press, line.at(-1));
  await expect(page.locator(game.result.title)).toHaveText('Draw');
  await expect(page.locator(game.result.text)).toHaveText('Not enough pieces left for either side to checkmate.');
  expect((await game.board(page)).replace(/-/g, '')).toMatch(/^(Kk|kK)$/);
});

test('a game comes back after a trip home as it was left, with a piece in hand', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await play(press, 'e2e4 e7e5 g1f3');
  await tap(press, 'b8');
  const left = await game.board(page);

  await game.toMenu(page, press);
  await press(game.home);
  await expect(page.locator(home.waiting)).toHaveText([game.name]);
  await press(home.again(game));
  await expect(page.locator(game.screen)).toBeVisible();
  expect(await game.board(page)).toBe(left);
  expect(await game.picked(page)).toBe(game.at('b8'));
  expect(await game.targets(page)).toEqual([game.at('a6'), game.at('c6')]);
  expect(await game.trail(page)).toEqual([game.at('f3'), game.at('g1')]);
  await expect(page.locator(game.status)).toHaveText('Black to move');

  // Undo still reaches back through the moves made before the trip.
  await press(game.undo);
  expect(await game.board(page)).toBe(text(after('e2e4 e7e5')));
  expect(await game.toPlay(page)).toBe(1);
  await press(game.undo);
  await press(game.undo);
  expect(await game.board(page)).toBe(START);
  await expect(page.locator(game.undo)).toBeDisabled();
});

test('a game against the computer follows a change of CPU level and keeps its moves', async ({ page, arcade, press }) => {
  await begin(page, press, 1);
  await play(press, 'e2e4');
  await expect(page.locator(game.status)).toHaveText('Your move');
  const left = await game.board(page);

  await game.toMenu(page, press);
  await press(game.option('level', 2));
  await press(game.resume);
  expect(await game.board(page)).toBe(left);
  await expect(page.locator(game.status)).toHaveText('Your move');
  await press(game.undo);
  expect(await game.board(page)).toBe(START);
});

test("the game's own Rules button opens the rules, and the keyboard plays a move without losing its place", async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  await press(game.ownRules);
  await expect(page.locator(game.rules.overlay)).toBeVisible();
  await expect(page.locator(`${game.rules.overlay} li`)).toHaveCount(8);
  await press(game.rules.close);

  const focused = () => page.evaluate((root) => [...document.querySelectorAll(`${root} .sq`)].indexOf(document.activeElement), game.root);
  await page.locator(game.square(game.at('d2'))).focus();
  await page.keyboard.press('Enter');
  expect(await game.picked(page)).toBe(game.at('d2'));
  expect(await focused()).toBe(game.at('d2'));
  await page.locator(game.square(game.at('d4'))).focus();
  await page.keyboard.press('Enter');
  expect((await game.board(page))[game.at('d4')]).toBe('P');
  expect(await focused()).toBe(game.at('d4'));
});

test('the pieces are sized to the squares, and follow the board when the screen changes', async ({ page, arcade, press }) => {
  await begin(page, press, 2);
  const sizes = () =>
    page.evaluate((root) => {
      const board = document.querySelector(`${root} .squares`);
      return { width: board.clientWidth, font: parseFloat(getComputedStyle(board.querySelector('.piece')).fontSize) };
    }, game.root);
  // The browser reports the board's size a frame or so after it is drawn, so each check waits for the pieces to
  // catch up.
  const fitted = () =>
    expect.poll(async () => {
      const now = await sizes();
      return Math.abs(now.font - Math.max(18, (now.width / 8) * 0.82));
    }).toBeLessThan(0.5);
  await fitted();
  const first = await sizes();
  await page.setViewportSize({ width: 340, height: 700 });
  await expect.poll(async () => (await sizes()).width).not.toBe(first.width);
  await fitted();
});
