// Dominoes, beyond what the smoke test asks of every game: who starts, tiles
// that fit and tiles that do not, drawing and passing, how a round and a
// match end, and two players who must never see each other's hand.
//
// A round depends on the deal, so each test fixes its own. Some deals are
// written by hand. The long ones were found by a search with the engine,
// playing both hands the way the driver's takeTurn does.
import { test, expect } from './support/arcade.js';
import { deal } from './support/dominoes-deck.js';
import game from './drivers/dominoes.js';
import home from './drivers/home.js';

// The first player holds the double six and so starts. Two turns later the line runs from a 3 to a 4, and the second player holds the 3–4.
const OPEN = { first: '66 64 01 02 03 04 05', second: '63 34 12 13 14 15 11' };
// The second player holds no six, and the first two tiles in the boneyard are the 0–0, which will not fit, and the 5–6, which will.
const STUCK = { first: '66 12 13 14 15 23 24', second: '01 02 03 04 05 11 22', boneyard: '00 56' };
// The first player holds every six, so the second can never follow the double six.
const SIXES = { first: '66 56 46 36 26 16 06', second: '01 02 03 04 05 11 22' };
// Found by search. How each round goes when every turn is the driver's takeTurn:
const QUICK = { first: '02 24 44 23 01 56 26', second: '35 11 14 46 55 45 22' }; // the second player goes out. 11 dots are left.
const BLOCKED = { first: '45 23 13 04 05 34 26', second: '06 66 36 44 16 56 15', boneyard: '03 22 00 11 14 24 55 46 33 01 25 12 35 02' }; // nobody can move: 11 dots against 19
const TIED = { first: '23 66 02 36 56 25 12', second: '14 15 13 00 06 01 05', boneyard: '55 11 44 24 33 35 45 46 16 03 22 34 26 04' }; // nobody can move: 17 dots each
// Found by search. The first player passes five times, never twice running, and the second goes out. 31 dots are left.
const PASSES = { first: '15 25 33 23 16 45 00', second: '12 05 22 34 26 04 35', boneyard: '06 01 36 55 03 66 11 46 14 56 44 24 02 13' };
const BIG = { first: '45 01 14 02 05 46 13', second: '34 16 03 12 55 22 35', boneyard: '04 36 66 44 25 11 00 24 06 23 26 56 33 15' }; // the first player goes out. 55 dots are left.
// Against the computer at Smart, with every random number it uses set to a half:
const YOU_WIN = { first: '13 01 02 36 05 06 12', second: '14 56 26 55 33 35 46', boneyard: '16 04 00 23 44 66 15 11 22 03 25 34 24 45' }; // 8 dots are left
const CPU_WINS = { first: '06 03 22 14 12 15 00', second: '24 45 44 13 05 23 11', boneyard: '66 01 35 04 26 02 56 55 33 16 34 46 25 36' }; // 29 dots are left

const BLUE = 'rgb(31, 111, 255)';
const RED = 'rgb(255, 45, 85)';

/** Stops the page's clock, so the test moves time on by hand. */
const holdTime = async (page) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
};

/** Opens Dominoes and starts a game for that many people with these tiles. */
const begin = async (page, press, hands, people = 2, how) => {
  await deal(page, hands, how);
  await press(game.tile);
  await press(game.start[people]);
};

/** Two people play the round out, each turn taken as the driver takes it, until the card at its end is up. */
const playOut = async (page, press) => {
  for (let turn = 0; turn < 80; turn++) {
    if (await page.locator(game.round.card).isVisible()) return;
    await press(game.ready);
    await game.takeTurn(page, press);
  }
  throw new Error('the round did not end');
};

/** One person plays the round out against the computer, with the clock moved on by hand. */
const playOutSolo = async (page, press) => {
  for (let turn = 0; turn < 80; turn++) {
    for (let wait = 0; wait < 200 && !(await page.locator(game.round.card).isVisible()) && (await page.locator(game.status).textContent()) !== 'Your turn'; wait++) await page.clock.runFor(250);
    if (await page.locator(game.round.card).isVisible()) return;
    await game.takeTurn(page, press);
  }
  throw new Error('the round did not end');
};

test('a demo plays behind the menu between Blue and Red, and keeps no score', async ({ page, arcade, press }) => {
  await holdTime(page);
  await press(game.tile);
  expect(await game.names(page)).toEqual(['Blue', 'Red']);
  await page.clock.runFor(2000);
  expect(await game.chainLength(page)).toBeGreaterThan(0);

  // A demo round ends within a minute or two. Nothing is scored, no card comes up, and the next round is dealt.
  for (let wait = 0; wait < 600 && (await page.locator(game.status).textContent()) !== 'Round over'; wait++) await page.clock.runFor(500);
  await expect(page.locator(game.status)).toHaveText('Round over');
  expect(await game.chips(page)).toMatchObject({ 0: '0', 2: '0' });
  await expect(page.locator(game.round.card)).toBeHidden();
  await page.clock.runFor(2500);
  await expect(page.locator(game.status)).not.toHaveText('Round over');
  expect(await game.line(page)).toBe('empty');
  await expect(page.locator(game.menu)).toBeVisible();
  await expect(page.locator(game.resume)).toBeHidden();
});

test('the menu offers a CPU level and a target, and the top bar opens the rules', async ({ page, arcade, press }) => {
  await press(game.tile);
  await expect(page.locator(`${game.menu} [data-opt="level"] button`)).toHaveText(['Easy', 'Smart']);
  await expect(page.locator(`${game.menu} [data-opt="target"] button`)).toHaveText(['50', '100', '150']);
  await expect(page.locator(game.option('level', 1))).toHaveClass(/on/);
  await expect(page.locator(game.option('target', 1))).toHaveClass(/on/);

  await press(game.start[1]);
  await expect(page.locator(game.undo)).toBeHidden();
  await press(game.barRules);
  await expect(page.locator(`${game.rules.overlay} li`)).toHaveCount(7);
  await press(game.rules.close);
  await expect(page.locator(game.rules.overlay)).toBeHidden();
});

test('seven tiles each, and whoever holds the highest double goes first', async ({ page, arcade, press }) => {
  await holdTime(page);
  await begin(page, press, OPEN, 1);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  await expect(page.locator(game.hint)).toHaveText('You hold the highest tile and go first');
  expect(await game.names(page)).toEqual(['You', 'CPU']);
  expect(await game.chips(page)).toEqual(['0', '14', '0']);
  expect(await game.hand(page)).toBe('6-6 4-6 0-1 0-2 0-3 0-4 0-5');
  await expect(page.locator(game.theirs)).toHaveText('CPU · 7 tiles');
  await expect(page.locator(game.theirTiles)).toHaveCount(7);
  // Any tile may start the line, and the table says so.
  await expect(page.locator(game.fitting)).toHaveCount(7);
  await expect(page.locator(game.tableText)).toHaveText('Play any tile to start');

  // The same tiles the other way round: the computer starts, after a moment's thought.
  await game.toMenu(page, press);
  await deal(page, { first: OPEN.second, second: OPEN.first });
  await press(game.start[1]);
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  await expect(page.locator(game.hint)).toHaveText('CPU holds the highest tile and goes first');
  await expect(page.locator(game.tableText)).toHaveCount(0);
  expect(await game.chainLength(page)).toBe(0);
  await page.clock.runFor(600);
  expect(await game.chainLength(page)).toBe(0);
  await page.clock.runFor(200);
  expect(await game.chainLength(page)).toBe(1);
  await expect(page.locator(game.status)).toHaveText('Your turn');
  await expect(page.locator(game.theirs)).toHaveText('CPU · 6 tiles');
});

test('a tile that fits lifts, and one that does not is dull and shakes when it is tapped', async ({ page, arcade, press }) => {
  await begin(page, press, OPEN);
  await press(game.ready);
  await press(game.tileOf(6, 6));
  expect(await game.line(page)).toBe('6–6');

  await press(game.ready);
  await expect(page.locator(game.status)).toHaveText("Player 2's turn");
  await expect(page.locator(game.hint)).toHaveText('Player 1 played 6–6');
  await expect(page.locator(game.fitting)).toHaveCount(1);
  await expect(page.locator(game.dull)).toHaveCount(6);
  await expect(page.locator(game.tileOf(3, 6))).toHaveClass(/fits/);

  await press(game.tileOf(1, 2));
  await expect(page.locator(game.shaken)).toHaveCount(1);
  expect(await game.line(page)).toBe('6–6');
  expect(await game.handSize(page)).toBe(7);
  await expect(page.locator(game.status)).toHaveText("Player 2's turn");

  // The tile is turned to match: the 3–6 goes down with its 6 against the double.
  await press(game.tileOf(3, 6));
  expect(await game.line(page)).toBe('3–6, 6–6');
  await expect(page.locator(game.theirs)).toHaveText('Player 2 · 6 tiles');
});

test('a tile that fits both ends asks which end, and goes where it is told', async ({ page, arcade, press }) => {
  for (const [side, line] of [['R', '3–6, 6–6, 6–4, 4–3'], ['L', '4–3, 3–6, 6–6, 6–4']]) {
    await begin(page, press, OPEN);
    for (const tile of [[6, 6], [3, 6], [4, 6]]) {
      await press(game.ready);
      await press(game.tileOf(...tile));
    }
    await press(game.ready);
    expect(await game.line(page)).toBe('3–6, 6–6, 6–4');

    // Nothing is played until an end is chosen.
    await press(game.tileOf(3, 4));
    await expect(page.locator(game.picked)).toHaveCount(1);
    await expect(page.locator(game.hint)).toHaveText('This tile fits both ends. Pick a number.');
    await expect(page.locator(game.side('L'))).toHaveText('Play on the 3');
    await expect(page.locator(game.side('R'))).toHaveText('Play on the 4');
    expect(await game.chainLength(page)).toBe(3);

    // A second tap on the tile puts it back.
    await press(game.tileOf(3, 4));
    await expect(page.locator(game.picked)).toHaveCount(0);
    await expect(page.locator(game.side('L'))).toHaveCount(0);

    await press(game.tileOf(3, 4));
    await press(game.side(side));
    expect(await game.line(page)).toBe(line);
    await page.goBack();
    await press(game.home);
  }
});

test('with no tile that fits, the player draws from the boneyard until one does', async ({ page, arcade, press }) => {
  await begin(page, press, STUCK);
  await press(game.ready);
  await press(game.tileOf(6, 6));
  await press(game.ready);

  await expect(page.locator(game.fitting)).toHaveCount(0);
  await expect(page.locator(game.hint)).toHaveText('No tile fits. Draw from the boneyard.');
  await expect(page.locator(game.draw)).toHaveText('Draw a tile (14 left)');
  await expect(page.locator(game.pass)).toHaveCount(0);

  // The first tile drawn does not fit either.
  await press(game.draw);
  expect(await game.hand(page)).toBe('0-1 0-2 0-3 0-4 0-5 1-1 2-2 0-0');
  expect((await game.chips(page))[1]).toBe('13');
  await expect(page.locator(game.draw)).toHaveText('Draw a tile (13 left)');

  // The second does, so there is nothing more to draw.
  await press(game.draw);
  expect(await game.handSize(page)).toBe(9);
  await expect(page.locator(game.draw)).toHaveCount(0);
  await expect(page.locator(game.fitting)).toHaveCount(1);
  await press(game.tileOf(5, 6));
  expect(await game.line(page)).toBe('5–6, 6–6');
  await expect(page.locator(game.hint)).toHaveText('Player 2 drew 2 and played 5–6');
  await expect(page.locator(game.theirs)).toHaveText('Player 2 · 8 tiles');

  // The count of tiles drawn belongs to that turn alone.
  await press(game.ready);
  await press(game.tileOf(1, 5));
  expect(await game.line(page)).toBe('1–5, 5–6, 6–6');
  await expect(page.locator(game.hint)).toHaveText('Player 1 played 1–5');
});

test('with no tile that fits and nothing left to draw, the player passes', async ({ page, arcade, press }) => {
  await begin(page, press, SIXES);
  await press(game.ready);
  await press(game.tileOf(6, 6));
  await press(game.ready);
  for (let left = 14; left > 0; left--) {
    await expect(page.locator(game.draw)).toHaveText(`Draw a tile (${left} left)`);
    await press(game.draw);
  }
  expect(await game.handSize(page)).toBe(21);
  expect((await game.chips(page))[1]).toBe('0');
  await expect(page.locator(game.draw)).toHaveCount(0);
  await expect(page.locator(game.hint)).toHaveText('No tile fits and the boneyard is empty.');

  await press(game.pass);
  await expect(page.locator(game.handoffTitle)).toHaveText("Player 1's turn");
  await expect(page.locator(game.hint)).toHaveText('Player 2 drew 14 and passed (no moves)');
  expect(await game.line(page)).toBe('6–6');
});

test('a pass does not end the round while the other player can still move', async ({ page, arcade, press }) => {
  await begin(page, press, PASSES);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText('Player 2 wins the round!');
  await expect(page.locator(game.round.text)).toHaveText('Domino! Player 2 played the last tile.');
  await expect(page.locator(game.round.points)).toHaveText("+31 points: the dots left in Player 1's hand");
  expect(await game.dotsLeft(page)).toBe(31);
});

test("playing the last tile wins the round and scores the dots left in the other hand", async ({ page, arcade, press }) => {
  await begin(page, press, QUICK);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText('Player 2 wins the round!');
  await expect(page.locator(game.round.title)).toHaveCSS('color', RED);
  await expect(page.locator(game.round.text)).toHaveText('Domino! Player 2 played the last tile.');
  await expect(page.locator(game.round.points)).toHaveText("+11 points: the dots left in Player 1's hand");
  await expect(page.locator(game.round.leftover)).toHaveCount(1);
  expect(await game.dotsLeft(page)).toBe(11);
  await expect(page.locator(game.round.score)).toHaveText('Player 1 0 · Player 2 11 · playing to 100');
  await expect(page.locator(game.round.next)).toHaveText('Next round');
  await expect(page.locator(game.status)).toHaveText('Round over');
  expect(await game.chips(page)).toEqual(['0', '14', '11']);

  // The next round is a new deal. The score carries on.
  await deal(page, OPEN);
  await press(game.round.next);
  await expect(page.locator(game.round.card)).toBeHidden();
  await expect(page.locator(game.handoffTitle)).toHaveText("Player 1's turn");
  expect(await game.line(page)).toBe('empty');
  expect(await game.chips(page)).toEqual(['0', '14', '11']);
  await press(game.ready);
  expect(await game.hand(page)).toBe('6-6 4-6 0-1 0-2 0-3 0-4 0-5');
});

test('a blocked round goes to the hand with fewer dots', async ({ page, arcade, press }) => {
  await begin(page, press, BLOCKED);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText('Player 1 wins the round!');
  await expect(page.locator(game.round.title)).toHaveCSS('color', BLUE);
  await expect(page.locator(game.round.text)).toHaveText('Nobody could move, so the hand with fewer dots wins.');
  await expect(page.locator(game.round.points)).toHaveText("+19 points: the dots left in Player 2's hand");
  await expect(page.locator(game.round.leftover)).toHaveCount(3);
  expect(await game.dotsLeft(page)).toBe(19);
  expect(await game.chips(page)).toEqual(['19', '0', '0']);
  // It ended on the second pass in a row, which was Player 1's.
  await expect(page.locator(game.hint)).toHaveText('Player 1 passed (no moves)');
});

test('a blocked round with the same dots in each hand is a tie, and nobody scores', async ({ page, arcade, press }) => {
  await begin(page, press, TIED);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText("Blocked: it's a tie");
  await expect(page.locator(game.round.text)).toHaveText('Nobody could move, so the hand with fewer dots wins.');
  await expect(page.locator(game.round.points)).toHaveText('Both hands had the same dots. No points this round.');
  await expect(page.locator(game.round.leftover)).toHaveCount(0);
  await expect(page.locator(game.round.score)).toHaveText('Player 1 0 · Player 2 0 · playing to 100');
  expect(await game.chips(page)).toEqual(['0', '0', '0']);
  await expect(page.locator(game.round.next)).toHaveText('Next round');
});

test('against the computer the card says You and CPU', async ({ page, arcade, press }) => {
  await holdTime(page);
  await begin(page, press, YOU_WIN, 1, { steady: true });
  await playOutSolo(page, press);
  await expect(page.locator(game.round.title)).toHaveText('You win the round!');
  await expect(page.locator(game.round.title)).toHaveCSS('color', BLUE);
  await expect(page.locator(game.round.text)).toHaveText('Domino! You played the last tile.');
  await expect(page.locator(game.round.points)).toHaveText("+8 points: the dots left in CPU's hand");
  expect(await game.dotsLeft(page)).toBe(8);
  await expect(page.locator(game.round.score)).toHaveText('You 8 · CPU 0 · playing to 100');

  await deal(page, CPU_WINS, { steady: true });
  await press(game.round.next);
  await playOutSolo(page, press);
  await expect(page.locator(game.round.title)).toHaveText('CPU wins the round');
  await expect(page.locator(game.round.title)).toHaveCSS('color', RED);
  await expect(page.locator(game.round.text)).toHaveText('Domino! CPU played the last tile.');
  await expect(page.locator(game.round.points)).toHaveText('+29 points: the dots left in your hand');
  expect(await game.dotsLeft(page)).toBe(29);
  await expect(page.locator(game.round.score)).toHaveText('You 8 · CPU 29 · playing to 100');
  expect(await game.chips(page)).toMatchObject({ 0: '8', 2: '29' });
});

test('the first to the target wins the match, and a finished match is not one to resume', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('target', 0));
  await press(game.home);
  await begin(page, press, BIG);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText('Player 1 wins the match!');
  await expect(page.locator(game.round.points)).toHaveText("+55 points: the dots left in Player 2's hand");
  expect(await game.dotsLeft(page)).toBe(55);
  await expect(page.locator(game.round.score)).toHaveText('Player 1 55 · Player 2 0 · playing to 50');
  await expect(page.locator(game.round.next)).toHaveText('New game');

  await press(game.round.menu);
  await expect(page.locator(game.menu)).toBeVisible();
  await expect(page.locator(game.resume)).toBeHidden();
  await press(game.home);
  await expect(page.locator(home.unfinished)).toBeHidden();
});

test('the same round does not end a match with a higher target, and a new match starts from nothing', async ({ page, arcade, press }) => {
  await begin(page, press, BIG);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText('Player 1 wins the round!');
  await expect(page.locator(game.round.score)).toHaveText('Player 1 55 · Player 2 0 · playing to 100');

  // The second round takes the score past 100.
  await deal(page, BIG);
  await press(game.round.next);
  await playOut(page, press);
  await expect(page.locator(game.round.title)).toHaveText('Player 1 wins the match!');
  await expect(page.locator(game.round.score)).toHaveText('Player 1 110 · Player 2 0 · playing to 100');

  await deal(page, OPEN);
  await press(game.round.next);
  await expect(page.locator(game.round.card)).toBeHidden();
  await expect(page.locator(game.handoff)).toBeVisible();
  expect(await game.chips(page)).toEqual(['0', '14', '0']);
});

test("a round's card comes back after the menu and after a trip home, and the menu's target is the one it shows", async ({ page, arcade, press }) => {
  await begin(page, press, QUICK);
  await playOut(page, press);
  await press(game.round.menu);
  await expect(page.locator(game.menu)).toBeVisible();
  await expect(page.locator(game.round.card)).toBeHidden();
  await press(game.resume);
  await expect(page.locator(game.round.title)).toHaveText('Player 2 wins the round!');

  // Back steps out through the menu. From home, the game is still on its card.
  await page.goBack();
  await expect(page.locator(game.menu)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await press(game.tile);
  await press(game.option('target', 2));
  await press(game.resume);
  await expect(page.locator(game.round.title)).toHaveText('Player 2 wins the round!');
  await expect(page.locator(game.round.points)).toHaveText("+11 points: the dots left in Player 1's hand");
  expect(await game.dotsLeft(page)).toBe(11);
  await expect(page.locator(game.round.score)).toHaveText('Player 1 0 · Player 2 11 · playing to 150');

  await deal(page, OPEN);
  await press(game.round.next);
  await expect(page.locator(game.round.card)).toBeHidden();
  expect(await game.chips(page)).toEqual(['0', '14', '11']);
});

test("two players never see each other's hand", async ({ page, arcade, press }) => {
  await begin(page, press, OPEN);
  // Behind the card every tile is face down.
  await expect(page.locator(game.handoffTitle)).toHaveText("Player 1's turn");
  await expect(page.locator(game.handoffTitle)).toHaveCSS('color', BLUE);
  await expect(page.locator(game.status)).toHaveText('Pass the phone');
  await expect(page.locator(game.faceUp)).toHaveCount(0);
  await expect(page.locator(game.faceDown)).toHaveCount(7);
  await expect(page.locator(game.theirs)).toHaveText('Player 2 · 7 tiles');

  await press(game.ready);
  await expect(page.locator(game.handoff)).toBeHidden();
  expect(await game.hand(page)).toBe('6-6 4-6 0-1 0-2 0-3 0-4 0-5');
  await expect(page.locator(game.faceDown)).toHaveCount(0);

  // The moment a tile is played the hands swap, face down, behind the next card.
  await press(game.tileOf(6, 6));
  await expect(page.locator(game.handoffTitle)).toHaveText("Player 2's turn");
  await expect(page.locator(game.handoffTitle)).toHaveCSS('color', RED);
  await expect(page.locator(game.faceUp)).toHaveCount(0);
  await expect(page.locator(game.faceDown)).toHaveCount(7);
  await expect(page.locator(game.theirs)).toHaveText('Player 1 · 6 tiles');

  await press(game.ready);
  expect(await game.hand(page)).toBe('3-6 3-4 1-2 1-3 1-4 1-5 1-1');
});

test('a hand that was face up is face down again when two players come back to the game', async ({ page, arcade, press }) => {
  await begin(page, press, OPEN);
  await press(game.ready);
  await press(game.tileOf(6, 6));
  await press(game.ready);
  const hand = await game.hand(page);
  expect(hand).toBe('3-6 3-4 1-2 1-3 1-4 1-5 1-1');

  // A look at the menu and straight back changes nothing: the same player still holds the phone.
  await game.toMenu(page, press);
  await press(game.resume);
  await expect(page.locator(game.handoff)).toBeHidden();
  expect(await game.hand(page)).toBe(hand);

  // After a trip home, anyone may be holding it.
  await game.toMenu(page, press);
  await press(game.home);
  await press(home.again(game));
  await expect(page.locator(game.handoffTitle)).toHaveText("Player 2's turn");
  await expect(page.locator(game.faceUp)).toHaveCount(0);
  await expect(page.locator(game.faceDown)).toHaveCount(7);
  await press(game.ready);
  expect(await game.hand(page)).toBe(hand);
  expect(await game.line(page)).toBe('6–6');

  // The same when an option moves at the menu, which starts the game again from where it was.
  await game.toMenu(page, press);
  await press(game.option('level', 0));
  await press(game.resume);
  await expect(page.locator(game.handoff)).toBeVisible();
  await expect(page.locator(game.faceUp)).toHaveCount(0);
});

test('a game against the computer comes back as it was left, and the computer carries on', async ({ page, arcade, press }) => {
  await holdTime(page);
  await begin(page, press, STUCK, 1);
  await press(game.tileOf(6, 6));
  // The computer has no six. Leave while it is still drawing.
  await page.clock.runFor(800);
  await expect(page.locator(game.hint)).toHaveText('CPU is drawing…');
  await expect(page.locator(game.theirs)).toHaveText('CPU · 8 tiles');
  const before = await game.position(page);

  await game.toMenu(page, press);
  await page.clock.runFor(5000);
  await press(game.home);
  await page.clock.runFor(5000);
  await press(game.tile);
  await expect(page.locator(game.theirs)).toHaveText('CPU · 8 tiles');
  await press(game.resume);
  expect(await game.position(page)).toBe(before);
  expect((await game.chips(page))[1]).toBe('13');

  // It draws the tile that fits and plays it.
  await page.clock.runFor(1500);
  expect(await game.line(page)).toBe('5–6, 6–6');
  await expect(page.locator(game.hint)).toHaveText('CPU drew 2 and played 5–6');
  await expect(page.locator(game.status)).toHaveText('Your turn');
});

test('the table and the hand are drawn again when the screen changes size', async ({ page, arcade, press }) => {
  await begin(page, press, OPEN);
  await press(game.ready);
  await press(game.tileOf(6, 6));
  await press(game.ready);
  expect(await game.tableFits(page)).toBe(true);
  expect(await game.rowsInHand(page)).toBe(1);

  // Shorter: the table has less room, and the line is drawn to fit it.
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width, height: height - 130 });
  await expect.poll(() => game.tableFits(page)).toBe(true);
  expect(await game.chainLength(page)).toBe(1);

  // Narrower: the seven tiles shrink to stay in one row.
  await page.setViewportSize({ width: 300, height: height - 130 });
  await expect.poll(() => game.tableFits(page)).toBe(true);
  await expect.poll(() => game.rowsInHand(page)).toBe(1);
  await expect(page.locator(game.faceUp)).toHaveCount(7);
});
