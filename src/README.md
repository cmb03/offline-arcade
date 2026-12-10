# Source

This folder is the arcade's source. `npm run build` joins it into one file, `dist/offline-arcade.html`.

## Read this first: these are fragments, not modules

The arcade began as a single hand-written HTML file. This folder is that file cut along its existing seams. The first build put the pieces back in the same order and matched the original byte for byte. Since then a few shared helpers have been lifted out of the game files that happened to hold them, with no change to what they do. Every fragment is pinned by hash in `tests/legacy-fragments.json`, so old code changes only on purpose.

So the files here are not yet independent:

- `core/` and three games (`air-hockey`, `tic-tac-toe`, `dominoes`) share one script scope. They read each other's variables. Their `.js` files do not run on their own.
- `core/base.css` still carries a few Air Hockey rules.
- `games/tic-tac-toe/style.css` still has a few loosely named rules (`.win`, `.new`) that reach into other games' boards.
- `core/settings.js`, `core/audio.js` and `core/ui.js` still name individual games: their demo flags and their screen ids.
- `checkers`, `chess`, `four-in-a-row` and `sudoku` are closer to modules. Each is one self-running function that talks to the rest through `window.ARC` (see `core/arc.js`).

The next step replaces `window.ARC` with a real app contract and turns each folder into a module that knows nothing about the others. Until then, treat this layout as a map of the original file.

## Layout

```
index.html        the page skeleton: document head, the order of every piece
fonts/            Bungee and Rubik as .woff2, and the @font-face rules that embed them
core/             what every game shares: base styles, the in-game furniture
                  (hud.css), home screen, settings, sound, effects, the menu
                  helpers, and the window.ARC plug-in hook
games/<id>/       one folder per game
  tile.html       the game's button on the home screen
  style.css       its styles
  markup.html     its screens, menus and overlays
  engine.js       rules and CPU, where the original kept them apart
  game.js         state, rendering, input and menus
```

Air Hockey has no `style.css` of its own yet, and its script is in four files (`constants.js`, `table.js`, `game.js`, `menu.js`) because shared code sat between those parts in the original.

## How files are joined

Three markers, handled by `build/build.mjs`:

| Marker | Replaced by |
| --- | --- |
| `{{> path}}` | the text of `src/path`, without its final newline |
| `{{base64 path}}` | the bytes of `src/path`, base64 encoded |
| `{{bundle path}}` | `src/path` and everything it imports, bundled into one minified script |

A marker can sit on its own line or in the middle of one, and included files can include others. For example `games/chess/game.js` pulls in its own `style.css`, `tile.html`, `markup.html` and `engine.js`. Some `.html` fragments contain `${...}`: they sit inside a JavaScript template string once joined.

`{{bundle}}` is how the new shell and the games rebuilt on the app contract will come in. Nothing here uses it yet.

Every text fragment must end with a newline. Every file in this folder must be used exactly once, as text or in a bundle; a test fails if one is orphaned.
