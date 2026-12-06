// The build itself: it must be repeatable, complete, and leave old code alone.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { build } from '../build/build.mjs';
import { fragmentHashes, pinned } from '../build/pin.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

test('the build uses generic game names only', () => {
  // One game shipped under a trademarked name in the original file.
  expect(build().html).not.toMatch(/connect\s*four/i);
});

test('building twice gives identical bytes', () => {
  expect(build().html).toBe(build().html);
});

test('every byte of the output is accounted to a source file', () => {
  const { html, parts } = build();
  const total = [...parts.values()].reduce((a, b) => a + b, 0);
  expect(total).toBe(Buffer.byteLength(html));
  // Each file under src/ is used exactly once; nothing is orphaned.
  const used = [...parts.keys()].sort();
  const onDisk = fs
    .readdirSync(path.join(root, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== 'README.md')
    .map((entry) => path.relative(path.join(root, 'src'), path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
  expect(used).toEqual(onDisk);
});
