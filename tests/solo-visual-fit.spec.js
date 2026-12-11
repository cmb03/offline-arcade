import { test, expect } from './support/arcade.js';
import { fifteen, lightsOut, minesweeper, nonograms } from './drivers/solo-inventory.js';

async function open(game, page, press) {
  await press(game.tile);
  await expect(page.locator('.app-menu h1')).toHaveText(game.name);
  await press(game.start[1]);
}
async function titleFits(page, expected) {
  const top = page.locator('.app .tt-top');
  await expect(top.locator('h2')).toHaveText(expected);
  const geometry = await top.evaluate((el) => {
    const title = el.querySelector('h2');
    const range = document.createRange();
    range.selectNodeContents(title);
    const ink = range.getBoundingClientRect();
    const left = el.querySelector('[data-act="menu"]').getBoundingClientRect();
    const right = [...el.children].find((node) => node.tagName === 'BUTTON' && !node.hidden && node.dataset.act !== 'menu');
    return {
      inkLeft: ink.left, inkRight: ink.right, left: left.right,
      right: right?.getBoundingClientRect().left ?? el.getBoundingClientRect().right,
    };
  });
  expect(geometry.inkLeft).toBeGreaterThanOrEqual(geometry.left + 3);
  expect(geometry.inkRight).toBeLessThanOrEqual(geometry.right - 3);
}

test('Minesweeper and Fifteen fit their phone title between working shell controls; legacy headers still fit', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  for (const game of [minesweeper, fifteen]) {
    await open(game, page, press);
    await titleFits(page, game.name);
    await expect(page.locator('.app .tt-top [data-act="menu"]')).toBeInViewport();
    if (game.id === 'fifteen-puzzle') {
      await fifteen.move(page, press);
      await expect(page.locator(fifteen.undo)).toBeEnabled();
      await press(fifteen.undo);
    }
    await game.toMenu(page, press);
    await press(game.home);
  }
  for (const [id, title] of [['checkers', 'Checkers'], ['sudoku', 'Sudoku']]) {
    await press(`#home [data-game="${id}"]`);
    await expect(page.locator('.app-menu h1')).toHaveText(title);
    await press('.app-menu [data-act="start"][data-n="1"]');
    await titleFits(page, title);
    await press('.app .tt-top [data-act="menu"]');
    await press('.app-menu [data-act="home"]');
  }
});

test('Lights Out Hint, Restart, New Board and Guide stay in the 360×640 frame', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(lightsOut, page, press);
  const controls = page.locator('.g-lights-out .lo-controls button');
  await expect(controls).toHaveCount(4);
  async function fit() {
    const measurements = await controls.evaluateAll((nodes) => nodes.map((node) => {
      const r = node.getBoundingClientRect();
      const viewport = node.closest('.app').getBoundingClientRect();
      return { visible: r.top >= viewport.top && r.bottom <= viewport.bottom && r.left >= viewport.left && r.right <= viewport.right, height: r.height };
    }));
    for (const { visible, height } of measurements) {
      expect(visible).toBe(true);
      expect(height).toBeGreaterThanOrEqual(44);
    }
  }
  await fit();
  await press('.g-lights-out [data-hint]');
  await expect(page.locator('.g-lights-out .lo-cell.is-hint')).toHaveCount(1);
  await fit();
  await press('.g-lights-out [data-new]');
  await expect(page.locator('.g-lights-out .lo-cell.is-hint')).toHaveCount(0);
  await press('.g-lights-out [data-tip-toggle]');
  await expect(page.locator('.g-lights-out [data-tutorial]')).toBeHidden();
});

test('puzzle guidance has readable cabinet contrast and Fifteen has a visible keyboard focus ring', async ({ page, arcade, press }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  for (const game of [minesweeper, nonograms]) {
    await open(game, page, press);
    const ratio = await page.locator(`${game.root} .hint`).evaluate((hint) => {
      const lum = (css) => css.match(/\d+/g).slice(0, 3).map(Number).map((channel) => {
        const n = channel / 255;
        return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
      let painted = hint.parentElement;
      while (painted && getComputedStyle(painted).backgroundColor === 'rgba(0, 0, 0, 0)') painted = painted.parentElement;
      const values = [lum(getComputedStyle(hint).color), lum(getComputedStyle(painted).backgroundColor)].sort((a, b) => a - b);
      return (values[1] + 0.05) / (values[0] + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await game.toMenu(page, press);
    await press(game.home);
  }
  await open(fifteen, page, press);
  await page.keyboard.press('Tab');
  for (const selector of ['.fp-tile.is-movable', '[data-new]']) {
    const target = page.locator(`.g-fifteen-puzzle ${selector}`).first();
    await target.focus();
    const focus = await target.evaluate((element) => {
      const style = getComputedStyle(element);
      return [element.matches(':focus-visible'), style.outlineStyle, style.outlineWidth];
    });
    expect(focus).toEqual([true, 'solid', '3px']);
  }
});
