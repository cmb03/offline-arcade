// The phone's Back button steps back inside the arcade. It never leaves a
// game half-way out, and the arcade still works when the browser refuses
// history calls.
import { test, expect, ARCADE_URL } from './support/arcade.js';
import { games } from './drivers/index.js';
import home from './drivers/home.js';
import dominoes from './drivers/dominoes.js';

/** How many entries the arcade has put on top of the page's own history entry. */
const entries = (page) => page.evaluate(() => history.state?.arcade ?? 0);

/** The screens Back shows on the way out of a game in play, ending at its menu. */
const wayOut = (game) => game.backFromPlay ?? [game.menu];

for (const game of games) {
  test.describe(game.name, () => {
    test('Back steps from play to the menu, then home', async ({ page, arcade, press }) => {
      await press(game.tile);
      await press(game.start[1]);
      await expect(page.locator(game.menu)).toBeHidden();

      for (const screen of wayOut(game)) {
        await page.goBack();
        await expect(page.locator(screen)).toBeVisible();
      }
      if (game.resume) await expect(page.locator(game.resume)).toBeVisible();

      await page.goBack();
      await expect(page.locator(home.screen)).toBeVisible();
      await expect(page.locator(game.menu)).toBeHidden();
      // Nothing of the arcade's is left in the history: one more Back would leave the page.
      expect(await entries(page)).toBe(0);
    });

    test('the on-screen buttons keep the history in step', async ({ page, arcade, press }) => {
      const before = await page.evaluate(() => history.length);
      for (let round = 0; round < 3; round++) {
        await press(game.tile);
        await expect.poll(() => entries(page)).toBe(1);
        await press(game.start[1]);
        await expect.poll(() => entries(page)).toBe(2);
        await game.toMenu(page, press);
        await expect.poll(() => entries(page)).toBe(1);
        await press(game.home);
        await expect(page.locator(home.screen)).toBeVisible();
        await expect.poll(() => entries(page)).toBe(0);
      }
      // Opening and closing a game again and again does not pile up entries.
      expect(await page.evaluate(() => history.length)).toBe(before + 2);
    });

    test('still works when the browser refuses history calls', async ({ page, press }) => {
      // A file opened from a phone's file manager may not be allowed to touch
      // the history. Only the phone's Back button may be lost.
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
      await page.addInitScript(() => {
        const refuse = () => {
          throw new DOMException('refused', 'SecurityError');
        };
        for (const name of ['pushState', 'replaceState', 'go', 'back', 'forward']) History.prototype[name] = refuse;
      });
      await page.goto(ARCADE_URL);

      await press(game.tile);
      await expect(page.locator(game.menu)).toBeVisible();
      await press(game.start[1]);
      await expect(page.locator(game.menu)).toBeHidden();
      await game.toMenu(page, press);
      await expect(page.locator(game.menu)).toBeVisible();
      await press(game.home);
      await expect(page.locator(home.screen)).toBeVisible();
      expect(errors).toEqual([]);
    });

    if (game.rules) {
      test('Back closes the rules and stays where it was', async ({ page, arcade, press }) => {
        await press(game.tile);
        await press(game.rules.open);
        await expect(page.locator(game.rules.overlay)).toBeVisible();

        await page.goBack();
        await expect(page.locator(game.rules.overlay)).toBeHidden();
        await expect(page.locator(game.menu)).toBeVisible();
        await expect.poll(() => entries(page)).toBe(1);

        await page.goBack();
        await expect(page.locator(home.screen)).toBeVisible();
      });
    }
  });
}

test('a reload opens at home with a clean history', async ({ page, arcade, press }) => {
  const game = games[0];
  await press(game.tile);
  await press(game.start[1]);
  await expect.poll(() => entries(page)).toBe(2);

  await page.reload();
  await expect(page.locator(home.screen)).toBeVisible();
  await expect.poll(() => entries(page)).toBe(0);

  // Back works as before.
  await press(game.tile);
  await expect(page.locator(game.menu)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
});

test('Forward does not reopen a game that Back closed', async ({ page, arcade, press }) => {
  const game = games[0];
  await press(game.tile);
  await expect(page.locator(game.menu)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();

  await page.goForward();
  await expect.poll(() => entries(page)).toBe(0);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(game.menu)).toBeHidden();
});

test('Back never shows a hand while the phone is changing hands', async ({ page, arcade, press }) => {
  await press(dominoes.tile);
  await press(dominoes.start[2]);
  await expect(page.locator(dominoes.handoff)).toBeVisible();
  await expect(page.locator(dominoes.faceUp)).toHaveCount(0);

  await page.goBack();
  await expect(page.locator(dominoes.menu)).toBeVisible();
  await expect(page.locator(dominoes.handoff)).toBeHidden();
  await expect(page.locator(dominoes.faceUp)).toHaveCount(0);

  await press(dominoes.resume);
  await expect(page.locator(dominoes.handoff)).toBeVisible();
  await expect(page.locator(dominoes.faceUp)).toHaveCount(0);
});
