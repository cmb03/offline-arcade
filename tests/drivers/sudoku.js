import { expect } from '@playwright/test';
import shell from './shell.js';
import { solve } from '../support/sudoku-solver.js';

const root = '.g-sudoku';
const cell = (i) => `${root} .cell:nth-child(${i + 1})`;
const key = (digit) => `${root} .key[data-digit="${digit}"]`;
const tool = (name) => `${root} [data-tool="${name}"]`;

/** The 81 cells as digits, 0 for empty. Pencil notes count as empty. */
export const grid = (page) => page.locator(`${root} .cell`).evaluateAll((cells) => cells.map((c) => (c.childElementCount ? 0 : Number(c.textContent) || 0)));

/** Selects a cell. A second tap on a selected cell would let go of it, so this taps only if it must. */
async function select(page, press, i) {
  if (!(await page.locator(cell(i)).evaluate((c) => c.classList.contains('picked')))) await press(cell(i));
}

/** Fills the first empty cell with its correct digit. Returns { cell, digit }. */
export async function fillOne(page, press) {
  const before = await grid(page);
  const { count, first } = solve(before);
  expect(count, 'puzzle has exactly one solution').toBe(1);
  const at = before.indexOf(0);
  const digit = first[at];
  await select(page, press, at);
  await press(key(digit));
  await expect(page.locator(cell(at))).toHaveText(String(digit));
  return { cell: at, digit };
}

export default {
  ...shell,
  id: 'sudoku',
  position: grid,
  name: 'Sudoku',
  category: 'puzzle',
  tile: '#home [data-game="sudoku"]',
  root,
  screen: root,
  start: { 1: shell.start[1] },
  cell,
  key,
  tool,
  select,
  level: `${root} .level`,
  time: `${root} .time`,
  mistakes: `${root} .slips b`,
  /** The line of best times on the menu card. */
  best: '.app-menu .tip',
  grid,
  /** The pencil marks in a cell, as a string of digits. */
  notes: (page, i) => page.locator(`${cell(i)} .notes span`).allTextContents().then((marks) => marks.join('')),
  /** The cell that is selected, or -1. */
  selected: (page) => page.locator(`${root} .cell`).evaluateAll((cells) => cells.findIndex((c) => c.classList.contains('picked'))),
  /** The cells shown as wrong, as a list of numbers. */
  wrong: (page) => page.locator(`${root} .cell`).evaluateAll((cells) => cells.flatMap((c, i) => (c.classList.contains('wrong') ? [i] : []))),
  /** One move by the player. */
  move: (page, press) => fillOne(page, press),
  /** Fills every empty cell with its correct digit, except the last `leave`. */
  async fill(page, press, leave = 0) {
    const before = await grid(page);
    const { first } = solve(before);
    const empty = before.flatMap((digit, i) => (digit ? [] : [i]));
    for (const i of empty.slice(0, empty.length - leave)) {
      await press(cell(i));
      await press(key(first[i]));
    }
    return { solution: first, left: empty.slice(empty.length - leave) };
  },

  async solo(page, press) {
    await expect(page.locator(`${root} .level`)).toHaveText('Medium');
    const initial = await grid(page);
    const givens = initial.filter(Boolean).length;
    expect(givens).toBeGreaterThanOrEqual(17);
    expect(givens).toBeLessThan(81);

    const { cell: at } = await fillOne(page, press);
    await expect(page.locator(`${root} .slips b`)).toHaveText('0');

    await press(tool('undo'));
    await expect(page.locator(cell(at))).toHaveText('');
    expect(await grid(page)).toEqual(initial);
  },
};
