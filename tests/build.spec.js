// The build itself: it must be lossless and repeatable.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { build, sha256 } from '../build/build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// SHA-256 of offline-arcade.html as it was before the source was split
// (commit 6a8c947, 203,944 bytes).
const ORIGINAL = '04a4744dbb430afc583376d389b0cd089cef83c23ccaf2ceffbc6b898fa14459';

test('the build reproduces the original file byte for byte', () => {
  const { html } = build();
  expect(Buffer.byteLength(html)).toBe(203_944);
  expect(sha256(html)).toBe(ORIGINAL);
});

test('the released file at the repo root is that same build', () => {
  const released = fs.readFileSync(path.join(root, 'offline-arcade.html'), 'utf8');
  expect(sha256(released)).toBe(sha256(build().html));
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
