import { test, expect } from './support/arcade.js';
import { dotsAndBoxes, gomoku, mancala } from './drivers/board-inventory.js';
import * as kalah from '../src/games/mancala/engine.js';
import { setHidden } from './support/leaks.js';

test('five-by-five Dots and Boxes is tappable at 360px and confirms before claiming', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const game = dotsAndBoxes;
  await press(game.tile);
  await press(game.option('size', 2));
  await press(game.start[2]);
  const edges = page.locator(`${game.root} button.edge`);
  await expect(edges).toHaveCount(60);
  const min = await edges.evaluateAll((buttons) => Math.min(...buttons.flatMap((button) => {
    const { width, height } = button.getBoundingClientRect();
    return [width, height];
  })));
  expect(min).toBeGreaterThanOrEqual(24);
  const first = edges.first();
  const box = await first.boundingBox();
  if (test.info().project.name === 'phone') await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  else await first.click();
  await expect(first).toHaveClass(/\bpreview\b/);
  await expect(page.locator(`${game.root} .edge.taken`)).toHaveCount(0);
  await press(`${game.root} .confirm-btn`);
  await expect(first).toHaveClass(/\btaken\b/);
  await press(game.undo);
  await expect(first).toHaveClass(/\bfree\b/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

for (const game of [gomoku, mancala, dotsAndBoxes]) {
  test(`${game.name} resumes an in-session match without opening another game’s state`, async ({ page, arcade, press }) => {
    const marker = { gomoku: '.pt.occupied', mancala: '.pit.last-land', 'dots-and-boxes': '.edge.taken' }[game.id];
    await press(game.tile);
    await press(game.start[2]);
    await game.move(page, press);
    await expect(page.locator(`${game.root} ${marker}`)).toHaveCount(1);
    await game.toMenu(page, press);
    await press(game.home);
    await press(`#home [data-continue="${game.id}"]`);
    await expect(page.locator(`${game.root} ${marker}`)).toHaveCount(1);
  });
}

test('Mancala shows its result once when the final sow is interrupted', async ({ page, arcade, press }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await press(mancala.tile);
  await press(mancala.start[2]);

  let board = kalah.start();
  let turn = 0;
  let finalPit;
  for (let n = 0; n < 150; n += 1) {
    const pit = kalah.moves(board, turn)[0];
    const next = kalah.apply(board, pit, turn);
    if (next.over) {
      finalPit = pit;
      break;
    }
    await press(`${mancala.root} [data-pit="${pit}"]`);
    board = next.board;
    turn = next.nextTurn;
  }
  expect(finalPit).toBeDefined();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate((pit) => {
    const root = document.querySelector('.g-mancala');
    root.querySelector(`[data-pit="${pit}"]`).click();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, finalPit);

  await expect(page.locator(mancala.result.card)).toBeHidden();
  await setHidden(page, false);
  await expect(page.locator(mancala.result.card)).toBeVisible();
  await press(mancala.result.look);
  await expect(page.locator(mancala.result.card)).toBeHidden();
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.locator(mancala.result.card)).toBeHidden();
});
