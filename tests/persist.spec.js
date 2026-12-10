// What survives closing and reopening the file.
import { test, expect, ARCADE_URL } from './support/arcade.js';
import sudoku, { grid, fillOne } from './drivers/sudoku.js';
import ticTacToe from './drivers/tic-tac-toe.js';
import fourInARow from './drivers/four-in-a-row.js';

test('settings survive a reload', async ({ page, arcade, press }) => {
  await press(ticTacToe.tile);
  const unbeatable = page.locator(ticTacToe.option('level', 2));
  await expect(unbeatable).not.toHaveClass(/\bon\b/);
  await press(unbeatable);
  await expect(unbeatable).toHaveClass(/\bon\b/);

  await page.reload();
  await press(ticTacToe.tile);
  await expect(page.locator(ticTacToe.option('level', 2))).toHaveClass(/\bon\b/);
});

test('a CPU level saved by an earlier file is still the one chosen', async ({ page, arcade, press }) => {
  // The released file keeps each game's options under short names of its
  // own. A newer file must find them there, and keep the next choice too.
  await page.evaluate(() => localStorage.setItem('tth-set', JSON.stringify({ c4l: 2, tl: 0, tv: 1 })));
  await page.reload();
  await press(ticTacToe.tile);
  await expect(page.locator(ticTacToe.option('level', 0))).toHaveClass(/\bon\b/);
  await expect(page.locator(ticTacToe.option('vanish', 1))).toHaveClass(/\bon\b/);
  await press(ticTacToe.home);
  await press(fourInARow.tile);
  await expect(page.locator(fourInARow.option('level', 2))).toHaveClass(/\bon\b/);
  await press(fourInARow.option('level', 0));

  await page.reload();
  await press(fourInARow.tile);
  await expect(page.locator(fourInARow.option('level', 0))).toHaveClass(/\bon\b/);
});

test('a Sudoku in progress survives a reload', async ({ page, arcade, press }) => {
  await press(sudoku.tile);
  await expect(page.locator('#sdResume')).toBeHidden();
  await press('#sdNew');
  await expect(page.locator('#sdmenu')).toBeHidden();
  const { cell, digit } = await fillOne(page, press);
  const before = await grid(page);

  await page.reload();
  await press(sudoku.tile);
  await expect(page.locator('#sdResume')).toBeVisible();
  await press('#sdResume');
  expect(await grid(page)).toEqual(before);
  await expect(page.locator(`#sdBoard .sd-c[data-i="${cell}"]`)).toHaveText(String(digit));
});

test('the arcade still works when storage is unavailable', async ({ page, press }) => {
  // Some phones open a downloaded file with storage blocked. Nothing may crash.
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', { get: blocked });
  });
  await page.goto(ARCADE_URL);
  await press(ticTacToe.tile);
  await press(ticTacToe.option('level', 2));
  await press(ticTacToe.start[1]);
  await press(ticTacToe.square(4));
  expect((await ticTacToe.position(page))[4]).toBe('X');
  expect(errors).toEqual([]);
});
