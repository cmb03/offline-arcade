import { expect } from '@playwright/test';
import shell from './shell.js';

function driver(id, name, category, position, move) {
  const root = `.g-${id}`;
  const driver = {
    ...shell, id, name, category, root, screen: root, tile: `#home [data-game="${id}"]`,
    start: { 1: shell.start[1] }, position, move,
    async solo(page, press) {
      const before = await position(page);
      await move(page, press);
      await expect.poll(() => position(page)).not.toEqual(before);
    },
  };
  return driver;
}

const attr = (root, sel, name) => (page) => page.locator(`${root} ${sel}`).evaluateAll((nodes, key) => nodes.map((el) => el.getAttribute(key)), name);
export const snake = {
  ...driver('snake', 'Snake', 'arcade', attr('.g-snake', '.is-head', 'data-r'),
    (_page, press) => press('.g-snake [data-dir="down"]')),
  realtime: true,
};
export const numberMerge = driver('number-merge', 'Number Merge', 'puzzle', attr('.g-number-merge', '.nm-cell', 'aria-label'),
  async (page, press) => {
    const value = await numberMerge.position(page);
    for (const direction of ['left', 'up', 'right', 'down']) {
      await press(`.g-number-merge [data-dir="${direction}"]`);
      if (JSON.stringify(await numberMerge.position(page)) !== JSON.stringify(value)) return;
    }
  });
export const pegSolitaire = driver('peg-solitaire', 'Peg Solitaire', 'puzzle', attr('.g-peg-solitaire', '.ps-hole', 'aria-label'),
  async (_page, press) => {
    await press('.g-peg-solitaire .ps-hole.is-movable >> nth=0');
    await press('.g-peg-solitaire .ps-hole.is-dest >> nth=0');
  });
