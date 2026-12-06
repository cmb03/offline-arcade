import { expect } from '@playwright/test';
import shell from './shell.js';

const root = '.g-four-in-a-row';
const slot = (i) => `${root} .slot:nth-child(${i + 1})`;
const chip = (seat) => `${root} .tt-score > :nth-child(${seat === 1 ? 1 : 3})`;

/** 42 characters, row by row from the top: b (blue), r (red) or - */
const position = (page) =>
  page.locator(`${root} .slot`).evaluateAll((slots) =>
    slots
      .map((c) => {
        const disc = c.querySelector('.disc');
        return !disc ? '-' : disc.classList.contains('p1') ? 'b' : 'r';
      })
      .join(''),
  );

const count = (text, ch) => text.split(ch).length - 1;
const EMPTY = '-'.repeat(42);

export default {
  ...shell,
  id: 'four-in-a-row',
  position,
  name: 'Four in a Row',
  category: 'board',
  tile: '#home [data-game="four-in-a-row"]',
  root,
  screen: root,
  status: `${root} .status`,
  hint: `${root} .hint`,
  /** The top slot of a column (0 to 6). A press there drops a disc in that column. */
  column: (col) => slot(col),
  /** The Rules button the game draws between the two scores. */
  ownRules: `${root} .mid`,
  /** A seat's name and its count of games won, as text. */
  seat: async (page, seat) => ({ name: await page.locator(`${chip(seat)} span`).textContent(), won: await page.locator(`${chip(seat)} b`).textContent() }),
  position,
  /** How many discs are lit up as the winning line. */
  glowing: (page) => page.locator(`${root} .disc.glow`).count(),
  /** One move by the player, without waiting for the reply. */
  move: (page, press) => press(slot(3)),

  async solo(page, press) {
    await expect(page.locator(`${root} .status`)).toHaveText('Your turn');
    expect(await position(page)).toBe(EMPTY);

    // A disc dropped in the middle column lands on the bottom row.
    await press(slot(3));
    expect((await position(page))[38]).toBe('b');

    await expect.poll(async () => count(await position(page), 'r')).toBe(1);
    await expect(page.locator(`${root} .status`)).toHaveText('Your turn');

    await press(shell.undo);
    expect(await position(page)).toBe(EMPTY);
  },

  async duo(page, press) {
    await press(slot(3));
    await expect(page.locator(chip(2))).toHaveClass(/\bon\b/);
    await press(slot(3));
    const after = await position(page);
    expect(after[38]).toBe('b');
    expect(after[31]).toBe('r'); // stacked on top of the first disc
    await expect(page.locator(chip(1))).toHaveClass(/\bon\b/);
  },
};
