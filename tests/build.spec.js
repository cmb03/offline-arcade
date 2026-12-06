// The build itself: it must be repeatable, complete, and leave old code alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { build, discoverGames, GLUE } from '../build/build.mjs';
import { groupSizes } from '../build/size-report.mjs';
import { BUDGET } from '../build/budgets.mjs';
import { fragmentHashes, pinned } from '../build/pin.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'tests', 'fixtures', 'arcade');

test('legacy fragments change only on purpose', () => {
  // src/ began as the original hand-written file cut along its seams, and the
  // first build reproduced that file byte for byte (203,944 bytes, SHA-256
  // 04a4744dbb430afc583376d389b0cd089cef83c23ccaf2ceffbc6b898fa14459).
  // That byte-for-byte guard retired when shared helpers were lifted out of
  // the game files. This one replaces it: every fragment is pinned by hash,
  // so old code cannot change by accident. To change one on purpose, run
  // `npm run pin -- --write` and commit the list with the change.
  expect(fragmentHashes()).toEqual(pinned());
});

test('the build uses generic game names only', async () => {
  // One game shipped under a trademarked name in the original file.
  expect((await build()).html).not.toMatch(/connect\s*four/i);
});

test('building twice gives identical bytes', async () => {
  expect((await build()).html).toBe((await build()).html);
  expect((await build({ src: fixture })).html).toBe((await build({ src: fixture })).html);
});

test('every byte of the output is accounted to a source file', async () => {
  const { html, parts } = await build();
  const total = [...parts.values()].reduce((a, b) => a + b, 0);
  expect(total).toBe(Buffer.byteLength(html));
  // Each file under src/ is used exactly once, as text or inside a bundle.
  // Nothing is orphaned. (The build itself refuses a file used both ways.)
  const used = [...parts.keys()].filter((file) => file !== GLUE).sort();
  const onDisk = fs
    .readdirSync(path.join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== 'README.md')
    .map((entry) => path.relative(path.join(root, 'src'), path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
  expect(used).toEqual(onDisk);
});

test('sizes stay inside their budgets', async () => {
  const { html, parts } = await build();
  const { groups, games } = groupSizes(parts);
  expect(Buffer.byteLength(html), 'the whole file').toBeLessThanOrEqual(BUDGET.total);
  expect(groups.get('Core'), 'the shell: everything that is not a font or a game').toBeLessThanOrEqual(BUDGET.shell);
  for (const [id, sizes] of games) {
    expect(sizes.total, `the game ${id}`).toBeLessThanOrEqual(BUDGET.games[id] ?? BUDGET.game);
  }
});

test('games are found by folder, and bundler overhead is counted', async () => {
  // A folder is a game when it has a meta.js. No shared file lists the games.
  expect(discoverGames(fixture)).toEqual(['alpha', 'beta']);
  const { html, parts } = await build({ src: fixture });
  expect([...parts.keys()].sort()).toEqual(
    [GLUE, 'games/alpha/index.js', 'games/alpha/meta.js', 'games/alpha/style.css', 'games/beta/index.js', 'games/beta/meta.js', 'games/shared.js', 'index.html', 'main.js'].sort(),
  );
  expect([...parts.values()].reduce((a, b) => a + b, 0)).toBe(Buffer.byteLength(html));
});

test('a bundle that would break an inline script is refused', async () => {
  const attempt = async (code) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-unsafe-'));
    try {
      fs.writeFileSync(path.join(dir, 'index.html'), '<script>\n{{bundle main.js}}\n</script>\n');
      fs.writeFileSync(path.join(dir, 'main.js'), code + '\n');
      return await build({ src: dir });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  // esbuild escapes a closing script tag by itself, so this one is fine.
  const safe = await attempt("globalThis.note = 'a </script> in a string';");
  expect(safe.html.match(/<\/script/gi)).toHaveLength(1);
  // These it does not escape, so the build stops instead.
  await expect(attempt("globalThis.note = 'an HTML comment opener <!-- in a string';")).rejects.toThrow(/not safe in an inline script/);
  await expect(attempt("globalThis.note = 'an opening <script in a string';")).rejects.toThrow(/not safe in an inline script/);
  // An import() the bundler cannot resolve would become a network request.
  await expect(attempt('globalThis.later = (name) => import(name);')).rejects.toThrow(/import\(\) that was not bundled/);
});
