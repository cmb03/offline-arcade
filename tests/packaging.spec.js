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
