// One visit to a game built on the app contract: its menu, the game in
// play, the rules, and the steps between them.
//
//   menu   the menu card, over a demo or over the game the player left
//   play   the game, under the top bar
//
// The game's own code is in the host. This file decides what the host runs
// and which of the shell's screens is on top.
import { createHost } from './host.js';
import { menuCard, rulesCard, topBar } from './screens.js';

/**
 * `kit` is what the shell lends a game (sound, vibration, effects).
 * `settings` has get(key, fallback) and set(key, value).
 * `show(depth)` tells the rest of the shell how deep the player is:
 * 0 home, 1 a menu, 2 in play.
 */
export function createSession(parent, kit, settings, show) {
  let game = null;
  let app = null;
  let state = 'menu';
  let playing = false; // the host holds a real game, not a demo
  let opts = null; // what that game was started with
  let menu = null;
  let rules = null;
  let bar = null;

  const key = (option) => `${game.meta.id}.${option.key}`;
  /** The option values as the menu shows them now. */
  const values = () => Object.fromEntries((app.options ?? []).map((option) => [option.key, settings.get(key(option), option.def ?? 0)]));
  /** The values a game in progress runs with: its rules stay as it started, the rest follow the menu. */
  const carried = (opts) => ({ ...opts, ...Object.fromEntries((app.options ?? []).filter((option) => !option.rule).map((option) => [option.key, values()[option.key]])) });

  const clear = () => {
    menu?.remove();
    rules?.remove();
    menu = rules = null;
  };

  const leave = () => {
    clear();
    host.unmount();
    game = app = null;
    playing = false;
    show(0);
  };

  const host = createHost(parent, kit, {
    changed: () => bar?.undo(host.canUndo()),
    gone: leave,
  });

  const openRules = () => {
    rules = rulesCard(app, closeRules);
    parent.append(rules);
    host.hold('rules');
  };
  const closeRules = () => {
    rules.remove();
    rules = null;
    host.release('rules');
  };

  /** Puts a game in the host. `how` is what host.mount takes. */
  const run = async (how) => {
    bar = topBar({ meta: game.meta, app }, (name) => (name === 'menu' ? toMenu() : name === 'undo' ? host.undo() : openRules()));
    playing = !how.demo;
    opts = how.opts;
    await host.mount(game, { ...how, bar: bar.el });
    bar.undo(host.canUndo());
  };

  const toPlay = () => {
    state = 'play';
    clear();
    host.release('menu');
    show(2);
  };

  const act = async (name, detail) => {
    if (name === 'home') return leave();
    if (name === 'rules') return openRules();
    if (name === 'option') {
      const [option, value] = detail;
      return settings.set(option === 'sound' ? 'snd' : `${game.meta.id}.${option}`, option === 'sound' ? 1 - value : value);
    }
    if (name === 'start') {
      host.forget(game.meta.id);
      await run({ opts: { ...values(), humans: detail } });
    } else if (JSON.stringify(carried(opts)) !== JSON.stringify(opts)) {
      // Resume, after an option moved while the menu was up. The game starts
      // again from its own save, so it need not watch for changes. A game
      // that cannot save carries on as it was.
      const saved = host.snap();
      if (saved) await run({ opts: carried(opts), saved: saved.payload });
    }
    toPlay();
  };

  const toMenu = async () => {
    state = 'menu';
    show(1);
    if (playing) {
      host.hold('menu');
    } else {
      // Behind the menu: the game the player left earlier, or a demo.
      const saved = host.saved(game.meta.id);
      if (saved) await run({ opts: carried(saved.opts), saved: saved.payload, held: 'menu' });
      else await run({ opts: { ...values(), humans: 1 }, demo: true });
    }
    clear();
    menu = menuCard({ meta: game.meta, app, values: values(), sound: 1 - settings.get('snd', 1), live: playing }, act);
    parent.append(menu);
  };

  return {
    /** Opens a game at its menu. `entry` is an entry from arcade:games. */
    async open(entry) {
      game = entry;
      const loaded = (await entry.load()).default;
      if (game !== entry) return; // another game was opened in the meantime
      app = loaded;
      await toMenu();
    },
    /** One step back: close the rules, or go from play to the menu, or from the menu to home. */
    back() {
      if (rules) closeRules();
      else if (state === 'play') toMenu();
      else leave();
    },
    get busy() {
      return !!game;
    },
  };
}
