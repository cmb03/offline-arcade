import { expect } from '@playwright/test';

/** The board as its accessible labels, e.g. "e2, white pawn". */
const position = (page) =>
  page.locator('#chBoard .ch-q').evaluateAll((squares) => squares.map((q) => q.getAttribute('aria-label')).join('|'));

const square = (i) => `#chBoard .ch-q[data-i="${i}"]`;
const E2 = 52, E4 = 36, E7 = 12, E5 = 28;

export default {
  id: 'chess',
  position,
  name: 'Chess',
  category: 'board',
  tile: '#home [data-game="chess"]',
  menu: '#chmenu',
  screen: '#ch',
  start: { 1: '#chgo1', 2: '#chgo2' },
  resume: '#chResume',
  home: '#chHome',
  rules: { open: '#chHowM', overlay: '#chrules', close: '#chRulesOk' },

  async toMenu(page, press) {
    await press('#chMenuBtn');
  },

  async solo(page, press) {
    await expect(page.locator('#chStat')).toHaveText('Your move');
    const initial = await position(page);

    // Selecting the e-pawn offers exactly two squares: e3 and e4.
    await press(square(E2));
    await expect(page.locator('#chBoard .ch-q.tg')).toHaveCount(2);
    await press(square(E4));
    await expect(page.locator(square(E4))).toHaveAttribute('aria-label', 'e4, white pawn');
    const mine = await position(page);

    await expect.poll(() => position(page), { timeout: 10_000 }).not.toBe(mine);
    await expect(page.locator('#chStat')).toHaveText(/^Your move/);

    await press('#chUndo');
    expect(await position(page)).toBe(initial);
  },

  async duo(page, press) {
    await press(square(E2));
    await press(square(E4));
    await expect(page.locator('#chcB')).toHaveClass(/\bon\b/);
    await press(square(E7));
    await press(square(E5));
    await expect(page.locator(square(E4))).toHaveAttribute('aria-label', 'e4, white pawn');
    await expect(page.locator(square(E5))).toHaveAttribute('aria-label', 'e5, black pawn');
    await expect(page.locator('#chcW')).toHaveClass(/\bon\b/);
  },
};
