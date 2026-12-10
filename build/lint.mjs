// Checks that games built on the app contract keep to its rules.
//
//   node build/lint.mjs    list every problem in src/games
//
// A game gets its timers, listeners, storage and sound from the ctx object
// the shell hands it (docs/contract.md). That is what lets the shell pause a
// game and clear up after it. This lint finds the calls that would go round
// ctx. It reads text, not syntax: a banned word counts wherever it appears
// outside a comment. Only files that reach the output through a bundle are
// checked. The old fragments are not.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SRC, build } from './build.mjs';

const RULES = [
  [/\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\b/, 'use ctx.time, so it pauses with the game and leaves with it'],
  [/\baddEventListener\b/, 'use ctx.on, so the listener leaves with the game'],
  [/\b(ResizeObserver|MutationObserver|IntersectionObserver)\b/, 'use ctx.onResize, so the observer leaves with the game'],
  [/\b(localStorage|sessionStorage|indexedDB)\b/, 'return state from save(); the shell does the storing'],
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, 'the arcade makes no network requests'],
  [/\b(window|globalThis|self)\b/, 'a game keeps nothing outside itself; ctx has what it needs'],
  [/\bWorker\b/, 'the shell will run CPU thinking in a Worker; a game does not start one'],
  [/^(let|var)\s/, 'no changing state at the top of a file; keep it inside mount(), so leaving the game clears it'],
];

/** The text with comments blanked out, line breaks kept. */
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

/** Problems in one file's text, as [{ line, found, why }]. */
export function lintText(text) {
  const problems = [];
  withoutComments(text)
    .split('\n')
    .forEach((code, i) => {
      for (const [pattern, why] of RULES) {
        const found = code.match(pattern);
        if (found) problems.push({ line: i + 1, found: found[0].trim(), why });
      }
      // A game may import from its own folder and from the shared kits. Nothing else.
      for (const [, named, bare] of code.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)) {
        const target = named ?? bare;
        if (!/^\.\/[^/]+$/.test(target) && !target.startsWith('../../kits/')) problems.push({ line: i + 1, found: target, why: 'a game imports only from its own folder and from src/kits' });
      }
    });
  return problems;
}

/** Problems in a list of files, as lines of text ready to print. */
export function lintFiles(files, root) {
  return files.flatMap((file) =>
    lintText(fs.readFileSync(file, 'utf8')).map((p) => `${path.relative(root, file).split(path.sep).join('/')}:${p.line}  ${p.found}  (${p.why})`),
  );
}

/** Every script of a game in src/games that the build bundles. */
export async function contractFiles() {
  const { bundled } = await build();
  return [...bundled].filter((file) => file.startsWith('games/') && file.endsWith('.js')).map((file) => path.join(SRC, file));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = lintFiles(await contractFiles(), SRC);
  for (const line of problems) console.log(line);
  console.log(problems.length ? `${problems.length} problems` : 'games keep to the contract');
  process.exitCode = problems.length ? 1 : 0;
}
