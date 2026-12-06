// Air Hockey, beyond what the smoke test asks of every game: the menu, a
// match played to the end, the record against the computer, the Paused card,
// power-ups, the mouse, and a screen that turns. How the puck and the
// paddles move is tested in engines.spec.js, without a browser.
import { test, expect } from './support/arcade.js';
import game from './drivers/air-hockey.js';
import { setHidden } from './support/leaks.js';

/** Stops the page's clock, so the test moves time on by hand. */
const holdTime = async (page) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
};

/** Starts a match for that many people, and waits until it has taken the demo's place on the screen. */
const start = async (page, press, people) => {
  await press(game.start[people]);
  await expect(page.locator(game.pause)).toBeVisible();
};

/** Opens the game at its menu and chooses a short match against the easiest computer, with no power-ups. */
const open = async (page, press, { powers = false } = {}) => {
  await press(game.tile);
  await press(game.option('level', 0));
  await press(game.option('target', 0));
  await press(game.option('powers', powers ? 0 : 1));
};

test('the menu names the four power-ups, and has no record to show before a match against the computer', async ({ page, arcade, press }) => {
  await press(game.tile);
  await expect(page.locator(game.key)).toHaveText(['Giant paddle', 'Multi-puck', 'Goal shield', 'Freeze rival']);
  await expect(page.locator(game.record)).toHaveText('');
  // A demo is playing behind the menu, and it has no Pause button.
  const before = await game.fingerprint(page);
  await expect.poll(() => game.fingerprint(page)).not.toBe(before);
  await expect(page.locator(game.pause)).toBeHidden();
  // Nor does it get one, or a Paused card, when the player leaves the page and comes back.
  await setHidden(page, true);
  await setHidden(page, false);
  const after = await game.fingerprint(page);
  await expect.poll(() => game.fingerprint(page)).not.toBe(after);
  await expect(page.locator(game.pause)).toBeHidden();
  await expect(page.locator(game.paused.card)).toHaveCount(0);
});

test('one person loses a match to the computer: the card says so, the loss is kept, and there is nothing to resume', async ({ page, arcade, press }) => {
  await open(page, press);
  await game.fixDice(page, 1);
  await start(page, press, 1);
  expect(await game.standing(page, press)).toBe('You 0 – 0 CPU · first to 5');

  for (let goals = 1; goals < 5; goals++) {
    await game.ownGoal(page, 1);
    // The player who let it in is served the next puck.
    await game.served(page, 1);
    expect(await game.standing(page, press)).toBe(`You 0 – ${goals} CPU · first to 5`);
    await expect(page.locator(game.result.card)).toHaveCount(0);
  }
  await game.ownGoal(page, 1);
  await expect(page.locator(game.result.card)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(game.result.title)).toHaveText('CPU wins!');
  await expect(page.locator(game.result.title)).toHaveCSS('color', 'rgb(255, 45, 85)');
  await expect(page.locator(game.result.figure)).toHaveText('0 – 5');
  // The card has the winner and the score, and no line of text between them.
  await expect(page.locator(game.result.text)).toHaveCount(0);
  await expect(page.locator(game.result.again)).toHaveText('New match');
  await expect(page.locator(game.pause)).toBeHidden();
  expect(await game.kept(page)).toEqual({ w: 0, l: 1 });

  // The table is still: the match is over, and a key cannot pause it.
  await page.keyboard.press('Escape');
  await expect(page.locator(game.paused.card)).toHaveCount(0);

  await press(game.result.menu);
  await expect(page.locator(game.record)).toHaveText('Your record vs CPU: 0 wins, 1 loss');
  await expect(page.locator(game.resume)).toBeHidden();

  // The record is still there after a reload.
  await page.reload();
  await press(game.tile);
  await expect(page.locator(game.record)).toHaveText('Your record vs CPU: 0 wins, 1 loss');
});

test('two people play to the target: the winner is named in their colour, no record is kept, and New match starts again', async ({ page, arcade, press }) => {
  await open(page, press);
  await game.fixDice(page, 2);
  await start(page, press, 2);
  for (let goals = 1; goals <= 5; goals++) {
    await game.ownGoal(page, 2);
    if (goals < 5) {
      await game.served(page, 2);
      expect(await game.standing(page, press)).toBe(`Blue ${goals} – 0 Red · first to 5`);
    }
  }
  await expect(page.locator(game.result.card)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(game.result.title)).toHaveText('Blue wins!');
  await expect(page.locator(game.result.title)).toHaveCSS('color', 'rgb(31, 111, 255)');
  await expect(page.locator(game.result.figure)).toHaveText('5 – 0');
  expect(await game.kept(page)).toBeNull();

  await press(game.result.again);
  await expect(page.locator(game.result.card)).toHaveCount(0);
  await expect(page.locator(game.pause)).toBeVisible();
  expect(await game.standing(page, press)).toBe('Blue 0 – 0 Red · first to 5');
  await game.toMenu(page, press);
  await expect(page.locator(game.record)).toHaveText('');
});

test('a longer match does not end at five', async ({ page, arcade, press }) => {
  await open(page, press);
  await press(game.option('target', 1));
  await game.fixDice(page, 1);
  await start(page, press, 1);
  for (let goals = 1; goals <= 5; goals++) await game.ownGoal(page, 1);
  await game.served(page, 1);
  expect(await game.standing(page, press)).toBe('You 0 – 5 CPU · first to 7');
  expect(await game.kept(page)).toBeNull();
});

test('a paused match can be left for the menu and picked up, or started again from nothing', async ({ page, arcade, press }) => {
  await open(page, press);
  await game.fixDice(page, 1);
  await start(page, press, 1);
  await game.ownGoal(page, 1);
  await game.served(page, 1);

  await press(game.pause);
  await expect(page.locator(game.paused.line)).toHaveText('You 0 – 1 CPU · first to 5');
  await expect(page.locator(game.pause)).toBeHidden();
  await press(game.paused.menu);
  await expect(page.locator(game.resume)).toHaveText('Resume match');
  await expect(page.locator(game.pause)).toBeHidden();

  // A choice made on the menu is for the next match. This one goes on as it was.
  await press(game.option('target', 2));
  await press(game.resume);
  await expect(page.locator(game.pause)).toBeVisible();
  expect(await game.standing(page, press)).toBe('You 0 – 1 CPU · first to 5');

  await press(game.pause);
  await press(game.paused.restart);
  await expect(page.locator(game.paused.card)).toHaveCount(0);
  expect(await game.standing(page, press)).toBe('You 0 – 0 CPU · first to 11');
  expect(await game.kept(page)).toBeNull();
});

test('Esc and P pause a match and resume it, and a match is paused when the player leaves the page', async ({ page, arcade, press }) => {
  await open(page, press);
  await start(page, press, 1);
  for (const key of ['Escape', 'p']) {
    await page.keyboard.press(key);
    await expect(page.locator(game.paused.line)).toHaveText('You 0 – 0 CPU · first to 5');
    await expect(page.locator(game.pause)).toBeHidden();
    const still = await game.fingerprint(page);
    await page.keyboard.press(key);
    await expect(page.locator(game.paused.card)).toHaveCount(0);
    await expect(page.locator(game.pause)).toBeVisible();
    await expect.poll(() => game.fingerprint(page)).not.toBe(still);
  }

  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.locator(game.paused.card)).toBeVisible();
  const still = await game.fingerprint(page);
  await press(game.paused.resume);
  await expect.poll(() => game.fingerprint(page)).not.toBe(still);
});

test('the computer plays at the level chosen on the menu', async ({ page, arcade, press }) => {
  /** How far the computer's paddle goes in the first tenth of a second of a match at this level. */
  const dash = async (level) => {
    await press(game.option('level', level));
    await game.fixDice(page, 2);
    await holdTime(page);
    await start(page, press, 1);
    const from = await game.paddleCentre(page, 2);
    await page.clock.runFor(100);
    const to = await game.paddleCentre(page, 2);
    await page.clock.resume();
    await game.toMenu(page, press);
    return Math.hypot(to.x - from.x, to.y - from.y);
  };
  await open(page, press);
  const rookie = await dash(0);
  const legend = await dash(3);
  expect(rookie).toBeGreaterThan(5);
  // Legend's paddle is more than three times as fast as Rookie's.
  expect(legend / rookie).toBeGreaterThan(2.5);
  expect(legend / rookie).toBeLessThan(4.5);
});

test('power-ups appear on the table when they are on, and never when they are off', async ({ page, arcade, press }) => {
  for (const powers of [true, false]) {
    await open(page, press, { powers });
    await game.fixDice(page, 1);
    await holdTime(page);
    await start(page, press, 2);
    await page.clock.runFor(5000);
    expect(await game.orbInTheMiddle(page, 'multi')).toBe(false);
    await page.clock.runFor(3000);
    expect(await game.orbInTheMiddle(page, 'multi')).toBe(powers);
    await page.clock.runFor(4000);
    expect(await game.orbInTheMiddle(page, 'multi')).toBe(powers);
    await page.clock.resume();
    await game.toMenu(page, press);
    await press(game.home);
  }
});

test('a mouse moves one person\'s paddle with no button held, and nobody\'s when two people play', async ({ page, arcade, press }) => {
  const viewport = page.viewportSize();
  const there = game.spot(viewport, 0.7, 0.8);
  const hover = () => game.pointer(page, 'pointermove', 1, there, 'mouse');
  const blueThere = async () => game.isBlue(await game.pixelAt(page, there));

  await open(page, press);
  await holdTime(page);
  await start(page, press, 1);
  expect(await blueThere()).toBe(false);
  await hover();
  await page.clock.runFor(1000);
  expect(await blueThere()).toBe(true);
  // A finger that has not come down on the table moves nothing.
  const elsewhere = game.spot(viewport, 0.3, 0.9);
  await game.pointer(page, 'pointermove', 5, elsewhere, 'touch');
  await page.clock.runFor(1000);
  expect(await blueThere()).toBe(true);

  await game.toMenu(page, press);
  await start(page, press, 2);
  expect(await blueThere()).toBe(false);
  await hover();
  await page.clock.runFor(1000);
  expect(await blueThere()).toBe(false);
  // With a button down it is a player's hand like any other.
  await game.pointer(page, 'pointerdown', 1, there, 'mouse');
  await page.clock.runFor(1000);
  expect(await blueThere()).toBe(true);
  // Lifting it lets go of the paddle.
  await game.pointer(page, 'pointerup', 1, there, 'mouse');
  await game.pointer(page, 'pointermove', 1, elsewhere, 'mouse');
  await page.clock.runFor(1000);
  expect(await blueThere()).toBe(true);
});

test('the table turns and changes length with the screen, also while the match is paused, and the match goes on', async ({ page, arcade, press }) => {
  const tall = page.viewportSize();
  const wide = { width: tall.height, height: tall.width };
  const paddleAt = async (viewport, across, along) => game.isBlue(await game.pixelAt(page, game.spot(viewport, across, along)));

  await open(page, press);
  await game.fixDice(page, 1);
  await start(page, press, 1);
  await game.ownGoal(page, 1); // leaves the paddle at the middle of its end
  await game.served(page, 1);
  expect(await paddleAt(tall, 0.5, 0.9)).toBe(true);

  await press(game.pause);
  await page.setViewportSize(wide);
  // The table is drawn again at once, behind the card: the paddle and the puck are where they were on it.
  await expect.poll(() => paddleAt(wide, 0.5, 0.9)).toBe(true);
  await expect(page.locator(game.paused.line)).toHaveText('You 0 – 1 CPU · first to 5');
  await press(game.paused.resume);
  await game.ownGoal(page, 1);
  await game.served(page, 1);
  expect(await game.standing(page, press)).toBe('You 0 – 2 CPU · first to 5');

  await page.setViewportSize(tall);
  await game.ownGoal(page, 1);
  await game.served(page, 1);
  expect(await game.standing(page, press)).toBe('You 0 – 3 CPU · first to 5');

  // A square screen has a shorter table. Everything keeps its place along it, and the match goes on.
  const square = { width: 600, height: 600 };
  await page.setViewportSize(square);
  await expect.poll(() => paddleAt(square, 0.5, 0.9)).toBe(true);
  await game.ownGoal(page, 1);
  await game.served(page, 1);
  expect(await game.standing(page, press)).toBe('You 0 – 4 CPU · first to 5');
});
