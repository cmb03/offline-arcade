import { test, expect } from './support/arcade.js';
import { fifteen, lightsOut, minesweeper, nonograms } from './drivers/solo-inventory.js';

test('Nonograms 15×15 keeps both clues visible while a phone taps the bottom-right cell', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await press(nonograms.tile);
  await press(nonograms.option('size', 2));
  await press(nonograms.start[1]);
  const viewport = page.locator('.g-nonograms .ng-viewport');
  await viewport.evaluate(el => { el.scrollLeft = el.scrollWidth; el.scrollTop = el.scrollHeight; });
  const bottomRight = viewport.locator('.ng-cell[data-idx="224"]');
  const geometry = await viewport.evaluate(el => {
    const v = el.getBoundingClientRect();
    const b = el.querySelector('[data-idx="224"]').getBoundingClientRect();
    const r = el.querySelector('[data-row="14"]').getBoundingClientRect();
    const c = el.querySelector('[data-col="14"]').getBoundingClientRect();
    return { x: el.scrollLeft, y: el.scrollTop,
      tapped: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('[data-idx]')?.dataset.idx,
      rowClueX: r.left - v.left, colClueY: c.top - v.top,
      rowAligned: Math.abs(r.top - b.top), colAligned: Math.abs(c.left - b.left),
      bodyWidth: document.documentElement.scrollWidth };
  });
  expect(geometry.x).toBeGreaterThan(0);
  expect(geometry.y).toBeGreaterThan(0);
  expect(geometry.tapped).toBe('224');
  expect(geometry.rowClueX).toBeLessThanOrEqual(5);
  expect(geometry.colClueY).toBeLessThanOrEqual(5);
  expect(geometry.rowAligned).toBeLessThan(3);
  expect(geometry.colAligned).toBeLessThan(3);
  expect(geometry.bodyWidth).toBe(360);
  await press(bottomRight);
  await expect(bottomRight).toHaveClass(/\bfill\b/);
});

test('Minesweeper explicit Flag controls a real chord without a hold gesture', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await press(minesweeper.tile);
  await page.evaluate(() => { Math.random = () => 0.42; });
  await press(minesweeper.start[1]);
  const cell = (i) => page.locator(`.g-minesweeper [data-idx="${i}"]`);
  await press(cell(0));
  await expect(cell(13)).not.toHaveAttribute('aria-label', /hidden/);
  await expect(cell(6)).toHaveAttribute('aria-label', /hidden/);
  await press('.g-minesweeper .flag-btn');
  await press(cell(4));
  await press(cell(5));
  await expect(cell(4)).toHaveAttribute('aria-label', /flagged/);
  await expect(cell(5)).toHaveAttribute('aria-label', /flagged/);
  await press('.g-minesweeper .reveal-btn');
  await press(cell(13));
  for (const i of [6, 14, 22]) await expect(cell(i)).not.toHaveAttribute('aria-label', /hidden/);
  await expect(cell(4)).toHaveAttribute('aria-label', /flagged/);
  await expect(page.locator(minesweeper.result.card)).toBeHidden();
});

test('Lights Out Hard starts at 11 minimum presses and following hints wins exactly', async ({ page, arcade, press }) => {
  await press(lightsOut.tile);
  await press(lightsOut.option('preset', 2));
  await press(lightsOut.start[1]);
  await expect(page.locator('.g-lights-out [data-opt]')).toHaveText('11');
  for (let remaining = 11; remaining > 0; remaining -= 1) {
    await press('.g-lights-out [data-hint]');
    await press('.g-lights-out .lo-cell.is-hint');
    await expect(page.locator('.g-lights-out [data-opt]')).toHaveText(String(remaining - 1));
  }
  await expect(page.locator(lightsOut.result.card)).toBeVisible();
});

test('Fifteen has a legal keyboard slide into the blank and reversible undo', async ({ page, arcade, press }) => {
  await press(fifteen.tile);
  await press(fifteen.start[1]);
  const blank = page.locator('.g-fifteen-puzzle .fp-tile.is-blank');
  const i = Number(await blank.getAttribute('data-idx'));
  const before = await fifteen.position(page);
  await page.keyboard.press(i % 4 < 3 ? 'ArrowLeft' : 'ArrowRight');
  await expect(blank).not.toHaveAttribute('data-idx', String(i));
  await expect(page.locator('.g-fifteen-puzzle [data-moves]')).toHaveText('1');
  await press(fifteen.undo);
  await expect.poll(() => fifteen.position(page)).toEqual(before);
});

test('Nonograms drag releases outside its board without painting after reentry', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await press(nonograms.tile);
  await press(nonograms.start[1]);
  const board = page.locator('.g-nonograms .ng-viewport');
  await expect(board.locator('.ng-cell')).toHaveCount(25);
  const cell = (i) => board.locator(`[data-idx="${i}"]`);
  const hover = async (i) => {
    const box = await cell(i).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  };

  await hover(0);
  await page.mouse.down();
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await hover(4);
  await expect(board.locator('.ng-cell.fill')).toHaveCount(0);

  await hover(0);
  await page.mouse.down();
  await hover(1);
  await hover(2);
  await page.mouse.up();
  await expect(board.locator('.ng-cell.fill')).toHaveCount(3);
  await expect(cell(2)).toHaveClass(/\bfill\b/);
  await press(nonograms.undo);
  await expect(board.locator('.ng-cell.fill')).toHaveCount(0);
  await press(cell(4));
  await expect(cell(4)).toHaveClass(/\bfill\b/);
});
