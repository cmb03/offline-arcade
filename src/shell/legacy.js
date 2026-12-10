// The bridge to the games that have not moved onto the app contract yet.
// This is the only shell file allowed to touch window.ARC, the old plug-in
// object from src/core/arc.js, or to name an old game's elements. A game's
// row leaves the table when it moves. The file is deleted with the last one.

// What the bridge needs to know to step back inside an old game:
//   menu    the id of its menu screen
//   home    the button on that menu that returns to the home screen
//   toMenu  the button that leaves play. For Air Hockey that is Pause.
//   close   overlays that Back should answer, with the button it presses on each
// The old menus tidy away anything else that is open, so toMenu is safe from
// any screen.
const OLD = {
  'air-hockey': { menu: 'menu', home: 'hBack', toMenu: 'pause', close: { paused: 'quit', over: 'tomenu' } },
  checkers: { menu: 'ckmenu', home: 'ckHome', toMenu: 'ckMenuBtn', close: { ckrules: 'ckRulesOk', ckover: 'ckoMenu' } },
  chess: { menu: 'chmenu', home: 'chHome', toMenu: 'chMenuBtn', close: { chrules: 'chRulesOk', chpromo: 'chPromoX', chover: 'choMenu' } },
  dominoes: { menu: 'dmenu', home: 'dHome', toMenu: 'dMenuBtn', close: { dhelp: 'dHelpOk' } },
  sudoku: { menu: 'sdmenu', home: 'sdHome', toMenu: 'sdMenuBtn', close: { sdrules: 'sdRulesOk', sdover: 'sdoMenu' } },
  'tic-tac-toe': { menu: 'tmenu', home: 'tHome', toMenu: 'tMenuBtn', close: {} },
};

const el = (id) => document.getElementById(id);
const open = (id) => !el(id).classList.contains('hide');

let game = null; // the old game that is open, if any
let screen = 'home'; // the last screen the old code switched to

/** Opens an old game at its own menu. */
export function openLegacy(id) {
  game = OLD[id];
  window.ARC.open[id]();
}

/**
 * Calls fn(depth) each time the old code changes screen:
 * 0 for home, 1 for a game's menu, 2 for anything inside a game.
 */
export function watchLegacy(fn) {
  window.ARC.watch((id) => {
    screen = id;
    if (id === 'home') game = null;
    fn(id === 'home' ? 0 : id === game.menu ? 1 : 2);
  });
}

/** Steps back once inside the open game, by pressing the button a player would. */
export function backLegacy() {
  if (!game) return;
  const overlay = Object.keys(game.close).find(open);
  el(overlay ? game.close[overlay] : screen === game.menu ? game.home : game.toMenu).click();
}

/**
 * Tells the old code that a new game has the screen, or that it has left.
 * While one does, the old loop idles and old screens stay hidden.
 */
export function shellHasScreen(yes) {
  window.ARC.setScene(yes ? 'shell' : 'home');
  if (yes) window.ARC.ac(); // wake the sound; this runs inside the player's tap
}

/** Sound, vibration and confetti still come from the old core. The settings switch that mutes them lives there. */
export const legacyKit = {
  audio: { tone: (...args) => window.ARC.tone(...args) },
  haptic: (pattern) => window.ARC.buzz(pattern),
  fx: { confetti: () => window.ARC.confetti() },
};

// Options the old games saved under short names of their own. A game that
// has moved onto the contract keeps its setting under the old name, so
// nobody's CPU level resets. When the shell gets its own storage, in step 4,
// this table says where to find what people saved with an earlier file.
const OLD_KEYS = { 'four-in-a-row.level': 'c4l' };
const stored = (key) => OLD_KEYS[key] ?? key;

/** Settings still live in the old core's settings object, so there is one owner and one saved record. */
export const legacySettings = {
  get: (key, fallback) => window.ARC.S[stored(key)] ?? fallback,
  set(key, value) {
    window.ARC.S[stored(key)] = value;
    window.ARC.save();
  },
};
