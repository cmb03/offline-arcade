import { expect } from '@playwright/test';
import shell from './shell.js';

const root = '.g-tic-tac-toe';
const square = (i) => `${root} .square:nth-of-type(${i + 1})`;
const chip = (n) => `${root} .tt-score > :nth-child(${n})`;

/** Nine characters, one per square: X, O or - */
const position = (page) => page.locator(`${root} .square`).evaluateAll((squares) => squares.map((s) => s.dataset.v || '-').join(''));

export default {
  ...shell,
  id: 'tic-tac-toe',
  position,
  name: 'Tic Tac Toe',
  category: 'board',
  tile: '#home [data-game="tic-tac-toe"]',
  root,
  screen: root,
  rules: null,
  status: `${root} .status`,
  hint: `${root} .hint`,
  square,
  position,
  /** The counts on the three score chips, as text: X, draws, O. */
  tally: (page) => page.locator(`${root} .sc b`).allTextContents(),
  /** The names on the two players' chips. */
  names: async (page) => [await page.locator(`${chip(1)} span`).textContent(), await page.locator(`${chip(3)} span`).textContent()],
  /** The squares lit up as the winning line, as a list of numbers. */
  won: (page) => page.locator(`${root} .square`).evaluateAll((squares) => squares.flatMap((s, i) => (s.classList.contains('won') ? [i] : []))),
  /** The square holding the mark that Vanish mode takes next, or -1. */
  fading: (page) => page.locator(`${root} .square`).evaluateAll((squares) => squares.findIndex((s) => s.classList.contains('fading'))),
  /** One move by the player, without waiting for the reply. */
  move: (page, press) => press(square(4)),

  async solo(page, press) {
    await expect(page.locator(`${root} .status`)).toHaveText('Your turn');
    expect(await position(page)).toBe('---------');

    await press(square(4));
    expect((await position(page))[4]).toBe('X');

    // The CPU answers with exactly one O, then hands the turn back.
    await expect.poll(() => position(page)).toMatch(/^[X-]*O[X-]*$/);
    await expect(page.locator(`${root} .status`)).toHaveText('Your turn');

    // Undo takes back the player's move and the CPU's reply.
    await press(shell.undo);
    expect(await position(page)).toBe('---------');
    await expect(page.locator(shell.undo)).toBeDisabled();
  },

  async duo(page, press) {
    await expect(page.locator(`${root} .status`)).toHaveText("X's turn");
    await press(square(0));
    await expect(page.locator(`${root} .status`)).toHaveText("O's turn");
    await press(square(1));
    expect(await position(page)).toBe('XO-------');
    await expect(page.locator(`${root} .status`)).toHaveText("X's turn");
  },
};
