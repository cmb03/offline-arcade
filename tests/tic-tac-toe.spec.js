// Tic Tac Toe, beyond what the smoke test asks of every game: winning,
// draws, the running score, Vanish mode, and a round that is left and picked up.
import { test, expect } from './support/arcade.js';
import game from './drivers/tic-tac-toe.js';
import home from './drivers/home.js';

/** Presses each square in turn. */
const mark = async (press, ...squares) => {
  for (const i of squares) await press(game.square(i));
};

test('a demo plays behind the menu and keeps no score', async ({ page, arcade, press }) => {
  await press(game.tile);
  await expect.poll(() => game.position(page)).toMatch(/[XO]/);
  expect(await game.names(page)).toEqual(['X', 'O']);
  // A demo round ends in a win or a draw within a few seconds. Neither is counted.
  await press(game.option('vanish', 0));
  await expect(page.locator(game.hint)).toHaveText('Tap the board for the next round', { timeout: 20_000 });
  expect(await game.tally(page)).toEqual(['0', '0', '0']);
});

test('three in a line wins, is counted, and a tap starts the next round with the other player first', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('vanish', 0));
  await press(game.start[2]);
  await mark(press, 0, 3, 1, 4, 2); // X takes the top row
  await expect(page.locator(game.status)).toHaveText('X wins!');
  expect(await game.tally(page)).toEqual(['1', '0', '0']);
  expect(await game.won(page)).toEqual([0, 1, 2]);
  await expect(page.locator(game.hint)).toHaveText('Tap the board for the next round');

  // The tap that starts the next round makes no mark. The score stays.
  await mark(press, 8);
  expect(await game.position(page)).toBe('---------');
  await expect(page.locator(game.status)).toHaveText("O's turn");
  expect(await game.tally(page)).toEqual(['1', '0', '0']);
  await mark(press, 8);
  expect(await game.position(page)).toBe('--------O');
});

test('a full board with no line is a draw, and draws are counted', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('vanish', 0));
  await press(game.start[2]);
  await mark(press, 4, 0, 8, 1, 2, 6, 3, 5, 7);
  await expect(page.locator(game.status)).toHaveText('Draw!');
  expect(await game.position(page)).toBe('OOXXXOOXX');
  expect(await game.tally(page)).toEqual(['0', '1', '0']);
  expect(await game.won(page)).toEqual([]);
});

test('Undo takes back a win and its point', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('vanish', 0));
  await press(game.start[2]);
  await mark(press, 0, 3, 1, 4, 2);
  await expect(page.locator(game.status)).toHaveText('X wins!');

  await press(game.undo);
  await expect(page.locator(game.status)).toHaveText("X's turn");
  expect(await game.tally(page)).toEqual(['0', '0', '0']);
  expect(await game.position(page)).toBe('XX-OO----');
  expect(await game.won(page)).toEqual([]);
  // The round carries on from there.
  await mark(press, 8);
  await expect(page.locator(game.status)).toHaveText("O's turn");
});

test('Vanish: the oldest mark fades, goes when its owner plays again, and comes back on Undo', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('vanish', 1));
  await press(game.start[2]);
  await mark(press, 0, 1, 2, 3, 5, 4); // three marks each, no line
  expect(await game.position(page)).toBe('XOXOOX---');
  expect(await game.fading(page)).toBe(0);
  await expect(page.locator(game.hint)).toHaveText("X's faded mark vanishes on this move");

  await mark(press, 6);
  expect(await game.position(page)).toBe('-OXOOXX--');
  expect(await game.fading(page)).toBe(1); // now O's oldest
  await mark(press, 7);
  expect(await game.position(page)).toBe('--XOOXXO-');
  expect(await game.fading(page)).toBe(2);

  // Undo puts back the mark that went, and keeps the one that went before it gone.
  await press(game.undo);
  expect(await game.position(page)).toBe('-OXOOXX--');
  expect(await game.fading(page)).toBe(1);
  await press(game.undo);
  expect(await game.position(page)).toBe('XOXOOX---');
  expect(await game.fading(page)).toBe(0);
});

test('one player is "You" against "CPU"', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[1]);
  expect(await game.names(page)).toEqual(['You', 'CPU']);
  await mark(press, 4);
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  await expect(page.locator(game.status)).toHaveText('Your turn');
});

test('a round comes back after a trip home, keeps its rules when Vanish is switched, and follows a change of CPU level', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.option('vanish', 0));
  await press(game.start[2]);
  await mark(press, 0, 3, 1, 4, 2); // X wins the first round
  await mark(press, 8); // the next round: O first
  await mark(press, 0, 1, 2);
  expect(await game.position(page)).toBe('OXO------');

  await game.toMenu(page, press);
  await press(game.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await press(game.tile);
  await press(game.resume);
  expect(await game.position(page)).toBe('OXO------');
  expect(await game.tally(page)).toEqual(['1', '0', '0']);
  await expect(page.locator(game.status)).toHaveText("X's turn");

  // Vanish is a rule: switching it does not touch the round in progress.
  // The CPU level is not: the round carries on with the new level.
  await game.toMenu(page, press);
  await press(game.option('vanish', 1));
  await press(game.option('level', 2));
  await press(game.resume);
  expect(await game.position(page)).toBe('OXO------');
  expect(await game.tally(page)).toEqual(['1', '0', '0']);
  // Still the classic rules: a fourth O does not take the first one off.
  await mark(press, 3, 5, 6, 7);
  expect(await game.position(page)).toBe('OXOX-OXO-');
  expect(await game.fading(page)).toBe(-1);
});
