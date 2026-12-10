import { expect } from '@playwright/test';
import shell from './shell.js';

const root = '.g-dominoes';
const status = `${root} .status`;
const chip = (n) => `${root} .tt-score > :nth-child(${n})`;
const passCard = shell.pass.card;

/** Tiles in the line of play. Each tile is drawn with one divider line. */
const chainLength = (page) => page.locator(`${root} .felt line`).count();
/** The line of play as it is drawn, and the tiles in the hand that is showing. */
const position = (page) =>
  page.locator(root).evaluate((game) => [game.querySelector('.felt svg').innerHTML, ...[...game.querySelectorAll('.hand .tile')].map((tile) => tile.innerHTML)].join('|'));
const handSize = (page) => page.locator(`${root} .hand .tile`).count();
/** The hand that is face up, as text: "6-6 5-3". Read from the tiles' labels. */
const hand = (page) =>
  page.locator(`${root} .hand button.tile`).evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('aria-label').match(/\d/g).join('-')).join(' '));

/**
 * Takes the current player's turn the way a person would: play a tile that
 * fits, choose a side if it fits both ends, otherwise draw until one fits,
 * and pass if the boneyard runs out. Returns 'played' or 'passed'.
 */
async function takeTurn(page, press) {
  for (let step = 0; step < 40; step++) {
    const sides = page.locator(`${root} .moves [data-side]`);
    if (await sides.count()) {
      await press(`${root} .moves [data-side] >> nth=0`);
      return 'played';
    }
    const playable = page.locator(`${root} .hand button.tile.fits`);
    if (await playable.count()) {
      const before = await chainLength(page);
      const tiles = await handSize(page);
      await press(`${root} .hand button.tile.fits >> nth=0`);
      // The tile is on the table, or the round ended with it, or it fits both ends and the side buttons are showing.
      if ((await chainLength(page)) > before || (await handSize(page)) < tiles) return 'played';
      continue;
    }
    const draw = page.locator(`${root} .moves [data-act="draw"]`);
    if (await draw.count()) {
      await press(`${root} .moves [data-act="draw"]`);
      continue;
    }
    await press(`${root} .moves [data-act="pass"]`);
    return 'passed';
  }
  throw new Error('Dominoes turn did not finish');
}

export default {
  ...shell,
  id: 'dominoes',
  position,
  name: 'Dominoes',
  category: 'cards',
  tile: '#home [data-game="dominoes"]',
  root,
  screen: root,
  status,
  hint: `${root} .hint`,
  /** The card shown while the phone changes hands, its heading and its button, and the tiles of a hand that is face up. */
  handoff: passCard,
  handoffTitle: shell.pass.title,
  ready: shell.pass.ready,
  faceUp: `${root} .hand button.tile`,
  faceDown: `${root} .hand span.tile`,
  /** The card at the end of a round. The shell draws it like the result card, with its own first button. */
  round: { ...shell.result, leftover: shell.result.picture, next: shell.result.again },
  /** The row that shows the other player's hand as a count and tile backs. */
  theirs: `${root} .theirs span`,
  theirTiles: `${root} .theirs i`,
  draw: `${root} .moves [data-act="draw"]`,
  pass: `${root} .moves [data-act="pass"]`,
  side: (side) => `${root} .moves [data-side="${side}"]`,
  fitting: `${root} .hand button.tile.fits`,
  dull: `${root} .hand button.tile.dull`,
  /** A tile in the hand that is face up, by its two numbers. */
  tileOf: (a, b) => `${root} .hand button.tile[aria-label^="Tile ${Math.min(a, b)} and ${Math.max(a, b)}"]`,
  hand,
  /** The line of play in words, end to end: "3–6, 6–6", or "empty". */
  line: async (page) => (await page.locator(`${root} .felt svg`).getAttribute('aria-label')).replace('Line of play: ', ''),
  /** The words drawn on an empty table. */
  tableText: `${root} .felt text`,
  /** True when the line of play is drawn for the size the table is now. */
  tableFits: (page) => page.locator(`${root} .felt`).evaluate((felt) => felt.firstChild.getAttribute('viewBox') === `0 0 ${felt.clientWidth} ${felt.clientHeight}`),
  /** A tile that shook because it does not fit. */
  shaken: `${root} .hand button.tile.wrong`,
  picked: `${root} .hand button.tile.picked`,
  /** The dots on the tiles drawn on the round card. */
  dotsLeft: (page) => page.locator('.app-result .app-picture circle').count(),
  handSize,
  /** How many rows the hand takes on screen. */
  rowsInHand: (page) => page.locator(`${root} .hand .tile`).evaluateAll((tiles) => new Set(tiles.map((tile) => tile.offsetTop + tile.offsetHeight)).size),
  chainLength,
  takeTurn,
  /** One turn by the player, without waiting for the reply. */
  move: (page, press) => takeTurn(page, press),
  /** The numbers on the three chips, as text: the first seat's score, the boneyard, the second seat's score. */
  chips: (page) => page.locator(`${root} .sc b`).allTextContents(),
  names: async (page) => [await page.locator(`${chip(1)} span`).textContent(), await page.locator(`${chip(3)} span`).textContent()],

  async solo(page, press) {
    // Whoever holds the highest double starts, so the CPU may move first.
    await expect(page.locator(status)).toHaveText('Your turn', { timeout: 15_000 });
    expect(await handSize(page)).toBeGreaterThanOrEqual(7);
    const before = await chainLength(page);

    const outcome = await takeTurn(page, press);
    if (outcome === 'played') expect(await chainLength(page)).toBe(before + 1);

    // The CPU then plays, draws or passes, and the turn comes back (or the round ends).
    await expect(async () => {
      const myTurn = (await page.locator(status).textContent()) === 'Your turn';
      const roundOver = await page.locator(shell.result.card).isVisible();
      expect(myTurn || roundOver).toBe(true);
    }).toPass({ timeout: 20_000 });
  },

  async duo(page, press) {
    // Two players share the phone, so each turn starts behind a hand-off card.
    const card = page.locator(passCard);
    await expect(card).toBeVisible();
    const first = await page.locator(`${passCard} h2`).textContent();
    expect(first).toMatch(/^Player [12]'s turn$/);
    await expect(page.locator(`${root} .hand button.tile`)).toHaveCount(0); // hand is face down

    await press(`${passCard} [data-act="ok"]`);
    await expect(card).toBeHidden();
    await expect(page.locator(`${root} .hand button.tile`)).toHaveCount(7);

    // The opening player can always play: any tile starts the line.
    expect(await takeTurn(page, press)).toBe('played');
    expect(await chainLength(page)).toBe(1);

    await expect(card).toBeVisible();
    const second = await page.locator(`${passCard} h2`).textContent();
    expect(second).toMatch(/^Player [12]'s turn$/);
    expect(second).not.toBe(first);
    await expect(page.locator(`${root} .hand button.tile`)).toHaveCount(0);
  },
};
