# The app contract

**Status: the lifecycle is settled; the engine API is still a draft.** CB approved the step 3 plan on 6 December 2026. The contract settles in two parts:

- **The lifecycle** (`meta.js`, `mount(ctx)`, the handle a game returns, and `ctx`) settled at the end of step 3, when all 7 games ran on it and the old core was deleted. What is marked built below is settled. What is marked planned is added later, without changing what is built.
- **The engine API** (`engine.js`) settles at the end of step 5, with the `match` and `think` kits, before any new game is built. Until then, expect it to change.

Each part below says whether it is built. All seven real games run on the lifecycle: Four in a Row, Tic Tac Toe, Sudoku, Dominoes, Air Hockey, Checkers and Chess. Four fixture games in `tests/fixtures/games` do too, and the tests run them inside the real shell, through the shell's own menu, top bar, rules and cards.

The arcade is a small operating system. The **shell** owns everything shared. Each **game** is an app that plugs into the shell through this contract and knows nothing about the other games. **Kits** are optional libraries that carry what games have in common.

The test of the design: adding game 20 takes one folder, zero edits to other games, and less new code than game 8 did.

## Where this comes from

Before step 3 the only contract was `window.ARC`, in the original file's shared code: a bag of helpers (`tone`, `buzz`, `confetti`, `seg`, `show`, settings) plus a list where a game registered three element ids. It had no lifecycle, no saving and no metadata. It did show what every game reaches for, and each of the 7 games re-implemented the same flow around it: a menu card over a muted demo, a top bar, score chips, a status pill, a CPU that waits and then searches, undo back to the human's turn.

This draft keeps what the 7 games prove they need, adds the lifecycle the brief asks for, and adds only as much more as the planned arcade-wide features cannot work without.

Design and verify play states against the [Offline Arcade cabinet standard](design-standard.md).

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
  icon: '<svg ...>'         // home tile; usually `import icon from './icon.svg'`
}
```

Hearts would be `seats: 4, humans: [1]`. Sudoku is `seats: 1, humans: [1], kind: 'solo'`.

**Built.** All 7 games have a `meta.js` and the home screen is drawn from them. `seeded: true` (the same seed always gives the same game, so it can be a daily) joins in step 5, when seeds exist.

### 2. `index.js`: the game itself

Loaded only when the game is opened. It must have no top-level side effects and no module-level mutable state, so that leaving a game leaves nothing behind.

**Built:** everything in the first block. **Planned:** the second block.

```js
import css from './style.css';

export default {
  css,                       // the game's stylesheet, added on mount and removed on unmount
  tagline: 'Drop four in a row to win.',   // under the name on the menu card; the blurb if left out
  layout: 'full',            // the whole screen and no top bar; framed, with the top bar, if left out
  sides: [                   // what each seat is called when it is not "You" or "CPU"
    { name: 'Blue', color: '#1f6fff' }, { name: 'Red', color: '#ff2d55' }
  ],
  noun: 'puzzle',            // "New puzzle", "Resume puzzle"; 'game' if left out
  options: [                 // the shell draws the menu card from this
    { key: 'level',  label: 'CPU level', values: ['Easy', 'Medium', 'Hard'], def: 1, wide: true },
    { key: 'vanish', label: 'Vanish',    values: ['Off', 'On'],              def: 0, rule: true }
  ],
  key: [{ color: '#ffd23f', name: 'Giant paddle' }],          // a key to the game's pieces, drawn under the Sound switch
  tips: ['Tapped the wrong square? Hit Undo at the top.'],   // lines under the options
                             // a tip may be a function: (read) => `Best: ${read('best', 0)}`
  rules: ['<b>Deal.</b> ...'], // the shell draws the rules overlay from this
  rulesTip: 'Tap a piece to see where it can go.',           // a closing line under the rules
  mount(ctx) {               // may return a Promise
    return { save, undo, canUndo, pause, resume, status, unmount }
  }
}
```

```js
  saveVersion: 1,
  migrate(old) {},           // optional: upgrade a save from an earlier saveVersion
  score: { label: 'Time', better: 'low' },   // optional: lets the shell rank results
```

**A tip that is a function** is given `read(key, fallback)`, which reads what the game has kept with `ctx.store`. It returns the line to show. Sudoku's best times are printed this way, so the menu can show them before the game's code has done anything.

**The menu card** has the same parts for every game: All games, the name, the tagline, Resume when there is a game to resume, the start buttons (1 Player and 2 Players, or one New button for a game for one), the options, the Sound switch, the tips, and How to play when there are rules. A demo of the game plays behind it, or the game the player left.

**The top bar** has Menu, the name, and one more button: Undo if the game returns `undo`, otherwise Rules if it has rules. A game with both puts its own Rules button where it likes and calls `ctx.rules()` from it. Four in a Row's sits between the two scores.

**A game with `layout: 'full'`** gets the whole screen: no top bar and no frame. Air Hockey does. It has no Menu button, so it draws a Pause button of its own and calls `ctx.pause()` from it.

**Pausing** is the shell's. `ctx.pause()` holds the game and puts up the Paused card: Resume, Restart and Menu, under a line the game gives in `status()` (the score, say). A game whose `meta.kind` is `'realtime'` is also paused by Esc or P, and when the page is hidden. It stays paused when the player comes back, until they press Resume. A turn-based game is paused by neither: it carries on where it was. Menu on the card keeps the game, and Resume on the menu goes straight back into play.

**The start notes** are the shell's. Every new game starts on the same two notes; a game does not play them.

- An option marked `rule: true` changes the rules. It is fixed when a game starts and stored with the save. Other options (CPU level, showing mistakes) may change mid-game. A game never watches for that: when one changes behind the menu, the shell starts the game again from its own `save()` with the new options. When a rule changes and no game is in progress, the shell starts the demo again, so the demo always shows the rules on the card.
- `undo()` takes back one step. `canUndo()` says whether there is one; the shell asks after every `changed()`.
- Option values are stored as their position in `values`. New values are added at the end, never inserted, so old saves and challenge codes keep their meaning.
- Every method on the returned handle is optional.
- `pause()` and `resume()` are called when the shell holds the game (behind the menu, the rules or a card, or while the page is hidden) and when it lets it go. Timers and frames stop by themselves. The calls are for anything else: Air Hockey hides its Pause button in one and shows it in the other.
- `save()` is synchronous, returns plain JSON, and must be valid at any instant. In practice: change the state first, animate second.
- The shell can tear a game down without the game's help. One game crashing must not take the arcade with it. An error thrown from `mount` or from any callback given to `ctx` closes that game and returns to the home screen.
- A game builds its screen inside `ctx.root`, usually with `root.innerHTML`. It may use `document` to create elements and for nothing else.
- A game with a clear end calls `ctx.end()`. The shell shows the result card, with a button for another game and one for the menu. Sudoku, Checkers and Chess do, and Dominoes does when a match is won. A game may ask for a third button that puts the card away (`look`), so the player can see how the game ended; Checkers and Chess ask for "See the board". The game is still over behind it. If the player then takes a move back, it is in play again. A game played in rounds calls `ctx.round()` at the end of each: the same card, with "Next round". Four in a Row and Tic Tac Toe still keep a running score and start the next game on a tap, as they always did. Whether that changes is for the arcade-wide features design.
- `save()` may return null: "there is nothing to come back to". A solved Sudoku does, and a finished Dominoes match. The shell then forgets the save it had.
- A game that hides one player's things from the other says in its save that it is waiting for the phone to change hands, and asks for the pass card again when it is mounted from that save. Dominoes goes one step further: two people who come back to a game always start behind the card, because the shell cannot know who is holding the phone.

**The stylesheet is scoped by the build.** Every rule is nested under `.g-<id>`, the class of `ctx.root`, so a game cannot restyle the shell or another game. Inside the file, `&` is the root element itself. Animation names are shared by the whole page, so each `@keyframes` name must start with `<id>-`; the build stops if one does not.

Scoping keeps a game's styles in. It does not keep page-wide styles out. Until the old styles are deleted, a game must not use a class name they style (`.card`, `.ov`, `.tip` and others); a build test checks every game's stylesheet against them. Five shared names are allowed on purpose, because they are the score chips, status line and hint every game has: `tt-score`, `sc`, `on`, `tt-stat`, `hint`. They become the `hud` kit in step 5.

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

A real-time game (Air Hockey, Snake) has no turn-based engine. It runs its own loop on `ctx.time.frame`. Air Hockey still keeps its table in an import-free `engine.js`: the puck, the paddles, the power-ups, the computer player and the score, moved on by `step(dt)`. Node can then test it with no browser, and `index.js` is left with drawing and fingers. What a real-time engine should look like is settled with the `realtime` kit, at the start of wave 3.

### 4. `ctx`: what the shell gives a game

**Built.** These exist in `src/shell/host.js` and the lifecycle tests hold them true.

| Member | Purpose |
| --- | --- |
| `root` | The game's element. It and the game's stylesheet are added on mount and removed on unmount. |
| `opts` | What the game was started with: each option's value by key (its position in `values`), `humans` (how many people are playing), `seats` and `demo`. |
| `opts.seats` | Who is playing: one `{ kind, name, color }` per seat. `kind` is `'human'` or `'cpu'`. People take the first seats. One person among the seats is named "You", and a lone opponent "CPU". Otherwise a seat has the name of its side, from the game's `sides`. In a demo every seat is the computer. A game takes names and colours from here. It may still phrase a line for the one person playing ("Your turn"). |
| `opts.demo` | True for the game that plays by itself behind the menu. The shell gives a demo no sound, no keys and no save. A game with nothing worth watching may simply show its start position. |
| `saved` | The payload from an earlier `save()`, or null. Kept in memory for every game. Sudoku's is also kept on the phone, as it always was. Step 4 makes every game's save last. |
| `signal` | An AbortSignal that fires on unmount. |
| `on(target, type, fn, options)` | `addEventListener` that is removed on unmount. A game never calls `addEventListener` itself. |
| `time.after(ms, fn)`, `time.every(ms, fn)`, `time.frame(fn)` | Timers and the frame loop. `frame` gets the seconds since the last frame: never less than nothing, and never more than a twentieth of a second. They stop while the game is paused or the page is hidden, carry on from where they were, and are cleared on unmount. Each returns a function that cancels it. |
| `onResize(fn, target)` | Called with `{ width, height }` at once, and when the game's area changes size or the phone rotates. With `target`, an element inside the game, it reports that element's size: a board that takes the room the rest leaves, say. |
| `onKey(fn)` | Called with each `keydown` while the game is running. Not called while it is paused. |
| `audio.tone(pitch, seconds, type, volume, slide, delay)` | One note, by Web Audio. Silent on the home screen and when the arcade-wide Sound switch is off. A phone may put sound to sleep while the page is in the background. The shell wakes it on every tap and key inside a game, so a game never has to. |
| `haptic(pattern)` | Vibration, where the phone allows it. |
| `fx.confetti()` | Respects reduced motion. |
| `rules()` | Opens the rules, for a game that places its own Rules button. The game is held while they are open. |
| `pause()` | Holds the game and shows the Paused card, for a game that draws its own Pause button. A demo is not paused. |
| `changed()` | "The state moved." The shell takes a snapshot through `save()`. |
| `clock.start(fn)`, `clock.stop()`, `clock.seconds` | The seconds of play so far. `start` calls `fn(seconds)` at once and at each new second. The shell counts only while the game runs: not behind the menu or the rules, and not while the page is hidden. The time is kept with the save and handed back when the game returns. `stop` is for a game that has ended. |
| `store.get(key, fallback)`, `store.set(key, value)` | A few values the game keeps between visits, such as a best time. Plain JSON. A demo stores nothing. |
| `end(result)` | "The game is over." The shell shows the result card, with a button for a new game and one for the menu. Only `title` is needed. The rest are drawn when given: `color` for the title, `text` (a line under it), `figure` (a line in large type: the final score), `points` (a bold line: what was scored), `picture` (small drawings in a row, as SVG text with their own width and height), `score` (a quiet line: the running score), `note` (a closing line in green) and `look` (the words on a third button, which puts the card away and leaves the finished game on screen: "See the board"). After `look`, an Undo that leaves the game with something to save puts it in play again. A demo ends nothing. |
| `round(result, next)` | "A round is over and the game is not." The same card, with "Next round" as its first button. `next()` is called when the player presses it. The game is held while the card is up. Menu leaves the card waiting: Resume shows it again. A round's card has no `look` button, because it waits for an answer. A demo gets no card and no call. |
| `ui.pass(who, ready)` | Covers the game while the phone changes hands. `who` is the seat about to play, as `{ name, color }`. `ready()` is called when that player presses "I'm ready". The game is held while the card is up: its timers stand still and no key reaches it. Back from the card goes to the menu and Resume puts the card back, so stepping back never shows what the card covers. A game has one card at a time: a new one takes the place of the last. A demo gets no card and no call. |
| `ui.choose(what, pick)` | Asks the player to pick one of a few things, such as what a pawn becomes. `what` is `{ title, text, items, cancel }`: each item is `{ label, picture }`, where `picture` is a small drawing as HTML text and may be left out. The card offers Cancel unless `cancel` is false. `pick(position)` is called with the item's position, or with `null` for Cancel. The game is held while the card is up. Back goes to the menu and Resume puts the card back. A demo gets no card and no call. |

**Planned.** Each arrives with the first game that needs it.

| Member | Purpose | Arrives with |
| --- | --- | --- |
| `opts` in full | `{ seats: [{ ..., level }], first, seed, fixed, session, ...option values }`. A level for each seat, who moves first, and the seed. | Step 5, with the `match` kit |
| `onBack(fn)` | Lets a game close its own dialog when the player presses Back. Return true if it handled it. | The first game with its own dialog |
| `audio.cue(name)` | Named cues (`start`, `win`, `lose`) that are the same in every game. | Step 5 |
| `end({ won, placing, score, assisted })` | `end()` in full. The shell records the result as well as showing it, and decides what happens next. | The arcade-wide features design |

`end()` may be called again if a player undoes a finished game and finishes it differently. The shell keeps one record per game played, not one per call.

## What the shell owns

Home grid, category filters, 2-player filter, Continue row, each game's menu card, the top bar (Back, title, Undo, Rules), pause, the rules overlay, the result card, the pass and choose screens, settings, storage, statistics, the clock, sound, effects and navigation.

**The Continue row is built.** It sits above the tiles on the home screen and offers each game that has something to go back to, the one played last first. A game on the contract needs nothing more than `save()` to be in it: the shell asks its own snapshot store, so no game code runs on the home screen. A press opens the game in play, and Back steps out through its menu. Today every snapshot lasts as long as the page, and Sudoku's lasts longer. Step 4 makes them all last.

Three of these are worth spelling out, because the 7 games do them differently today.

- **Restart and "what next" belong to the shell.** Today Four in a Row starts a new game when you tap the board. If games do this themselves there is nowhere for a gauntlet or a match night to say "next game". Games report `end()` and wait.
- **Back is one path.** The shell adds a history entry when a screen opens and closes screens by going back. The phone's Back button and the on-screen button then do the same thing. Back during a pass-the-phone screen goes to the menu; it never reveals the hidden hand. This is built, and `tests/back.spec.js` and `tests/shell.spec.js` hold it.
- **Options that change the rules restart the game through the shell.** No game reads a live setting from inside its rules any more. Tic Tac Toe (Vanish) and Checkers (Must jump) were the two that did.

## Saving

**Built so far.** The shell wraps each game's payload as `{ opts, payload, clock }`. It takes a snapshot when a game starts, after `changed()`, when the menu opens, when the page is hidden, and every 15 seconds while the clock runs. Every game's snapshot is kept in memory. Sudoku's is also written to the phone by the shell's store (`src/shell/store.js`), in the shape the released file uses, so a puzzle begun in either file opens in the other. A game that crashes loses its snapshot, because the snapshot may be what broke it.

**Planned for step 4.** The shell wraps each game's payload: `{ saveVersion, opts, seed, clockMs, payload }`.

- Autosave after `changed()`, and whenever the page is hidden.
- A save written by a newer file than the one now open is left untouched. An older one goes through `migrate`, or is dropped with a notice.
- A marker is set while a save is being loaded. If the game crashes during load, the next open skips that save instead of crashing again.
- One storage module for everything, behind try/catch, with an in-memory fallback when the phone blocks storage.
- Export and import of everything as one text code, because storage for a downloaded file cannot be trusted.

Whether to store a snapshot or a move list is each game's choice. Move lists are smaller and make replays possible, but cannot survive a rule change between versions. The engine shape allows both.

## How the contract is enforced

A document does not hold a contract. These do:

1. **A lint for `src/games/**`** (`npm run lint`, built). No `setTimeout`, `setInterval`, `requestAnimationFrame`, `addEventListener`, `ResizeObserver` or other observers, `localStorage` or other storage, `fetch` or other network calls, `Worker`, `window` or `globalThis`, no `let` at the top of a file, and no import from outside the game's own folder or `src/kits`. `document` is allowed, for creating elements. Still to come: `Math.random` banned in `engine.js`, when seeds arrive in step 5.
2. **One generic test for every game in the registry**, with no per-game code:
   - mount, play scripted moves, unmount, then assert zero timers, listeners, frame callbacks, observers, workers, elements and stylesheets left behind (built in `tests/lifecycle.spec.js` for the fixture games and for every real game whose driver says it has moved);
   - the same seed and the same moves give the same state;
   - save, unmount, mount from the save gives the same payload;
   - random legal moves through `apply` never throw and always reach a result.
3. **A canary test** that the home screen has run no game code (built in `tests/packaging.spec.js`: with a canary on a fixture arcade, and on the real file by asking the browser which code has run, for every game that has moved).
4. **An engine isolation test**: each engine function's text is evaluated in an empty context, so a hidden outside reference fails in CI and not on a phone. For now `tests/engines.spec.js` imports each moved engine into Node, where there is no page to reach for, and checks that it imports nothing.
5. **Size budgets** per game and for the shell (built, in `build/budgets.mjs`), with the change posted to each pull request. A line for kits joins in step 5.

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
- Each game's `index.js` is pulled in through a dynamic `import()`. With code splitting turned off, the bundler (esbuild, a dev-only tool) wraps each game so that it runs only when first opened. **Verified** on a fixture arcade by `tests/packaging.spec.js`.
- `load()` returns a Promise, so the packing can change later without touching a game. If startup slows as the library grows, games can move into inert text blocks that are evaluated on open. That is also the natural home for the Word Guess dictionary.

## Moving the 7 games (done)

| Game | Main work |
| --- | --- |
| Tic Tac Toe | **Moved.** Vanish is a `rule` option, so switching it no longer throws away a round in progress. The rewritten engine was checked against the old one on 7,443 positions. Still to come in step 5: a seed, and restart through the shell. |
| Four in a Row | **Moved.** The search takes the position, and the rewritten engine was checked against the old one on 494 positions. Still to come in step 5: a budget in nodes instead of a clock, a seed, and restart through the shell. |
| Checkers | **Moved.** Must jump is a `rule` option, so switching it no longer throws away a game in progress. A run of jumps half made is in its save, and Undo takes it back first. The end card's "See the board" is the shell's (`look`). The rewritten engine was checked against the old one on 600 games with the same dice: 44,423 positions, 271,513 moves listed and 43,826 computer choices. Still to come in step 5: a budget in nodes, a seed, and the `match` kit's turn flow. |
| Chess | **Moved.** The promotion is picked on the shell's card (`ctx.ui.choose`). The end card's "See the board" is the shell's (`look`). The trays list what each side took, so a promotion no longer shows a pawn as taken. Perft imports the engine in Node, and the `window.__chess*` hooks have left the file. The rewritten engine was checked against the old one on 300 games with the same dice, with time to spare and with time running out: 29,546 positions, 702,432 moves listed and 29,313 computer choices. Still to come in step 5: a budget in nodes in place of the clock, a seed, the `think` kit's Worker, and the `match` kit's turn flow. |
| Dominoes | **Moved.** First game with hidden hands and first played in rounds. The pass card and the round card are the shell's (`ctx.ui.pass`, `ctx.round`), and "waiting for the hand-off" is in its save. The rewritten engine was checked against the old one on 400 rounds with the same dice. Still to come in step 5: `view`, so the computer is handed only its own tiles, a seed, and the shell's running tally. |
| Sudoku | **Moved.** First game for one. The clock, the result card and the best times go through the shell. Its interval and page-wide listeners are gone. The rewritten engine was checked against the old one on 1,200 puzzles. Still to come: a seed in step 5, and in step 4 a save in the shell's own shape, with the released file's still read. |
| Air Hockey | **Moved.** First real-time game and first with the whole screen. Its canvas was the page's background; now it is inside the game and goes when the game is left. The Paused card is the shell's (`ctx.pause`, `status()`), and so are the key to the power-ups on the menu and the large score on the result card. The rewritten table was checked against the old one on 240 matches with the same dice and the same frame times, and the drawing on 84 matches, call for call. Leaving a match for the home screen still ends it. Whether a match should be kept is a question for step 4. Still to come: the `realtime` kit at the start of wave 3, and a seed. |

## Open questions for CB

1. **The home backdrop.** Settled: a drawn CSS backdrop on home, live demos behind each game's own menu.
2. **Budget ledger.** Kits and the 30 home icons fit no existing line. Recommendation: five lines (fonts, shell, kits, per game, total), per-game ceiling unchanged at 30 KB. To finish under 1 MB the 29 ordinary games must average about 25 KB including their share of kits.
3. **Minify the output and format the source?** Settled: yes to both. No old fragment is left.
4. **Names.** "Light Cycles" and "2048" are not generic names. Suggestions: "Light Trails" and "Number Merge".
5. **Sound and settings.** Today each game's menu has its own Sound switch that secretly controls all games. Recommendation: one arcade-wide settings screen.
