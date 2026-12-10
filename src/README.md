# Source

This folder is the arcade's source. `npm run build` joins it into one file, `dist/offline-arcade.html`.

## Read this first: these are fragments, not modules

The arcade began as a single hand-written HTML file. This folder is that file cut along its existing seams. The first build put the pieces back in the same order and matched the original byte for byte. Since then a few shared helpers have been lifted out of the game files that happened to hold them, with no change to what they do. Every fragment is pinned by hash in `tests/legacy-fragments.json`, so old code changes only on purpose.

So the files here are not yet independent:

- `core/` and one game (`air-hockey`) share one script scope. They read each other's variables. Their `.js` files do not run on their own.
- `core/base.css` still carries a few Air Hockey rules.
- `core/base.css` and `core/hud.css` are page-wide. Their rules (`.card`, `.ov`, `.tip` and others) reach into any game that uses those names. A moved game picks other names, and a test holds it to that.
- `core/settings.js`, `core/audio.js` and `core/ui.js` still name Air Hockey: its settings and its screen id.
- `checkers` and `chess` are closer to modules. Each is one self-running function that talks to the rest through `window.ARC` (see `core/arc.js`).
- `four-in-a-row`, `tic-tac-toe`, `sudoku` and `dominoes` have moved. Each is a module on the app contract and knows nothing about the others.

Step 3 replaces `window.ARC` with a real app contract and turns each folder into a module that knows nothing about the others. It is under way, one game at a time. Until it is done, treat the old files as a map of the original file.

## Old and new, side by side

Two kinds of code live here while step 3 runs:

- **Old fragments**, placed by `{{> }}` exactly as they stand: `core/` and each old game's `markup.html`, `style.css`, `engine.js` and `game.js`.
- **New modules**, bundled by `{{bundle}}`: `shell/`, each game's `meta.js`, and everything in the folder of a game that has moved.

The home screen is new. It is drawn by `shell/home.js` from every game's `meta.js`. Above the tiles it has a Continue row: one button for each game the player left unfinished, the one played last first. `shell/main.js` asks the session which moved games have a snapshot, and the bridge which old games show Resume on their menu. A press opens the game in play, by way of its menu, so Back steps out through it. Most of the games behind it are still old. `shell/legacy.js` is the bridge between the two, and the only new file allowed to touch `window.ARC`:

- Each old game puts a function in `ARC.open` under its id. The bridge calls it when the game's tile is pressed.
- The old screen switcher, `show()` in `core/ui.js`, reports every screen change to the bridge. The shell shows the home screen when it says `'home'` and hides it otherwise.
- For the phone's Back button, the bridge holds a small table of each old game's menu and buttons. To step back it presses the button a player would: Menu from play, All games from a menu, Got it on the rules. Air Hockey pauses first.

`shell/router.js` keeps the browser's history as deep as the screen: home is 0, a game's menu 1, play 2. The address never changes. If the browser refuses history calls, only the phone's Back button is lost.

The bridge is deleted when the last game has moved.

`shell/host.js` is where a game built on the app contract runs. It mounts the game, hands it `ctx`, pauses it while the page is hidden, and takes everything back when it leaves. `shell/session.js` moves between a game's menu and the game in play, and `shell/screens.js` draws the menu card, the top bar, the rules and the result card from what the game declares, and the two cards a game can ask for: one for passing the phone and one at the end of a round. Four in a Row, Tic Tac Toe, Sudoku and Dominoes run this way. `docs/contract.md` describes all of it from a game's side.

The shell's screens use the card, button and option styles that are still in `core/base.css` and `core/hud.css`, so they look exactly like the old menus. Those styles move into the shell when the old core is deleted.

## Layout

```
index.html        the page skeleton: document head, the order of every piece
fonts/            Bungee and Rubik as .woff2, and the @font-face rules that embed them
shell/            new code: the home screen (home.js, home.css), the Back
                  button (router.js), the host that runs a game built on the
                  contract (host.js, time.js), the screens around such a game
                  (session.js, screens.js, shell.css), the entry point
                  (main.js) and the bridge to the old games (legacy.js)
core/             old code every game shares: base styles, the in-game
                  furniture (hud.css), settings, sound, effects, the menu
                  helpers, and the window.ARC plug-in hook
games/<id>/       one folder per game
  meta.js         what the home screen needs: name, blurb, category, players, icon
  icon.svg        the picture on the game's home tile

  a game on the contract (four-in-a-row, tic-tac-toe, sudoku, dominoes):
  index.js        what the shell needs to run it: options, rules text, mount(ctx)
  engine.js       the rules and the computer player. Imports nothing, so Node can test it.
  style.css       its styles, scoped to the game by the build

  an old game (the other three):
  style.css       its styles
  markup.html     its screens, menus and overlays
  engine.js       rules and CPU, where the original kept them apart
  game.js         state, rendering, input and menus
```

Air Hockey has no `style.css` of its own yet, and its script is in four files (`constants.js`, `table.js`, `game.js`, `menu.js`) because shared code sat between those parts in the original. Four in a Row has no `icon.svg`: its `meta.js` draws the icon with a loop, which is smaller.

A folder is a game when it has a `meta.js`. Nothing else lists the games. A game with no `index.js` is an old game, opened through the bridge.

When a game moves, its old settings keep their old names. `shell/legacy.js` holds the short table that maps a moved game's option to the name the released file saved it under, so nobody's CPU level, Vanish switch or Dominoes target resets. Where the released file kept a value that is not a position in a list (a target of 100, say), the table says so, and the value is kept the way that file kept it. The same file keeps a Sudoku in progress where the released file kept it, and in the same shape, so a puzzle begun in one file opens in the other. Step 4 gives every game a save that lasts, and this table goes.

## How files are joined

Three markers, handled by `build/build.mjs`:

| Marker | Replaced by |
| --- | --- |
| `{{> path}}` | the text of `src/path`, without its final newline |
| `{{base64 path}}` | the bytes of `src/path`, base64 encoded |
| `{{bundle path}}` | `src/path` and everything it imports, bundled into one minified script |

A marker can sit on its own line or in the middle of one, and included files can include others. For example `games/chess/game.js` pulls in its own `style.css`, `markup.html` and `engine.js`. Some `.html` fragments contain `${...}`: they sit inside a JavaScript template string once joined.

`{{bundle}}` is how the new code comes in: today `shell/main.js` and, through it, every `meta.js` and each moved game. Inside a bundle a `.css` file is imported as a minified string and an `.svg` or `.html` file as plain text.

Every text fragment must end with a newline. Every file in this folder must be used exactly once, as text or in a bundle; a test fails if one is orphaned.
