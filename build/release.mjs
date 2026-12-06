// Publishes a build as the file people download.
//
// Day to day, the build goes to dist/ and is not committed. At a release this
// script copies it to offline-arcade.html at the repo root, which is the file
// the README links to, and refreshes the size report. Commit both.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeBuild, sha256, OUT } from './build.mjs';
import { sizeReport } from './size-report.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASED = path.join(ROOT, 'offline-arcade.html');

const before = fs.existsSync(RELEASED) ? fs.statSync(RELEASED).size : 0;
const { html } = await writeBuild();
fs.copyFileSync(OUT, RELEASED);
fs.writeFileSync(path.join(ROOT, 'docs', 'size-report.md'), await sizeReport());

const after = Buffer.byteLength(html);
const delta = after - before;
console.log(`offline-arcade.html  ${after.toLocaleString('en-US')} bytes (${delta >= 0 ? '+' : ''}${delta.toLocaleString('en-US')})  sha256 ${sha256(html).slice(0, 16)}`);
console.log('docs/size-report.md refreshed');
