// The lifecycle the shell gives a game built on the app contract: it mounts,
// runs, pauses, and leaves nothing behind. Checked with the fixture games in
// tests/fixtures/games, opened from the real home screen of the real shell.
import { test as base, expect } from '@playwright/test';
import { TEST_ARCADE_URL } from './support/test-arcade.js';
import { trackHeld, held, repaints, setHidden } from './support/leaks.js';
import { turns, loop, faulty } from './drivers/fixtures.js';
import { games } from './drivers/index.js';
import home from './drivers/home.js';

const test = base.extend({
  /** Opens the test arcade with the leak counters in place. Collects console and page errors. */
  arcade: async ({ page }, use) => {
    const problems = [];
    page.on('console', (msg) => msg.type() === 'error' && problems.push(msg.text()));
    page.on('pageerror', (err) => problems.push(err.message));
    await page.addInitScript(trackHeld);
    await page.goto(TEST_ARCADE_URL);
    await expect(page.locator(home.screen)).toBeVisible();
    // Playwright adds listeners and an observer of its own the first time a
    // locator runs code in the page. Make that happen now, before any count.
    await page.locator('html').evaluate(() => {});
    await use({ problems });
  },
  press: async ({ page, hasTouch }, use) => {
    await use((selector) => (hasTouch ? page.locator(selector).tap() : page.locator(selector).click()));
  },
});

test('a turn-based game leaves nothing behind', async ({ page, arcade, press }) => {
  const atHome = await held(page);

  await press(turns.tile);
  await expect(page.locator(home.screen)).toBeHidden();
  await press(turns.rules.open);
  await press(turns.rules.close);
  await press(turns.start[1]);
  await press(turns.cell(2));
  await expect.poll(() => turns.cells(page)).toBe('R-P--');
  await expect.poll(() => turns.ticks(page)).toBeGreaterThan(1);

  // The counters do see a game: this one holds a timer, listeners, an observer, elements and a stylesheet.
  const open = await held(page);
  expect(open.timeouts + open.intervals).toBeGreaterThan(atHome.timeouts + atHome.intervals);
  for (const kind of ['listeners', 'observers', 'elements', 'styles']) expect(open[kind], kind).toBeGreaterThan(atHome[kind]);

  await press(turns.cell(4)); // leave with a reply still on its way
  await page.goBack();
  await expect(page.locator(turns.menu)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(turns.root)).toHaveCount(0);
  await expect.poll(() => held(page)).toEqual(atHome);
  expect(arcade.problems).toEqual([]);
});

test('a real-time game leaves nothing behind', async ({ page, arcade, press }) => {
  // Start from a moment when nothing is asking for a frame: the old loop idles at home.
  const atHome = await held(page);

  await press(loop.tile);
  await press(loop.start[1]);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(5);
  const open = await held(page);
  for (const kind of ['observers', 'elements']) expect(open[kind], kind).toBeGreaterThan(atHome[kind]);

  await loop.toMenu(page, press);
  await press(loop.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(loop.root)).toHaveCount(0);
  await expect.poll(() => held(page)).toEqual(atHome);
  expect(arcade.problems).toEqual([]);
});

// The same promise, for each real game that has moved onto the contract.
for (const game of games.filter((driver) => driver.root)) {
  test(`${game.name} leaves nothing behind`, async ({ page, arcade, press, hasTouch }) => {
    const atHome = await held(page);

    await press(game.tile);
    if (game.rules) {
      await press(game.rules.open);
      await press(game.rules.close);
    }
    await press(game.start[1]);
    await game.solo(page, press, { hasTouch });
    const open = await held(page);
    for (const kind of ['listeners', 'elements', 'styles']) expect(open[kind], kind).toBeGreaterThan(atHome[kind]);

    await game.move(page, press); // leave with the reply still on its way
    await page.goBack();
    await expect(page.locator(game.menu)).toBeVisible();
    await page.goBack();
    await expect(page.locator(home.screen)).toBeVisible();
    await expect(page.locator(game.root)).toHaveCount(0);
    await expect.poll(() => held(page)).toEqual(atHome);
    expect(arcade.problems).toEqual([]);
  });
}

test('a game comes back as it was left', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await expect(page.locator(turns.resume)).toBeHidden();
  await press(turns.start[1]);
  await press(turns.cell(3));
  await expect.poll(() => turns.cells(page)).toBe('R--P-');
  await turns.toMenu(page, press);
  await press(turns.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(turns.root)).toHaveCount(0);

  // The game is behind its menu again, and Resume gives it back.
  await press(turns.tile);
  await expect(page.locator(turns.resume)).toBeVisible();
  expect(await turns.cells(page)).toBe('R--P-');
  await press(turns.resume);
  await expect(page.locator(turns.menu)).toHaveCount(0);
  expect(await turns.cells(page)).toBe('R--P-');
  await expect(page.locator(turns.status)).toHaveText('Your turn');
  expect(arcade.problems).toEqual([]);
});

test('a frame is never handed less than no time, even if the clock steps back', async ({ page, arcade, press }) => {
  await press(loop.tile);
  await press(loop.start[1]);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(3);
  // The next frame is told it happened five seconds before the last one.
  await page.evaluate(() => {
    const real = window.requestAnimationFrame;
    window.requestAnimationFrame = (fn) => {
      window.requestAnimationFrame = real;
      return real((now) => fn(now - 5000));
    };
  });
  const before = await loop.frames(page);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(before + 3);
  expect(await loop.leastStep(page)).toBe(0);
});

test('timers and frames stop while the page is hidden. A turn-based game carries on after, and a real-time game waits to be resumed', async ({ page, arcade, press }) => {
  await press(loop.tile);
  await press(loop.start[1]);
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(5);
  await setHidden(page, true);
  expect(await loop.state(page)).toBe('paused');
  const frozen = await loop.frames(page);
  await repaints(page, 20);
  expect(await loop.frames(page)).toBe(frozen);
  // A game played in real time does not start again by itself. It waits behind the Paused card.
  await setHidden(page, false);
  await expect(page.locator(loop.paused.card)).toBeVisible();
  expect(await loop.state(page)).toBe('paused');
  await repaints(page, 20);
  expect(await loop.frames(page)).toBe(frozen);
  await press(loop.paused.resume);
  expect(await loop.state(page)).toBe('running');
  await expect.poll(() => loop.frames(page)).toBeGreaterThan(frozen);
  await loop.toMenu(page, press);
  await press(loop.home);

  // A reply that is on its way waits too. It is not lost and it is not early.
  await press(turns.tile);
  await press(turns.start[1]);
  await press(turns.cell(2));
  await setHidden(page, true);
  const ticks = await turns.ticks(page);
  await repaints(page, 40); // well over the reply's delay
  expect(await turns.cells(page)).toBe('--P--');
  expect(await turns.ticks(page)).toBe(ticks);
  await setHidden(page, false);
  await expect.poll(() => turns.cells(page)).toBe('R-P--');
  expect(await turns.waited(page)).toBeGreaterThanOrEqual(2);
  expect(arcade.problems).toEqual([]);
});

test('keys reach the open game, and only while it runs', async ({ page, arcade, press }) => {
  await press(turns.tile);
  await press(turns.start[1]);
  await expect(page.locator(turns.status)).toHaveText('Your turn');
  await setHidden(page, true);
  await page.keyboard.press('4');
  expect(await turns.cells(page)).toBe('-----');
  await setHidden(page, false);

  // Nor while its menu is up.
  await turns.toMenu(page, press);
  await page.keyboard.press('4');
  expect(await turns.cells(page)).toBe('-----');
  await press(turns.resume);

  await page.keyboard.press('4');
  await expect.poll(() => turns.cells(page)).toBe('R--P-');
  expect(arcade.problems).toEqual([]);
});

test("a game's styles stay inside the game", async ({ page, arcade, press }) => {
  // The fixture's stylesheet says "button { border-radius: 13px }".
  const radius = (selector) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  const chip = await radius(home.chip());
  expect(chip).not.toBe('13px');

  await press(turns.tile);
  expect(await radius(turns.cell(0))).toBe('13px');
  expect(await radius(home.chip())).toBe(chip);
  // Nor do they reach the shell's own buttons around the game.
  expect(await radius(turns.start[1])).not.toBe('13px');
  expect(await radius(turns.undo)).not.toBe('13px');
  expect(arcade.problems).toEqual([]);
});

test('a game that throws is closed, and the arcade carries on', async ({ page, arcade, press }) => {
  const atHome = await held(page);
  await press(faulty.tile);
  await press(faulty.start[1]);
  await press(faulty.button);

  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(faulty.root)).toHaveCount(0);
  await expect.poll(() => held(page)).toEqual(atHome);
  expect(arcade.problems).toHaveLength(1);
  expect(arcade.problems[0]).toContain('faulty stopped');

  // The arcade is still in one piece: another game opens and plays.
  await press(turns.tile);
  await press(turns.start[1]);
  await press(turns.cell(0));
  await expect.poll(() => turns.cells(page)).toBe('PR---');
  await turns.toMenu(page, press);
  await press(turns.home);
  await expect(page.locator(home.screen)).toBeVisible();
});

test('opening two games in the same breath leaves one on screen', async ({ page, arcade }) => {
  // A game loads a moment after its tile is pressed. A second press inside
  // that moment must replace the first game, not sit beside it.
  const atHome = await held(page);
  await page.evaluate(
    ([first, second]) => {
      document.querySelector(first).click();
      document.querySelector(second).click();
    },
    [turns.tile, loop.tile],
  );
  await expect(page.locator(loop.root)).toHaveCount(1);
  await repaints(page, 5);
  await expect(page.locator(turns.all)).toHaveCount(1);
  await expect(page.locator(loop.menu)).toHaveCount(1);
  await expect(page.locator(`${loop.menu} h1`)).toHaveText(loop.name);

  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await expect.poll(() => held(page)).toEqual(atHome);
  expect(arcade.problems).toEqual([]);
});
