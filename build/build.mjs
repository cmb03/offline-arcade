// Builds the one file people play: dist/offline-arcade.html.
//
// src/index.html is the page skeleton. Three markers pull the rest in:
//
//   {{> path}}        the text of src/path, minus its final newline
//   {{base64 path}}   the bytes of src/path, base64 encoded
//   {{bundle path}}   src/path and everything it imports, bundled into one
//                     script by esbuild and minified
//
// Included files may include others. The first two markers transform nothing,
// so legacy fragments reach the output exactly as written. The same source
// always gives the same bytes.
//
// How games get into a bundle. Code may import the module "arcade:games".
// The build writes that module itself, from the folders it finds:
//
//   games/<id>/meta.js    imported up front, so the home screen can list the game
//   games/<id>/index.js   reached only through load(), a dynamic import()
//
// With code splitting off, esbuild keeps every game in the one script but
// wraps it so that its code runs the first time load() is called, not before.
// tests/packaging.spec.js holds that true.
//
// Inside a bundle, a .css file is imported as a minified string, and an .svg
// or .html file as its text.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = path.join(ROOT, 'src');
export const OUT = path.join(ROOT, 'dist', 'offline-arcade.html');

/** The name bundler overhead is filed under in the size accounting. */
export const GLUE = '(bundler glue)';

const MARKER = /\{\{(>|base64|bundle) ([\w./-]+)\}\}/g;

/** The games a bundle may load: every folder under games/ that has a meta.js. */
export function discoverGames(src, folder = 'games') {
  const dir = path.join(src, folder);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'meta.js')))
    .map((entry) => entry.name)
    .sort();
}

/** The source of "arcade:games": metas imported now, each game behind load(). */
function gamesModule(src, extra) {
  // Each game as [id, folder], the folder written the way an import from src/ needs it.
  const found = [
    ...discoverGames(src).map((id) => [id, `./games/${id}`]),
    ...extra.flatMap((dir) => discoverGames(path.dirname(dir), path.basename(dir)).map((id) => [id, path.relative(src, path.join(dir, id)).split(path.sep).join('/')])),
  ];
  const repeat = found.find(([id], i) => found.findIndex(([other]) => other === id) !== i);
  if (repeat) throw new Error(`two games are called ${repeat[0]}`);
  // Until step 3 ends, a game with no index.js is an old game. It gets no
  // load() and the shell opens it through its bridge, src/shell/legacy.js.
  const isNew = (dir) => fs.existsSync(path.join(src, dir, 'index.js'));
  const imports = found.map(([, dir], i) => `import meta${i} from '${dir}/meta.js';`);
  const entries = found.map(([, dir], i) => `  { meta: meta${i}${isNew(dir) ? `, load: () => import('${dir}/index.js')` : ''} },`);
  return [...imports, 'export const games = [', ...entries, '];', ''].join('\n');
}

// Browsers old enough to need nested CSS rules flattened, which is how a
// game's styles are scoped below.
const CSS_TARGET = ['chrome100', 'firefox100', 'safari15'];

/**
 * Scopes a game's stylesheet to the game. Every rule is nested inside
 * .g-<id>, the class of the element the game is mounted in, so it cannot
 * restyle the shell or another game. Inside the file, "&" is that element.
 * Animations are global by nature, so their names must start with "<id>-".
 */
export function scopeCss(css, id) {
  let rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let lifted = '';
  for (let at; (at = /@keyframes\s+([\w-]+)\s*\{/.exec(rules)); ) {
    if (!at[1].startsWith(`${id}-`)) throw new Error(`games/${id}: the animation "${at[1]}" must be named "${id}-${at[1]}", because animation names are shared by the whole page`);
    let end = at.index + at[0].length;
    for (let depth = 1; depth && end < rules.length; end++) depth += rules[end] === '{' ? 1 : rules[end] === '}' ? -1 : 0;
    lifted += rules.slice(at.index, end);
    rules = rules.slice(0, at.index) + rules.slice(end);
  }
  return `.g-${id}{${rules}}${lifted}`;
}

/** Text that must never appear in a script placed inline in an HTML page. */
const UNSAFE_INLINE = [
  [/<\/script/i, 'the text "</script"'],
  [/<script/i, 'the text "<script"'],
  [/<!--/, 'the text "<!--"'],
  [/\bimport\s*\(/, 'an import() that was not bundled'],
];

async function bundle(src, entry, extra) {
  const result = await esbuild.build({
    absWorkingDir: src,
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    splitting: false,
    minify: true,
    target: 'es2020',
    charset: 'utf8',
    legalComments: 'none',
    loader: { '.html': 'text' },
    write: false,
    metafile: true,
    logLevel: 'silent',
    plugins: [
      {
        name: 'arcade-games',
        setup(build) {
          build.onResolve({ filter: /^arcade:games$/ }, () => ({ path: 'games', namespace: 'arcade' }));
          build.onLoad({ filter: /.*/, namespace: 'arcade' }, () => ({ contents: gamesModule(src, extra), resolveDir: src, loader: 'js' }));
        },
      },
      {
        // A stylesheet is imported as a string, minified like the script around it.
        name: 'arcade-text',
        setup(build) {
          build.onLoad({ filter: /\.css$/ }, async (args) => {
            const game = args.path.split(path.sep).join('/').match(/\/games\/([\w-]+)\/[^/]+$/);
            const text = fs.readFileSync(args.path, 'utf8');
            const css = await esbuild.transform(game ? scopeCss(text, game[1]) : text, { loader: 'css', minify: true, target: CSS_TARGET, charset: 'utf8', legalComments: 'none' });
            return { contents: css.code.replace(/\n$/, ''), loader: 'text' };
          });
          // An icon comes in as it stands, without its final newline.
          build.onLoad({ filter: /\.svg$/ }, (args) => ({ contents: fs.readFileSync(args.path, 'utf8').replace(/\n$/, ''), loader: 'text' }));
        },
      },
    ],
  });
  const text = result.outputFiles[0].text.replace(/\n$/, '');
  for (const [pattern, what] of UNSAFE_INLINE) {
    if (pattern.test(text)) throw new Error(`${entry}: the bundle contains ${what}, which is not safe in an inline script. Build that string another way.`);
  }
  const inputs = new Map();
  for (const [file, info] of Object.entries(Object.values(result.metafile.outputs)[0].inputs)) {
    if (!file.includes(':')) inputs.set(file, info.bytesInOutput);
  }
  return { text, inputs };
}

/**
 * Assembles the file from a source folder (src/ unless told otherwise),
 * starting at its page skeleton (index.html unless told otherwise).
 * extraGames lists more folders of games to add to the ones in src/games.
 * The tests use it to run fixture games inside the real shell.
 * Returns { html, parts, bundled }. parts maps each source file to the bytes
 * it contributes to the output. Bundler overhead is filed under GLUE. The
 * parts always add up to the size of html. bundled is the set of files that
 * came in through a bundle: the new code, as opposed to the old fragments.
 */
export async function build({ src = SRC, page = 'index.html', extraGames = [] } = {}) {
  const parts = new Map();
  const bundled = new Set();
  const count = (file, bytes) => parts.set(file, (parts.get(file) ?? 0) + bytes);

  const resolve = (file) => {
    const full = path.join(src, file);
    if (path.relative(src, full).startsWith('..')) throw new Error(`${file}: outside the source folder`);
    if (!fs.existsSync(full)) throw new Error(`${file}: no such file in the source folder`);
    return full;
  };

  const expand = async (file, trail) => {
    if (trail.includes(file)) throw new Error(`include loop: ${[...trail, file].join(' > ')}`);
    const raw = fs.readFileSync(resolve(file), 'utf8');
    if (!raw.endsWith('\n')) throw new Error(`${file}: must end with a newline`);
    const text = raw.slice(0, -1);

    let own = Buffer.byteLength(text);
    let expanded = '';
    let from = 0;
    for (const match of text.matchAll(MARKER)) {
      const [marker, kind, target] = match;
      own -= Buffer.byteLength(marker);
      expanded += text.slice(from, match.index);
      from = match.index + marker.length;
      if (kind === '>') {
        expanded += await expand(target, [...trail, file]);
      } else if (kind === 'base64') {
        const encoded = fs.readFileSync(resolve(target)).toString('base64');
        count(target, encoded.length);
        expanded += encoded;
      } else {
        resolve(target);
        const made = await bundle(src, target, extraGames);
        let named = 0;
        for (const [input, bytes] of made.inputs) {
          if (bundled.has(input)) throw new Error(`${input}: bundled twice`);
          bundled.add(input);
          count(input, bytes);
          named += bytes;
        }
        count(GLUE, Buffer.byteLength(made.text) - named);
        expanded += made.text;
      }
    }
    expanded += text.slice(from);
    if (bundled.has(file)) throw new Error(`${file}: both included as text and bundled`);
    count(file, own);
    return expanded;
  };

  const html = (await expand(page, [])) + '\n';
  count(page, 1);
  if (html.includes('{{')) throw new Error('unexpanded "{{" left in the output: check the marker spelling');

  const total = [...parts.values()].reduce((a, b) => a + b, 0);
  if (total !== Buffer.byteLength(html)) throw new Error('size accounting does not add up');
  return { html, parts, bundled };
}

export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

/** Builds and writes dist/offline-arcade.html. */
export async function writeBuild() {
  const result = await build();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, result.html);
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { html } = await writeBuild();
  const bytes = Buffer.byteLength(html).toLocaleString('en-US');
  console.log(`${path.relative(ROOT, OUT)}  ${bytes} bytes  sha256 ${sha256(html).slice(0, 16)}`);
}
