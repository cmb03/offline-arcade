// The shell: everything in the arcade that is not a game.
// It draws the home screen, opens games, and handles the phone's Back button.
// Games built on the app contract run in a session. The old ones still open
// through the bridge.
import { games } from 'arcade:games';
import { createHome } from './home.js';
import { createRouter } from './router.js';
import { createSession } from './session.js';
import { backLegacy, legacyKit, legacyLive, legacySettings, openLegacy, shellHasScreen, watchLegacy } from './legacy.js';
import css from './shell.css';

const style = document.createElement('style');
style.textContent = css;
document.head.append(style);

const ids = games.map((game) => game.meta.id);
const recent = []; // the games opened in this visit, the latest first

/**
 * The games with something to go back to, for the Continue row: those opened
 * in this visit, the latest first, then any other the phone has kept.
 */
const unfinished = () => {
  const live = ids.filter((id) => (games[ids.indexOf(id)].load ? session.has(id) : legacyLive(id)));
  return [...recent.filter((id) => live.includes(id)), ...live.filter((id) => !recent.includes(id))];
};

/** How deep the player is: 0 home, 1 a game's menu, 2 in play. */
const show = (depth) => {
  home.show(depth === 0, depth === 0 ? unfinished() : []);
  router.set(depth);
};

/** Opens a game at its menu or, with `resume`, straight back in the game the player left. */
const open = (id, resume = false) => {
  recent.splice(0, recent.length, id, ...recent.filter((other) => other !== id));
  const game = games[ids.indexOf(id)];
  if (!game.load) return openLegacy(id, resume);
  shellHasScreen(true);
  session.open(game, resume);
};

const home = createHome(
  games.map((game) => game.meta),
  (id) => open(id),
  (id) => open(id, true),
);
document.body.append(home.el);

const session = createSession(document.body, legacyKit, legacySettings, (depth) => {
  if (!depth) shellHasScreen(false);
  show(depth);
});
const router = createRouter(() => (session.busy ? session.back() : backLegacy()));
watchLegacy(show);
// A game the phone kept from an earlier visit is offered from the start.
home.show(true, unfinished());
