// The build itself: it must be repeatable, complete, and leave old code alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test, expect } from '@playwright/test';
import { build, discoverGames, scopeCss, GLUE } from '../build/build.mjs';
import { groupSizes } from '../build/size-report.mjs';
import { BUDGET } from '../build/budgets.mjs';
import { fragmentHashes, pinned } from '../build/pin.mjs';
import { contractFiles, lintFiles, lintText } from '../build/lint.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'tests', 'fixtures', 'arcade');

test('legacy fragments change only on purpose', async () => {
  // src/ began as the original hand-written file cut along its seams, and the
  // first build reproduced that file byte for byte (203,944 bytes, SHA-256
  // 04a4744dbb430afc583376d389b0cd089cef83c23ccaf2ceffbc6b898fa14459).
  // That byte-for-byte guard retired when shared helpers were lifted out of
  // the game files. This one replaces it: every fragment is pinned by hash,
  // so old code cannot change by accident. To change one on purpose, run
  // `npm run pin -- --write` and commit the list with the change.
  // Files that come in through a bundle are new code and are not pinned.
  const now = await fragmentHashes();
  expect(now).toEqual(pinned());
  expect(Object.keys(now).filter((file) => file.startsWith('shell/') || file.endsWith('/meta.js'))).toEqual([]);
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

/** Builds a throwaway arcade from { 'path/in/src': text } and runs its script. Returns what the script left on the global object. */
async function runTemp(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-temp-'));
  try {
    for (const [file, text] of Object.entries({ 'index.html': '<script>\n{{bundle main.js}}\n</script>\n', ...files })) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), text + '\n');
    }
    const { html } = await build({ src: dir });
    const world = vm.createContext({});
    vm.runInContext(html.match(/<script>\n([\s\S]*)\n<\/script>/)[1], world);
    return world;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('a game with no index.js is an old game and gets no load()', async () => {
  // Until every game has moved onto the contract, the shell opens old games
  // through its bridge. The build tells the two kinds apart by folder.
  const world = await runTemp({
    'main.js': "import { games } from 'arcade:games';\nglobalThis.games = games.map((game) => [game.meta.id, typeof game.load]);",
    'games/moved/meta.js': "export default { id: 'moved' };",
    'games/moved/index.js': 'export default {};',
    'games/old/meta.js': "export default { id: 'old' };",
  });
  expect(JSON.parse(JSON.stringify(world.games))).toEqual([
    ['moved', 'function'],
    ['old', 'undefined'],
  ]);
});

test('a bundled stylesheet is minified, and an icon arrives as text', async () => {
  const world = await runTemp({
    'main.js': "import css from './look.css';\nimport icon from './icon.svg';\nglobalThis.got = { css, icon };",
    'look.css': '/* a comment */\n.tile {\n  color: #ff0000;\n  margin: 0px;\n}',
    'icon.svg': '<svg viewBox="0 0 8 8"><rect width="8" height="8"/></svg>',
  });
  expect(world.got.css).toBe('.tile{color:red;margin:0}');
  expect(world.got.icon).toBe('<svg viewBox="0 0 8 8"><rect width="8" height="8"/></svg>');
});

test("a game's stylesheet is scoped to the game", async () => {
  // Every rule is nested under the class of the element the game is mounted
  // in, so a game cannot restyle the shell or another game.
  const world = await runTemp({
    'main.js': "import css from './games/dots/look.css';\nglobalThis.css = css;",
    'games/dots/look.css': 'button { color: red }\n& { display: grid }\n@media (min-width: 9px) { .a, .b:hover { margin: 0 } }\n@keyframes dots-pop { from { opacity: 0 } }',
  });
  expect(world.css).toBe('.g-dots{display:grid}.g-dots button{color:red}@media(min-width:9px){.g-dots .a,.g-dots .b:hover{margin:0}}@keyframes dots-pop{0%{opacity:0}}');

  // Animation names are shared by the whole page, so each must carry the game's id.
  expect(() => scopeCss('@keyframes pop { from { opacity: 0 } }', 'dots')).toThrow(/must be named "dots-pop"/);
});

test('a moved game shares no class name with the page-wide styles, apart from the shared score and status look', async () => {
  // Scoping stops a game's styles getting out. It cannot stop a page-wide
  // rule getting in: an old ".board" rule once stretched a new game's board.
  // Until the old styles are gone, a moved game picks names they do not use.
  const SHARED = ['tt-score', 'tt-stat', 'sc', 'on', 'hint'];
  const { parts, bundled } = await build();
  const classes = (file) => {
    let css = fs.readFileSync(path.join(root, 'src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // Empty every block, innermost first, so only selectors are left.
    for (let before; before !== css; ) [before, css] = [css, css.replace(/\{[^{}]*\}/g, ';')];
    return [...css.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((match) => match[1]);
  };
  const styles = [...parts.keys()].filter((file) => file.endsWith('.css'));
  const ofGames = styles.filter((file) => bundled.has(file) && file.startsWith('games/'));
  // The old styles, and the shell's own. The home screen's all sit under #home, where no game is.
  const pageWide = new Set(styles.filter((file) => !ofGames.includes(file) && file !== 'shell/home.css').flatMap(classes));
  expect(ofGames.length).toBeGreaterThan(0);
  expect(pageWide.has('card')).toBe(true); // the scan does read the old styles
  for (const file of ofGames) {
    expect(classes(file).filter((name) => pageWide.has(name) && !SHARED.includes(name)), file).toEqual([]);
  }
});

test('extra game folders join the arcade, and two games cannot share an id', async () => {
  const fixtures = path.join(root, 'tests', 'fixtures', 'games');
  const { parts } = await build({ extraGames: [fixtures] });
  expect([...parts.keys()].filter((file) => file.endsWith('/meta.js') && file.includes('fixtures')).sort()).toEqual(
    ['faulty', 'full', 'loop', 'turns'].map((id) => `../tests/fixtures/games/${id}/meta.js`),
  );
  await expect(build({ extraGames: [fixtures, fixtures] })).rejects.toThrow(/two games are called faulty/);
});

test('games keep to the contract: timers, listeners, storage and the network go through the shell', async () => {
  // The shipped games, and the fixture games the lifecycle tests use.
  expect(lintFiles(await contractFiles(), path.join(root, 'src'))).toEqual([]);
  const fixtures = path.join(root, 'tests', 'fixtures', 'games');
  const scripts = fs.readdirSync(fixtures, { recursive: true }).filter((file) => file.endsWith('.js')).map((file) => path.join(fixtures, file));
  expect(scripts.length).toBeGreaterThan(5);
  expect(lintFiles(scripts, root)).toEqual([]);

  // The lint does notice each kind of break, and is not fooled by a comment.
  const found = (code) => lintText(code).map((problem) => problem.found);
  expect(found('const id = setTimeout(tick, 100);')).toEqual(['setTimeout']);
  expect(found('requestAnimationFrame(draw);')).toEqual(['requestAnimationFrame']);
  expect(found("el.addEventListener('click', go);")).toEqual(['addEventListener']);
  expect(found('new ResizeObserver(fit).observe(el);')).toEqual(['ResizeObserver']);
  expect(found("localStorage.setItem('k', 'v');")).toEqual(['localStorage']);
  expect(found("fetch('scores.json');")).toEqual(['fetch']);
  expect(found('window.score = 3;')).toEqual(['window']);
  expect(found('new Worker(url);')).toEqual(['Worker']);
  expect(found('let score = 0;\nexport default {};')).toEqual(['let']);
  expect(found("import { tone } from '../../shell/legacy.js';")).toEqual(['../../shell/legacy.js']);
  expect(found("import other from '../chess/engine.js';")).toEqual(['../chess/engine.js']);
  expect(found("import css from './style.css';\nimport { grid } from '../../kits/grid.js';\n// setTimeout is not used here\n/* nor is\n   window */\nexport default { mount(ctx) { let n = 0; ctx.time.after(9, () => n++); } };")).toEqual([]);
});
