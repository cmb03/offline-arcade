import { expect } from '@playwright/test';

const BLUE = [31, 111, 255]; // player 1 paddle
const RED = [255, 45, 85]; // player 2 paddle

/** Colour of the canvas pixel under a screen point. */
const pixelAt = (page, point) =>
  page.evaluate(({ x, y }) => {
    const canvas = document.getElementById('c');
    const scale = canvas.width / innerWidth;
    return [...canvas.getContext('2d').getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data.slice(0, 3)];
  }, point);

const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 12);

/** A screen-wide fingerprint of the canvas, to tell whether frames are changing. */
const fingerprint = (page) => page.evaluate(() => document.getElementById('c').toDataURL().length + ':' + document.getElementById('c').toDataURL().slice(-400));

/** Touch (or mouse) down on the table. Real multi-touch drags are not scriptable, so the event is dispatched. */
const pointerDown = (page, id, point, pointerType) =>
  page.evaluate(
    ({ id, x, y, pointerType }) =>
      document.getElementById('c').dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: id, clientX: x, clientY: y, pointerType, bubbles: true }),
      ),
    { id, ...point, pointerType },
  );

/**
 * A point well inside each player's half. The table runs top to bottom on a
 * tall screen and left to right on a wide one; player 1 has the near end.
 */
function halves(viewport) {
  const { width: w, height: h } = viewport;
  return w > h
    ? { one: { x: w * 0.78, y: h * 0.3 }, two: { x: w * 0.22, y: h * 0.7 } }
    : { one: { x: w * 0.3, y: h * 0.78 }, two: { x: w * 0.7, y: h * 0.22 } };
}

export default {
  id: 'air-hockey',
  name: 'Air Hockey',
  category: 'arcade',
  tile: '#home [data-game="air-hockey"]',
  menu: '#menu',
  screen: null, // the table is the page background
  start: { 1: '#go1', 2: '#go2' },
  resume: null,
  home: '#hBack',
  rules: null,
  // Back pauses a match before it leaves it, so a stray swipe cannot end one.
  backFromPlay: ['#paused', '#menu'],

  async toMenu(page, press) {
    await press('#pause');
    await expect(page.locator('#paused')).toBeVisible();
    await press('#quit');
  },

  async solo(page, press, { hasTouch }) {
    const spot = halves(page.viewportSize()).one;
    await expect(page.locator('#pause')).toBeVisible();

    // The paddle follows the finger: within a moment its centre is under the touch point.
    expect(near(await pixelAt(page, spot), BLUE)).toBe(false);
    await pointerDown(page, 1, spot, hasTouch ? 'touch' : 'mouse');
    await expect.poll(async () => near(await pixelAt(page, spot), BLUE)).toBe(true);

    // Pausing freezes the table. Resuming sets it moving again.
    await press('#pause');
    await expect(page.locator('#paused')).toBeVisible();
    await expect(page.locator('#pinfo')).toContainText('first to');
    await press('#resume');
    await expect(page.locator('#paused')).toBeHidden();
    const frame = await fingerprint(page);
    await expect.poll(() => fingerprint(page)).not.toBe(frame);
  },

  async duo(page, press, { hasTouch }) {
    const { one, two } = halves(page.viewportSize());
    const type = hasTouch ? 'touch' : 'mouse';
    // Each player owns one half: two fingers move two paddles at once.
    await pointerDown(page, 1, one, type);
    await pointerDown(page, 2, two, type);
    await expect.poll(async () => near(await pixelAt(page, one), BLUE)).toBe(true);
    await expect.poll(async () => near(await pixelAt(page, two), RED)).toBe(true);
  },
};
