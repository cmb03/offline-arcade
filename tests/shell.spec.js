// The screens the shell draws around a game built on the app contract: the
// menu card, the top bar and the rules. Checked with the fixture games in
// tests/fixtures/games, opened from the real home screen of the real shell.
import { test as base, expect } from '@playwright/test';
import { TEST_ARCADE_URL } from './support/test-arcade.js';
import { repaints, setHidden } from './support/leaks.js';
import { turns, loop, full, countTones } from './drivers/fixtures.js';
import home from './drivers/home.js';
import { steadyReloads } from './support/storage.js';

const test = base.extend({
  /** The page, with reloads guarded against a browser fault (see support/storage.js). */
  page: async ({ page }, use, testInfo) => {
    steadyReloads(page, testInfo);
    await use(page);
  },
  /** Opens the test arcade. The test fails if anything is logged as an error. */
  arcade: async ({ page }, use) => {
    const problems = [];
    page.on('console', (msg) => msg.type() === 'error' && problems.push(msg.text()));
    page.on('pageerror', (err) => problems.push(err.message));
    await page.goto(TEST_ARCADE_URL);
    await use({ problems });
    expect(problems, 'no console or page errors').toEqual([]);
  },
  press: async ({ page, hasTouch }, use) => {
    await use((selector) => (hasTouch ? page.locator(selector).tap() : page.locator(selector).click()));
  },
});

/** How many entries the arcade has put on top of the page's own history entry. */
const entries = (page) => page.evaluate(() => history.state?.arcade ?? 0);

// The same three flows tests/smoke.spec.js runs on every real game.

test('a game opens to its menu and goes back home', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(home.screen)).toBeHidden();
  await expect(page.locator(`${turns.menu} h1`)).toHaveText(turns.name);
  await expect(page.locator(turns.resume)).toBeHidden();

  await press(turns.rules.open);
  await expect(page.locator(turns.rules.overlay)).toBeVisible();
  await expect(page.locator(`${turns.rules.overlay} li`)).toHaveCount(2);
  await press(turns.rules.close);
  await expect(page.locator(turns.rules.overlay)).toBeHidden();

  await press(turns.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(turns.menu)).toBeHidden();
  await expect(page.locator(turns.root)).toBeHidden();
});

test('one player: play, undo, then menu, resume and home', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  await expect(page.locator(turns.menu)).toBeHidden();
  await expect(page.locator(turns.title)).toHaveText(turns.name);
  expect(await turns.humans(page)).toBe('1');

  // Undo is off until there is a move, then takes back the move and its reply.
  await expect(page.locator(turns.undo)).toBeDisabled();
  await press(turns.cell(2));
  await expect(page.locator(turns.undo)).toBeEnabled();
  await expect.poll(() => turns.cells(page)).toBe('R-P--');
  await press(turns.undo);
  expect(await turns.cells(page)).toBe('-----');
  await expect(page.locator(turns.undo)).toBeDisabled();

  await press(turns.cell(4));
  await expect.poll(() => turns.cells(page)).toBe('R---P');
  await turns.toMenu(page, press);
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.resume)).toBeVisible();
  await press(turns.resume);
  await expect(page.locator(turns.menu)).toBeHidden();
  expect(await turns.cells(page)).toBe('R---P');

  await turns.toMenu(page, press);
  await press(turns.home);
  await expect(page.locator(home.screen)).toBeVisible();
});

test('two players share one screen', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[2]);
  await expect(page.locator(turns.menu)).toBeHidden();
  expect(await turns.humans(page)).toBe('2');
});

test('a game is told who sits where', async ({ page, arcade, press }) => {
  // The demo behind the menu is the computer against itself.
  await press(turns.tile);
  await expect.poll(() => turns.seats(page)).toBe('cpu:Player 1, cpu:Player 2');
  // One person: they are "You", and the one opponent is "CPU".
  await press(turns.start[1]);
  expect(await turns.seats(page)).toBe('human:You, cpu:CPU');
  // Two people are known by their sides. This game names none, so the shell numbers them.
  await turns.toMenu(page, press);
  await press(turns.start[2]);
  expect(await turns.seats(page)).toBe('human:Player 1, human:Player 2');
});

test("a game's own Rules button opens the rules, and the game waits behind them", async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  await expect.poll(() => turns.ticks(page)).toBeGreaterThan(0);
  await press(turns.ownRules);
  await expect(page.locator(turns.rules.overlay)).toBeVisible();
  const ticks = await turns.ticks(page);
  await repaints(page, 20);
  expect(await turns.ticks(page)).toBe(ticks);

  // Back closes the rules and nothing else.
  await page.goBack();
  await expect(page.locator(turns.rules.overlay)).toBeHidden();
  await expect(page.locator(turns.menu)).toBeHidden();
  await expect.poll(() => turns.ticks(page)).toBeGreaterThan(ticks);
  expect(await entries(page)).toBe(2);
});

test('a new game starts on the two start notes, and Resume does not play them again', async ({ page, arcade, press }) => {
  const tones = await countTones(page);
  await press(loop.tile); // this game makes no sound of its own
  await press(loop.start[1]);
  await expect.poll(tones).toBe(2);
  await loop.toMenu(page, press);
  await press(loop.resume);
  await expect(page.locator(loop.menu)).toBeHidden();
  expect(await tones()).toBe(2);
});

test('a tap or a key inside a game wakes the sound, which a phone may put to sleep in the background', async ({ page, press }) => {
  // The page's sound, stood in for by one that counts how often it is woken.
  await page.addInitScript(() => {
    window.__woken = 0;
    window.AudioContext = class {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      constructor() {
        window.__sound = this;
      }
      resume() {
        this.state = 'running';
        window.__woken++;
        return Promise.resolve();
      }
      createOscillator() {
        return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
    };
  });
  await page.goto(TEST_ARCADE_URL);
  const woken = () => page.evaluate(() => window.__woken);
  const sleep = () => page.evaluate(() => (window.__sound.state = 'suspended'));

  await press(turns.tile);
  await press(turns.start[1]);
  expect(await woken()).toBe(1);

  await sleep();
  await press(turns.cell(3));
  expect(await woken()).toBe(2);

  await sleep();
  await page.keyboard.press('1');
  expect(await woken()).toBe(3);

  // The menu is the shell's own screen over the game: a tap there wakes it too.
  await turns.toMenu(page, press);
  await sleep();
  await press(turns.resume);
  expect(await woken()).toBe(4);

  // Sound that is awake is left alone.
  await press(turns.cell(1));
  expect(await woken()).toBe(4);
});

// The clock, the result card, and what a game stores.

/** Stops the page's clock, so the test moves time on by hand. */
const holdTime = async (page) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
};

/** Fills the fixture's board: three moves, each answered. */
const fill = async (page, press) => {
  for (const [cell, after] of [[0, 'PR---'], [2, 'PRPR-'], [4, 'PRPRP']]) {
    await press(turns.cell(cell));
    await expect.poll(() => turns.cells(page)).toBe(after);
  }
};

test('the shell counts the seconds of play, not the time behind the menu or the rules', async ({ page, arcade, press }) => {
  await holdTime(page);
  await press(turns.tile);
  await press(turns.start[2]);
  expect(await turns.clock(page)).toBe(0);
  await page.clock.runFor(3000);
  expect(await turns.clock(page)).toBe(3);

  // Behind the menu the clock stands still, even when an option moves and the game is started again from its save.
  await turns.toMenu(page, press);
  await page.clock.runFor(5000);
  await press(turns.option('level', 0));
  await press(turns.resume);
  expect(await turns.level(page)).toBe('0');
  expect(await turns.clock(page)).toBe(3);

  // The same behind the rules. Part of a second is not lost by the wait.
  await page.clock.runFor(1600);
  expect(await turns.clock(page)).toBe(4);
  await press(turns.ownRules);
  await page.clock.runFor(5000);
  await press(turns.rules.close);
  expect(await turns.clock(page)).toBe(4);
  await page.clock.runFor(500);
  expect(await turns.clock(page)).toBe(5);

  // The count is kept with the game. Leave, come back, and it carries on.
  await turns.toMenu(page, press);
  await press(turns.home);
  await press(turns.tile);
  await press(turns.resume);
  expect(await turns.clock(page)).toBe(5);
  await page.clock.runFor(1000);
  expect(await turns.clock(page)).toBe(6);
});

test('a game that says it is over gets the result card: another game, or the menu', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await expect(page.locator(turns.filled)).toHaveText('Boards filled: 0');
  await press(turns.start[2]);
  await fill(page, press);
  await expect(page.locator(turns.result.card)).toBeVisible();
  await expect(page.locator(turns.result.title)).toHaveText('Full');
  await expect(page.locator(turns.result.text)).toHaveText(/^5 moves in \d+ s$/);
  await expect(page.locator(turns.result.note)).toHaveText('A note from the fixture.');
  await expect(page.locator(turns.result.again)).toHaveText('New game');

  // Another game: a fresh board, for the same number of people.
  await press(turns.result.again);
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  expect(await turns.cells(page)).toBe('-----');
  expect(await turns.humans(page)).toBe('2');
  expect(await turns.clock(page)).toBe(0);

  // Or the menu. A finished game is not one to resume, and what the game stored is on the card.
  await fill(page, press);
  await press(turns.result.menu);
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await expect(page.locator(turns.resume)).toBeHidden();
  await expect(page.locator(turns.filled)).toHaveText('Boards filled: 2');

  // What a game stores is still there after a reload.
  await page.reload();
  await press(turns.tile);
  await expect(page.locator(turns.filled)).toHaveText('Boards filled: 2');
});

test('Back from the result card goes to the menu, then home', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  await fill(page, press);
  await expect(page.locator(turns.result.card)).toBeVisible();
  await page.goBack();
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  expect(await entries(page)).toBe(0);
});

test('a demo that reaches the end shows no result and stores nothing', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await expect(page.locator(turns.status)).toHaveText('Full');
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await press(turns.home);
  await press(turns.tile);
  await expect(page.locator(turns.filled)).toHaveText('Boards filled: 0');
});

// The two cards a game can ask for while it is still going: one to pass the phone, one for the end of a round.

test('a game can cover itself while the phone changes hands, and waits until the next player is ready', async ({ page, arcade, press }) => {
  await holdTime(page);
  await press(turns.tile);
  await press(turns.start[2]);
  await page.clock.runFor(300);
  await press(turns.handOver);
  await expect(page.locator(turns.pass.card)).toBeVisible();
  await expect(page.locator(turns.pass.title)).toHaveText("Player 2's turn");
  await expect(page.locator(turns.pass.title)).toHaveCSS('color', 'rgb(255, 45, 85)');
  await expect(page.locator(turns.pass.text)).toHaveText('Pass the phone. No peeking at the other hand!');

  // Behind the card the game stands still: its timers do not run and keys do not reach it.
  const ticks = await turns.ticks(page);
  await page.clock.runFor(2000);
  await page.keyboard.press('1');
  expect(await turns.ticks(page)).toBe(ticks);
  expect(await turns.cells(page)).toBe('-----');
  expect(await turns.passed(page)).toBe(0);

  // "I'm ready" takes the card down, tells the game once, and lets it run.
  await press(turns.pass.ready);
  await expect(page.locator(turns.pass.card)).toHaveCount(0);
  expect(await turns.passed(page)).toBe(1);
  await page.clock.runFor(500);
  expect(await turns.ticks(page)).toBe(ticks + 5);
  await page.keyboard.press('1');
  expect(await turns.cells(page)).toBe('P----');
});

test('Back from that card goes to the menu, never to what it covers, and Resume puts the card back', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[2]);
  await press(turns.handOver);
  await expect(page.locator(turns.pass.card)).toBeVisible();

  await page.goBack();
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.pass.card)).toHaveCount(0);
  expect(await turns.passed(page)).toBe(0);

  await press(turns.resume);
  await expect(page.locator(turns.menu)).toBeHidden();
  await expect(page.locator(turns.pass.card)).toBeVisible();
  expect(await turns.passed(page)).toBe(0);
  await press(turns.pass.ready);
  expect(await turns.passed(page)).toBe(1);

  // A card that has been answered is gone for good.
  await page.goBack();
  await press(turns.resume);
  await expect(page.locator(turns.menu)).toBeHidden();
  await expect(page.locator(turns.pass.card)).toHaveCount(0);
  expect(await turns.passed(page)).toBe(1);

  await page.goBack();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  expect(await entries(page)).toBe(0);
});

test('a game can ask the player to pick one of a few things, and waits for the answer', async ({ page, arcade, press }) => {
  await holdTime(page);
  await press(turns.tile);
  await press(turns.start[1]);
  await press(turns.pick);
  await expect(page.locator(turns.choose.card)).toBeVisible();
  await expect(page.locator(turns.choose.title)).toHaveText('Pick a side');
  await expect(page.locator(turns.choose.text)).toHaveText('A line from the fixture.');
  await expect(page.locator(turns.choose.items)).toHaveText(['Left', 'Right']);
  await expect(page.locator(turns.choose.item(0))).toHaveAttribute('aria-label', 'Left');
  await expect(page.locator(turns.choose.item(1))).toHaveAttribute('aria-label', 'Right');
  await expect(page.locator(turns.choose.picture)).toHaveCount(1);

  // Behind the card the game stands still.
  const ticks = await turns.ticks(page);
  await page.clock.runFor(2000);
  await page.keyboard.press('1');
  expect(await turns.ticks(page)).toBe(ticks);
  expect(await turns.cells(page)).toBe('-----');
  expect(await turns.picks(page)).toBe(0);

  // A pick takes the card down and tells the game once which item it was.
  await press(turns.choose.item(1));
  await expect(page.locator(turns.choose.card)).toHaveCount(0);
  expect([await turns.picks(page), await turns.picked(page)]).toEqual([1, '1']);
  await page.clock.runFor(500);
  expect(await turns.ticks(page)).toBe(ticks + 5);

  // Cancel says so.
  await press(turns.pick);
  await press(turns.choose.cancel);
  await expect(page.locator(turns.choose.card)).toHaveCount(0);
  expect([await turns.picks(page), await turns.picked(page)]).toEqual([2, 'null']);
  await press(turns.pick);
  await press(turns.choose.item(0));
  expect([await turns.picks(page), await turns.picked(page)]).toEqual([3, '0']);

  // Back from the card goes to the menu, and Resume puts it back, still waiting.
  await press(turns.pick);
  await page.goBack();
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.choose.card)).toHaveCount(0);
  await press(turns.resume);
  await expect(page.locator(turns.choose.card)).toBeVisible();
  expect(await turns.picks(page)).toBe(3);
  await press(turns.choose.item(1));
  expect([await turns.picks(page), await turns.picked(page)]).toEqual([4, '1']);
});

test('a card goes with the game that put it up: a game started again or opened again is not covered or held', async ({ page, arcade, press }) => {
  await holdTime(page);
  await press(turns.tile);
  await press(turns.start[2]);

  // An option moves at the menu, so Resume starts the game again from its save.
  await press(turns.handOver);
  await page.goBack();
  await press(turns.option('level', 0));
  await press(turns.resume);
  expect(await turns.level(page)).toBe('0');
  const running = async () => {
    await expect(page.locator(turns.pass.card)).toHaveCount(0);
    await expect(page.locator(turns.result.card)).toHaveCount(0);
    const ticks = await turns.ticks(page);
    await page.clock.runFor(500);
    expect(await turns.ticks(page)).toBe(ticks + 5);
    expect(await turns.passed(page)).toBe(0);
  };
  await running();

  // The player goes home and comes back.
  await press(turns.roundOver);
  await page.goBack();
  await press(turns.home);
  await press(turns.tile);
  await press(turns.resume);
  await running();

  // A new game from the menu.
  await press(turns.handOver);
  await page.goBack();
  await press(turns.start[1]);
  await running();
});

test('a round that ends gets the result card with Next round, and the game carries on', async ({ page, arcade, press }) => {
  await holdTime(page);
  await press(turns.tile);
  await press(turns.start[1]);
  await press(turns.cell(0));
  await page.clock.runFor(300);
  expect(await turns.cells(page)).toBe('PR---');

  // The fixture asks for the pass card and then this one. A game has one card at a time: the newer.
  await press(turns.roundOver);
  await expect(page.locator(turns.result.card)).toBeVisible();
  await expect(page.locator(turns.pass.card)).toHaveCount(0);
  await expect(page.locator(turns.result.title)).toHaveText('Round over');
  await expect(page.locator(turns.result.title)).toHaveCSS('color', 'rgb(31, 111, 255)');
  await expect(page.locator(turns.result.text)).toHaveText('A line from the fixture.');
  await expect(page.locator(turns.result.points)).toHaveText('+3 points');
  await expect(page.locator(turns.result.picture)).toHaveCount(2);
  await expect(page.locator(turns.result.score)).toHaveText('Three to nil');
  await expect(page.locator(turns.result.note)).toHaveCount(0);
  await expect(page.locator(turns.result.again)).toHaveText('Next round');
  // A round's card waits for an answer. The fixture asks for a button that would put it away, and gets none.
  await expect(page.locator(turns.result.look)).toHaveCount(0);
  await expect(page.locator(`${turns.result.card} button`)).toHaveText(['Next round', 'Menu']);
  // The game waits behind it.
  const ticks = await turns.ticks(page);
  await page.clock.runFor(2000);
  expect(await turns.ticks(page)).toBe(ticks);

  // Menu: the game is still one to resume, and Resume goes back to the card.
  await press(turns.result.menu);
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await expect(page.locator(turns.resume)).toBeVisible();
  await press(turns.resume);
  await expect(page.locator(turns.result.card)).toBeVisible();
  expect(await turns.rounds(page)).toBe(0);

  // Next round: the game is told, and it is the same game, not a new one.
  await press(turns.result.again);
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await expect(page.locator(turns.pass.card)).toHaveCount(0);
  expect(await turns.rounds(page)).toBe(1);
  expect(await turns.passed(page)).toBe(0);
  expect(await turns.cells(page)).toBe('PR---');
  await page.clock.runFor(500);
  expect(await turns.ticks(page)).toBe(ticks + 5);
  await turns.toMenu(page, press);
  await expect(page.locator(turns.resume)).toBeVisible();
});

test('the card for a game that is over shows only what the game gave it', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  await fill(page, press);
  await expect(page.locator(turns.result.card)).toBeVisible();
  await expect(page.locator(turns.result.title)).not.toHaveAttribute('style');
  await expect(page.locator(turns.result.points)).toHaveCount(0);
  await expect(page.locator(turns.result.picture)).toHaveCount(0);
  await expect(page.locator(`${turns.result.card} .app-picture`)).toHaveCount(0);
  await expect(page.locator(`${turns.result.card} .sub`)).toHaveCount(1);
  await expect(page.locator(turns.result.look)).toHaveCount(0);
  await expect(page.locator(`${turns.result.card} button`)).toHaveText(['New game', 'Menu']);
});

test('a game can offer a look at how it ended: the card goes, the game stays, and a move taken back puts it in play again', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.option('wild', 1));
  await press(turns.start[1]);
  await fill(page, press);
  await expect(page.locator(turns.result.card)).toBeVisible();
  await expect(page.locator(`${turns.result.card} button`)).toHaveText(['New game', 'See the row', 'Menu']);

  // The card goes and the finished game is there to look at. It is still over: nothing to resume.
  await press(turns.result.look);
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await expect(page.locator(turns.root)).toBeVisible();
  await expect(page.locator(turns.status)).toHaveText('Full');
  expect(await turns.cells(page)).toBe('PRPRP');
  await turns.toMenu(page, press);
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.resume)).toBeHidden();

  // Looked at again, with the last move taken back: the game is in play, and the menu offers it.
  await press(turns.start[1]);
  await fill(page, press);
  await press(turns.result.look);
  await expect(page.locator(turns.undo)).toBeEnabled();
  await press(turns.undo);
  expect(await turns.cells(page)).toBe('PRPR-');
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  // In play again, so the menu holds it where it is, as it holds any game in play, rather than starting it again from its save.
  await expect.poll(() => turns.ticks(page)).toBeGreaterThan(5);
  const ticks = await turns.ticks(page);
  await turns.toMenu(page, press);
  await expect(page.locator(turns.resume)).toBeVisible();
  await press(turns.resume);
  expect(await turns.ticks(page)).toBeGreaterThanOrEqual(ticks);
  await turns.toMenu(page, press);
  await press(turns.home);
  await expect(page.locator(home.waiting)).toHaveText([turns.name]);
  await press(home.again({ id: 'turns' }));
  expect(await turns.cells(page)).toBe('PRPR-');

  // Ended a second time, it gets its card again. Back from a game being looked at goes to the menu.
  await press(turns.cell(4));
  await expect(page.locator(turns.result.card)).toBeVisible();
  await expect(page.locator(turns.result.card)).toHaveCount(1);
  await press(turns.result.look);
  await page.goBack();
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.resume)).toBeHidden();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(home.unfinished)).toBeHidden();
});

test('a demo is never covered by a card', async ({ page, arcade, press }) => {
  // The fixture's demo asks for both cards as it starts.
  await press(turns.tile);
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.status)).toHaveText('Full');
  await expect(page.locator(turns.pass.card)).toHaveCount(0);
  await expect(page.locator(turns.result.card)).toHaveCount(0);
  await expect(page.locator(turns.choose.card)).toHaveCount(0);
  expect(await turns.passed(page)).toBe(0);
  expect(await turns.rounds(page)).toBe(0);
  expect(await turns.picks(page)).toBe(0);
});

test('a game can watch the size of one of its parts', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  const row = await turns.rowWidth(page);
  await expect.poll(() => turns.rowTold(page)).toBe(row);
  const whole = await turns.widthTold(page);
  expect(whole).toBeGreaterThan(row);

  // The part changes size and the game does not: the game is told about the part.
  await turns.squeezeRow(page, row - 60);
  await expect.poll(() => turns.rowTold(page)).toBe(row - 60);
  expect(await turns.widthTold(page)).toBe(whole);
});

// What the menu promises.

test('a rule changed in the menu starts the demo again with that rule', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await expect.poll(() => turns.cells(page)).toMatch(/P/);
  expect(await turns.wild(page)).toBe('0');
  await press(turns.option('wild', 1));
  await expect.poll(() => turns.wild(page)).toBe('1');
  // It is still a demo: it plays by itself and there is nothing to resume.
  await expect.poll(() => turns.cells(page)).toMatch(/P/);
  await expect(page.locator(turns.resume)).toBeHidden();
  expect(await turns.seats(page)).toBe('cpu:Player 1, cpu:Player 2');
});

test('a demo plays behind the menu, silently, and is never the game to resume', async ({ page, arcade, press }) => {
  const tones = await countTones(page);
  await press(turns.tile);
  await expect(page.locator(turns.menu)).toBeVisible();
  // It plays by itself.
  await expect.poll(() => turns.cells(page)).toMatch(/P/);
  expect(await tones()).toBe(0);
  await expect(page.locator(turns.resume)).toBeHidden();

  // Leaving and coming back does not turn the demo into a saved game.
  await press(turns.home);
  await press(turns.tile);
  await expect(page.locator(turns.resume)).toBeHidden();

  // A real game starts clean, and is heard.
  await press(turns.start[1]);
  expect(await turns.cells(page)).toBe('-----');
  await press(turns.cell(0));
  await expect.poll(tones).toBeGreaterThan(0);
});

test('the menu holds the game still, and gives back a game that cannot save', async ({ page, arcade, press }) => {
  await press(loop.tile);
  await press(loop.start[1]);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(5);

  await loop.toMenu(page, press);
  expect(await loop.state(page)).toBe('paused');
  const frozen = await loop.frames(page);
  await repaints(page, 20);
  expect(await loop.frames(page)).toBe(frozen);

  await press(loop.resume);
  expect(await loop.state(page)).toBe('running');
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(frozen);
});

// Pause, for a game played in real time.

test('Esc and P pause a real-time game and resume it, and it stays paused when the player comes back to the page', async ({ page, arcade, press }) => {
  await press(loop.tile);
  // There is nothing to pause at a menu: the demo behind it plays on.
  await page.keyboard.press('p');
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  expect(await loop.state(page)).toBe('running');
  await press(loop.start[1]);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(3);
  // This game does not ask for the whole screen, so it keeps the shell's frame.
  expect((await page.locator(loop.root).boundingBox()).width).toBeLessThanOrEqual(560);
  // No other key pauses it.
  for (const key of ['a', 'Enter', ' ']) await page.keyboard.press(key);
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  expect(await loop.state(page)).toBe('running');

  for (const key of ['Escape', 'p']) {
    await page.keyboard.press(key);
    await expect(page.locator(loop.paused.card)).toBeVisible();
    expect(await loop.state(page)).toBe('paused');
    // This game says nothing about how it stands, so the card has no line.
    await expect(page.locator(loop.paused.line)).toHaveText('');
    const frozen = await loop.frames(page);
    await repaints(page, 20);
    expect(await loop.frames(page)).toBe(frozen);
    await page.keyboard.press(key);
    await expect(page.locator(loop.paused.card)).toHaveCount(0);
    expect(await loop.state(page)).toBe('running');
    await expect.poll(() => loop.frames(page)).toBeGreaterThan(frozen);
  }

  // Leaving the page pauses it, and coming back does not start it again. The rules close on the way.
  await press(loop.barRules);
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.locator(loop.paused.card)).toBeVisible();
  await expect(page.locator(loop.rules.overlay)).toHaveCount(0);
  expect(await loop.state(page)).toBe('paused');
  // Leaving again puts no second card up.
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.locator(loop.paused.card)).toHaveCount(1);
  await press(loop.paused.resume);
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  expect(await loop.state(page)).toBe('running');
});

test('from the Paused card: Restart starts again with the same players, Menu keeps the game, and Back goes to the menu', async ({ page, arcade, press }) => {
  await press(loop.tile);
  await press(loop.start[2]);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(60);

  await page.keyboard.press('p');
  await press(loop.paused.restart);
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  expect(await loop.frames(page)).toBeLessThan(60);
  expect(await loop.humans(page)).toBe('2');
  expect(await loop.state(page)).toBe('running');
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(3);

  // Menu: the game waits behind the menu, and Resume gives it back running, with no card.
  await page.keyboard.press('p');
  await press(loop.paused.menu);
  await expect(page.locator(loop.menu)).toBeVisible();
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  // The menu is not a place to pause from.
  await page.keyboard.press('p');
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  await expect.poll(() => entries(page)).toBe(1);
  expect(await loop.state(page)).toBe('paused');
  const frozen = await loop.frames(page);
  await press(loop.resume);
  await expect(page.locator(loop.menu)).toBeHidden();
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  expect(await loop.state(page)).toBe('running');
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(frozen);

  // Back from the card goes to the menu, and from there home.
  await page.keyboard.press('Escape');
  await expect(page.locator(loop.paused.card)).toBeVisible();
  expect(await entries(page)).toBe(2);
  await page.goBack();
  await expect(page.locator(loop.menu)).toBeVisible();
  await expect(page.locator(loop.paused.card)).toHaveCount(0);
  await expect(page.locator(loop.resume)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  expect(await entries(page)).toBe(0);
});

test('a turn-based game is not paused by a key or by leaving the page', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  for (const key of ['Escape', 'p']) {
    await page.keyboard.press(key);
    await expect(page.locator(turns.paused.card)).toHaveCount(0);
  }
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.locator(turns.paused.card)).toHaveCount(0);
  await press(turns.cell(3));
  await expect.poll(() => turns.cells(page)).toBe('R--P-');
});

test('a game that asks for the whole screen gets it, with no bar, and pauses itself with its own button', async ({ page, arcade, press }) => {
  await press(full.tile);
  await press(full.start[1]);
  const { width, height } = page.viewportSize();
  await expect.poll(() => full.size(page)).toBe(`${width}x${height}`);
  expect(await page.locator(full.root).boundingBox()).toEqual({ x: 0, y: 0, width, height });
  await expect(page.locator(full.title)).toHaveCount(0);
  await expect.poll(() => full.frames(page)).toBeGreaterThan(3);

  await press(full.stop);
  await expect(page.locator(full.paused.card)).toBeVisible();
  expect(await full.state(page)).toBe('paused');
  // The card says how the game stands, in the game's own words.
  const frozen = await full.frames(page);
  await expect(page.locator(full.paused.line)).toHaveText(`Frame ${frozen}`);
  await repaints(page, 20);
  expect(await full.frames(page)).toBe(frozen);

  await press(full.paused.resume);
  await expect(page.locator(full.paused.card)).toHaveCount(0);
  expect(await full.state(page)).toBe('running');
  await expect.poll(() => full.frames(page)).toBeGreaterThan(frozen);

  // The way out is through the card.
  await press(full.stop);
  await press(full.paused.menu);
  await expect(page.locator(full.menu)).toBeVisible();
  await press(full.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(full.root)).toHaveCount(0);
});

test('options are drawn from the game, passed to it, and survive a reload', async ({ page, arcade, press }) => {
  await press(turns.tile);
  // The game's own defaults: Medium, and Wild off.
  await expect(page.locator(turns.option('level', 1))).toHaveClass(/\bon\b/);
  await expect(page.locator(turns.option('wild', 0))).toHaveClass(/\bon\b/);

  await press(turns.option('level', 2));
  await expect(page.locator(turns.option('level', 2))).toHaveClass(/\bon\b/);
  await expect(page.locator(turns.option('level', 1))).not.toHaveClass(/\bon\b/);
  await press(turns.start[1]);
  expect(await turns.level(page)).toBe('2');
  expect(await turns.wild(page)).toBe('0');

  await page.reload();
  await press(turns.tile);
  await expect(page.locator(turns.option('level', 2))).toHaveClass(/\bon\b/);
});

test('a rule is fixed when a game starts, and other options follow the menu', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.option('level', 0));
  await press(turns.start[1]);
  await press(turns.cell(1));
  await expect.poll(() => turns.cells(page)).toBe('RP---');

  // Change both while the game waits behind the menu.
  await turns.toMenu(page, press);
  await press(turns.option('level', 2));
  await press(turns.option('wild', 1));
  await press(turns.resume);

  // The same game carries on, with the new level and its old rule.
  expect(await turns.cells(page)).toBe('RP---');
  expect(await turns.level(page)).toBe('2');
  expect(await turns.wild(page)).toBe('0');
  await expect(page.locator(turns.undo)).toBeEnabled();

  // A new game takes the rule.
  await turns.toMenu(page, press);
  await press(turns.start[1]);
  expect(await turns.cells(page)).toBe('-----');
  expect(await turns.wild(page)).toBe('1');
});

test('the Sound switch is the arcade-wide one', async ({ page, arcade, press }) => {
  const tones = await countTones(page);
  await press(turns.tile);
  await expect(page.locator(turns.option('sound', 0))).toHaveClass(/\bon\b/);
  await press(turns.option('sound', 1));
  await press(turns.start[1]);
  await press(turns.cell(0));
  await expect.poll(() => turns.cells(page)).toBe('PR---');
  // The game still asks for its sounds. The shell plays none of them, and
  // the switch is kept where the released file kept it.
  expect(await turns.asked(page)).toBeGreaterThan(0);
  expect(await tones()).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tth-set')).snd)).toBe(0);

  await page.reload();
  await press(turns.tile);
  await expect(page.locator(turns.option('sound', 1))).toHaveClass(/\bon\b/);
});

test('the top bar shows Rules when a game has no Undo', async ({ page, arcade, press }) => {
  await press(loop.tile);
  await press(loop.start[1]);
  await expect(page.locator(loop.undo)).toBeHidden();
  await press(loop.barRules);
  await expect(page.locator(loop.rules.overlay)).toBeVisible();
  // The game waits while the rules are up.
  expect(await loop.state(page)).toBe('paused');
  await press(loop.rules.close);
  await expect(page.locator(loop.rules.overlay)).toBeHidden();
  expect(await loop.state(page)).toBe('running');

  // A game with Undo shows Undo there instead.
  await loop.toMenu(page, press);
  await press(loop.home);
  await press(turns.tile);
  await press(turns.start[1]);
  await expect(page.locator(turns.undo)).toBeVisible();
  await expect(page.locator(turns.barRules)).toBeHidden();
});

// The phone's Back button, as tests/back.spec.js checks it on every real game.

test('Back steps from play to the menu, then home', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await expect.poll(() => entries(page)).toBe(1);
  await press(turns.start[1]);
  await expect.poll(() => entries(page)).toBe(2);
  await press(turns.cell(0));

  await page.goBack();
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect(page.locator(turns.resume)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(turns.menu)).toBeHidden();
  expect(await entries(page)).toBe(0);
});

test('Back closes the rules and stays where it was', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.rules.open);
  await expect(page.locator(turns.rules.overlay)).toBeVisible();
  await page.goBack();
  await expect(page.locator(turns.rules.overlay)).toBeHidden();
  await expect(page.locator(turns.menu)).toBeVisible();
  await expect.poll(() => entries(page)).toBe(1);
});

test('the on-screen buttons keep the history in step', async ({ page, arcade, press }) => {
  const before = await page.evaluate(() => history.length);
  for (let round = 0; round < 3; round++) {
    await press(turns.tile);
    await expect.poll(() => entries(page)).toBe(1);
    await press(turns.start[1]);
    await expect.poll(() => entries(page)).toBe(2);
    await turns.toMenu(page, press);
    await expect.poll(() => entries(page)).toBe(1);
    await press(turns.home);
    await expect(page.locator(home.screen)).toBeVisible();
    await expect.poll(() => entries(page)).toBe(0);
  }
  expect(await page.evaluate(() => history.length)).toBe(before + 2);
});

test('still works when the browser refuses history calls', async ({ page, press }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  await page.addInitScript(() => {
    const refuse = () => {
      throw new DOMException('refused', 'SecurityError');
    };
    for (const name of ['pushState', 'replaceState', 'go', 'back', 'forward']) History.prototype[name] = refuse;
  });
  await page.goto(TEST_ARCADE_URL);

  await press(turns.tile);
  await press(turns.start[1]);
  await press(turns.cell(3));
  await expect.poll(() => turns.cells(page)).toBe('R--P-');
  await turns.toMenu(page, press);
  await press(turns.resume);
  await turns.toMenu(page, press);
  await press(turns.home);
  await expect(page.locator(home.screen)).toBeVisible();
  expect(errors).toEqual([]);
});
