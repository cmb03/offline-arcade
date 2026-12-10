# Offline Arcade: instructions for agents

A library of classic games that ships as **one HTML file**. Someone downloads it once and plays on a plane: no app, no login, no server, no network. The owner is CB. This is also a portfolio project, so the code and the commit history are part of the product.

Read `README.md` for the pitch, `docs/Offline Arcade Project Plan.docx` for phases and budgets, and [issue #1](https://github.com/cmb03/offline-arcade/issues/1) for the game backlog.

## Where things stand

| Step | State |
| --- | --- |
| 1. Baseline tests against the original file | Done |
| 2. Split into `src/` with a build that reproduces the file | Done |
| 3. Shell and app contract; move all 7 games onto it | In progress, as a stack of small PRs. CB approved the plan on 6 December 2026. The draft contract is `docs/contract.md`. |
| 4. Saving, 5. Kits, 6. Factory tooling, 7. Games by wave | Not started |

## Layout

```
src/             source, joined by the build. Read src/README.md before editing.
  index.html     page skeleton and the order of every piece
  core/          shared styles, home screen, settings, sound, effects, window.ARC
  games/<id>/    tile.html, style.css, markup.html, engine.js, game.js
  fonts/         Bungee and Rubik (.woff2) and their @font-face rules
build/           build.mjs, size-report.mjs, release.mjs, pin.mjs (Node only, no dependencies)
tests/           Playwright specs, one driver per game, shared helpers
tools/           phone-probe.html for real-device checks
dist/            build output. Git-ignored.
docs/            size report, contract draft, font licences, screenshots
offline-arcade.html   the released file the README links to. Changes only at a release.
```

The source is still **fragments of the original file, not modules**. Three games and the core share one script scope. `src/README.md` lists what is still tangled. Do not assume a game folder is self-contained until step 3 is done.

## Hard constraints

Do not trade these away for convenience. If one blocks a good idea, write down the trade-off and ask CB.

- **One file out.** Everything inline. No runtime fetches, CDNs, external images, audio files or libraries.
- **Zero network requests.** `tests/offline.spec.js` enforces it.
- **Works as a downloaded file.** Opened from `file://` or a phone's file manager. Never depend on HTTPS, service workers or storage being available.
- **Drawn and synthesised in code.** SVG, CSS or canvas for graphics. Web Audio for sound.
- **Touch first.** Mouse and keyboard also work. The tests run both.
- **No frameworks or runtime dependencies.** Dev-time tools are fine.
- **Generic names only.** No trademarked game names.

## Commands

```
npm ci             # install the test runner (Playwright, the only dev dependency)
npm run build      # join src/ into dist/offline-arcade.html
npm test           # build, then run every check against the fresh build
npm run size       # print where the bytes go (add -- --write to save docs/size-report.md)
npm run release    # copy the build to offline-arcade.html and refresh the size report
npm run pin        # list legacy fragments that differ from the pinned list (add -- --write to re-pin)
npx playwright test tests/smoke.spec.js --project=phone   # one spec, one input style
ARCADE_FILE=path/to/other.html npx playwright test         # test some other file
```

In a Claude cloud session Chromium is already installed. Elsewhere run `npx playwright install chromium` once.

## Build

Until step 3 is finished, the files in `src/` are pinned by hash in `tests/legacy-fragments.json`. If you change one on purpose, run `npm run pin -- --write` and commit the list with the change. When a game moves onto the contract, its entries leave the list.

`build/build.mjs` expands two markers, starting from `src/index.html`: `{{> path}}` inserts a text file without its final newline, and `{{base64 path}}` inserts a binary file as base64. It transforms nothing else, so the same source always gives the same bytes. Every file in `src/` must end with a newline and be included exactly once.

`dist/` is never committed. `npm run release` is the only thing that changes the root `offline-arcade.html`. Run it when CB calls a release, and commit the file with the refreshed `docs/size-report.md`.

## Tests

Everything runs in Chromium against a fresh build opened from `file://`, in two projects: `phone` (390 by 844, touch, taps) and `desktop` (mouse, clicks). A third project, `build`, checks the build script and needs no browser.

| File | What it proves |
| --- | --- |
| `tests/smoke.spec.js` | Each game opens from home, plays one player (move, CPU reply, undo), resumes from its menu, plays two players, and returns home with no console errors. |
| `tests/offline.spec.js` | Zero requests with the network off, fonts load from the file, and a static scan finds no URL or network API. |
| `tests/rules.spec.js` | Chess move generation matches published perft counts on five positions. Every generated Sudoku has exactly one solution, judged by an independent solver. |
| `tests/persist.spec.js` | Settings and a Sudoku in progress survive a reload. The arcade still runs when storage throws. |
| `tests/build.spec.js` | Legacy fragments match their pinned hashes, the build is repeatable, no trademarked game name is in it, and every file in `src/` is used exactly once. |

Conventions:

- **Drivers.** `tests/drivers/<game>.js` knows how to operate one game's screen. Specs say what must be true and never name element ids. When a game's markup changes, change its driver, not the assertions.
- **Never weaken or delete a test to make it pass.** If behaviour is meant to change, say so in the PR and change the expectation in the same commit.
- **No fixed sleeps.** Wait on a condition with `expect(...)` or `expect.poll(...)`.
- **Prove a new test can fail.** Break the thing it guards in a scratch copy and run it with `ARCADE_FILE`.
- The file exposes `window.__chessPerft`, `__chessFen`, `__chessLoad` and `__sudoku` for the rules tests. They leave the shipped file in step 3, when engines become modules that tests import directly.

## Phone checks

Headless Chromium says nothing about real phones. `tools/phone-probe.html` is a one-file page CB opens from a phone's file manager. It reports whether storage survives a reopen, whether Back stays inside the page, and whether a Worker can start from a Blob. It is not part of the shipped file.

## How to work

- Small pull requests, one concern each. Say what changed and how it was verified. Never push straight to `main`.
- Verify by running things. If you have not opened the built file and played the game, do not call it done.
- Report plainly: what works, what does not, what was not tested.
- Write for a stranger reading the repo. Plain words, short sentences.
- **Stop and ask CB before:** making the repo public, choosing a licence for the code, renaming the project or any game, raising a size budget, adding any dependency that ships in the file, or dropping a game from the backlog.

## Size budgets

30 KB per game, 40 KB for the shell, 1 MB for the v1.0 file. Word Guess (#24) may reach 150 KB. A PR that breaks a budget must say why. `docs/size-report.md` has the current numbers.
