// Build once before any test runs: the arcade, unless a specific file was
// asked for, and the test arcade, which is the real arcade plus the fixture
// games in tests/fixtures/games.
import fs from 'node:fs';
import path from 'node:path';
import { build, writeBuild } from '../../build/build.mjs';
import { FIXTURE_GAMES, TEST_ARCADE_FILE } from './test-arcade.js';

export default async function globalSetup() {
  if (!process.env.ARCADE_FILE) await writeBuild();
  if (!process.env.TEST_ARCADE_FILE) {
    const { html } = await build({ extraGames: [FIXTURE_GAMES] });
    fs.mkdirSync(path.dirname(TEST_ARCADE_FILE), { recursive: true });
    fs.writeFileSync(TEST_ARCADE_FILE, html);
  }
}
