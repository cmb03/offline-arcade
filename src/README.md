# Source

This folder is the arcade's source. `npm run build` joins it into one file, `dist/offline-arcade.html`.

## The shell and the games

The arcade began as a single hand-written HTML file, with its shared code behind a plug-in object, `window.ARC`. Step 3 rebuilt it as a shell and seven games on one app contract. Nothing of the original shared code is left. Every script is an ES module, bundled into one inline script by the build.

Each game is a module that knows nothing about the others. It talks to the shell only through the `ctx` object it is handed. `docs/contract.md` describes all of it from a game's side.

The shell is everything that is not a game:

- `shell/home.js` draws the home screen from every game's `meta.js`. Above the tiles is a Continue row: one button for each game the player left unfinished, the one played last first. `shell/main.js` asks the session which games have a snapshot, so no game code runs on the home screen. A press opens the game in play, by way of its menu, so Back steps out through it.
- `shell/router.js` keeps the browser's history as deep as the screen: home is 0, a game's menu 1, play 2. The address never changes. If the browser refuses history calls, only the phone's Back button is lost.
- `shell/host.js` is where a game runs. It mounts the game, hands it `ctx`, pauses it while the page is hidden, and takes everything back when it leaves. `shell/time.js` gives it timers and a frame loop that pause with it.
- `shell/session.js` moves between a game's menu and the game in play. `shell/screens.js` draws the menu card, the top bar, the rules, the result card, the Paused card, and the three cards a game can ask for: one for passing the phone, one at the end of a round, and one to pick one of a few things.
- `shell/store.js` keeps settings, records and saves on the phone (see below).
- `shell/kit.js` lends every game sound, vibration and confetti. All three keep quiet on the home screen, and sound follows the arcade-wide Sound switch.

## Styles

- `shell/page.css` is the page-wide look: the page itself and the card, button and option styles the shell's screens are drawn with. It came from the original file unchanged. Its rules (`.card`, `.ov`, `.tip` and others) reach into any game that uses those names, so a game picks other names, and a test holds it to that. Games share three of its looks on purpose: the score chips (`.tt-score`, `.sc`), the status line (`.tt-stat`) and the hint (`.hint`).
- `shell/shell.css` is the screen a game is shown on and the shell's own cards.
- `shell/home.css` is the home screen. All of it sits under `#home`.
- `games/<id>/style.css` is scoped by the build: every rule is nested under `.g-<id>`, the game's own element.

## What the phone keeps

Everything lives in one storage item, `tth-set`, in the shape the released file wrote it, so nothing a player saved with that file is lost. `shell/store.js` reads it once when the page opens and writes it whole after each change, as that file did. Keys it does not know are kept untouched. If the phone refuses storage, everything lasts as long as the page.

The released file saved each game's options under short names of its own. `shell/store.js` holds the table that maps an option to that name, so nobody's CPU level, Vanish switch, Must jump switch or Dominoes target resets. Where that file kept a value that is not a position in a list (a target of 100, say), the table says so, and the value is kept the way that file kept it. A Sudoku in progress is kept where that file kept it, and in the same shape, so a puzzle begun in one file opens in the other. The wins and losses against the computer at Air Hockey, which that file kept in an item of their own, are read and added to there. Step 4 gives every game a save that lasts.

## Layout

```
index.html        the page skeleton: document head, the fonts, the one script
fonts/            Bungee and Rubik as .woff2, and the @font-face rules that embed them
shell/            everything that is not a game: the entry point (main.js),
                  the home screen (home.js, home.css), the Back button
                  (router.js), the host that runs a game (host.js, time.js),
                  the screens around it (session.js, screens.js, shell.css),
                  storage (store.js), sound and effects (kit.js), and the
                  page-wide look (page.css)
games/<id>/       one folder per game
  meta.js         what the home screen needs: name, blurb, category, players, icon
  icon.svg        the picture on the game's home tile
  index.js        what the shell needs to run it: options, rules text, mount(ctx)
  engine.js       the rules and the computer player. Imports nothing, so Node can test it.
  style.css       its styles, scoped to the game by the build
```

Air Hockey's `engine.js` is not turn-based rules: it is the table, moved on a step at a time, with the puck, the paddles, the power-ups and the computer player. Four in a Row has no `icon.svg`: its `meta.js` draws the icon with a loop, which is smaller.

A folder is a game when it has a `meta.js`. Nothing else lists the games. A game must also have an `index.js`; the build refuses one without.

## How files are joined

Three markers, handled by `build/build.mjs`:

| Marker | Replaced by |
| --- | --- |
| `{{> path}}` | the text of `src/path`, without its final newline |
| `{{base64 path}}` | the bytes of `src/path`, base64 encoded |
| `{{bundle path}}` | `src/path` and everything it imports, bundled into one minified script |

A marker can sit on its own line or in the middle of one, and included files can include others. Today `index.html` includes `fonts/fonts.css` as text, which embeds the two fonts as base64, and bundles `shell/main.js`.

`{{bundle}}` is how all the code comes in: `shell/main.js` and, through it, the rest of the shell, every `meta.js` and every game. Inside a bundle a `.css` file is imported as a minified string and an `.svg` or `.html` file as plain text.

Every text fragment must end with a newline. Every file in this folder must be used exactly once, as text or in a bundle; a test fails if one is orphaned.
