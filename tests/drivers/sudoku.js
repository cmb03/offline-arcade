import { expect } from '@playwright/test';
import { solve } from '../support/sudoku-solver.js';

/** The 81 cells as digits, 0 for empty. Pencil notes count as empty. */
export const grid = (page) =>
  page
    .locator('#sdBoard .sd-c')
    .evaluateAll((cells) => cells.map((c) => (c.childElementCount ? 0 : Number(c.textContent) || 0)));

/** Fills the first empty cell with its correct digit. Returns { cell, digit }. */
export async function fillOne(page, press) {
  const before = await grid(page);
  const { count, first } = solve(before);
  expect(count, 'puzzle has exactly one solution').toBe(1);
  const cell = before.indexOf(0);
  const digit = first[cell];
  await press(`#sdBoard .sd-c[data-i="${cell}"]`);
  await press(`#sdPad .sd-k[data-d="${digit}"]`);
  await expect(page.locator(`#sdBoard .sd-c[data-i="${cell}"]`)).toHaveText(String(digit));
  return { cell, digit };
}

export default {
  id: 'sudoku',
  name: 'Sudoku',
  category: 'puzzle',
  tile: '#home [data-game="sudoku"]',
  menu: '#sdmenu',
  screen: '#sd',
  start: { 1: '#sdNew' },
  resume: '#sdResume',
  home: '#sdHome',
  rules: { open: '#sdHowM', overlay: '#sdrules', close: '#sdRulesOk' },

  async toMenu(page, press) {
    await press('#sdMenuBtn');
  },

  async solo(page, press) {
    await expect(page.locator('#sdLvl')).toHaveText('Medium');
    const initial = await grid(page);
    const givens = initial.filter(Boolean).length;
    expect(givens).toBeGreaterThanOrEqual(17);
    expect(givens).toBeLessThan(81);

    const { cell } = await fillOne(page, press);
    await expect(page.locator('#sdErr')).toHaveText('0');

    await press('#sdUndo');
    await expect(page.locator(`#sdBoard .sd-c[data-i="${cell}"]`)).toHaveText('');
    expect(await grid(page)).toEqual(initial);
  },
};
