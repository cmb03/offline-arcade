// What survives closing and reopening the file.
import { test, expect, ARCADE_URL } from './support/arcade.js';
import sudoku, { grid, fillOne } from './drivers/sudoku.js';
import { makePuzzle } from '../src/games/sudoku/engine.js';
import ticTacToe from './drivers/tic-tac-toe.js';
import fourInARow from './drivers/four-in-a-row.js';
import dominoes from './drivers/dominoes.js';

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

test('Dominoes settings saved by an earlier file are still the ones chosen, and are kept the way that file kept them', async ({ page, arcade, press }) => {
  // The released file keeps the CPU level as a position and the target as the score itself.
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('tth-set')));
  await page.evaluate(() => localStorage.setItem('tth-set', JSON.stringify({ dl: 0, dt: 150 })));
  await page.reload();
  await press(dominoes.tile);
  await expect(page.locator(dominoes.option('level', 0))).toHaveClass(/\bon\b/);
  await expect(page.locator(dominoes.option('target', 2))).toHaveClass(/\bon\b/);

  await press(dominoes.option('level', 1));
  await press(dominoes.option('target', 0));
  expect(await kept()).toMatchObject({ dl: 1, dt: 50 });
  await page.reload();
  await press(dominoes.tile);
  await expect(page.locator(dominoes.option('level', 1))).toHaveClass(/\bon\b/);
  await expect(page.locator(dominoes.option('target', 0))).toHaveClass(/\bon\b/);

  // A target that is not one of the three is not a choice: the menu shows 100.
  await page.evaluate(() => localStorage.setItem('tth-set', JSON.stringify({ dt: 75 })));
  await page.reload();
  await press(dominoes.tile);
  await expect(page.locator(dominoes.option('target', 1))).toHaveClass(/\bon\b/);
});

test('a Sudoku in progress survives a reload', async ({ page, arcade, press }) => {
  await press(sudoku.tile);
  await expect(page.locator(sudoku.resume)).toBeHidden();
  await press(sudoku.start[1]);
  await expect(page.locator(sudoku.menu)).toBeHidden();
  const { cell, digit } = await fillOne(page, press);
  const before = await grid(page);

  await page.reload();
  await press(sudoku.tile);
  await expect(page.locator(sudoku.resume)).toBeVisible();
  await press(sudoku.resume);
  expect(await grid(page)).toEqual(before);
  await expect(page.locator(sudoku.cell(cell))).toHaveText(String(digit));
});

test('a Sudoku begun in the released file is picked up, and that file can still read what is kept', async ({ page, arcade, press }) => {
  // What the released file keeps: the puzzle in progress with its level, time
  // and mistakes, the Mistakes switch as 0 for Hide, and the best times.
  const { given, solution } = makePuzzle(1);
  const values = given.slice();
  const empty = given.flatMap((digit, i) => (digit ? [] : [i]));
  for (const i of empty.slice(0, 5)) values[i] = solution[i];
  const notes = Array(81).fill(0);
  notes[empty[5]] = 0b110; // pencil marks 1 and 2
  const kept = { sdSave: { p: given, sol: solution, v: values, n: notes, lvl: 1, el: 75, err: 2, hints: 1 }, sdl: 2, sdm: 0, sdBest: { 0: 95 } };
  await page.evaluate((settings) => localStorage.setItem('tth-set', JSON.stringify(settings)), kept);
  await page.reload();

  await press(sudoku.tile);
  await expect(page.locator(sudoku.resume)).toBeVisible();
  await expect(page.locator(sudoku.option('level', 2))).toHaveClass(/\bon\b/);
  await expect(page.locator(sudoku.option('mistakes', 1))).toHaveClass(/\bon\b/);
  await expect(page.locator(sudoku.best)).toHaveText('Best times: Easy 1:35');

  // The puzzle comes back as it was: a Medium one, whatever the menu says now.
  await press(sudoku.resume);
  expect(await grid(page)).toEqual(values);
  expect(await sudoku.notes(page, empty[5])).toBe('12');
  await expect(page.locator(sudoku.level)).toHaveText('Medium');
  await expect(page.locator(sudoku.time)).toHaveText(/^1:(1[5-9]|2\d)$/);

  // After a move, what is kept is still in the released file's shape, so
  // that file can carry on with a puzzle this one has touched.
  await press(sudoku.cell(empty[6]));
  await press(sudoku.key(solution[empty[6]]));
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('tth-set')));
  expect(Object.keys(after.sdSave).sort()).toEqual(['el', 'err', 'hints', 'lvl', 'n', 'p', 'sol', 'v']);
  expect(after.sdSave).toMatchObject({ p: given, sol: solution, lvl: 1, err: 2, hints: 1 });
  expect(after.sdSave.v).toEqual(values.map((digit, i) => (i === empty[6] ? solution[i] : digit)));
  expect(after.sdSave.el).toBeGreaterThanOrEqual(75);
  expect(after).toMatchObject({ sdl: 2, sdm: 0, sdBest: { 0: 95 } });

  // A new puzzle takes the old one's place in storage.
  await sudoku.toMenu(page, press);
  await press(sudoku.start[1]);
  expect(await grid(page)).not.toEqual(after.sdSave.v);
  await sudoku.toMenu(page, press);
  await press(sudoku.home);
  const fresh = await page.evaluate(() => JSON.parse(localStorage.getItem('tth-set')).sdSave);
  expect(fresh.p).not.toEqual(given);
  expect(fresh.lvl).toBe(2);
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
