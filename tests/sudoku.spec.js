// Sudoku, beyond what the smoke test asks of every game: digits, mistakes,
// pencil marks, hints, Undo, the keyboard, the clock, solving and best times.
import { test, expect } from './support/arcade.js';
import game from './drivers/sudoku.js';
import { solve } from './support/sudoku-solver.js';
import { makePuzzle } from '../src/games/sudoku/engine.js';

/** Stops the page's clock, so the test moves time on by hand. */
const holdTime = async (page) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
};

/**
 * Opens Sudoku on a Medium puzzle the released file left in progress, with
 * all but the last `open` squares filled in. Storage is written the way that
 * file wrote it, so this is also a puzzle begun in one file and finished in another.
 * Returns the solution and the squares still open.
 */
const pickUp = async (page, press, { open = 1, seconds = 0, best } = {}) => {
  const { given, solution } = makePuzzle(1);
  const empty = given.flatMap((digit, i) => (digit ? [] : [i]));
  const left = empty.slice(-open);
  const values = solution.map((digit, i) => (left.includes(i) ? 0 : digit));
  const settings = { sdSave: { p: given, sol: solution, v: values, n: Array(81).fill(0), lvl: 1, el: seconds, err: 0, hints: 0 }, ...(best ? { sdBest: best } : {}) };
  await page.evaluate((kept) => localStorage.setItem('tth-set', JSON.stringify(kept)), settings);
  await page.reload();
  await press(game.tile);
  await press(game.resume);
  return { solution, left };
};

/** The puzzle in storage, as the released file shaped it: `p` the givens, `el` the seconds on its clock. */
const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tth-set')).sdSave);

/** The squares that start empty, with the digit that belongs in each. */
const blanks = async (page) => {
  const grid = await game.grid(page);
  const { first } = solve(grid);
  return grid.flatMap((digit, i) => (digit ? [] : [{ at: i, right: first[i], wrong: (first[i] % 9) + 1 }]));
};

test('a demo fills itself in behind the menu', async ({ page, arcade, press }) => {
  await press(game.tile);
  await expect(page.locator(game.level)).toHaveText('Demo');
  await expect(page.locator(game.time)).toHaveText('–');
  const filled = async () => (await game.grid(page)).filter(Boolean).length;
  const before = await filled();
  await expect.poll(filled).toBeGreaterThan(before + 2);
  await expect(page.locator(game.resume)).toBeHidden();
});

test('a right digit goes in, a wrong one is shown and counted, and the same digit again clears it', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[1]);
  const [first, second] = await blanks(page);

  // A tap selects a square, and a second tap lets go of it.
  await press(game.cell(first.at));
  expect(await game.selected(page)).toBe(first.at);
  await press(game.cell(first.at));
  expect(await game.selected(page)).toBe(-1);
  await press(game.cell(first.at));
  await press(game.key(first.right));
  await expect(page.locator(game.cell(first.at))).toHaveText(String(first.right));
  await expect(page.locator(game.mistakes)).toHaveText('0');
  expect(await game.wrong(page)).toEqual([]);

  await press(game.cell(second.at));
  await press(game.key(second.wrong));
  await expect(page.locator(game.cell(second.at))).toHaveText(String(second.wrong));
  await expect(page.locator(game.mistakes)).toHaveText('1');
  expect(await game.wrong(page)).toEqual([second.at]);

  await press(game.key(second.wrong));
  await expect(page.locator(game.cell(second.at))).toHaveText('');
  await expect(page.locator(game.mistakes)).toHaveText('1');
  expect(await game.wrong(page)).toEqual([]);

  // A square the puzzle came with cannot be changed.
  const grid = await game.grid(page);
  const fixed = grid.findIndex((digit, i) => digit && i !== first.at);
  await press(game.cell(fixed));
  await press(game.key((grid[fixed] % 9) + 1));
  expect(await game.grid(page)).toEqual(grid);
});

test('with Mistakes on Hide a wrong digit looks like any other, and the puzzle carries on with its Undo', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('mistakes', 0));
  await press(game.start[1]);
  const [first] = await blanks(page);
  await press(game.cell(first.at));
  await press(game.key(first.wrong));
  expect(await game.wrong(page)).toEqual([first.at]);
  const before = await game.grid(page);

  // Not a rule: the switch works on the puzzle in progress.
  await game.toMenu(page, press);
  await press(game.option('mistakes', 1));
  await press(game.resume);
  expect(await game.grid(page)).toEqual(before);
  expect(await game.wrong(page)).toEqual([]);
  await expect(page.locator(game.mistakes)).toBeHidden();

  await press(game.tool('undo'));
  await expect(page.locator(game.cell(first.at))).toHaveText('');
  await expect(page.locator(game.tool('undo'))).toBeDisabled();
});

test('the difficulty is fixed when a puzzle starts', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('level', 0));
  await press(game.start[1]);
  await expect(page.locator(game.level)).toHaveText('Easy');
  const before = await game.grid(page);
  expect(before.filter(Boolean)).toHaveLength(40);

  await game.toMenu(page, press);
  await press(game.option('level', 2));
  await press(game.resume);
  await expect(page.locator(game.level)).toHaveText('Easy');
  expect(await game.grid(page)).toEqual(before);

  // The next new puzzle is a hard one.
  await game.toMenu(page, press);
  await press(game.start[1]);
  await expect(page.locator(game.level)).toHaveText('Hard');
  expect((await game.grid(page)).filter(Boolean).length).toBeLessThanOrEqual(33);
});

test('pencil marks: jot them, fill them all in, and a placed digit clears itself from the notes around it', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[1]);
  const grid = await game.grid(page);
  const row = (i) => Math.floor(i / 9);
  const box = (i) => Math.floor(row(i) / 3) * 3 + Math.floor((i % 9) / 3);
  const sees = (a, b) => a !== b && (row(a) === row(b) || a % 9 === b % 9 || box(a) === box(b));
  /** Every digit that no square in the same row, column or box holds. */
  const possible = (at) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => !grid.some((held, i) => held === digit && sees(at, i))).join('');
  /** The empty squares that see this one and could, by the same count, hold its digit. */
  const near = ({ at, right }) => grid.flatMap((held, i) => (!held && sees(at, i) && possible(i).includes(String(right)) ? [i] : []));
  // An empty square whose digit will have to leave some notes around it. Not every square has such neighbours.
  const first = (await blanks(page)).find((blank) => near(blank).length);
  expect(first).toBeTruthy();

  await press(game.tool('pencil'));
  await expect(page.locator(game.tool('pencil'))).toHaveText('Pencil on');
  await press(game.cell(first.at));
  await press(game.key(1));
  await press(game.key(2));
  expect(await game.notes(page, first.at)).toBe('12');
  await press(game.key(1));
  expect(await game.notes(page, first.at)).toBe('2');
  // Notes are not digits: the square is still empty.
  expect(await game.grid(page)).toEqual(grid);

  // All notes.
  await press(game.tool('notes'));
  expect(await game.notes(page, first.at)).toBe(possible(first.at));
  expect(possible(first.at)).toContain(String(first.right));

  // Placing the right digit takes it out of the notes of every square that sees this one.
  await press(game.tool('pencil'));
  await press(game.key(first.right));
  await expect(page.locator(game.cell(first.at))).toHaveText(String(first.right));
  for (const i of near(first)) expect(await game.notes(page, i)).toBe(possible(i).replace(String(first.right), ''));
});

test('Undo steps back one action at a time, and Erase empties a square', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[1]);
  const start = await game.grid(page);
  const [first, second] = await blanks(page);
  await expect(page.locator(game.tool('undo'))).toBeDisabled();

  await press(game.cell(first.at));
  await press(game.key(first.right)); // one
  await press(game.tool('notes')); // two
  await press(game.cell(second.at));
  await press(game.key(second.wrong)); // three
  await press(game.tool('erase')); // four
  await expect(page.locator(game.cell(second.at))).toHaveText('');

  await press(game.tool('undo')); // the erase
  await expect(page.locator(game.cell(second.at))).toHaveText(String(second.wrong));
  await press(game.tool('undo')); // the wrong digit: the notes it covered are back
  expect(await game.notes(page, second.at)).not.toBe('');
  await press(game.tool('undo')); // all the notes
  expect(await game.notes(page, second.at)).toBe('');
  await expect(page.locator(game.cell(first.at))).toHaveText(String(first.right));
  await press(game.tool('undo')); // the first digit
  expect(await game.grid(page)).toEqual(start);
  await expect(page.locator(game.tool('undo'))).toBeDisabled();
});

test('the keyboard moves the selection, places, erases, pencils and undoes', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[1]);
  const [first] = await blanks(page);

  // The arrows start from the middle square and wrap round the edges.
  await page.keyboard.press('ArrowRight');
  expect(await game.selected(page)).toBe(41);
  await page.keyboard.press('ArrowUp');
  expect(await game.selected(page)).toBe(32);
  for (let n = 0; n < 4; n++) await page.keyboard.press('ArrowRight');
  expect(await game.selected(page)).toBe(27);
  await page.keyboard.press('ArrowLeft');
  expect(await game.selected(page)).toBe(35);
  for (let n = 0; n < 6; n++) await page.keyboard.press('ArrowDown');
  expect(await game.selected(page)).toBe(8);
  await page.keyboard.press('ArrowUp');
  expect(await game.selected(page)).toBe(80);

  await game.select(page, press, first.at);
  await page.keyboard.press(String(first.right));
  await expect(page.locator(game.cell(first.at))).toHaveText(String(first.right));
  await page.keyboard.press('Backspace');
  await expect(page.locator(game.cell(first.at))).toHaveText('');

  await page.keyboard.press('p');
  await expect(page.locator(game.tool('pencil'))).toHaveText('Pencil on');
  await page.keyboard.press('3');
  expect(await game.notes(page, first.at)).toBe('3');
  await page.keyboard.press('Control+z');
  expect(await game.notes(page, first.at)).toBe('');

  // Behind the menu the keys do nothing.
  await game.toMenu(page, press);
  await page.keyboard.press('ArrowRight');
  await press(game.resume);
  expect(await game.selected(page)).toBe(first.at);
});

test('the clock runs only in play, and comes back with the puzzle', async ({ page, arcade, press }) => {
  await holdTime(page);
  await pickUp(page, press, { open: 5, seconds: 75 });
  await expect(page.locator(game.time)).toHaveText('1:15');
  await page.clock.runFor(2000);
  await expect(page.locator(game.time)).toHaveText('1:17');

  // Opening the menu keeps the time, in case the page is closed from there.
  expect((await kept(page)).el).toBe(75);
  await game.toMenu(page, press);
  expect((await kept(page)).el).toBe(77);
  await page.clock.runFor(5000);
  await press(game.resume);
  await expect(page.locator(game.time)).toHaveText('1:17');

  // Closed from the menu, the page keeps the time it had.
  await game.toMenu(page, press);
  await page.reload();
  await press(game.tile);
  await press(game.resume);
  await expect(page.locator(game.time)).toHaveText('1:17');
});

test('the time is kept every 15 seconds and when the page is hidden, so closing the page mid-puzzle loses little', async ({ page, arcade, press }) => {
  await holdTime(page);
  await pickUp(page, press, { open: 5, seconds: 75 });
  expect((await kept(page)).el).toBe(75);

  // Nothing touched for 20 seconds: the time was kept when the clock passed 1:30.
  await page.clock.runFor(20_000);
  await expect(page.locator(game.time)).toHaveText('1:35');
  expect((await kept(page)).el).toBe(90);

  // The player switches to another app. The phone may close the page behind them, so it is kept now.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect((await kept(page)).el).toBe(95);
  await page.reload();
  await press(game.tile);
  await press(game.resume);
  await expect(page.locator(game.time)).toHaveText('1:35');
});

test('a new puzzle is kept from the start, in place of the one before', async ({ page, arcade, press }) => {
  await pickUp(page, press, { open: 5, seconds: 75 });
  const old = await kept(page);
  await game.toMenu(page, press);
  await press(game.start[1]);
  const fresh = await kept(page);
  expect(fresh.p).toEqual(await game.grid(page));
  expect(fresh.p).not.toEqual(old.p);
  expect(fresh.el).toBe(0);

  // Closed before a single move, it is the one that comes back.
  await page.reload();
  await press(game.tile);
  await press(game.resume);
  expect(await game.grid(page)).toEqual(fresh.p);
});

test('solving shows the result, keeps the best time, and leaves nothing to resume', async ({ page, arcade, press }) => {
  await holdTime(page);
  const { solution, left } = await pickUp(page, press, { seconds: 200 });
  await press(game.cell(left[0]));
  await press(game.key(solution[left[0]]));
  await expect(page.locator(game.level)).toHaveText('Medium · solved');
  await expect(page.locator(game.result.card)).toHaveCount(0);
  await page.clock.runFor(600);

  await expect(page.locator(game.result.title)).toHaveText('Solved!');
  await expect(page.locator(game.result.text)).toHaveText('Medium puzzle in 3:20');
  await expect(page.locator(game.result.note)).toHaveText('Your first medium solve without hints!');
  await expect(page.locator(game.result.again)).toHaveText('New puzzle');
  // The clock has stopped.
  await page.clock.runFor(3000);
  await expect(page.locator(game.time)).toHaveText('3:20');

  await press(game.result.menu);
  await expect(page.locator(game.resume)).toBeHidden();
  await expect(page.locator(game.best)).toHaveText('Best times: Medium 3:20');

  // After a reload the best time is still there, and the solved puzzle is not.
  await page.reload();
  await press(game.tile);
  await expect(page.locator(game.resume)).toBeHidden();
  await expect(page.locator(game.best)).toHaveText('Best times: Medium 3:20');
});

test('New puzzle on the result card starts a fresh one', async ({ page, arcade, press }) => {
  await holdTime(page);
  const { solution, left } = await pickUp(page, press, { seconds: 200 });
  await press(game.cell(left[0]));
  await press(game.key(solution[left[0]]));
  await page.clock.runFor(600);
  await press(game.result.again);
  await expect(page.locator(game.result.card)).toHaveCount(0);
  await expect(page.locator(game.level)).toHaveText('Medium');
  await expect(page.locator(game.time)).toHaveText('0:00');
  expect((await game.grid(page)).filter(Boolean)).toHaveLength(32);
  await game.toMenu(page, press);
  await expect(page.locator(game.resume)).toBeVisible();
});

for (const [name, { seconds, hint, text, note, best }] of Object.entries({
  'a slower solve leaves the best time alone': { seconds: 200, text: 'Medium puzzle in 3:20', note: 'Best: 1:40', best: 'Best times: Easy 0:59 · Medium 1:40' },
  'a faster solve is the new best time': { seconds: 50, text: 'Medium puzzle in 0:50', note: 'New best time!', best: 'Best times: Easy 0:59 · Medium 0:50' },
  'a solve with a hint does not count': {
    seconds: 50,
    hint: true,
    text: 'Medium puzzle in 0:50 · 1 hint',
    note: 'Hints were used, so this one doesn’t count toward your best time.',
    best: 'Best times: Easy 0:59 · Medium 1:40',
  },
})) {
  test(name, async ({ page, arcade, press }) => {
    await holdTime(page);
    const { solution, left } = await pickUp(page, press, { seconds, best: { 0: 59, 1: 100 } });
    if (hint) {
      await press(game.tool('hint'));
    } else {
      await press(game.cell(left[0]));
      await press(game.key(solution[left[0]]));
    }
    await page.clock.runFor(600);
    await expect(page.locator(game.result.text)).toHaveText(text);
    await expect(page.locator(game.result.note)).toHaveText(note);
    await press(game.result.menu);
    await expect(page.locator(game.best)).toHaveText(best);
  });
}

test('a mistake on the way is named in the result', async ({ page, arcade, press }) => {
  await holdTime(page);
  const { solution, left } = await pickUp(page, press, { open: 2, seconds: 61 });
  await press(game.cell(left[0]));
  await press(game.key((solution[left[0]] % 9) + 1));
  await press(game.key(solution[left[0]]));
  await press(game.cell(left[1]));
  await press(game.key(solution[left[1]]));
  await page.clock.runFor(600);
  await expect(page.locator(game.result.text)).toHaveText('Medium puzzle in 1:01 · 1 mistake');
});
