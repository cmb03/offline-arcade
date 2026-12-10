// The home screen: filters, and nothing running behind it.
import { test, expect, ARCADE_URL } from './support/arcade.js';
import { games } from './drivers/index.js';
import home from './drivers/home.js';
import airHockey from './drivers/air-hockey.js';

const forTwo = games.filter((game) => game.start[2]);

test('each category chip shows only its games', async ({ page, arcade, press }) => {
  expect(home.categories.length).toBeGreaterThan(1);
  for (const category of home.categories) {
    await press(home.chip(category));
    await expect(page.locator(home.chip(category))).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(home.chip())).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator(home.shown)).toHaveText(home.names(games.filter((game) => game.category === category)));
  }
  await press(home.chip());
  await expect(page.locator(home.shown)).toHaveText(home.names(games));
});

test('the 2-player filter shows only games two people can play', async ({ page, arcade, press }) => {
  expect(forTwo.length).toBeLessThan(games.length);
  await press(home.two);
  await expect(page.locator(home.two)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(home.shown)).toHaveText(home.names(forTwo));

  await press(home.two);
  await expect(page.locator(home.shown)).toHaveText(home.names(games));
});

test('filters combine, and an empty result offers a way back', async ({ page, arcade, press }) => {
  const solo = games.find((game) => !game.start[2]);
  const others = games.filter((game) => game.category === solo.category && game.start[2]);
  expect(others, 'this test needs a category with no two-player game').toEqual([]);

  await expect(page.locator(home.empty)).toBeHidden();
  await press(home.chip(solo.category));
  await press(home.two);
  await expect(page.locator(home.shown)).toHaveCount(0);
  await expect(page.locator(home.empty)).toBeVisible();

  await press(home.showAll);
  await expect(page.locator(home.empty)).toBeHidden();
  await expect(page.locator(home.two)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator(home.shown)).toHaveText(home.names(games));
});

test('a filter is still set after a game is opened and closed', async ({ page, arcade, press }) => {
  const game = forTwo[0];
  await press(home.two);
  await press(game.tile);
  await expect(page.locator(home.screen)).toBeHidden();
  await press(game.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(home.shown)).toHaveText(home.names(forTwo));
});

test('nothing is drawn behind the home screen', async ({ page, press }) => {
  // Count every canvas drawing call. The home screen is opaque, so a game
  // drawing behind it would be wasted battery.
  await page.addInitScript(() => {
    window.__draws = 0;
    for (const name of ['clearRect', 'fillRect', 'fill', 'stroke', 'drawImage', 'fillText']) {
      const real = CanvasRenderingContext2D.prototype[name];
      CanvasRenderingContext2D.prototype[name] = function (...args) {
        window.__draws++;
        return real.apply(this, args);
      };
    }
  });
  const draws = () => page.evaluate(() => window.__draws);
  const frames = (count) =>
    page.evaluate(
      (n) =>
        new Promise((done) => {
          const tick = () => (n-- > 0 ? requestAnimationFrame(tick) : done());
          tick();
        }),
      count,
    );

  await page.goto(ARCADE_URL);
  await expect(page.locator(home.screen)).toBeVisible();
  await frames(3);
  const atHome = await draws();
  await frames(10);
  expect(await draws()).toBe(atHome);

  // The counter does see drawing: a game's own demo moves it.
  await press(airHockey.tile);
  await expect.poll(draws).toBeGreaterThan(atHome);

  // Back home, drawing stops again.
  await press(airHockey.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await frames(3);
  const homeAgain = await draws();
  await frames(10);
  expect(await draws()).toBe(homeAgain);
});
