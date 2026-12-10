# Offline Arcade: instructions for agents

A library of classic games that ships as **one HTML file**. Someone downloads it once and plays on a plane: no app, no login, no server, no network. The owner is CB. This is also a portfolio project, so the code and the commit history are part of the product.

Read `README.md` for the pitch, `docs/Offline Arcade Project Plan.docx` for phases and budgets, and [issue #1](https://github.com/cmb03/offline-arcade/issues/1) for the game backlog.

## Where things stand

| Step | State |
| --- | --- |
| 1. Baseline tests against the original file | Done |
| 2. Split into `src/` with a build that reproduces the file | Done |
| 3. Shell and app contract; move all 7 games onto it | In progress, as a stack of small PRs. CB approved the plan on 6 December 2026. The draft contract is `docs/contract.md`. All 7 games have moved. Left: delete the old core and the bridge. |
| 4. Saving, 5. Kits, 6. Factory tooling, 7. Games by wave | Not started |

## Layout

```
src/             source, joined by the build. Read src/README.md before editing.
  index.html     page skeleton and the order of every piece
  shell/         new code: home screen, Back button, the host that runs a game, and the bridge to the old core
  core/          old shared code: styles, settings, sound, effects, window.ARC
  games/<id>/    meta.js, icon.svg, index.js, engine.js, style.css
  fonts/         Bungee and Rubik (.woff2) and their @font-face rules
build/           build.mjs, size-report.mjs, release.mjs, pin.mjs, lint.mjs, budgets.mjs
tests/           Playwright specs, one driver per game, shared helpers, a fixture arcade, fixture games
tools/           phone-probe.html for real-device checks
dist/            build output. Git-ignored.
docs/            size report, contract draft, font licences, screenshots
offline-arcade.html   the released file the README links to. Changes only at a release.
```

Every game is now a module on the app contract. What is left of the original file is the old core in `src/core/`: page-wide styles, settings, sound and effects, which the shell still borrows. `src/README.md` lists what is still tangled. It goes in the last PR of step 3.

The home screen is new code. It is drawn from each game's `meta.js` and borrows from the old core through one bridge file, `src/shell/legacy.js`. Above the tiles, a Continue row offers each game the player left unfinished and opens it where it was left. That is the only new file allowed to touch `window.ARC`. Its table of old games is empty now; the code that opened them goes with the old core. `src/shell/router.js` makes the phone's Back button step back inside the arcade.

`src/shell/host.js` runs a game built on the app contract: it mounts it, hands it `ctx`, pauses it, and clears up after it. `src/shell/session.js` and `src/shell/screens.js` put the shell's own screens around it: the menu card, the top bar, the rules, the result card, the Paused card, the card for passing the phone and the card for picking one of a few things, all drawn from what the game declares or asks for. All seven games run this way, and so do four fixture games in `tests/fixtures/games`. `docs/contract.md` says which parts of the contract are built.

**Moving a game** meant: write `index.js` and a scoped `style.css`, make `engine.js` an import-free module with tests in `tests/engines.spec.js`, delete the old fragments and the game's row in `src/shell/legacy.js`, add its old setting names to the table there (and, for a game the released file saves, its old save or record), take its name out of the old core, re-pin, and make its driver spread `tests/drivers/shell.js`. The smoke and Back assertions did not change. The old page-wide styles still reach into a moved game, so a game must not reuse their class names (`.card`, `.ov`, `.tip` and others); a test checks.

## Hard constraints

Do not trade these away for convenience. If one blocks a good idea, write down the trade-off and ask CB.

- **One file out.** Everything inline. No runtime fetches, CDNs, external images, audio files or libraries.
- **Zero network requests.** `tests/offline.spec.js` enforces it.
- **Works as a downloaded file.** Opened from `file://` or a phone's file manager. Never depend on HTTPS, service workers or storage being available.
- **Drawn and synthesised in code.** SVG, CSS or canvas for graphics. Web Audio for sound.
- **Touch first.** Mouse and keyboard also work. The tests run both.
- **No frameworks or runtime dependencies.** Dev-time tools are fine. There are two: esbuild and Playwright. Adding a third needs a reason in the PR.
- **Generic names only.** No trademarked game names.

## Commands

```
npm ci             # install the two dev tools: esbuild (bundler) and Playwright (tests)
npm run build      # join src/ into dist/offline-arcade.html
npm test           # build, then run every check against the fresh build
npm run size       # print where the bytes go (add -- --write to save docs/size-report.md)
npm run release    # copy the build to offline-arcade.html and refresh the size report
npm run pin        # list legacy fragments that differ from the pinned list (add -- --write to re-pin)
npm run lint       # check that games built on the contract go through ctx for timers, listeners and storage
npx playwright test tests/smoke.spec.js --project=phone   # one spec, one input style
ARCADE_FILE=path/to/other.html npx playwright test         # test some other file
```

In a Claude cloud session Chromium is already installed. Elsewhere run `npx playwright install chromium` once.

## Build

Until step 3 is finished, the old files in `src/` are pinned by hash in `tests/legacy-fragments.json`. Files that come in through a bundle are new code and are not pinned. If you change one on purpose, run `npm run pin -- --write` and commit the list with the change. When a game moves onto the contract, its entries leave the list.

`build/build.mjs` expands three markers, starting from `src/index.html`:

- `{{> path}}` inserts a text file without its final newline. Legacy fragments come in this way, untouched.
- `{{base64 path}}` inserts a binary file as base64.
- `{{bundle path}}` bundles an ES module and everything it imports into one minified script, with esbuild. The shell comes in this way. Inside a bundle, a `.css` file is a minified string and an `.svg` or `.html` file is plain text. A stylesheet in a game's folder is also scoped: every rule is nested under `.g-<id>`, and each `@keyframes` name must start with `<id>-`.

The same source always gives the same bytes. Every text fragment in `src/` must end with a newline. Every file in `src/` must be used exactly once, as text or in a bundle.

**How games are packed.** Bundled code may import `arcade:games`. The build writes that module from the folders it finds: `games/<id>/meta.js` is imported up front, and `games/<id>/index.js` sits behind `load()`. A game's code is in the file but runs only when the game is first opened. `tests/packaging.spec.js` proves it on `tests/fixtures/arcade`. A folder is a game when it has a `meta.js`; no shared file lists the games. Until step 3 ends, a game with no `index.js` is an old game: it gets no `load()` and the shell opens it through the bridge.

The build refuses a bundle that contains `<!--`, `<script`, `</script` or an unresolved `import()`, because the script is placed inline in the page.

`dist/` is never committed. `npm run release` is the only thing that changes the root `offline-arcade.html`. Run it when CB calls a release, and commit the file with the refreshed `docs/size-report.md`.

## Tests

Everything runs in Chromium against a fresh build opened from `file://`, in two projects: `phone` (390 by 844, touch, taps) and `desktop` (mouse, clicks). A third project, `node`, needs no browser: it checks the build script and the games' rules.

The setup also builds a **test arcade**, `dist/test-arcade.html`: the real arcade plus the fixture games in `tests/fixtures/games`. The lifecycle tests open the fixture games from its home screen, so the real shell is what they test.

| File | What it proves |
| --- | --- |
| `tests/smoke.spec.js` | Each game opens from home, plays one player (move, CPU reply, undo), resumes from its menu, plays two players, and returns home with no console errors. |
| `tests/back.spec.js` | For every game, Back steps from play to the menu and then home, the on-screen buttons leave no stray history entries, and the game still works when the browser refuses history calls. Back closes the rules. A reload opens at home. Forward does not reopen a game. Back never shows a Dominoes hand. |
| `tests/home.spec.js` | Each category chip and the 2-player filter show the right games, filters combine, an empty result offers a way back, a filter survives a visit to a game, and nothing draws behind the home screen. |
| `tests/continue.spec.js` | The Continue row: empty until a game is started, then each game left unfinished is offered and opens where it was left, with Back stepping out through its menu. The game played last comes first. Filters leave the row alone. A Sudoku is still offered after a reload, and not once it is solved. Air Hockey is not offered, because leaving a match ends it. |
| `tests/lifecycle.spec.js` | A game opened and closed leaves no timer, listener, frame request, observer, element or stylesheet behind: the fixture games, and each real game that has moved. It comes back as it was left. A frame is never handed a negative step. Timers and frames stop while the page is hidden; a turn-based game then carries on, and a real-time game waits to be resumed. Keys reach it only while it runs. Its styles stay inside it. A game that throws is closed and the arcade carries on. |
| `tests/shell.spec.js` | The shell's menu, top bar, rules and result card, on the fixture games: the same three flows as the smoke test, a silent demo behind the menu, options drawn, passed and kept over a reload, a rule fixed at the start, a demo that starts again when a rule changes, the menu holding a game still, who sits in which seat, a game's own Rules button, the start notes, a tap or a key that wakes sleeping sound, Undo, and Back. A clock that counts only play time and is kept with the game. A game that ends: the result card, another game or the menu, nothing left to resume, a stored value on the menu after a reload, and a demo that ends and stores nothing. A game that offers a look at how it ended: the card goes, the game stays, and a move taken back puts it in play again. The card for passing the phone and the card at the end of a round: the game waits behind each, Back goes to the menu and Resume puts the card back, a card goes with the game that put it up, and a demo gets neither. A card that asks the player to pick one of a few things: the game waits for the answer or Cancel, Back and Resume put it back, and a demo never sees it. A game told the size of one of its parts. The Paused card: Esc and P pause a real-time game and resume it, it stays paused when the player comes back to the page, Restart and Menu, and a turn-based game is not paused. A game that asks for the whole screen gets it, with no top bar, and pauses itself with its own button. |
| `tests/four-in-a-row.spec.js` | Four in a Row beyond the smoke test: a win is found and counted, a tap starts the next game with the other player first, Undo takes back a win, and a game comes back after a trip home or a change of CPU level. |
| `tests/tic-tac-toe.spec.js` | Tic Tac Toe beyond the smoke test: a win and a draw are counted, a demo keeps no score, a tap starts the next round with the other player first, Vanish fades and removes the oldest mark, Undo takes back a win and a vanished mark, and a round comes back after a trip home with the rules it started with. |
| `tests/dominoes.spec.js` | Dominoes beyond the smoke test, each on a deal the test chooses: who starts, tiles that fit and tiles that do not, a tile that fits both ends, drawing and passing, a round won, blocked and tied, the points and the tiles on the round card, a match to the target, nothing left to resume after it, two players who never see each other's hand, a hand face down again after a trip home, a game against the computer back as it was left, and the table redrawn when the screen changes size. |
| `tests/air-hockey.spec.js` | Air Hockey beyond the smoke test, with the dice fixed so a match can be played by script: the key to the power-ups, a match lost to the computer and a match between two people, the score on the result card and on the Paused card, the record against the computer, nothing left to resume, a paused match left for the menu and picked up or started again, Esc, P and a hidden page, the CPU level, power-ups on and off, a mouse that moves the paddle with no button held, and a table that turns and changes length with the screen. |
| `tests/checkers.spec.js` | Checkers beyond the smoke test: picking a piece up and putting it down, a piece that cannot move, Must jump on and off, the rule fixed at the start, a run of jumps made tap by tap and taken back half made, kings, a whole game between two people with every move told, a game won and a game lost against the computer, the 80-move draw, See the board and then Undo, nothing left to resume, a game back after a trip home with a piece in hand or a run half made, a change of CPU level, and the keyboard. |
| `tests/chess.spec.js` | Chess beyond the smoke test: picking a piece up and putting it down, a piece that cannot move, captures shown as rings, castling on either side, check and the moves that answer it, a mate between two people with every move told, See the board and then Undo, a game won and a game lost against the computer, a pawn promoted to the piece the player picks or not at all, the trays and the lead after a promotion, draws by repetition (and moves taken back no longer counting), stalemate, fifty moves and too few pieces, a demo that ends and starts again the same, a demo stopped after 160 moves, a game back after a trip home with a piece in hand, a change of CPU level, the keyboard, and pieces sized to the board. |
| `tests/sudoku.spec.js` | Sudoku beyond the smoke test: right and wrong digits, Mistakes shown or hidden, a difficulty fixed at the start, pencil marks and All notes, Undo and Erase, the keyboard, a clock that counts only play time and is kept every 15 seconds and when the page is hidden, and solving: the result card, best times by level, hints, and nothing left to resume. |
| `tests/engines.spec.js` | The rules of each moved game, imported into Node: winning lines, legal moves, Vanish, a computer player that takes a win and blocks one, and an Unbeatable Tic Tac Toe that never loses to any line of play. Every generated Sudoku has exactly one solution, judged by an independent solver, and its solver counts solutions as that judge does. Dominoes: the deal, who starts, where a tile fits and how it is turned, how a round is scored, and whole rounds played by the computer against itself. Air Hockey: the serve, paddles kept to their halves, goals, walls, the first to the target, a demo, the computer's speed at each level, each power-up, a puck freed from a corner, what the felt, a wall and a paddle take from a puck's speed, a table that changes length, and the words on the result card and the record line. Checkers: the start, steps, jumps and runs of jumps, Must jump, crowning, a side with no move, a computer player that takes the last piece at every level, and whole games played by the computer against itself. Chess: each piece's moves, pawns, promotion, en passant, castling and when it is not allowed, pins and check, mate and stalemate, the move count and the key for the rule of three, too few pieces to mate, a computer player that chooses as the released file did, takes a mate and a loose piece, rolls its dice as each level should and stops when its time is up, and whole games played by the computer against itself. |
| `tests/offline.spec.js` | Zero requests with the network off, fonts load from the file, and a static scan finds no URL or network API. |
| `tests/rules.spec.js` | Chess move generation matches published perft counts on five positions. It imports the engine and runs in Node. |
| `tests/persist.spec.js` | Settings and a Sudoku in progress survive a reload. Settings saved by the released file are still found after their games move, and are kept the way that file kept them. A Sudoku begun in the released file is picked up, and what is kept is still in that file's shape. The Air Hockey record that file kept is found and added to. Checkers and Chess settings that file kept are found and kept its way. The arcade still runs when storage throws, and counts a match for as long as the page lasts. |
| `tests/build.spec.js` | Legacy fragments match their pinned hashes, the build is repeatable, no trademarked game name is in it, every file in `src/` is used exactly once, sizes are inside their budgets, an unsafe bundle is refused, an old game gets no `load()`, bundled styles are minified, a game's styles are scoped, a moved game reuses no page-wide class name, and games pass the contract lint. |
| `tests/packaging.spec.js` | Opening the arcade runs no game. A game's code runs when it is first opened, once. Checked on the fixture arcade with a canary, and the canary is shown to notice a game imported up front. Checked on the real file by asking the browser which code has run. A game the phone kept is offered on the home screen without running it. |

Conventions:

- **Drivers.** `tests/drivers/<game>.js` knows how to operate one game's screen. Specs say what must be true and never name element ids. When a game's markup changes, change its driver, not the assertions.
- **Never weaken or delete a test to make it pass.** If behaviour is meant to change, say so in the PR and change the expectation in the same commit.
- **No fixed sleeps.** Wait on a condition with `expect(...)` or `expect.poll(...)`.
- **Prove a new test can fail.** Break the thing it guards in a scratch copy and run it with `ARCADE_FILE`.

## Phone checks

Headless Chromium says nothing about real phones. `tools/phone-probe.html` is a one-file page CB opens from a phone's file manager. It reports whether storage survives a reopen, whether Back stays inside the page, and whether a Worker can start from a Blob. It is not part of the shipped file.

## How to work

- Small pull requests, one concern each. Say what changed and how it was verified. Never push straight to `main`.
- Verify by running things. If you have not opened the built file and played the game, do not call it done.
- Report plainly: what works, what does not, what was not tested.
- Write for a stranger reading the repo. Plain words, short sentences.
- **Stop and ask CB before:** making the repo public, choosing a licence for the code, renaming the project or any game, raising a size budget, adding any dependency that ships in the file, or dropping a game from the backlog.

## Size budgets

30 KB per game, 40 KB for the shell, 1 MB for the v1.0 file. Word Guess (#24) may reach 150 KB. A kilobyte is 1,000 bytes. The numbers live in `build/budgets.mjs` and a test enforces them. Do not raise one without CB. `docs/size-report.md` has the sizes at the last release; `npm run size` prints the current ones.
