// Every game opens from the home screen, plays, and hands control back.
import { test, expect } from './support/arcade.js';
import { games } from './drivers/index.js';

test('home screen lists every game', async ({ page, arcade }) => {
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#home .game b')).toHaveText(games.map((g) => g.name));
});

for (const game of games) {
  test.describe(game.name, () => {
    test('opens to its menu and goes back home', async ({ page, arcade, press }) => {
      await press(game.tile);
      await expect(page.locator(game.menu)).toBeVisible();
      await expect(page.locator('#home')).toBeHidden();
      await expect(page.locator(`${game.menu} h1`)).toHaveText(game.name);
      if (game.resume) await expect(page.locator(game.resume)).toBeHidden();

      if (game.rules) {
        await press(game.rules.open);
        await expect(page.locator(game.rules.overlay)).toBeVisible();
        await press(game.rules.close);
        await expect(page.locator(game.rules.overlay)).toBeHidden();
      }

      await press(game.home);
      await expect(page.locator('#home')).toBeVisible();
      await expect(page.locator(game.menu)).toBeHidden();
      if (game.screen) await expect(page.locator(game.screen)).toBeHidden();
    });

    test('one player: play, then menu, resume and home', async ({ page, arcade, press, hasTouch }) => {
      await press(game.tile);
      await press(game.start[1]);
      await expect(page.locator(game.menu)).toBeHidden();
      if (game.screen) await expect(page.locator(game.screen)).toBeVisible();

      await game.solo(page, press, { hasTouch });

      await game.toMenu(page, press);
      await expect(page.locator(game.menu)).toBeVisible();
      if (game.resume) {
        // A game in progress can be picked up again from the menu.
        await expect(page.locator(game.resume)).toBeVisible();
        await press(game.resume);
        await expect(page.locator(game.menu)).toBeHidden();
        await game.toMenu(page, press);
      }

      await press(game.home);
      await expect(page.locator('#home')).toBeVisible();
      if (game.screen) await expect(page.locator(game.screen)).toBeHidden();
    });

    if (game.start[2]) {
      test('two players share one screen', async ({ page, arcade, press, hasTouch }) => {
        await press(game.tile);
        await press(game.start[2]);
        await expect(page.locator(game.menu)).toBeHidden();

        await game.duo(page, press, { hasTouch });
      });
    }
  });
}
