// Runs one game at a time. The host gives a game a place on screen and a
// ctx object, and takes everything back when the game leaves: its timers,
// listeners, observers, styles and elements. A game that throws is torn
// down the same way, so one broken game cannot take the arcade with it.
//
// docs/contract.md describes ctx from the game's side.
import { createTime } from './time.js';

const quiet = { audio: { tone() {} }, haptic() {}, fx: { confetti() {} } };

/**
 * `parent` is where a game's screen goes. `kit` holds what the shell lends
 * every game: { audio, haptic, fx }. `on.changed()` is called when the open
 * game says its state moved, `on.holdChanged()` when it stops or resumes,
 * `on.rules()` when it asks for the rules,
 * `on.end(result)` when it says it is over, `on.round(result, next)` when a
 * round is, `on.pass(who, ready)` when the phone must change hands,
 * `on.choose(what, pick)` when the player must pick one of a few things,
 * `on.pause()` when it asks to be paused, and
 * `on.gone()` when a game stops by itself, which today means it crashed. `settings` is where things
 * are kept between visits: get, set, readSave and writeSave.
 */
export function createHost(parent, kit, on, settings) {
  // What each game last saved, by game id, as { opts, payload, clock }.
  // In memory, and for the games `settings` knows how to keep, on the phone
  // too. Step 4 makes every game's save last.
  const snapshots = new Map();
  const remember = (id, saved) => {
    if (saved) snapshots.set(id, saved);
    else snapshots.delete(id);
    settings.writeSave(id, saved);
  };
  let live = null;
  let ticket = 0; // goes up each time the open game changes
  let opening = -1; // the ticket of a game that is still loading

  const snapshot = () => {
    if (live.demo || !live.handle.save) return;
    const payload = live.handle.save();
    remember(live.id, payload == null ? null : { opts: live.opts, payload: JSON.parse(JSON.stringify(payload)), clock: live.clock });
  };

  const teardown = () => {
    const game = live;
    live = null;
    game.abort.abort();
    game.time.stop();
    for (const observer of game.observers) observer.disconnect();
    game.screen.remove();
    game.style.remove();
  };

  const crash = (error) => {
    console.error(`[arcade] ${live.id} stopped:`, error);
    // Whatever it saved may be what broke it.
    remember(live.id, null);
    teardown();
    on.gone();
  };

  /** Wraps a game's callback: it does not run after the game has left, and an error in it stops the game. */
  const guard = (game, fn) => (...args) => {
    if (live !== game) return;
    try {
      return fn(...args);
    } catch (error) {
      crash(error);
    }
  };

  const setHold = (reason, held) => {
    if (!live) return;
    const before = live.holds.size;
    if (held) live.holds.add(reason);
    else live.holds.delete(reason);
    if (!before === !live.holds.size) return;
    const game = live;
    if (before) {
      game.time.resume();
      guard(game, () => game.handle.resume?.())();
    } else {
      game.time.pause();
      guard(game, () => game.handle.pause?.())();
    }
    if (live === game) on.holdChanged();
  };

  document.addEventListener('visibilitychange', () => {
    // The page may never come back, so save now.
    if (document.hidden && live) guard(live, snapshot)();
    setHold('hidden', document.hidden);
  });

  /** Takes the open game off the screen, keeping what it saves. */
  const unmount = () => {
    ticket++;
    if (!live) return;
    try {
      snapshot();
      live.handle.unmount?.();
    } catch (error) {
      console.error(`[arcade] ${live.id} did not close cleanly:`, error);
    }
    teardown();
  };

  /**
   * Opens a game. `game` is an entry from arcade:games.
   *   opts   what the game is started with
   *   seats  who is playing: one { kind, name, color } per seat
   *   saved  the payload of an earlier save() to carry on from
   *   clock  the seconds of play that save had on its clock
   *   demo   true for the game that plays by itself behind a menu: it makes
   *          no sound, gets no keys and saves nothing
   *   bar    an element to put above the game
   *   held   a reason to hold the game from the start
   * Resolves when the game is on screen.
   */
  const mount = async (game, { opts = {}, seats = [], saved = null, clock = 0, demo = false, bar = null, held = null } = {}) => {
    unmount();
    const mine = (opening = ticket);
    const app = (await game.load()).default;
    if (mine !== ticket) return; // the player left while it loaded
    opening = -1;

    const id = game.meta.id;
    const screen = document.createElement('section');
    // A game that draws the whole screen gets it all: no frame around it and no scrolling.
    screen.className = app.layout === 'full' ? 'app full' : 'app';
    screen.innerHTML = `<div class="app-wrap"><div class="g-${id}"></div></div>`;
    const root = screen.firstChild.firstChild;
    if (bar) root.before(bar);
    const style = document.createElement('style');
    style.textContent = app.css ?? '';
    const abort = new AbortController();
    const me = { id, opts, demo, screen, style, abort, clock, handle: {}, holds: new Set(), observers: [] };
    let stopClock = () => {};
    const safe = (fn) => guard(me, fn);
    me.time = createTime(safe);
    live = me;
    document.head.append(style);
    parent.append(screen);

    const ctx = {
      root,
      opts: { ...opts, seats, demo },
      saved,
      signal: abort.signal,
      /** addEventListener that is removed when the game leaves. */
      on: (target, type, fn, options) => target.addEventListener(type, safe(fn), { ...options, signal: abort.signal }),
      time: { after: me.time.after, every: me.time.every, frame: me.time.frame },
      /** fn({ width, height }) now, and whenever the game's area changes size. `target` is a part of the game to watch in its place. */
      onResize(fn, target = root) {
        const observer = new ResizeObserver(safe(() => fn({ width: target.clientWidth, height: target.clientHeight })));
        observer.observe(target);
        me.observers.push(observer);
      },
      /** fn(event) for each key pressed while the game is running. */
      onKey: (fn) => addEventListener('keydown', safe((event) => demo || me.holds.size || fn(event)), { signal: abort.signal }),
      ...(demo ? quiet : kit),
      /** The seconds of play so far. The shell counts them only while the game runs, and keeps them with the save. */
      clock: {
        get seconds() {
          return me.clock;
        },
        /** Starts the clock, or carries it on. fn(seconds) is called now and at each new second. */
        start(fn) {
          stopClock();
          fn(me.clock);
          stopClock = me.time.every(1000, () => {
            fn(++me.clock);
            // A game left untouched still has its time kept.
            if (me.clock % 15 === 0) snapshot();
          });
        },
        stop: () => stopClock(),
      },
      /** A few values the game keeps between visits, such as a best time. Plain JSON. */
      store: {
        get: (key, fallback) => settings.get(`${id}:${key}`, fallback),
        set: (key, value) => demo || settings.set(`${id}:${key}`, value),
      },
      /** Opens the rules, for a game that has its own Rules button. */
      rules: safe(() => demo || on.rules()),
      /** Pauses the game behind the shell's Paused card, for a game that fills the screen and has its own pause button. */
      pause: safe(() => demo || on.pause()),
      /** The game is over: the shell shows the result card. */
      end: safe((result) => demo || on.end(result)),
      /** A round is over and the game is not: the shell shows the same card, and calls next() when the player asks for the next round. */
      round: safe((result, next) => demo || on.round(result, safe(next))),
      ui: {
        /** Covers the game while the phone changes hands. `who` is the seat about to play. ready() is called when they say so. */
        pass: safe((who, ready) => demo || on.pass(who, safe(ready))),
        /** Asks the player to pick one of a few things: what a pawn becomes, say. pick(position), or pick(null) if they cancel. */
        choose: safe((what, pick) => demo || on.choose(what, safe(pick))),
      },
      /** The state moved: keep a snapshot in case the game is closed without warning. */
      changed: safe(() => {
        snapshot();
        on.changed();
      }),
    };

    try {
      me.handle = (await app.mount(ctx)) ?? {};
    } catch (error) {
      if (live === me) crash(error);
      return;
    }
    if (live !== me) return;
    if (held) setHold(held, true);
    if (document.hidden) setHold('hidden', true);
  };

  return {
    mount,
    unmount,
    /** True while a game is open or opening. */
    get busy() {
      return !!live || opening === ticket;
    },
    /** Pauses the open game for a named reason. It runs again when every reason is released. */
    hold: (reason) => setHold(reason, true),
    release: (reason) => setHold(reason, false),
    /** What a game last saved, as { opts, payload, clock }, or undefined. */
    saved: (id) => snapshots.get(id) ?? settings.readSave(id),
    /** Saves the open game now and returns that, or undefined if it cannot save. */
    snap() {
      if (!live?.handle.save) return;
      const { id } = live;
      guard(live, snapshot)();
      return snapshots.get(id);
    },
    /** Forgets what a game saved. */
    forget: (id) => remember(id, null),
    /** A line about the game as it stands, for the Paused card: the score, say. Empty if the game has none. */
    status: () => (live && guard(live, () => live.handle.status?.())()) ?? '',
    /** True, false, or null when the open game has no Undo. */
    canUndo: () => (live && !live.demo && live.handle.undo ? !live.holds.size && !!guard(live, () => live.handle.canUndo?.() ?? true)() : null),
    undo: () => live && !live.demo && !live.holds.size && guard(live, () => live.handle.undo?.())(),
  };
}
