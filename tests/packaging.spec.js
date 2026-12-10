// How games are packed into the one file.
//
// The promise: opening the arcade runs no game. A game's meta.js is there at
// startup; its index.js runs the first time the game is opened, and not
// before. These tests build a small fixture arcade (tests/fixtures/arcade)
// with the real build script and watch a canary: each fixture game writes its
// name to globalThis.__ran as its first line.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { build } from '../build/build.mjs';
import { ARCADE_URL } from './support/arcade.js';
import { steadyReloads } from './support/storage.js';
import { games } from './drivers/index.js';
import home from './drivers/home.js';
import sudoku from './drivers/sudoku.js';
import { makePuzzle } from '../src/games/sudoku/engine.js';

const fixture = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'arcade');

/** Builds the fixture, opens it from file://, and reports every request it makes. */
async function open(page, testInfo, pageFile = 'index.html') {
  const { html } = await build({ src: fixture, page: pageFile });
  const file = testInfo.outputPath(pageFile);
  fs.writeFileSync(file, html);
  const url = pathToFileURL(file).href;
  const requests = [];
  const errors = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.context().setOffline(true);
  await page.goto(url);
  return { url, requests, errors };
}

const ran = (page) => page.evaluate(() => globalThis.__ran ?? []);
const load = (page, index) =>
  page.evaluate(async (i) => {
    const game = (await globalThis.__fixture.games[i].load()).default;
    return game.mount();
  }, index);

test('opening the arcade runs no game', async ({ page }, testInfo) => {
  const { errors } = await open(page, testInfo);
  // The home screen can list every game...
  expect(await page.evaluate(() => globalThis.__fixture.games.map((game) => game.meta.name))).toEqual(['Fixture Alpha', 'Fixture Beta']);
  // ...and nothing a game owns has run, shared code included.
  expect(await ran(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a game runs when it is opened, once, and brings only what it needs', async ({ page }, testInfo) => {
  const { url, requests, errors } = await open(page, testInfo);

  expect(await load(page, 1)).toBe('mounted beta </script>');
  expect(await ran(page)).toEqual(['shared', 'beta']);

  // Opening it again does not run it again.
  await load(page, 1);
  expect(await ran(page)).toEqual(['shared', 'beta']);

  // The other game runs when it is opened, and the shared code is not repeated.
  expect(await load(page, 0)).toBe('mounted alpha');
  expect(await ran(page)).toEqual(['shared', 'beta', 'alpha']);
  expect(await page.evaluate(async () => (await globalThis.__fixture.games[0].load()).default.css)).toContain('.fixture-alpha');

  // All of it came out of the one file.
  expect(requests).toEqual([url]);
  expect(errors).toEqual([]);
});

test('the canary notices a game that is imported up front', async ({ page }, testInfo) => {
  // eager.html packs the same games the wrong way. If this ever reports an
  // empty list, the canary has stopped working and the tests above prove nothing.
  await open(page, testInfo, 'eager.html');
  expect(await ran(page)).toEqual(['shared', 'alpha']);
});

// The same promise on the real arcade. There is no canary to read there, so
// this asks the browser which code has run. A game's stylesheet is packed
// with the game, inside the wrapper that runs when the game is first opened,
// and it is easy to find in the file: it starts with the game's own class.
const moved = games.filter((driver) => driver.root);

/** Starts counting which code runs. Returns ran(text): how many times the code holding that text has run since the last call. */
async function watchCode(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Debugger.enable');
  await session.send('Profiler.enable');
  await session.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
  return async (texts) => {
    const { result } = await session.send('Profiler.takePreciseCoverage');
    const counts = {};
    for (const script of result) {
      const { scriptSource } = await session.send('Debugger.getScriptSource', { scriptId: script.scriptId }).catch(() => ({ scriptSource: '' }));
      for (const text of texts) {
        const at = scriptSource.indexOf(text);
        if (at < 0) continue;
        // The smallest counted stretch of code around the text says whether it
        // ran. After the first call the browser lists only code that has run
        // since, so no stretch at all means it has not.
        const around = script.functions.flatMap((fn) => fn.ranges).filter((range) => range.startOffset <= at && at < range.endOffset);
        around.sort((a, b) => a.endOffset - a.startOffset - (b.endOffset - b.startOffset));
        counts[text] = around[0]?.count ?? 0;
      }
    }
    return texts.map((text) => counts[text]);
  };
}

test('the real arcade runs no game until it is opened', async ({ page, hasTouch }) => {
  expect(moved.length).toBeGreaterThan(0);
  const marks = moved.map((game) => `${game.root}{`);
  const ran = await watchCode(page);
  await page.goto(ARCADE_URL);
  await expect(page.locator('#home')).toBeVisible();
  // Every game's code is in the file, and none of it has run.
  expect(await ran(marks)).toEqual(marks.map(() => 0));

  // Opening a game runs that game. This also shows the check can see code run.
  for (const [i, game] of moved.entries()) {
    await (hasTouch ? page.locator(game.tile).tap() : page.locator(game.tile).click());
    await expect(page.locator(game.menu)).toBeVisible();
    expect(await ran(marks)).toEqual(marks.map((_, j) => (j === i ? 1 : 0)));
    await (hasTouch ? page.locator(game.home).tap() : page.locator(game.home).click());
    await expect(page.locator('#home')).toBeVisible();
  }
});

test('a game the phone kept is offered on the home screen without running it', async ({ page }, testInfo) => {
  steadyReloads(page, testInfo);
  // A Sudoku in progress, kept the way the arcade keeps it.
  const { given, solution } = makePuzzle(1);
  await page.goto(ARCADE_URL);
  await page.evaluate((kept) => localStorage.setItem('tth-set', JSON.stringify(kept)), { sdSave: { p: given, sol: solution, v: given, n: Array(81).fill(0), lvl: 1, el: 10, err: 0, hints: 0 } });

  const ran = await watchCode(page);
  await page.reload();
  await expect(page.locator(home.waiting)).toHaveText([sudoku.name]);
  expect(await ran([`${sudoku.root}{`])).toEqual([0]);
});
