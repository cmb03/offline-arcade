// The bridge to the games that have not moved onto the app contract yet.
// This is the only shell file allowed to touch window.ARC, the old plug-in
// object from src/core/arc.js, or to name an old game's elements. A game's
// row leaves the table when it moves. The file is deleted with the last one.

// What the bridge needs to know to step back inside an old game:
//   menu    the id of its menu screen
//   resume  the button on that menu that goes back into a game in progress, if it has one
//   home    the button on that menu that returns to the home screen
//   toMenu  the button that leaves play
//   close   overlays that Back should answer, with the button it presses on each
// The old menus tidy away anything else that is open, so toMenu is safe from
// any screen.
const OLD = {
  checkers: { menu: 'ckmenu', resume: 'ckResume', home: 'ckHome', toMenu: 'ckMenuBtn', close: { ckrules: 'ckRulesOk', ckover: 'ckoMenu' } },
  chess: { menu: 'chmenu', resume: 'chResume', home: 'chHome', toMenu: 'chMenuBtn', close: { chrules: 'chRulesOk', chpromo: 'chPromoX', chover: 'choMenu' } },
};

const el = (id) => document.getElementById(id);
const open = (id) => !el(id).classList.contains('hide');

let game = null; // the old game that is open, if any
let screen = 'home'; // the last screen the old code switched to

/**
 * True when an old game has a game in progress. An old game shows the Resume
 * button on its menu when it does, and sets it each time that menu opens.
 */
export const legacyLive = (id) => !!OLD[id].resume && open(OLD[id].resume);

/** Opens an old game at its own menu or, with `resume`, in the game the player left, by pressing Resume there. */
export function openLegacy(id, resume = false) {
  game = OLD[id];
  window.ARC.open[id]();
  if (resume && legacyLive(id)) el(game.resume).click();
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
 * While one does, the old screens stay hidden.
 */
export function shellHasScreen(yes) {
  shellOn = yes;
  window.ARC.setScene(yes ? 'shell' : 'home');
  if (yes) window.ARC.ac(); // wake the sound; this runs inside the player's tap
}

// A phone may put the page's sound to sleep while the page is in the
// background, and only a tap or a key can wake it. The old games woke it on
// every tap. The shell does the same for the games it runs.
let shellOn = false;
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => shellOn && window.ARC.ac(), { capture: true, passive: true });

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
const OLD_KEYS = {
  'four-in-a-row.level': 'c4l',
  'tic-tac-toe.level': 'tl',
  'tic-tac-toe.vanish': 'tv',
  'sudoku.level': 'sdl',
  'sudoku.mistakes': 'sdm',
  'sudoku:best': 'sdBest',
  'dominoes.level': 'dl',
  'dominoes.target': 'dt',
  'air-hockey.level': 'diff',
  'air-hockey.target': 'target',
  'air-hockey.powers': 'pow',
};
const stored = (key) => OLD_KEYS[key] ?? key;
// Options the released file stored as something other than the position of
// the choice: a switch kept the other way up, and a score kept as the number.
const OLD_VALUES = { 'sudoku.mistakes': [1, 0], 'dominoes.target': [50, 100, 150], 'air-hockey.target': [5, 7, 11], 'air-hockey.powers': [1, 0] };

// What the released file keeps in a record of its own, beside the settings:
// the wins and losses against the computer at Air Hockey, as { w, l }.
const OLD_RECORDS = { 'air-hockey:record': 'tth-rec' };
const records = {};
const record = (name) => {
  if (!(name in records)) {
    try {
      records[name] = JSON.parse(localStorage.getItem(name));
    } catch {
      // The phone may refuse storage. The record then lasts as long as the page.
      records[name] = null;
    }
  }
  return records[name];
};

// A game in progress that the released file kept over a reload: only
// Sudoku's. It stays where that file put it and in that file's shape, so a
// puzzle begun in either file can be finished in the other.
const OLD_SAVES = {
  sudoku: {
    name: 'sdSave',
    write: ({ opts, clock, payload: p }) => ({ p: p.given, sol: p.solution, v: p.values, n: p.notes, lvl: opts.level, el: clock, err: p.mistakes, hints: p.hints }),
    read: (old) =>
      old.p && old.sol && old.v
        ? { opts: { level: old.lvl || 0, humans: 1 }, clock: old.el || 0, payload: { given: old.p, solution: old.sol, values: old.v, notes: old.n, mistakes: old.err || 0, hints: old.hints || 0 } }
        : undefined,
  },
};

/** Settings still live in the old core's settings object, so there is one owner and one saved record. */
export const legacySettings = {
  get(key, fallback) {
    if (OLD_RECORDS[key]) return record(OLD_RECORDS[key]) ?? fallback;
    const value = window.ARC.S[stored(key)];
    if (value == null) return fallback;
    const old = OLD_VALUES[key];
    if (!old) return value;
    const position = old.indexOf(value);
    return position < 0 ? fallback : position;
  },
  set(key, value) {
    if (OLD_RECORDS[key]) {
      records[OLD_RECORDS[key]] = value;
      try {
        localStorage.setItem(OLD_RECORDS[key], JSON.stringify(value));
      } catch {
        // Kept for this visit only.
      }
      return;
    }
    window.ARC.S[stored(key)] = OLD_VALUES[key]?.[value] ?? value;
    window.ARC.save();
  },
  /** A game's save from an earlier visit, as { opts, payload, clock }, or undefined. */
  readSave(id) {
    const old = window.ARC.S[OLD_SAVES[id]?.name];
    return old ? OLD_SAVES[id].read(old) : undefined;
  },
  /** Keeps a game's save for a later visit, or clears it when `saved` is null. Only the games in OLD_SAVES are kept. */
  writeSave(id, saved) {
    if (!OLD_SAVES[id]) return;
    window.ARC.S[OLD_SAVES[id].name] = saved ? OLD_SAVES[id].write(saved) : null;
    window.ARC.save();
  },
};
