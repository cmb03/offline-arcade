import { expect } from '@playwright/test';
import shell from './shell.js';

function driver(id, name, cells, target) {
  const root = `.g-${id}`;
  const position = (page) => page.locator(root).locator(cells).evaluateAll((elements) =>
    elements.map((el) => el.getAttribute('aria-label')));
  const move = (page, press) => press(page.locator(root).locator(target).first());
  return {
    ...shell, id, name, category: 'puzzle', root, screen: root, tile: `#home [data-game="${id}"]`,
    start: { 1: shell.start[1] }, position, move,
    async solo(page, press) {
      const before = await position(page);
      await move(page, press);
      await expect.poll(() => position(page)).not.toEqual(before);
    },
  };
}

export const fifteen = driver('fifteen-puzzle', 'Fifteen Puzzle', '.fp-tile', '.fp-tile.is-movable');
export const lightsOut = driver('lights-out', 'Lights Out', '.lo-cell', '.lo-cell');
export const minesweeper = driver('minesweeper', 'Minesweeper', '.cell', '.cell');
export const nonograms = driver('nonograms', 'Nonograms', '.ng-cell', '.ng-cell');
