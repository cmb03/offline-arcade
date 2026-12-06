// The screens the shell draws around a game built on the app contract: the
// menu card, the top bar and the rules. Checked with the fixture games in
// tests/fixtures/games, opened from the real home screen of the real shell.
import { test as base, expect } from '@playwright/test';
import { TEST_ARCADE_URL } from './support/test-arcade.js';
import { repaints } from './support/leaks.js';
import { turns, loop, countTones } from './drivers/fixtures.js';
import home from './drivers/home.js';

const test = base.extend({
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
  // The game still asks for its sounds. Whether they play is the old core's
  // decision, and its own switch now reads Off as well.
  expect(await tones()).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.ARC.S.snd)).toBe(0);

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
