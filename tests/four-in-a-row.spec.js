// Four in a Row, beyond what the smoke test asks of every game: winning,
// the running score, the next game, and a game that is left and picked up.
import { test, expect } from './support/arcade.js';
import game from './drivers/four-in-a-row.js';
import home from './drivers/home.js';

const count = (text, ch) => text.split(ch).length - 1;

/** Presses a column for each number, in turn. */
const drop = async (press, ...columns) => {
  for (const col of columns) await press(game.column(col));
};

test('a win throws confetti that clears away and buzzes the phone, and a player who asks for less motion gets no confetti', async ({ page, arcade, press }) => {
  // The phone's vibration, stood in for by a list of what it was asked to do.
  await page.evaluate(() => {
    window.__buzzes = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (pattern) => window.__buzzes.push(JSON.stringify(pattern)) });
  });
  const buzzes = () => page.evaluate(() => window.__buzzes);
  await press(game.tile);
  await press(game.start[2]);
  await drop(press, 0, 1, 0, 1, 0, 1);
  expect(await buzzes()).toEqual(Array(6).fill('12'));
  await expect(page.locator(game.confetti)).toHaveCount(0);
  await drop(press, 0);
  await expect(page.locator(game.status)).toHaveText('Blue wins!');
  // A moment after the win, the phone buzzes and the confetti falls, together.
  await expect.poll(async () => (await buzzes()).at(-1)).toBe('[40,40,80]');
  expect(await page.locator(game.confetti).count()).toBeGreaterThan(0);
  // It falls, and is gone.
  await expect(page.locator(game.confetti)).toHaveCount(0);

  // Red wins the next game, for a player whose phone asks for less motion.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await drop(press, 3);
  await drop(press, 0, 1, 0, 1, 0, 1, 0);
  await expect(page.locator(game.status)).toHaveText('Red wins!');
  await expect.poll(async () => (await buzzes()).length).toBe(16);
  expect((await buzzes()).at(-1)).toBe('[40,40,80]');
  expect(await page.locator(game.confetti).count()).toBe(0);
});

test('a demo plays behind the menu and keeps no score', async ({ page, arcade, press }) => {
  await press(game.tile);
  await expect.poll(async () => count(await game.position(page), '-')).toBeLessThan(42);
  expect(await game.seat(page, 1)).toEqual({ name: 'Blue', won: '0' });
  expect(await game.seat(page, 2)).toEqual({ name: 'Red', won: '0' });
});

test('four in a line wins, is counted, and a tap starts the next game with the other player first', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[2]);
  await expect(page.locator(game.status)).toHaveText("Blue's turn");
  await expect(page.locator(game.hint)).toHaveText('Blue goes first this game.');

  // Blue stacks four in the first column while Red stacks three in the second.
  await drop(press, 0, 1, 0, 1, 0, 1);
  await expect(page.locator(game.status)).toHaveText("Blue's turn");
  await drop(press, 0);
  await expect(page.locator(game.status)).toHaveText('Blue wins!');
  expect(await game.seat(page, 1)).toEqual({ name: 'Blue', won: '1' });
  expect(await game.seat(page, 2)).toEqual({ name: 'Red', won: '0' });
  await expect.poll(() => game.glowing(page)).toBe(4);
  await expect(page.locator(game.hint)).toHaveText('Tap the board for the next game.');

  // The tap that starts the next game drops no disc. The score stays.
  await drop(press, 3);
  expect(await game.position(page)).toBe('-'.repeat(42));
  await expect(page.locator(game.status)).toHaveText("Red's turn");
  await expect(page.locator(game.hint)).toHaveText('Red goes first this game.');
  expect((await game.seat(page, 1)).won).toBe('1');
  await drop(press, 3);
  expect((await game.position(page))[38]).toBe('r');
});

test('Undo takes back a win and its point', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[2]);
  await drop(press, 0, 1, 0, 1, 0, 1, 0);
  await expect(page.locator(game.status)).toHaveText('Blue wins!');

  await press(game.undo);
  await expect(page.locator(game.status)).toHaveText("Blue's turn");
  expect((await game.seat(page, 1)).won).toBe('0');
  expect(count(await game.position(page), '-')).toBe(36);
  expect(await game.glowing(page)).toBe(0);
  // The game carries on from there.
  await drop(press, 2);
  await expect(page.locator(game.status)).toHaveText("Red's turn");
});

test('one player is "You" against "CPU"', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[1]);
  expect((await game.seat(page, 1)).name).toBe('You');
  expect((await game.seat(page, 2)).name).toBe('CPU');
  await expect(page.locator(game.hint)).toHaveText('You go first this game.');
  await drop(press, 3);
  await expect(page.locator(game.status)).toHaveText('CPU is thinking…');
  await expect(page.locator(game.status)).toHaveText('Your turn');
});

test('a game comes back after a trip home, and after a change of CPU level', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[2]);
  await drop(press, 0, 1, 0, 1, 0, 1, 0); // Blue wins the first game
  await drop(press, 6); // the next game
  await drop(press, 3, 3, 4);
  const before = await game.position(page);
  expect(count(before, '-')).toBe(39);

  await game.toMenu(page, press);
  await press(game.home);
  await expect(page.locator(home.screen)).toBeVisible();
  await press(game.tile);
  await press(game.resume);
  expect(await game.position(page)).toBe(before);
  expect((await game.seat(page, 1)).won).toBe('1');
  // Red went first this game and has played twice, so it is Blue's turn.
  await expect(page.locator(game.status)).toHaveText("Blue's turn");

  await game.toMenu(page, press);
  await press(game.option('level', 2));
  await press(game.resume);
  expect(await game.position(page)).toBe(before);
  expect((await game.seat(page, 1)).won).toBe('1');
  await expect(page.locator(game.status)).toHaveText("Blue's turn");
  // And it is still a game: the next disc is Blue's.
  await drop(press, 5);
  expect((await game.position(page))[40]).toBe('b');
});

test('the Rules button between the scores opens the rules', async ({ page, arcade, press }) => {
  await press(game.tile);
  await press(game.start[2]);
  await press(game.ownRules);
  await expect(page.locator(game.rules.overlay)).toBeVisible();
  await expect(page.locator(`${game.rules.overlay} li`)).toHaveCount(4);
  await press(game.rules.close);
  await expect(page.locator(game.rules.overlay)).toBeHidden();
  await drop(press, 3);
  expect((await game.position(page))[38]).toBe('b');
});
