// The test arcade: the real shell and the real games, plus the fixture games.
// global-setup.js builds it. Override with TEST_ARCADE_FILE.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const FIXTURE_GAMES = path.join(root, 'tests', 'fixtures', 'games');
export const TEST_ARCADE_FILE = path.resolve(root, process.env.TEST_ARCADE_FILE ?? 'dist/test-arcade.html');
export const TEST_ARCADE_URL = pathToFileURL(TEST_ARCADE_FILE).href;
