import { expect } from '@playwright/test';

/** Tiles in the line of play. Each tile is drawn with one divider line. */
const chainLength = (page) => page.locator('#dSvg line').count();
/** The line of play as it is drawn, and the tiles in the hand that is showing. */
const position = (page) => page.evaluate(() => [document.getElementById('dSvg').innerHTML, ...[...document.querySelectorAll('#dHand .dt')].map((tile) => tile.innerHTML)].join('|'));
const handSize = (page) => page.locator('#dHand .dt').count();

/**
 * Takes the current player's turn the way a person would: play a tile that
 * fits, choose a side if it fits both ends, otherwise draw until one fits,
 * and pass if the boneyard runs out. Returns 'played' or 'passed'.
 */
async function takeTurn(page, press) {
  for (let step = 0; step < 40; step++) {
    const sides = page.locator('#dAct button[data-side]');
    if (await sides.count()) {
      await press(sides.first());
      return 'played';
    }
    const playable = page.locator('#dHand button.dt.ok');
    if (await playable.count()) {
      const before = await chainLength(page);
      await press(playable.first());
      if ((await chainLength(page)) > before) return 'played';
      continue; // the tile fits both ends, so side buttons are now showing
    }
    const draw = page.locator('#dAct button[data-act="draw"]');
    if (await draw.count()) {
      await press(draw);
      continue;
    }
    await press('#dAct button[data-act="pass"]');
    return 'passed';
  }
  throw new Error('Dominoes turn did not finish');
}

export default {
  id: 'dominoes',
  position,
  name: 'Dominoes',
  category: 'cards',
  tile: '#home [data-game="dominoes"]',
  menu: '#dmenu',
  screen: '#dom',
  start: { 1: '#dgo1', 2: '#dgo2' },
  resume: '#dResume',
  home: '#dHome',
  rules: { open: '#dHowM', overlay: '#dhelp', close: '#dHelpOk' },
  /** The card shown while the phone changes hands, and the tiles of a hand that is face up. */
  handoff: '#dpass',
  faceUp: '#dHand button.dt',

  async toMenu(page, press) {
    await press('#dMenuBtn');
  },

  async solo(page, press) {
    // Whoever holds the highest double starts, so the CPU may move first.
    await expect(page.locator('#dStat')).toHaveText('Your turn', { timeout: 15_000 });
    expect(await handSize(page)).toBeGreaterThanOrEqual(7);
    const before = await chainLength(page);

    const outcome = await takeTurn(page, press);
    if (outcome === 'played') expect(await chainLength(page)).toBe(before + 1);

    // The CPU then plays, draws or passes, and the turn comes back (or the round ends).
    await expect(async () => {
      const myTurn = (await page.locator('#dStat').textContent()) === 'Your turn';
      const roundOver = await page.locator('#dround').isVisible();
      expect(myTurn || roundOver).toBe(true);
    }).toPass({ timeout: 20_000 });
  },

  async duo(page, press) {
    // Two players share the phone, so each turn starts behind a hand-off card.
    const card = page.locator('#dpass');
    await expect(card).toBeVisible();
    const first = await page.locator('#dpTitle').textContent();
    expect(first).toMatch(/^Player [12]'s turn$/);
    await expect(page.locator('#dHand button.dt')).toHaveCount(0); // hand is face down

    await press('#dpGo');
    await expect(card).toBeHidden();
    await expect(page.locator('#dHand button.dt')).toHaveCount(7);

    // The opening player can always play: any tile starts the line.
    expect(await takeTurn(page, press)).toBe('played');
    expect(await chainLength(page)).toBe(1);

    await expect(card).toBeVisible();
    const second = await page.locator('#dpTitle').textContent();
    expect(second).toMatch(/^Player [12]'s turn$/);
    expect(second).not.toBe(first);
    await expect(page.locator('#dHand button.dt')).toHaveCount(0);
  },
};
