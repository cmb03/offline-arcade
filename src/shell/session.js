// One visit to a game built on the app contract: its menu, the game in
// play, the rules, and the steps between them.
//
//   menu   the menu card, over a demo or over the game the player left
//   play   the game, under the top bar
//
// The game's own code is in the host. This file decides what the host runs
// and which of the shell's screens is on top.
import { createHost } from './host.js';
import { chooseCard, menuCard, passCard, pauseCard, resultCard, rulesCard, topBar } from './screens.js';

/**
 * `kit` is what the shell lends a game (sound, vibration, effects).
 * `settings` has get(key, fallback) and set(key, value), and readSave(id)
 * and writeSave(id, saved) for the saves that outlast the page.
 * `show(depth)` tells the rest of the shell how deep the player is:
 * 0 home, 1 a menu, 2 in play.
 */
export function createSession(parent, kit, settings, show) {
  let game = null;
  let app = null;
  let state = 'menu';
  let playing = false; // the host holds a real game, not a demo
  let opts = null; // what that game was started with
  let over = false; // the game said it has ended
  let menu = null;
  let rules = null;
  let result = null;
  let bar = null;
  let ask = null; // draws a card the game has put up over itself: pass the phone, a round's result, or a choice
  let asked = null; // that card, while it is on screen
  let paused = null; // the Paused card, while it is up

  const key = (option) => `${game.meta.id}.${option.key}`;
  /** The option values as the menu shows them now. */
  const values = () => Object.fromEntries((app.options ?? []).map((option) => [option.key, settings.get(key(option), option.def ?? 0)]));
  /** The values a game in progress runs with: its rules stay as it started, the rest follow the menu. */
  const carried = (opts) => ({ ...opts, ...Object.fromEntries((app.options ?? []).filter((option) => !option.rule).map((option) => [option.key, values()[option.key]])) });

  /**
   * Who sits where. People take the first seats and the computer the rest.
   * A demo is played by the computer alone. One person among the seats is
   * "You", and a lone opponent is "CPU". Otherwise a seat is known by its
   * side, which the game names (`sides`): Blue and Red, say.
   */
  const seats = (humans, demo) => {
    const people = demo ? 0 : humans;
    const total = game.meta.seats;
    return Array.from({ length: total }, (_, i) => {
      const side = app.sides?.[i] ?? { name: `Player ${i + 1}` };
      const kind = i < people ? 'human' : 'cpu';
      const name = people !== 1 ? side.name : kind === 'human' ? 'You' : total === 2 ? 'CPU' : side.name;
      return { kind, name, color: side.color };
    });
  };

  const clear = () => {
    menu?.remove();
    rules?.remove();
    result?.remove();
    asked?.remove();
    paused?.remove();
    menu = rules = result = asked = paused = null;
    host.release('pause');
    host.release('result');
  };

  /**
   * Puts a card of the game's up. The game is held while it waits. The card
   * shows only in play: it comes down when the menu opens and goes back up
   * on Resume, so stepping back never shows what it covers.
   */
  const put = (draw) => {
    asked?.remove();
    asked = null;
    ask = draw;
    host.hold('ask');
    if (state === 'play') parent.append((asked = draw()));
  };
  /** Takes that card down for good, lets the game run, and tells it. */
  const answer = (tell) => {
    asked?.remove();
    ask = asked = null;
    host.release('ask');
    tell();
  };

  const leave = () => {
    clear();
    host.unmount();
    game = app = null;
    playing = false;
    show(0);
  };

  const host = createHost(parent, kit, {
    changed: () => {
      // A finished game that the player looked at and then took a move back
      // in has something to save again: it is in play once more.
      if (over && !result && host.saved(game.meta.id)) over = false;
      bar?.undo(host.canUndo());
    },
    holdChanged: () => bar?.undo(host.canUndo()),
    rules: () => openRules(),
    pause: () => pause(),
    // A round's card always waits for an answer, so it has no button to put it away.
    round: (what, next) => put(() => resultCard(app, { ...what, look: null }, (name) => (name === 'menu' ? toMenu() : answer(next)), 'Next round')),
    pass: (who, ready) => put(() => passCard(who, () => answer(ready))),
    choose: (what, pick) => put(() => chooseCard(what, (position) => answer(() => pick(position)))),
    end: (what) => {
      over = true;
      result?.remove();
      // "New game" starts one with the same number of people. A game may
      // also offer a look at how it ended: the card goes and the game stays.
      result = resultCard(app, what, (name) => {
        if (name === 'menu') return toMenu();
        if (name === 'start') return act('start', opts.humans);
        result.remove();
        result = null;
        host.release('result');
      });
      parent.append(result);
      host.hold('result');
    },
    gone: leave,
  }, settings);

  /**
   * Pauses a game in play behind the Paused card: Resume, Restart with the
   * same number of people, or the menu. From the menu the game can still be
   * resumed, and it comes back running.
   */
  const pause = () => {
    if (state !== 'play' || !playing || over || paused) return;
    if (rules) closeRules();
    paused = pauseCard(host.status(), (name) => (name === 'resume' ? unpause() : name === 'menu' ? toMenu() : act('start', opts.humans)));
    parent.append(paused);
    host.hold('pause');
  };
  const unpause = () => {
    paused.remove();
    paused = null;
    host.release('pause');
  };
  // A game played in real time is paused by Esc or P, and resumed by them.
  // It is also paused when the player leaves the page, and it does not start
  // again by itself when they come back.
  const realtime = () => game?.meta.kind === 'realtime';
  addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' && event.key !== 'p') return;
    if (paused) unpause();
    else if (realtime()) pause();
  });
  document.addEventListener('visibilitychange', () => document.hidden && realtime() && pause());

  const openRules = () => {
    if (rules) return;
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
    // A game that fills the screen has no bar above it. It has a pause button of its own.
    const full = app.layout === 'full';
    playing = !how.demo;
    over = false;
    opts = how.opts;
    // A card from the game that is leaving goes with it. The game that comes puts its own up.
    asked?.remove();
    ask = asked = null;
    await host.mount(game, { ...how, seats: seats(how.opts.humans, how.demo), bar: full ? null : bar.el });
    bar.undo(host.canUndo());
  };

  const toPlay = () => {
    state = 'play';
    clear();
    if (ask) parent.append((asked = ask()));
    host.release('menu');
    show(2);
  };

  const act = async (name, detail) => {
    if (name === 'home') return leave();
    if (name === 'rules') return openRules();
    if (name === 'option') {
      const [option, value] = detail;
      settings.set(option === 'sound' ? 'snd' : `${game.meta.id}.${option}`, option === 'sound' ? 1 - value : value);
      // A demo shows what the rules do, so a changed rule starts it again.
      if (!playing && app.options?.find((o) => o.key === option)?.rule) await run({ opts: { ...values(), humans: 1 }, demo: true });
      return;
    }
    if (name === 'start') {
      host.forget(game.meta.id);
      await run({ opts: { ...values(), humans: detail } });
      // Kept from the start, so a game closed before its first move is still there.
      host.snap();
      // Every game starts on the same two notes.
      kit.audio.tone(440, 0.1, 'square', 0.08);
      kit.audio.tone(880, 0.15, 'square', 0.08, 0, 0.1);
    } else if (JSON.stringify(carried(opts)) !== JSON.stringify(opts)) {
      // Resume, after an option moved while the menu was up. The game starts
      // again from its own save, so it need not watch for changes. A game
      // that cannot save carries on as it was.
      const saved = host.snap();
      if (saved) await run({ opts: carried(opts), saved: saved.payload, clock: saved.clock });
    }
    toPlay();
  };

  const toMenu = async () => {
    state = 'menu';
    show(1);
    if (playing && !over) {
      // Saved here too, so the time on the clock is kept if the page is closed from the menu.
      host.snap();
      host.hold('menu');
    } else {
      // Behind the menu: the game the player left earlier, or a demo.
      const saved = host.saved(game.meta.id);
      if (saved) await run({ opts: carried(saved.opts), saved: saved.payload, clock: saved.clock, held: 'menu' });
      else await run({ opts: { ...values(), humans: 1 }, demo: true });
    }
    clear();
    const read = (key, fallback) => settings.get(`${game.meta.id}:${key}`, fallback);
    menu = menuCard({ meta: game.meta, app, values: values(), sound: 1 - settings.get('snd', 1), live: playing, read }, act);
    parent.append(menu);
  };

  return {
    /**
     * Opens a game at its menu. `entry` is an entry from arcade:games. With
     * `resume`, a game that was left unfinished opens in play. The menu is
     * still passed on the way, so Back steps out through it.
     */
    async open(entry, resume = false) {
      game = entry;
      const loaded = (await entry.load()).default;
      if (game !== entry) return; // another game was opened in the meantime
      app = loaded;
      await toMenu();
      if (resume && playing && game === entry) await act('resume');
    },
    /** True when a game has something to go back to. Runs none of the game's code. */
    has: (id) => !!host.saved(id),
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
