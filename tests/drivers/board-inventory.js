import { expect } from '@playwright/test';
import shell from './shell.js';

function driver(id, name, selector, marked, confirm) {
  const root = `.g-${id}`;
  const marks = (page) => page.locator(`${root} ${marked}`);
  const active = (page, seat) => page.locator(`${root} .tt-score .sc`).nth(seat === 1 ? 0 : 2);
  const move = async (page, press, n = 0) => {
    await press(`${root} ${selector} >> nth=${n}`);
    if (confirm) await press(`${root} .confirm-btn`);
  };
  return {
    ...shell, id, name, category: 'board', tile: `#home [data-game="${id}"]`,
    screen: root, root, move,
    position: (page) => {
      const cells = {
        gomoku: '.pt',
        mancala: '[data-pit], [data-hole]',
        'dots-and-boxes': '[data-edge], [data-box]',
      }[id];
      return page.locator(root).locator(cells).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
    },
    async solo(page, press) {
      await move(page, press);
      await expect(active(page, 1)).toHaveClass(/\bon\b/);
      await expect(marks(page).first()).toBeVisible();
    },
    async duo(page, press) {
      await move(page, press);
      await expect(active(page, 2)).toHaveClass(/\bon\b/);
      await move(page, press);
      await expect(active(page, 1)).toHaveClass(/\bon\b/);
      await expect(marks(page).first()).toBeVisible();
    },
  };
}

export const gomoku = driver('gomoku', 'Gomoku', '.pt:not(.occupied)', '.pt.occupied', false);
export const mancala = driver('mancala', 'Mancala', '.pit.playable', '.pit.last-land', false);
export const dotsAndBoxes = driver('dots-and-boxes', 'Dots and Boxes', '.edge.free', '.edge.taken', true);
