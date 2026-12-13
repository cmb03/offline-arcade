// What the arcade keeps on the phone between visits.
//
// Everything lives in one localStorage item, 'tth-set', as one JSON object,
// in the shape the released file wrote it. That file read the whole object
// once when it opened and wrote the whole object back after each change.
// This does the same, so a player's settings, a Sudoku in progress and the
// Air Hockey record all carry over from that file and back to it. Keys this
// file does not know are read and written back untouched.
//
// If the phone refuses storage, everything is still kept for as long as the
// page is open.

const ITEM = 'tth-set';
const kept = { snd: 1 };
try {
  Object.assign(kept, JSON.parse(localStorage.getItem(ITEM) || '{}'));
} catch {
  // No storage, or nothing readable in it: start from the defaults.
}
const write = () => {
  try {
    localStorage.setItem(ITEM, JSON.stringify(kept));
  } catch {
    // Kept for this visit only.
  }
};

/** True when the arcade-wide Sound switch is on. */
export const soundOn = () => !!kept.snd;

// Options the released file saved under short names of its own. A game
// keeps its setting under the old name, so nobody's CPU level resets.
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
  'checkers.level': 'ckl',
  'checkers.must': 'ckf',
  'chess.level': 'chl',
};
const stored = (key) => OLD_KEYS[key] ?? key;
// Options the released file stored as something other than the position of
// the choice: a switch kept the other way up, and a score kept as the number.
const OLD_VALUES = { 'sudoku.mistakes': [1, 0], 'dominoes.target': [50, 100, 150], 'air-hockey.target': [5, 7, 11], 'air-hockey.powers': [1, 0], 'checkers.must': [1, 0] };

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

// Keep new saves without changing the released file's Sudoku format or other games.
const A4_SAVES = new Set(['snake', 'number-merge', 'peg-solitaire']);
const saveKey = (id) => `save:${id}:1`;

/** Settings, records and the saves that outlast the page. */
export const store = {
  get(key, fallback) {
    if (OLD_RECORDS[key]) return record(OLD_RECORDS[key]) ?? fallback;
    const value = kept[stored(key)];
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
    kept[stored(key)] = OLD_VALUES[key]?.[value] ?? value;
    write();
  },
  /** A game's save from an earlier visit, as { opts, payload, clock }, or undefined. */
  readSave(id) {
    if (A4_SAVES.has(id)) {
      const saved = kept[saveKey(id)];
      return saved?.opts?.humans === 1 && saved.payload && Number.isFinite(saved.clock) ? saved : undefined;
    }
    const old = kept[OLD_SAVES[id]?.name];
    return old ? OLD_SAVES[id].read(old) : undefined;
  },
  /** Keeps a game's save for a later visit, or clears it when `saved` is null. Only legacy and explicitly admitted saves are kept. */
  writeSave(id, saved) {
    if (A4_SAVES.has(id)) {
      if (saved) kept[saveKey(id)] = saved;
      else delete kept[saveKey(id)];
      write();
      return;
    }
    if (!OLD_SAVES[id]) return;
    kept[OLD_SAVES[id].name] = saved ? OLD_SAVES[id].write(saved) : null;
    write();
  },
};
