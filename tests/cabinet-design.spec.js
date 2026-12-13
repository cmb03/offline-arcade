import { test, expect } from './support/arcade.js';
import { fileURLToPath } from 'node:url';
import { discoverGames } from '../build/build.mjs';

// One play-state entry per discovered game. The guard below fails on an addition
// without a real surface check. An exception needs a reason, not a skipped test.
const cabinet = {
  'air-hockey': { surface: 'canvas', full: true }, // Edge-to-edge rink uses its own Pause.
  checkers: { surface: '.rim', rim: true },
  chess: { surface: '.rim', rim: true },
  dominoes: { surface: '.felt' }, // Its variable-length felt table is the board.
  'dots-and-boxes': { surface: '.board-frame', rim: true, guidance: '.hint', confirm: '[data-edge]', action: 'Claim Edge' },
  'fifteen-puzzle': { surface: '.fp-board-shell', rim: true, guidance: '.fp-stat-label' },
  'four-in-a-row': { surface: '.rack', rim: true },
  gomoku: { surface: '.rim', rim: true, guidance: '.hint', confirm: '.pt', action: 'Place' },
  'lights-out': { surface: '.lo-board-shell', rim: true, guidance: '.lo-stat-label' },
  mancala: { surface: '.board-shell', rim: true, guidance: '.reason-box' },
  minesweeper: { surface: '.board-rim', rim: true, guidance: '.hint' },
  nonograms: { surface: '.ng-viewport', rim: 'scroll', guidance: '.hint' },
  'number-merge': { surface: '.nm-board-shell', rim: true, guidance: '.nm-stat-label' },
  'peg-solitaire': { surface: '.ps-board-shell', rim: true, guidance: '.ps-stat-label' },
  snake: { surface: '.sn-board-shell', rim: true, guidance: '.sn-stat-label' },
  sudoku: { surface: '.mat', rim: true },
  'tic-tac-toe': { surface: '.tray', rim: true },
};

const ids = Object.keys(cabinet).sort();

test('every bundled game has an explicit design contract entry and home tile', async ({ page, arcade }) => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  expect(ids, 'add a play-state surface and acceptance for the new game in this test').toEqual(discoverGames(src).sort());
  const home = await page.locator('#home [data-game]').evaluateAll((tiles) => tiles.map(({ dataset }) => dataset.game).sort());
  expect(home).toEqual(ids);
});

const contrast = (el, swatch) => {
  const lum = (color) => {
    const c = color.match(/[\d.]+/g).slice(0, 3).map(Number);
    return c.map((v) => v / 255).map((s) => s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const fg = lum(swatch ? getComputedStyle(el).backgroundColor : getComputedStyle(el).color);
  let painted = swatch ? el.parentElement : el;
  while (painted && getComputedStyle(painted).backgroundColor === 'rgba(0, 0, 0, 0)') painted = painted.parentElement;
  const bg = lum(getComputedStyle(painted).backgroundColor);
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
};

for (const [id, cfg] of Object.entries(cabinet)) {
  test(`${id}: real play uses readable, reachable cabinet design`, async ({ page, arcade, press, hasTouch }) => {
    // The phone project already runs at 390×844; this additionally exercises the tight frame.
    const sizes = hasTouch ? [[360, 640], [390, 844]] : [[1280, 800]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      await press(`#home [data-game="${id}"]`);
      if (id === 'gomoku') await press('.app-menu [data-opt="confirm"] [data-v="1"]');
      await press(page.locator('.app-menu [data-act="start"]').first());
      const app = page.locator('.app:visible');
      const game = app.locator(`.g-${id}`);
      const board = game.locator(cfg.surface).first();
      await expect(board).toBeVisible();
      const rect = await board.boundingBox();
      expect(rect.x, 'board does not clip left').toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width, 'board does not clip right').toBeLessThanOrEqual(width + 1);
      expect(rect.width, 'board has readable workspace').toBeGreaterThanOrEqual(width < 430 ? 250 : 300);
      expect(rect.y, 'board begins on the first screen').toBeLessThan(height * 0.63);
      expect(await app.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(width);
      if (cfg.rim) {
        const paint = await board.evaluate((el, scroll) => {
          const css = getComputedStyle(el);
          return [scroll ? css.borderTopColor : css.backgroundImage, css.boxShadow];
        }, cfg.rim === 'scroll');
        expect(paint[0], 'shared tangerine frame').toContain('rgb(255, 140, 46)');
        expect(paint[1], 'raised cabinet edge').not.toBe('none');
      }
      if (cfg.full) {
        const pause = game.getByRole('button', { name: 'Pause' });
        expect(rect).toMatchObject({ x: 0, y: 0, width, height });
        expect((await pause.boundingBox()).width).toBeGreaterThanOrEqual(44);
        expect((await pause.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await press(pause);
        await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
        await press('.app-pause [data-act="menu"]');
      } else {
        const top = app.locator('.tt-top');
        const menu = top.getByRole('button', { name: 'Menu', exact: false });
        const title = await top.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el.querySelector('h2'));
          const ink = range.getBoundingClientRect();
          const [menu, right] = [...el.querySelectorAll('button:not([hidden])')].map((node) => node.getBoundingClientRect());
          return { gapLeft: ink.left - menu.right, gapRight: (right?.left ?? el.getBoundingClientRect().right) - ink.right };
        });
        expect(title.gapLeft, 'game title and Menu never overlap').toBeGreaterThanOrEqual(3);
        expect(title.gapRight, 'game title and Undo/Rules never overlap').toBeGreaterThanOrEqual(3);
        for (const button of await top.locator('button:not([hidden])').all()) {
          const target = await button.boundingBox();
          expect(target.y).toBeGreaterThanOrEqual(0);
          expect(target.y + target.height).toBeLessThanOrEqual(height);
          expect(target.width).toBeGreaterThanOrEqual(44);
          expect(target.height).toBeGreaterThanOrEqual(44);
        }
        const guidance = cfg.guidance && game.locator(cfg.guidance).first();
        if (guidance) {
          await expect(guidance).toHaveText(/\S/);
          expect(await guidance.evaluate(contrast), 'play guidance contrast ≥ 4.5:1').toBeGreaterThanOrEqual(4.5);
        }
        if (id === 'dots-and-boxes') {
          expect(await game.locator('.edge.free .bar').first().evaluate(contrast, true), 'free edge stays visible on the board').toBeGreaterThanOrEqual(3);
        }
        if (id === 'lights-out') {
          expect(await game.locator('.lo-cell:not(.is-on) .lo-tag').first().evaluate(contrast), 'OFF label stays visible').toBeGreaterThanOrEqual(4.5);
        }
        if (cfg.confirm) {
          await press(game.locator(cfg.confirm).first());
          const confirm = game.getByRole('button', { name: new RegExp(cfg.action) });
          await expect(confirm).toBeVisible();
          if (id === 'dots-and-boxes') {
            expect(await game.locator('.edge.preview .bar').evaluate(contrast, true), 'previewed edge stays visible on the board').toBeGreaterThanOrEqual(3);
          }
          const box = await confirm.boundingBox();
          expect(box.height, 'confirmation touch target').toBeGreaterThanOrEqual(44);
          expect(box.y + box.height, 'confirm top-screen in play, no automatic scrolling').toBeLessThanOrEqual(height);
          expect(await confirm.evaluate(contrast)).toBeGreaterThanOrEqual(4.5);
          await press(confirm);
          await expect(confirm).toBeHidden();
        }
        await page.keyboard.press('Tab');
        await menu.focus();
        expect(await menu.evaluate((el) => [el.matches(':focus-visible'), getComputedStyle(el).outlineWidth])).toEqual([true, '3px']);
        await press(menu);
      }
      await press('.app-menu [data-act="home"]');
    }
  });
}
