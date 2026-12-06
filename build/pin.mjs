// Pins the legacy source fragments.
//
// Until a game is rebuilt on the app contract, its files are still pieces of
// the original hand-written arcade. tests/legacy-fragments.json holds the
// SHA-256 of each one, and a test fails if a fragment changes without the
// list changing with it. That keeps "this old code is untouched" checkable.
//
//   node build/pin.mjs           print what differs from the pinned list
//   node build/pin.mjs --write   rewrite the list from the files on disk
//
// When a game moves onto the contract its entries leave the list. When the
// last one has moved, this script and the list are deleted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SRC, build } from './build.mjs';

export const PIN_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'legacy-fragments.json');

/**
 * Every old file under src/, as { 'core/arc.js': sha256, ... } in path order.
 * Old means the build places it as it stands. Files that reach the output
 * through a bundle are new code, and are not pinned. Nor is the README.
 */
export async function fragmentHashes() {
  const { bundled } = await build();
  const files = fs
    .readdirSync(SRC, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== 'README.md')
    .map((entry) => path.relative(SRC, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .filter((file) => !bundled.has(file))
    .sort();
  return Object.fromEntries(
    files.map((file) => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(SRC, file))).digest('hex')]),
  );
}

export const pinned = () => JSON.parse(fs.readFileSync(PIN_FILE, 'utf8'));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const now = await fragmentHashes();
  if (process.argv.includes('--write')) {
    fs.writeFileSync(PIN_FILE, JSON.stringify(now, null, 2) + '\n');
    console.log(`${path.relative(process.cwd(), PIN_FILE)}: ${Object.keys(now).length} fragments pinned`);
  } else {
    const before = fs.existsSync(PIN_FILE) ? pinned() : {};
    const names = [...new Set([...Object.keys(before), ...Object.keys(now)])].sort();
    const changed = names.filter((name) => before[name] !== now[name]);
    for (const name of changed) console.log(`${!before[name] ? 'new    ' : !now[name] ? 'gone   ' : 'changed'}  ${name}`);
    console.log(changed.length ? `${changed.length} differ from the pinned list` : 'all fragments match the pinned list');
    process.exitCode = changed.length ? 1 : 0;
  }
}
