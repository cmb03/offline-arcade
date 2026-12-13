// The Continue row on the home screen: the games the player left unfinished,
// and the way straight back into each.
import { test, expect } from './support/arcade.js';
import { games } from './drivers/index.js';
import home from './drivers/home.js';
import dominoes from './drivers/dominoes.js';
import sudoku from './drivers/sudoku.js';

/** The games a player can leave and come back to. Air Hockey is not one yet: leaving a match for the home screen ends it. */
const resumable = games.filter((game) => game.resume && !game.endsOnLeaving);

/** Starts a one-player game, plays the driver's few moves, and goes home. Returns what is on the board. */
const playAndLeave = async (game, { page, press, hasTouch }) => {
  await press(game.tile);
  await press(game.start[1]);
  await game.solo(page, press, { hasTouch });
  // Read after the cabinet holds the game: a real-time board can still move
  // between a pre-click sample and the snapshot taken by the Menu action.
  if (game.realtime) await game.toMenu(page, press);
  const position = await game.position?.(page);
  if (!game.realtime) await game.toMenu(page, press);
  await press(game.home);
  await expect(page.locator(home.screen)).toBeVisible();
  return position;
};

test('there is nothing to continue until a game has been started', async ({ page, arcade, press }) => {
  expect(resumable.length).toBeGreaterThan(3);
  await expect(page.locator(home.unfinished)).toBeHidden();
  // Looking at a game's menu starts nothing.
  for (const game of games) {
    await press(game.tile);
    await press(game.home);
    await expect(page.locator(home.screen)).toBeVisible();
    await expect(page.locator(home.unfinished)).toBeHidden();
  }
});

for (const game of resumable) {
  test(`${game.name}: a game left unfinished is offered, and opens where it was left`, async ({ page, arcade, press, hasTouch }) => {
    const position = await playAndLeave(game, { page, press, hasTouch });
    await expect(page.locator(home.unfinished)).toBeVisible();
    await expect(page.locator(home.waiting)).toHaveText([game.name]);

    // Straight into play, past the menu.
    await press(home.again(game));
    await expect(page.locator(home.screen)).toBeHidden();
    await expect(page.locator(game.screen)).toBeVisible();
    await expect(page.locator(game.menu)).toBeHidden();
    expect(await game.position(page)).toEqual(position);

    // The menu was passed on the way in, so Back steps out through it.
    await page.goBack();
    await expect(page.locator(game.menu)).toBeVisible();
    await expect(page.locator(game.resume)).toBeVisible();
    await page.goBack();
    await expect(page.locator(home.screen)).toBeVisible();
    await expect(page.locator(home.waiting)).toHaveText([game.name]);
    expect(await page.evaluate(() => history.state?.arcade ?? 0)).toBe(0);
  });
}

test('a game that cannot be picked up again is not offered', async ({ page, arcade, press, hasTouch }) => {
  const others = games.filter((game) => !resumable.includes(game));
  expect(others.map((game) => game.name)).toEqual(['Air Hockey']);
  for (const game of others) {
    await press(game.tile);
    await press(game.start[1]);
    await game.toMenu(page, press);
    await press(game.home);
    await expect(page.locator(home.screen)).toBeVisible();
    await expect(page.locator(home.unfinished)).toBeHidden();
  }
});

test('the game played last comes first, and the filters leave the row alone', async ({ page, arcade, press, hasTouch }) => {
  const [first, second, third] = [resumable[4], resumable[0], resumable[3]];
  for (const game of [first, second, third]) await playAndLeave(game, { page, press, hasTouch });
  await expect(page.locator(home.waiting)).toHaveText([third.name, second.name, first.name]);

  // Going back into one moves it to the front, whether or not anything is played.
  await press(home.again(first));
  await first.toMenu(page, press);
  await press(first.home);
  await expect(page.locator(home.waiting)).toHaveText([first.name, third.name, second.name]);

  // A filter narrows the tiles, not the games in progress.
  await press(home.chip(sudoku.category));
  await expect(page.locator(home.shown)).toHaveText(home.names(games.filter((game) => game.category === sudoku.category)));
  await expect(page.locator(home.waiting)).toHaveText([first.name, third.name, second.name]);
  await press(home.two);
  await expect(page.locator(home.waiting)).toHaveText([first.name, third.name, second.name]);

  // And a game opened from the row leaves the filters as they were.
  await press(home.two);
  await press(home.again(third));
  await third.toMenu(page, press);
  await press(third.home);
  await expect(page.locator(home.chip(sudoku.category))).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(home.shown)).toHaveText(home.names(games.filter((game) => game.category === sudoku.category)));
});

test('a new game started from the menu takes the place of the old one in the row', async ({ page, arcade, press }) => {
  const game = resumable.find((entry) => entry.id === 'four-in-a-row');
  await press(game.tile);
  await press(game.start[1]);
  await game.move(page, press);
  await expect.poll(() => game.position(page)).toContain('b'); // the player's disc is blue
  await game.toMenu(page, press);
  await press(game.home);

  await press(game.tile);
  await press(game.start[1]);
  await game.toMenu(page, press);
  await press(game.home);
  await expect(page.locator(home.waiting)).toHaveText([game.name]);
  await press(home.again(game));
  await expect(page.locator(game.screen)).toBeVisible();
  expect(await game.position(page)).not.toContain('b');
});

test('a Sudoku is still offered after the page is closed, but Tic Tac Toe is not', async ({ page, arcade, press, hasTouch }) => {
  const other = resumable.find((game) => game.id === 'tic-tac-toe');
  await playAndLeave(other, { page, press, hasTouch });
  await press(sudoku.tile);
  await press(sudoku.start[1]);
  const { cell, digit } = await sudoku.move(page, press);
  const grid = await sudoku.position(page);
  expect(grid[cell]).toBe(digit);
  await sudoku.toMenu(page, press);
  await press(sudoku.home);
  await expect(page.locator(home.waiting)).toHaveText([sudoku.name, other.name]);

  await page.reload();
  await expect(page.locator(home.waiting)).toHaveText([sudoku.name]);
  await press(home.again(sudoku));
  await expect(page.locator(sudoku.menu)).toBeHidden();
  expect(await sudoku.position(page)).toEqual(grid);
});

test('a solved Sudoku is no longer offered', async ({ page, arcade, press }) => {
  await press(sudoku.tile);
  await press(sudoku.start[1]);
  await sudoku.fill(page, press, 1);
  await sudoku.toMenu(page, press);
  await press(sudoku.home);
  await expect(page.locator(home.waiting)).toHaveText([sudoku.name]);

  await press(home.again(sudoku));
  await sudoku.fill(page, press);
  await expect(page.locator(sudoku.result.card)).toBeVisible();
  await press(sudoku.result.menu);
  await press(sudoku.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(home.unfinished)).toBeHidden();
});

test('going back into a two-player Dominoes game never shows a hand', async ({ page, arcade, press, hasTouch }) => {
  // After one turn the phone is changing hands: the next hand is face down behind a card.
  await press(dominoes.tile);
  await press(dominoes.start[2]);
  await dominoes.duo(page, press, { hasTouch });
  // The card covers the Menu button, so the way out is the phone's Back button.
  await page.goBack();
  await expect(page.locator(dominoes.menu)).toBeVisible();
  await page.goBack();
  await expect(page.locator(home.screen)).toBeVisible();
  await expect(page.locator(home.waiting)).toHaveText([dominoes.name]);

  await press(home.again(dominoes));
  await expect(page.locator(dominoes.menu)).toBeHidden();
  await expect(page.locator(dominoes.handoff)).toBeVisible();
  await expect(page.locator(dominoes.faceUp)).toHaveCount(0);
});
