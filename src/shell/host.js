// Runs one game at a time. The host gives a game a place on screen and a
// ctx object, and takes everything back when the game leaves: its timers,
// listeners, observers, styles and elements. A game that throws is torn
// down the same way, so one broken game cannot take the arcade with it.
//
// docs/contract.md describes ctx from the game's side.
import { createTime } from './time.js';

/**
 * `parent` is where a game's element goes. `kit` holds what the shell lends
 * every game: { audio, haptic, fx }. `gone()` is called when a game stops by
 * itself, which today means it crashed.
 */
export function createHost(parent, kit, gone) {
  // What each game last saved, by game id. In memory for now; step 4 makes it last.
  const snapshots = new Map();
  let live = null;
  let ticket = 0; // goes up each time the open game changes
  let opening = -1; // the ticket of a game that is still loading

  const snapshot = () => {
    if (!live.handle.save) return;
    const payload = live.handle.save();
    if (payload == null) snapshots.delete(live.id);
    else snapshots.set(live.id, JSON.parse(JSON.stringify(payload)));
  };

  const teardown = () => {
    const game = live;
    live = null;
    game.abort.abort();
    game.time.stop();
    for (const observer of game.observers) observer.disconnect();
    game.root.remove();
    game.style.remove();
  };

  const crash = (error) => {
    console.error(`[arcade] ${live.id} stopped:`, error);
    // Whatever it saved may be what broke it.
    snapshots.delete(live.id);
    teardown();
    gone();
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

  const setHold = (reason, on) => {
    if (!live) return;
    const before = live.holds.size;
    if (on) live.holds.add(reason);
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
  };

  document.addEventListener('visibilitychange', () => setHold('hidden', document.hidden));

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

  /** Opens a game. `game` is an entry from arcade:games. Resolves when it is on screen. */
  const mount = async (game, opts = {}) => {
    unmount();
    const mine = (opening = ticket);
    const app = (await game.load()).default;
    if (mine !== ticket) return; // the player left while it loaded
    opening = -1;

    const id = game.meta.id;
    const root = document.createElement('section');
    root.className = `app g-${id}`;
    const style = document.createElement('style');
    style.textContent = app.css ?? '';
    const abort = new AbortController();
    const me = { id, root, style, abort, handle: {}, holds: new Set(), observers: [] };
    const safe = (fn) => guard(me, fn);
    me.time = createTime(safe);
    live = me;
    document.head.append(style);
    parent.append(root);

    const ctx = {
      root,
      opts,
      saved: snapshots.get(id) ?? null,
      signal: abort.signal,
      /** addEventListener that is removed when the game leaves. */
      on: (target, type, fn, options) => target.addEventListener(type, safe(fn), { ...options, signal: abort.signal }),
      time: { after: me.time.after, every: me.time.every, frame: me.time.frame },
      /** fn({ width, height }) now, and whenever the game's area changes size. */
      onResize(fn) {
        const observer = new ResizeObserver(safe(() => fn({ width: root.clientWidth, height: root.clientHeight })));
        observer.observe(root);
        me.observers.push(observer);
      },
      /** fn(event) for each key pressed while the game is running. */
      onKey: (fn) => addEventListener('keydown', safe((event) => me.holds.size || fn(event)), { signal: abort.signal }),
      audio: kit.audio,
      haptic: kit.haptic,
      fx: kit.fx,
      /** The state moved: keep a snapshot in case the game is closed without warning. */
      changed: safe(snapshot),
    };

    try {
      me.handle = (await app.mount(ctx)) ?? {};
    } catch (error) {
      if (live === me) crash(error);
      return;
    }
    if (live === me && document.hidden) setHold('hidden', true);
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
  };
}
