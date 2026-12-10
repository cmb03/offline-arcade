import { expect } from '@playwright/test';

/** Nine characters, one per square: X, O or - */
const position = (page) =>
  page.locator('#board .cell').evaluateAll((cells) => cells.map((c) => c.dataset.v || '-').join(''));

export default {
  id: 'tic-tac-toe',
  name: 'Tic Tac Toe',
  category: 'board',
  tile: '#home [data-game="tic-tac-toe"]',
  menu: '#tmenu',
  screen: '#ttt',
  start: { 1: '#tgo1', 2: '#tgo2' },
  resume: '#tResume',
  home: '#tHome',
  rules: null,

  async toMenu(page, press) {
    await press('#tMenuBtn');
  },

  async solo(page, press) {
    await expect(page.locator('#tStat')).toHaveText('Your turn');
    expect(await position(page)).toBe('---------');

    await press('#board .cell[data-i="4"]');
    expect((await position(page))[4]).toBe('X');

    // The CPU answers with exactly one O, then hands the turn back.
    await expect.poll(() => position(page)).toMatch(/^[X-]*O[X-]*$/);
    await expect(page.locator('#tStat')).toHaveText('Your turn');

    // Undo takes back the player's move and the CPU's reply.
    await press('#tUndo');
    expect(await position(page)).toBe('---------');
    await expect(page.locator('#tUndo')).toBeDisabled();
  },

  async duo(page, press) {
    await expect(page.locator('#tStat')).toHaveText("X's turn");
    await press('#board .cell[data-i="0"]');
    await expect(page.locator('#tStat')).toHaveText("O's turn");
    await press('#board .cell[data-i="1"]');
    expect(await position(page)).toBe('XO-------');
    await expect(page.locator('#tStat')).toHaveText("X's turn");
  },
};
