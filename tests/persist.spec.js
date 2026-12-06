// What survives closing and reopening the file.
import { test, expect, ARCADE_URL } from './support/arcade.js';
import { grid, fillOne } from './drivers/sudoku.js';

test('settings survive a reload', async ({ page, arcade, press }) => {
  await press('#pickTtt');
  const unbeatable = page.locator('#tl button[data-v="2"]');
  await expect(unbeatable).not.toHaveClass(/\bon\b/);
  await press(unbeatable);
  await expect(unbeatable).toHaveClass(/\bon\b/);

  await page.reload();
  await press('#pickTtt');
  await expect(page.locator('#tl button[data-v="2"]')).toHaveClass(/\bon\b/);
});

test('a Sudoku in progress survives a reload', async ({ page, arcade, press }) => {
  await press('#pickSd');
  await expect(page.locator('#sdResume')).toBeHidden();
  await press('#sdNew');
  await expect(page.locator('#sdmenu')).toBeHidden();
  const { cell, digit } = await fillOne(page, press);
  const before = await grid(page);

  await page.reload();
  await press('#pickSd');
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
  await press('#pickTtt');
  await press('#tl button[data-v="2"]');
  await press('#tgo1');
  await press('#board .cell[data-i="4"]');
  await expect(page.locator('#board .cell[data-i="4"]')).toHaveAttribute('data-v', 'X');
  expect(errors).toEqual([]);
});
