import { expect } from '@playwright/test';
import shell from './shell.js';

const ROOT = '.g-air-hockey';
const TABLE = `${ROOT} canvas`;
const PAUSE = `${ROOT} .pause`;
const BLUE = [31, 111, 255]; // player 1 paddle
const RED = [255, 45, 85]; // player 2 paddle
const PUCK = [38, 32, 43];
const ORBS = { giant: [255, 210, 63], multi: [177, 92, 255], shield: [34, 197, 94], freeze: [92, 200, 255] };

/** Colour of the table's pixel under a screen point. */
const pixelAt = (page, point) =>
  page.evaluate(
    ({ x, y, table }) => {
      const canvas = document.querySelector(table);
      const scale = canvas.width / innerWidth;
      return [...canvas.getContext('2d').getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data.slice(0, 3)];
    },
    { ...point, table: TABLE },
  );

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 12);

/** A fingerprint of the whole table, to tell whether frames are changing. */
const fingerprint = (page) =>
  page.evaluate((table) => {
    const picture = document.querySelector(table).toDataURL();
    return `${picture.length}:${picture.slice(-400)}`;
  }, TABLE);

/** A pointer event on the table. Real multi-touch drags are not scriptable, so the event is dispatched. */
const pointer = (page, type, id, point, pointerType) =>
  page.evaluate(({ type, id, x, y, pointerType, table }) => document.querySelector(table).dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType, bubbles: true })), {
    type,
    id,
    ...point,
    pointerType,
    table: TABLE,
  });
const pointerDown = (page, id, point, pointerType) => pointer(page, 'pointerdown', id, point, pointerType);

/**
 * A point on the table, given along its width (0 at player 1's left, 1 at
 * the right) and its length (0 at player 2's goal, 1 at player 1's). The
 * table runs top to bottom on a tall screen and left to right on a wide one.
 */
function spot(viewport, across, along) {
  const { width: w, height: h } = viewport;
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const length = Math.min(Math.max((long / short) * 644 - 44, 780), 1200);
  const scale = Math.min(short / 644, long / (length + 44));
  const x = (short - 600 * scale) / 2 + across * 600 * scale;
  const y = (long - length * scale) / 2 + along * length * scale;
  return w > h ? { x: y, y: h - x } : { x, y };
}

/** Where the puck is served to a player: the middle of the table's width, a third of the way into their half. */
const serveSpot = (viewport, player) => spot(viewport, 0.5, player === 1 ? 0.66 : 0.34);

/**
 * Makes every roll of the dice the same, so a match can be played by
 * script: the first puck goes to `player`, on the centre line of the table,
 * and the first power-up is a Multi-puck in the middle. Call it at the menu.
 */
const fixDice = (page, player = 1) =>
  page.evaluate((roll) => {
    Math.random = () => roll;
  }, player === 1 ? 0.4999 : 0.5001);

/** Moves a player's finger to a point on the table and waits for the paddle to get there. */
async function slide(page, player, across, along, type = 'pointermove') {
  const point = spot(page.viewportSize(), across, along);
  await pointer(page, type, player, point, 'touch');
  await expect.poll(async () => near(await pixelAt(page, point), player === 1 ? BLUE : RED)).toBe(true);
}

/** Waits for a puck lying where it is served to a player. */
const served = (page, player) => expect.poll(async () => near(await pixelAt(page, serveSpot(page.viewportSize(), player)), PUCK), { timeout: 10_000 }).toBe(true);

/**
 * A player knocks the puck they were served into their own goal: the paddle
 * goes round the puck to the centre line, then straight back through it.
 */
async function ownGoal(page, player) {
  const along = (near) => (player === 1 ? near : 1 - near);
  await served(page, player);
  await slide(page, player, 0.15, along(0.9), 'pointerdown');
  await slide(page, player, 0.15, along(0.56));
  await slide(page, player, 0.5, along(0.56));
  await slide(page, player, 0.5, along(0.9));
  await expect.poll(async () => near(await pixelAt(page, serveSpot(page.viewportSize(), player)), PUCK)).toBe(false);
}

/** The middle of a player's paddle on the screen, found by its colour. */
const paddleCentre = (page, player) =>
  page.evaluate(
    ({ table, colour }) => {
      const canvas = document.querySelector(table);
      const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const sum = { x: 0, y: 0, n: 0 };
      for (let y = 0; y < height; y += 3)
        for (let x = 0; x < width; x += 3) {
          const i = (y * width + x) * 4;
          if (Math.abs(data[i] - colour[0]) <= 12 && Math.abs(data[i + 1] - colour[1]) <= 12 && Math.abs(data[i + 2] - colour[2]) <= 12) {
            sum.x += x;
            sum.y += y;
            sum.n++;
          }
        }
      const scale = canvas.width / innerWidth;
      return { x: sum.x / sum.n / scale, y: sum.y / sum.n / scale };
    },
    { table: TABLE, colour: player === 1 ? BLUE : RED },
  );

/** A point well inside each player's half. Player 1 has the near end. */
const halves = (viewport) => ({ one: spot(viewport, 0.3, 0.84), two: spot(viewport, 0.7, 0.16) });

export default {
  ...shell,
  id: 'air-hockey',
  name: 'Air Hockey',
  category: 'arcade',
  tile: '#home [data-game="air-hockey"]',
  root: ROOT,
  screen: ROOT,
  rules: null,
  // Leaving a match for the home screen ends it, so it is never offered there again.
  endsOnLeaving: true,
  table: TABLE,
  pause: PAUSE,
  key: '.app-menu .app-key div',
  record: '.app-menu .tip >> nth=1',
  result: { ...shell.result, figure: '.app-result .app-figure' },
  spot,
  pixelAt,
  fingerprint,
  pointer,
  fixDice,
  served,
  ownGoal,
  paddleCentre,
  isBlue: (pixel) => near(pixel, BLUE),
  isRed: (pixel) => near(pixel, RED),
  /** Whether a power-up of one kind lies in the middle of the table. */
  orbInTheMiddle: async (page, type) => near(await pixelAt(page, spot(page.viewportSize(), 0.5, 0.5)), ORBS[type]),
  /** What the phone keeps of the matches against the computer, as the released file keeps it. */
  kept: (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tth-rec'))),

  /** How the match stands, read from the Paused card. */
  async standing(page, press) {
    await press(PAUSE);
    const line = await page.locator(shell.paused.line).textContent();
    await press(shell.paused.resume);
    return line;
  },

  /** There is no Menu button on the table: the way to the menu is through Pause. */
  async toMenu(page, press) {
    await press(PAUSE);
    await press(shell.paused.menu);
  },

  /** Sends player 1's paddle to a point in its half. */
  async move(page, press, { hasTouch } = {}) {
    await expect(page.locator(PAUSE)).toBeVisible();
    await pointerDown(page, 7, spot(page.viewportSize(), 0.6, 0.9), hasTouch ? 'touch' : 'mouse');
  },

  async solo(page, press, { hasTouch }) {
    const { one } = halves(page.viewportSize());
    await expect(page.locator(PAUSE)).toBeVisible();

    // The paddle follows the finger: within a moment its centre is under the touch point.
    expect(near(await pixelAt(page, one), BLUE)).toBe(false);
    await pointerDown(page, 1, one, hasTouch ? 'touch' : 'mouse');
    await expect.poll(async () => near(await pixelAt(page, one), BLUE)).toBe(true);

    // Pausing freezes the table. Resuming sets it moving again.
    await press(PAUSE);
    await expect(page.locator(shell.paused.card)).toBeVisible();
    await expect(page.locator(shell.paused.line)).toContainText('first to');
    const still = await fingerprint(page);
    await press(shell.paused.resume);
    await expect(page.locator(shell.paused.card)).toHaveCount(0);
    await expect.poll(() => fingerprint(page)).not.toBe(still);
  },

  async duo(page, press, { hasTouch }) {
    const { one, two } = halves(page.viewportSize());
    const type = hasTouch ? 'touch' : 'mouse';
    // The match is on the screen once its Pause button is.
    await expect(page.locator(PAUSE)).toBeVisible();
    // Each player owns one half: two fingers move two paddles at once.
    await pointerDown(page, 1, one, type);
    await pointerDown(page, 2, two, type);
    await expect.poll(async () => near(await pixelAt(page, one), BLUE)).toBe(true);
    await expect.poll(async () => near(await pixelAt(page, two), RED)).toBe(true);
  },
};
