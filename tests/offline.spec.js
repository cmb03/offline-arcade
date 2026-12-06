// The arcade is one file. It must never ask the network for anything.
import fs from 'node:fs';
import { test, expect, ARCADE_FILE, ARCADE_URL } from './support/arcade.js';
import { games } from './drivers/index.js';

test('makes zero network requests with the network off', async ({ page, context, press }) => {
  await context.setOffline(true);

  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  const failures = [];
  page.on('requestfailed', (request) => failures.push(request.url()));
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto(ARCADE_URL);
  await expect(page.locator('#home')).toBeVisible();

  // Open and start every game, in case anything is fetched late.
  for (const game of games) {
    await press(game.tile);
    await press(game.start[1]);
    await expect(page.locator(game.menu)).toBeHidden();
    await game.toMenu(page, press);
    await press(game.home);
    await expect(page.locator('#home')).toBeVisible();
  }

  // The only thing loaded is the file itself. Data and blob URLs are made
  // inside the page and never leave it.
  const external = requests.filter((url) => url !== ARCADE_URL && !/^(data|blob):/.test(url));
  expect(external).toEqual([]);
  expect(failures).toEqual([]);
  expect(errors).toEqual([]);
});

test('embedded fonts load from the file', async ({ page, arcade }) => {
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return ['400 20px Bungee', '400 16px Rubik', '700 16px Rubik'].map((font) => document.fonts.check(font));
  });
  expect(loaded).toEqual([true, true, true]);
  const families = await page.evaluate(() => [...new Set([...document.fonts].map((f) => f.family.replace(/"/g, '')))]);
  expect(families.sort()).toEqual(['Bungee', 'Rubik']);
});

test.describe('static scan of the file', () => {
  // The fonts are megabytes of base64 in spirit; drop them so patterns cannot match inside.
  const html = fs.readFileSync(ARCADE_FILE, 'utf8').replace(/base64,[A-Za-z0-9+/=]+/g, 'base64,');

  test('references no external URL', () => {
    const urls = html.match(/(?:https?:|wss?:|ftp:)?\/\/[\w-]+(?:\.[\w-]+)+[^\s"'`<)]*/g) ?? [];
    expect(urls).toEqual([]);
  });

  test('loads nothing by tag or CSS', () => {
    expect(html).not.toMatch(/<(?:script|img|iframe|audio|video|source|embed|object)\b[^>]*\ssrc\s*=/i);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/@import\b/i);
    const cssUrls = html.match(/url\((?!\s*["']?data:)[^)]*\)/gi) ?? [];
    expect(cssUrls).toEqual([]);
  });

  test('uses no network API', () => {
    const banned = /\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|serviceWorker|RTCPeerConnection)\b/;
    expect(html.match(banned)?.[0] ?? null).toBeNull();
  });
});
