// Builds the one file people play: dist/offline-arcade.html.
//
// src/index.html is the page skeleton. Two markers pull the rest in:
//
//   {{> path}}        the text of src/path, minus its final newline
//   {{base64 path}}   the bytes of src/path, base64 encoded
//
// Included files may include others. Nothing else is transformed, so the
// output is exactly the source fragments joined in skeleton order, and the
// same source always gives the same bytes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = path.join(ROOT, 'src');
export const OUT = path.join(ROOT, 'dist', 'offline-arcade.html');

const MARKER = /\{\{(>|base64) ([\w./-]+)\}\}/g;

function resolve(file) {
  const full = path.join(SRC, file);
  if (path.relative(SRC, full).startsWith('..')) throw new Error(`${file}: outside src/`);
  if (!fs.existsSync(full)) throw new Error(`${file}: no such file in src/`);
  return full;
}

/**
 * Assembles the file from src/.
 * Returns { html, parts } where parts maps each source file to the bytes it
 * contributes to the output. The parts always add up to the size of html.
 */
export function build() {
  const parts = new Map();
  const count = (file, bytes) => parts.set(file, (parts.get(file) ?? 0) + bytes);

  const expand = (file, trail) => {
    if (trail.includes(file)) throw new Error(`include loop: ${[...trail, file].join(' > ')}`);
    const raw = fs.readFileSync(resolve(file), 'utf8');
    if (!raw.endsWith('\n')) throw new Error(`${file}: must end with a newline`);
    const text = raw.slice(0, -1);

    let own = Buffer.byteLength(text);
    const expanded = text.replace(MARKER, (marker, kind, target) => {
      own -= Buffer.byteLength(marker);
      if (kind === '>') return expand(target, [...trail, file]);
      const encoded = fs.readFileSync(resolve(target)).toString('base64');
      count(target, encoded.length);
      return encoded;
    });
    count(file, own);
    return expanded;
  };

  const html = expand('index.html', []) + '\n';
  count('index.html', 1);
  if (html.includes('{{')) throw new Error('unexpanded "{{" left in the output: check the marker spelling');

  const total = [...parts.values()].reduce((a, b) => a + b, 0);
  if (total !== Buffer.byteLength(html)) throw new Error('size accounting does not add up');
  return { html, parts };
}

export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

/** Builds and writes dist/offline-arcade.html. */
export function writeBuild() {
  const result = build();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, result.html);
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { html } = writeBuild();
  const bytes = Buffer.byteLength(html).toLocaleString('en-US');
  console.log(`${path.relative(ROOT, OUT)}  ${bytes} bytes  sha256 ${sha256(html).slice(0, 16)}`);
}
