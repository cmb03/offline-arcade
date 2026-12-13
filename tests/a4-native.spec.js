import { ARCADE_URL, test, expect } from './support/arcade.js';
import { numberMerge, pegSolitaire } from './drivers/a4-native.js';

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

for (const driver of [numberMerge, pegSolitaire]) {
  test(`${driver.name}: immediate shared Undo on Continue after closing the tab`, async ({ page, arcade, press, hasTouch }) => {
    if (hasTouch) await page.setViewportSize({ width: 360, height: 640 });
    await open(page, press, driver.id);
    const before = await driver.position(page);
    await driver.solo(page, press);
    const after = await driver.position(page);
    await expect(page.locator(driver.undo)).toBeEnabled();

    // The same file and browser profile, but a new page with no in-memory game.
    const context = page.context();
    const viewport = page.viewportSize();
    await page.close();
    const reopened = await context.newPage();
    await reopened.setViewportSize(viewport);
    reopened.on('pageerror', (error) => arcade.problems.push(error.message));
    reopened.on('console', (message) => {
      if (message.type() === 'error') arcade.problems.push(message.text());
    });
    await reopened.goto(ARCADE_URL);
    const tap = async (selector) => hasTouch ? reopened.locator(selector).tap() : reopened.locator(selector).click();
    const undo = reopened.locator(driver.undo);
    await tap(`#home [data-continue="${driver.id}"]`);
    await expect(reopened.locator(driver.menu)).toHaveCount(0);
    await expect.poll(() => driver.position(reopened)).toEqual(after);
    await expect(undo, 'Undo is available before any new move').toBeEnabled();
    await tap(driver.undo);
    await expect.poll(() => driver.position(reopened)).toEqual(before);

    await driver.solo(reopened, tap);
    const movedAgain = await driver.position(reopened);
    await driver.toMenu(reopened, tap);
    await expect(undo).toBeDisabled();
    await expect(game(reopened, driver.id).locator('[data-undo]')).toBeDisabled();
    await reopened.keyboard.press('z');
    await expect.poll(() => driver.position(reopened)).toEqual(movedAgain);
    await tap(driver.resume);
    await expect(undo).toBeEnabled();
    await tap(driver.undo);
    await expect.poll(() => driver.position(reopened)).toEqual(before);
  });
}

test('Number Merge: terminal Undo restores one move, the save and Continue, but not the best score', async ({ page, arcade, press }) => {
  const { id, undo, result } = numberMerge;
  const merge = game(page, id);
  const board = [128, 16, 16, 4, 128, 64, 512, 64, 16, 512, 32, 256, 4, 64, 128, 4];
  const tiles = () => merge.locator('.nm-cell').evaluateAll((cells) => cells.map((cell) => Number(cell.textContent)));
  const stored = () => page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('tth-set') || '{}');
    return { run: kept['save:number-merge:1']?.payload ?? null, best: kept['number-merge:best-score'] };
  });
  const continued = page.locator(`#home [data-continue="${id}"]`);
  await save(page, id, { board, score: 78, moves: 9, seed: 41, prngState: 41 });
  await page.reload();
  await open(page, press, id, 'resume');
  await expect(page.locator(undo)).toBeDisabled();
  await page.keyboard.press('z');
  await expect.poll(tiles).toEqual(board);

  await page.keyboard.press('ArrowRight');
  await expect(page.locator(result.title)).toHaveText('No Moves Left');
  await expect.poll(stored).toEqual({ run: null, best: 110 });
  await expect(page.locator(undo)).toBeDisabled();
  await expect(merge.locator('[data-undo]')).toBeDisabled();
  await page.keyboard.press('z');
  await expect.poll(stored).toEqual({ run: null, best: 110 });
  await press(result.look);
  await expect(page.locator(undo)).toBeEnabled();
  await expect(merge.locator('[data-undo]')).toBeEnabled();
  await press(undo);
  await expect.poll(tiles).toEqual(board);
  await expect(merge.locator('[data-score]')).toHaveText('78');
  await expect(merge.locator('[data-best]')).toHaveText('110');
  await expect(page.locator(undo)).toBeDisabled();
  await expect.poll(stored).toMatchObject({ run: { board, score: 78, moves: 9, prngState: 41, prevSnapshot: null }, best: 110 });

  await page.reload();
  await expect(continued).toBeVisible();
  await press(continued);
  await expect.poll(tiles).toEqual(board);
  // Repeating the move reproduces the finish and does not add to the record.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator(result.title)).toHaveText('No Moves Left');
  await press(result.look);
  await expect(page.locator(undo)).toBeEnabled();
  await page.keyboard.press('z');
  await expect.poll(tiles).toEqual(board);
  // Finish again, then leave rather than undo: it must not return to Continue.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator(result.title)).toHaveText('No Moves Left');
  await page.reload();
  await expect(page.locator(numberMerge.tile)).toBeVisible();
  await expect(continued).toHaveCount(0);
  await expect.poll(stored).toEqual({ run: null, best: 110 });
});
