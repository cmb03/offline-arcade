// The build itself: it must be faithful to the original and repeatable.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { build, sha256 } from '../build/build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// SHA-256 of offline-arcade.html as it was before the source was split
// (commit 6a8c947, 203,944 bytes).
const ORIGINAL = '04a4744dbb430afc583376d389b0cd089cef83c23ccaf2ceffbc6b898fa14459';

test('the build is the original file with one game renamed, and nothing else', () => {
  // The split was lossless: the build matched the original byte for byte.
  // Since then one game was renamed, from "Connect Four" to "Four in a Row":
  // four title labels, and the rules line "Connect four." which became
  // "Line up four.". Undo those and the original must come back exactly.
  // This guard retires on purpose when games start moving onto the app
  // contract.
  const { html } = build();
  expect(html.match(/Four in a Row/g)).toHaveLength(4);
  expect(html.match(/Line up four\./g)).toHaveLength(1);
  expect(html).not.toMatch(/connect\s*four/i);
  const restored = html
    .replaceAll('Four in a Row', 'Connect Four')
    .replaceAll('Line up four.', 'Connect four.');
  expect(Buffer.byteLength(restored)).toBe(203_944);
  expect(sha256(restored)).toBe(ORIGINAL);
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
