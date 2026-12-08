import { expect } from '@playwright/test';
import shell from './shell.js';

const root = '.g-checkers';
const square = (i) => `${root} .sq:nth-child(${i + 1})`;
const chip = (seat) => `${root} .tt-score > :nth-child(${seat === 1 ? 1 : 3})`;

/** 64 characters, row by row from the top: b/r men, B/R kings, - empty */
const position = (page) =>
  page.locator(`${root} .sq`).evaluateAll((squares) =>
    squares
      .map((q) => {
        const piece = q.querySelector('.piece');
        if (!piece) return '-';
        const side = piece.classList.contains('blue') ? 'b' : 'r';
        return piece.classList.contains('king') ? side.toUpperCase() : side;
      })
      .join(''),
  );

/** The squares with a class on them, or on the piece that stands there, as a list of numbers. */
const marked = (page, selector) => page.locator(`${root} .sq`).evaluateAll((squares, selector) => squares.flatMap((q, i) => (q.matches(selector) || q.querySelector(selector) ? [i] : [])), selector);

/** Picks up the piece on `from`, then moves it to `to`, or to the first square on offer. */
async function move(page, press, from, to) {
  await press(square(from));
  await expect(page.locator(`${root} .sq.to`)).not.toHaveCount(0);
  await press(to == null ? `${root} .sq.to >> nth=0` : square(to));
}

export default {
  ...shell,
  id: 'checkers',
  position,
  name: 'Checkers',
  category: 'board',
  tile: '#home [data-game="checkers"]',
  root,
  screen: root,
  status: `${root} .status`,
  hint: `${root} .hint`,
  square,
  /** The Rules button the game draws between the two counts. */
  ownRules: `${root} .mid`,
  /** A seat's name and its count of pieces, as text. Seat 1 is blue. */
  seat: async (page, seat) => ({ name: await page.locator(`${chip(seat)} span`).textContent(), left: await page.locator(`${chip(seat)} b`).textContent() }),
  /** Whose chip is lit: 1, 2, or 0 when the game is over. */
  toPlay: (page) => page.locator(`${root} .tt-score .sc`).evaluateAll((chips) => (chips[0].classList.contains('on') ? 1 : chips[2].classList.contains('on') ? 2 : 0)),
  /** The squares the piece in hand may go to. */
  targets: (page) => marked(page, '.sq.to'),
  /** The squares of the pieces that glow because they have to jump. */
  glowing: (page) => marked(page, '.piece.can'),
  /** The square of the piece in hand, or -1. */
  picked: async (page) => (await marked(page, '.piece.picked'))[0] ?? -1,
  /** The squares of pieces taken so far in a run of jumps that is half made. */
  fading: (page) => marked(page, '.piece.gone'),
  /** The squares the newest move passed over. */
  trail: (page) => marked(page, '.sq.trail'),
  /** Moves the piece on one square to another, tap by tap. */
  play: move,
  /** Makes every roll of the dice the same, so the computer's play can be foretold. Call it at the menu. */
  fixDice: (page) =>
    page.evaluate(() => {
      Math.random = () => 0.5;
    }),
  /** One move by the player, without waiting for the reply. */
  move: (page, press) => move(page, press, 42),

  async solo(page, press) {
    await expect(page.locator(`${root} .status`)).toHaveText('Your turn');
    const initial = await position(page);
    expect(initial.split('b').length - 1).toBe(12);
    expect(initial.split('r').length - 1).toBe(12);

    await move(page, press, 42);
    const mine = await position(page);
    expect(mine[42]).toBe('-');
    expect(mine).not.toBe(initial);

    // The CPU moves one red piece and hands the turn back.
    await expect.poll(() => position(page)).not.toBe(mine);
    await expect(page.locator(`${root} .status`)).toHaveText('Your turn');

    await press(shell.undo);
    expect(await position(page)).toBe(initial);
  },

  async duo(page, press) {
    const initial = await position(page);
    await expect(page.locator(chip(1))).toHaveClass(/\bon\b/);
    await move(page, press, 42);
    await expect(page.locator(chip(2))).toHaveClass(/\bon\b/);
    await move(page, press, 21);
    await expect(page.locator(chip(1))).toHaveClass(/\bon\b/);
    const after = await position(page);
    expect(after[42]).toBe('-');
    expect(after[21]).toBe('-');
    expect(after).not.toBe(initial);
  },
};
