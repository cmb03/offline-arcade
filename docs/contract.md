# The app contract (draft)

**Status: draft for CB to mark up. Nothing here is built yet.** It becomes binding only after the four most different games (Air Hockey, Chess, Dominoes, Sudoku) have been moved onto it and the phone probe results are in. Until then, expect it to change.

The arcade is a small operating system. The **shell** owns everything shared. Each **game** is an app that plugs into the shell through this contract and knows nothing about the other games. **Kits** are optional libraries that carry what games have in common.

The test of the design: adding game 20 takes one folder, zero edits to other games, and less new code than game 8 did.

## Where this comes from

Today the only contract is `window.ARC` in `src/core/arc.js`: a bag of helpers (`tone`, `buzz`, `confetti`, `seg`, `show`, settings) plus a list where a game registers three element ids. It has no lifecycle, no saving and no metadata. It does show what every game reaches for, and each of the 7 games re-implements the same flow around it: a menu card over a muted demo, a top bar, score chips, a status pill, a CPU that waits and then searches, undo back to the human's turn.

This draft keeps what the 7 games prove they need, adds the lifecycle the brief asks for, and adds only as much more as the planned arcade-wide features cannot work without.

## A game is four small parts

A game may touch its own folder, `src/kits` and the `ctx` object the shell hands it. Nothing else.

### 1. `meta.js`: what the home screen needs

The only part of a game present at startup. The build finds it by folder, so adding a game edits no shared file.

```js
export default {
  id: 'four-in-a-row',
  code: 6,                  // stable small integer, used in challenge codes; never reused
  name: 'Four in a Row',
  blurb: 'Drop discs, line up four.',
  category: 'board',        // board | cards | arcade | puzzle | word
  seats: 2,                 // players in the game, human or not
  humans: [1, 2],           // how many of them may be people; drives the 2-player filter
  kind: 'turn',             // 'turn' | 'realtime' | 'solo': decides pause and autosave behaviour
  seeded: false,            // true = the same seed always gives the same game, so it can be a daily
  icon: '<svg ...>'         // home tile
}
```

Hearts would be `seats: 4, humans: [1]`. Sudoku would be `seats: 1, humans: [1], kind: 'solo', seeded: true`.

### 2. `index.js`: the game itself

Loaded only when the game is opened. It must have no top-level side effects and no module-level mutable state, so that leaving a game leaves nothing behind.

```js
export default {
  options: [                 // the shell draws the menu card from this
    { key: 'level',  label: 'CPU level', values: ['Easy', 'Medium', 'Hard'], def: 1, show: '1p' },
    { key: 'vanish', label: 'Vanish',    values: ['Off', 'On'],              def: 0, rule: true }
  ],
  rules: ['<b>Deal.</b> ...'], // the shell draws the rules overlay from this
  layout: 'framed',          // 'framed' = shell top bar; 'full' = full-bleed canvas
  saveVersion: 1,
  migrate(old) {},           // optional: upgrade a save from an earlier saveVersion
  score: { label: 'Time', better: 'low' },   // optional: lets the shell rank results
  mount(ctx) {               // may return a Promise
    return { save, undo, canUndo, pause, resume, unmount }
  }
}
```

- An option marked `rule: true` changes the rules. It is fixed when a game starts and stored with the save. Other options (sound, showing mistakes) may change mid-game.
- Option values are stored as their position in `values`. New values are added at the end, never inserted, so old saves and challenge codes keep their meaning.
- Every method on the returned handle is optional.
- `save()` is synchronous, returns plain JSON, and must be valid at any instant. In practice: change the state first, animate second.
- The shell can tear a game down without the game's help. One game crashing must not take the arcade with it.

### 3. `engine.js`: the rules (turn-based games)

One exported function with no imports and no references to anything outside itself.

```js
export default function () {
  return { init, toMove, legal, apply, result, view, think }
}
```

| Function | Purpose |
| --- | --- |
| `init(opts, seed)` | The starting state. |
| `toMove(state)` | Which seat acts next. The engine decides, so "trick winner leads" and "the other player may double" need no special cases elsewhere. |
| `legal(state)` | The moves available now. |
| `apply(state, move)` | The next state. **Every** change goes through here, with a plain JSON move. |
| `result(state)` | Null while playing, or the outcome. |
| `view(state, seat)` | What that seat may see. A CPU is given only its own view, so it cannot peek at hidden cards. |
| `think(state, level, budget)` | The CPU's choice. `budget` is a count of positions to examine, not a clock. |

Why the engine is shaped this way:

- **One `apply` for everything.** Replays, saves as move lists, a generic test that plays random legal moves in any game, and later a second phone sending moves all depend on this and nothing else.
- **Chance lives inside the engine.** Dice and shuffles are drawn from the seed by key (which turn, which roll, which die). Undo then redo can never produce different dice.
- **A node budget, not a time limit.** Today's searches stop on the clock, so a faster phone plays a different move. Counting positions makes a game reproducible. The shell turns "about half a second" into a budget for the device.
- **Self-contained function.** The main thread calls it to get the rules. The Worker that runs `think` off the main thread is built from the function's own text. The engine's bytes exist once in the file, the source is ordinary JavaScript, and Node can test it with no browser.

Real-time games (Air Hockey, Snake) have no `engine.js`. They run their own loop on `ctx.time.frame`.

### 4. `ctx`: what the shell gives a game

| Member | Purpose |
| --- | --- |
| `root` | The game's host element. Its CSS is added on mount and removed on unmount. The build prefixes every selector, so a game cannot restyle the shell or another game. |
| `opts` | `{ seats: [{ kind, name, color, level }], first, seed, fixed, demo, session, ...option values }`. Seat names and colours come from here. A game never hardcodes "You" or "CPU". |
| `opts.demo` | True for the muted game that plays behind the menu. The shell ignores input, sound and results from a demo. A game with nothing worth watching may simply show its start position. |
| `saved` | The payload from an earlier `save()`, or null. |
| `signal` | An AbortSignal that fires on unmount. Every event listener is registered with it. |
| `time.after(ms, fn)`, `time.every(ms, fn)`, `time.frame(fn)` | Timers and the frame loop. They pause while the game is paused or the page is hidden, and are cleared on unmount. |
| `clock` | Elapsed play time. The shell owns it, pauses it with the game and stores it with the save. |
| `onResize(fn)` | Called when the game's area changes size or the phone rotates. |
| `onBack(fn)` | Lets a game close its own dialog when the player presses Back. Return true if it handled it. |
| `requestMenu()` | For a full-bleed game's own pause button. |
| `audio.tone(...)`, `audio.cue(name)` | Web Audio. Named cues (`start`, `win`, `lose`) are the same in every game. |
| `haptic(pattern)` | Vibration, where the phone allows it. |
| `fx.confetti()` | Respects reduced motion. |
| `ui.pass(name)` | Covers the screen and asks for the phone to be passed. Resolves when the next player is ready. |
| `ui.choose(items)` | A shared picker: promotion piece, which end of the domino line. |
| `changed()` | "The state moved." The shell autosaves through `save()` and refreshes Undo through `canUndo()`. |
| `end({ won, placing, score, assisted })` | "The game is over." The shell records it, shows the result card and decides what happens next. |

`end()` may be called again if a player undoes a finished game and finishes it differently. The shell keeps one record per game played, not one per call.

## What the shell owns

Home grid, category filters, 2-player filter, Continue row, each game's menu card, the top bar (Back, title, Undo, Rules), pause, the rules overlay, the result card, the pass and choose screens, settings, storage, statistics, the clock, sound, effects and navigation.

Three of these are worth spelling out, because the 7 games do them differently today.

- **Restart and "what next" belong to the shell.** Today Four in a Row starts a new game when you tap the board, and Chess shows its own game-over card. If games do this themselves there is nowhere for a gauntlet or a match night to say "next game". Games report `end()` and wait.
- **Back is one path.** The shell adds a history entry when a screen opens and closes screens by going back. The phone's Back button and the on-screen button then do the same thing. Back during a pass-the-phone screen goes to the menu; it never reveals the hidden hand.
- **Options that change the rules restart the game through the shell.** No more reading a live setting from inside the rules, as Tic Tac Toe (Vanish) and Checkers (Must jump) do now.

## Saving

The shell wraps each game's payload: `{ saveVersion, opts, seed, clockMs, payload }`.

- Autosave after `changed()`, and whenever the page is hidden.
- A save written by a newer file than the one now open is left untouched. An older one goes through `migrate`, or is dropped with a notice.
- A marker is set while a save is being loaded. If the game crashes during load, the next open skips that save instead of crashing again.
- One storage module for everything, behind try/catch, with an in-memory fallback when the phone blocks storage.
- Export and import of everything as one text code, because storage for a downloaded file cannot be trusted.

Whether to store a snapshot or a move list is each game's choice. Move lists are smaller and make replays possible, but cannot survive a rule change between versions. The engine shape allows both.

## How the contract is enforced

A document does not hold a contract. These do:

1. **A lint for `src/games/**`.** No `window`, `document`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `localStorage`, `fetch`, `XMLHttpRequest`, `WebSocket`, `ResizeObserver`, and no import from outside the game's own folder or `src/kits`. `Math.random` is allowed for looks (particles) and banned in `engine.js`.
2. **One generic test for every game in the registry**, with no per-game code:
   - mount, play scripted moves, unmount, then assert zero timers, listeners, frame callbacks, workers and DOM nodes left behind;
   - the same seed and the same moves give the same state;
   - save, unmount, mount from the save gives the same payload;
   - random legal moves through `apply` never throw and always reach a result.
3. **A canary test** that the home screen has run no game code.
4. **An engine isolation test**: each engine function's text is evaluated in an empty context, so a hidden outside reference fails in CI and not on a phone.
5. **Size budgets** per game, per kit and for the shell, with the change posted to each pull request.

## Kits

Kits are extracted from code that exists. A kit drawn from a single example is a guess, so they are staged.

**Before wave 1.** Five existing games shape these.

| Kit | Extracted from | Holds | Backlog games it serves |
| --- | --- | --- | --- |
| `match` | Tic Tac Toe, Checkers, Chess, Four in a Row, Dominoes | Turn flow driven by `toMove`; seats as human or CPU; the CPU's thinking pause; undo to the human's turn, including half-finished moves such as a Checkers multi-jump; the demo loop; save and load of engine state. | #2 Reversi, #3 Mancala, #4 Dots and Boxes, #5 Gomoku, #6 Nine Men's Morris, #7 Sea Battle, #8 Crazy Eights, #9 Yacht, #11 Hearts, #21 Backgammon, #22 Go |
| `grid` | The four board views | N by M buttons, legal-move hints, last-move mark, labels, keyboard focus. | #2, #5, #7, #22; #16 Minesweeper, #17 Peg Solitaire, #18 Fifteen Puzzle, #19 Lights Out, #20 Nonograms; layout for #15 |
| `hud` | Score chips, status pill and hint line in five games | The in-game status furniture. | Every turn-based game |
| `think` | The Chess and Four in a Row searches | The Worker runner built from the engine's text, a node budget, and a capped same-thread fallback where Workers are blocked. It is not a generic search. The four existing searches differ for good reasons and each game keeps its own. | #2 to #6, #21, #22 and the 4 existing board games |

The shell gains, at the same time: named sound cues, haptics, confetti, the pass screen and the chooser.

**Later, when a second real example exists.**

| Kit | Seed | When | Backlog games it serves |
| --- | --- | --- | --- |
| `realtime` | Air Hockey's loop, canvas sizing, portrait and landscape transform, a touch zone per player, particles, shake | Start of wave 3. Air Hockey is moved as it is first. | #12 Light Cycles, #13 Brick Breaker, #14 Snake |
| `cards` | Dominoes' hand and draw pile; the domino pip tables become dice faces | Built inside #8 Crazy Eights, extracted when #11 Hearts needs it. | #8, #10 Klondike, #11; dice for #9 and #21; tile layout for #23 Mahjong Solitaire |
| `puzzle` | Sudoku's generator loop, hints and best times | Start of wave 4. | #15 to #20, #10, #23, #24 Word Guess |

## How games get into the one file

- The build bundles the shell and every `meta.js` into the script that runs at startup.
- Each game's `index.js` is pulled in through a dynamic `import()`. With code splitting turned off, the bundler (esbuild, a dev-only tool) is expected to wrap each game so that it runs only when first opened. **This is not yet verified.** The canary test proves it or disproves it in the first build.
- `load()` returns a Promise, so the packing can change later without touching a game. If startup slows as the library grows, games can move into inert text blocks that are evaluated on open. That is also the natural home for the Word Guess dictionary.

## What moving the 7 games will involve

| Game | Main work |
| --- | --- |
| Tic Tac Toe | Smallest. First onto the contract, to prove the shell. Vanish becomes a `rule` option. |
| Four in a Row | Search reads live game state today; make it take the position. Budget by nodes. Stop restarting itself on a board tap. |
| Checkers | Must jump becomes a `rule` option, which also fixes the bug where toggling it discards a live game. Multi-jump is the test case for half-finished moves. |
| Chess | Largest engine. Promotion uses `ui.choose`. Drop the `window.__chess*` hooks; perft imports the engine directly. Fix the captured-pieces tray after a promotion. |
| Dominoes | First hidden-information game: `view`, `ui.pass`, and "waiting for hand-off" in the save. Rounds to a target score test the shell's running tally. |
| Sudoku | First `solo`, `seeded` game. Clock moves to the shell. Its interval and page-wide listeners go. Save moves out of the settings object. |
| Air Hockey | First `realtime`, `full` layout game, and the most tangled: its canvas is the page background today. Last to move. |

## Open questions for CB

1. **The home backdrop.** Air Hockey's demo plays behind the home screen today. That conflicts with "opening the arcade must not run or build any game". Recommendation: a drawn CSS backdrop on home, live demos behind each game's own menu.
2. **Budget ledger.** Kits and the 30 home icons fit no existing line. Recommendation: five lines (fonts, shell, kits, per game, total), per-game ceiling unchanged at 30 KB. To finish under 1 MB the 29 ordinary games must average about 25 KB including their share of kits.
3. **Minify the output and format the source?** Recommendation: yes to both. The source is hand-compacted today and hard to read.
4. **Names.** "Light Cycles" and "2048" are not generic names. Suggestions: "Light Trails" and "Number Merge".
5. **Sound and settings.** Today each game's menu has its own Sound switch that secretly controls all games. Recommendation: one arcade-wide settings screen.
