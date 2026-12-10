import { expect } from '@playwright/test';
import shell from './shell.js';

const root = '.g-chess';
/** A square by its number: 0 is a8, 7 is h8, 56 is a1, 63 is h1. */
const square = (i) => `${root} .sq:nth-child(${i + 1})`;
/** A square by its name, such as "e2". */
const at = (name) => 'abcdefgh'.indexOf(name[0]) + (8 - Number(name[1])) * 8;
const chip = (seat) => `${root} .tt-score > :nth-child(${seat === 1 ? 1 : 3})`;

/** The board as its accessible labels, e.g. "e2, white pawn". */
const position = (page) => page.locator(`${root} .sq`).evaluateAll((squares) => squares.map((q) => q.getAttribute('aria-label')).join('|'));

/** The board as 64 letters, row by row from the top: KQRBNP for White, kqrbnp for Black, - empty. */
const board = (page) =>
  page.locator(`${root} .sq`).evaluateAll((squares) =>
    squares
      .map((q) => {
        const label = q.getAttribute('aria-label').split(', ')[1];
        if (!label) return '-';
        const [colour, name] = label.split(' ');
        const letter = { king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p' }[name];
        return colour === 'white' ? letter.toUpperCase() : letter;
      })
      .join(''),
  );

/** The squares with a class on them, as a list of numbers. */
const marked = (page, selector) => page.locator(`${root} .sq`).evaluateAll((squares, selector) => squares.flatMap((q, i) => (q.matches(selector) ? [i] : [])), selector);

/** Picks up the piece on one square and puts it on another. Squares are names, such as "e2". */
async function move(page, press, from, to) {
  await press(square(at(from)));
  await expect(page.locator(`${root} .sq.picked`)).toHaveCount(1);
  await press(square(at(to)));
}

export default {
  ...shell,
  id: 'chess',
  position,
  board,
  name: 'Chess',
  category: 'board',
  tile: '#home [data-game="chess"]',
  root,
  screen: root,
  status: `${root} .status`,
  hint: `${root} .hint`,
  square,
  at,
  /** The Rules button the game draws between the two names. */
  ownRules: `${root} .mid`,
  /** What each side has taken, as the glyphs in its tray, and the lead in material if that side has it. Seat 1 is White, whose tray is below the board. */
  tray: async (page, seat) => {
    const tray = page.locator(`${root} .tray >> nth=${seat === 1 ? 1 : 0}`);
    return { pieces: (await tray.locator('span').allTextContents()).join(''), lead: (await tray.locator('b').allTextContents()).join('') };
  },
  /** A seat's name, as text. */
  seat: (page, seat) => page.locator(`${chip(seat)} span:last-child`).textContent(),
  /** Whose chip is lit: 1 for White, 2 for Black, or 0 when the game is over. */
  toPlay: (page) => page.locator(`${root} .tt-score .sc`).evaluateAll((chips) => (chips[0].classList.contains('on') ? 1 : chips[2].classList.contains('on') ? 2 : 0)),
  /** The squares the piece in hand may move to without taking. */
  targets: (page) => marked(page, '.sq.to'),
  /** The squares where the piece in hand may take. */
  takes: (page) => marked(page, '.sq.take'),
  /** The square of the piece in hand, or -1. */
  picked: async (page) => (await marked(page, '.sq.picked'))[0] ?? -1,
  /** The square of a king in check, or -1. */
  checked: async (page) => (await marked(page, '.sq.check'))[0] ?? -1,
  /** The two squares of the newest move. */
  trail: (page) => marked(page, '.sq.trail'),
  /** Moves a piece from one named square to another, tap by tap. */
  play: move,
  /** One move by the player, without waiting for the reply. */
  move: (page, press) => move(page, press, 'e2', 'e4'),

  async solo(page, press) {
    await expect(page.locator(`${root} .status`)).toHaveText('Your move');
    const initial = await position(page);

    // Picking up the e-pawn offers exactly two squares: e3 and e4.
    await press(square(at('e2')));
    await expect(page.locator(`${root} .sq.to`)).toHaveCount(2);
    await press(square(at('e4')));
    await expect(page.locator(square(at('e4')))).toHaveAttribute('aria-label', 'e4, white pawn');
    const mine = await position(page);

    await expect.poll(() => position(page), { timeout: 10_000 }).not.toBe(mine);
    await expect(page.locator(`${root} .status`)).toHaveText(/^Your move/);

    await press(shell.undo);
    expect(await position(page)).toBe(initial);
  },

  async duo(page, press) {
    await expect(page.locator(chip(1))).toHaveClass(/\bon\b/);
    await move(page, press, 'e2', 'e4');
    await expect(page.locator(chip(2))).toHaveClass(/\bon\b/);
    await move(page, press, 'e7', 'e5');
    await expect(page.locator(square(at('e4')))).toHaveAttribute('aria-label', 'e4, white pawn');
    await expect(page.locator(square(at('e5')))).toHaveAttribute('aria-label', 'e5, black pawn');
    await expect(page.locator(chip(1))).toHaveClass(/\bon\b/);
  },
};
