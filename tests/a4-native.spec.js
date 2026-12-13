import { test, expect } from './support/arcade.js';

const game = (page, id) => page.locator(`.g-${id}`);
const open = async (page, press, id, action = 'start') => {
  await press(`#home [data-game="${id}"]`);
  await press(`.app-menu [data-act="${action}"]`);
  await expect(game(page, id)).toBeVisible();
};
const save = (page, id, payload, opts = { humans: 1 }) => page.evaluate(({ id, payload, opts }) => {
  const kept = JSON.parse(localStorage.getItem('tth-set') || '{}');
  kept[`save:${id}:1`] = { payload, opts, clock: 0 };
  localStorage.setItem('tth-set', JSON.stringify(kept));
}, { id, payload, opts });

test('Snake defaults to Wrap; explicit Solid and mode records persist', async ({ page, arcade, press }) => {
  await page.evaluate(() => localStorage.setItem('tth-set', JSON.stringify({ 'snake:best:normal:wrap': 8, 'snake:best:normal:solid': 3 })));
  await page.reload();
  await open(page, press, 'snake');
  const snake = game(page, 'snake');
  await expect(snake.locator('[data-mode]')).toContainText('Wrap');
  await expect(snake.locator('[data-best]')).toHaveText('8');
  await page.keyboard.press('ArrowDown');
  await expect(snake.locator('.is-head[data-r="8"]')).toBeVisible();
  await page.keyboard.press('p');
  const paused = page.locator('.app-pause');
  await expect(paused).toHaveCount(1);
  const head = await snake.locator('.is-head').getAttribute('data-r');
  await page.keyboard.press('ArrowUp');
  await expect(snake.locator('.is-head')).toHaveAttribute('data-r', head);
  await press(paused.locator('[data-act="resume"]'));
  await expect(paused).toHaveCount(0);
  await press('.tt-top [data-act="menu"]');
  await press('.app-menu [data-opt="walls"] [data-v="0"]');
  await press('.app-menu [data-act="home"]');
  await page.reload();
  await open(page, press, 'snake');
  await expect(snake.locator('[data-mode]')).toContainText('Solid');
  await expect(snake.locator('[data-best]')).toHaveText('3');
  await press(snake.getByRole('button', { name: 'Steer Up' }));
  await expect(snake.locator('.is-head[data-r="6"]')).toBeVisible();
});

test('Number Merge keeps a milestone across reload, continues and undoes', async ({ page, arcade, press }) => {
  const board = [1024, 1024, 0, 0, ...Array(12).fill(0)];
  await save(page, 'number-merge', { board, score: 0, seed: 41, prngState: 41, moves: 0 });
  await page.reload();
  await open(page, press, 'number-merge', 'resume');
  const merge = game(page, 'number-merge');
  await page.keyboard.press('ArrowLeft');
  await expect(merge.locator('[data-top]')).toHaveText('2048');
  await expect(merge.getByRole('button', { name: 'Continue Playing' })).toBeVisible();
  await page.reload();
  await open(page, press, 'number-merge', 'resume');
  await press(merge.getByRole('button', { name: 'Continue Playing' }));
  await expect(merge.getByRole('button', { name: 'Continue Playing' })).toBeHidden();
  await press('.tt-top [data-act="undo"]');
  await expect(merge.locator('[data-top]')).toHaveText('1024');
  await expect(merge.locator('[data-score]')).toHaveText('0');
  await expect(merge.locator('[data-best]')).toHaveText('2048');
});

test('Peg Solitaire restores a real jump and its undo after reopening', async ({ page, arcade, press }) => {
  await open(page, press, 'peg-solitaire');
  const peg = game(page, 'peg-solitaire');
  await expect(peg.locator('.ps-hole')).toHaveCount(33);
  await press(peg.locator('[data-idx="10"]'));
  await expect(peg.locator('[data-idx="24"]')).toHaveClass(/is-dest/);
  await press(peg.locator('[data-idx="24"]'));
  await expect(peg.locator('[data-pegs]')).toHaveText('31');
  await page.reload();
  await open(page, press, 'peg-solitaire', 'resume');
  await expect(peg.locator('[data-pegs]')).toHaveText('31');
  await page.keyboard.press('z');
  await expect(peg.locator('[data-pegs]')).toHaveText('32');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(peg.locator('[data-pegs]')).toHaveText('31');
});
