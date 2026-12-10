// Shared test setup: which file is under test, and a page fixture that
// opens it from file:// and fails the test on any console or page error.
import { test as base, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { steadyReloads } from './storage.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Absolute path of the arcade file under test: a fresh build, made by
 * global-setup.js before the run. Override with ARCADE_FILE.
 */
export const ARCADE_FILE = path.resolve(root, process.env.ARCADE_FILE ?? 'dist/offline-arcade.html');
export const ARCADE_URL = pathToFileURL(ARCADE_FILE).href;

export const test = base.extend({
  /** The page, with reloads guarded against a browser fault (see storage.js). */
  page: async ({ page }, use, testInfo) => {
    steadyReloads(page, testInfo);
    await use(page);
  },

  /** Opens the arcade and collects errors. The test fails if any were logged. */
  arcade: async ({ page }, use) => {
    const problems = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
    });
    page.on('pageerror', (err) => problems.push(`page: ${err.message}`));
    await page.goto(ARCADE_URL);
    await use({ problems });
    expect(problems, 'no console or page errors').toEqual([]);
  },

  /** Tap on touch devices, click otherwise. Accepts a selector or a locator. */
  press: async ({ page, hasTouch }, use) => {
    await use(async (target) => {
      const locator = typeof target === 'string' ? page.locator(target) : target;
      if (hasTouch) await locator.tap();
      else await locator.click();
    });
  },
});

export { expect };
