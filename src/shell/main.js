// The shell: everything in the arcade that is not a game.
// It draws the home screen, opens games, and handles the phone's Back button.
// Each game runs in a session, on the app contract.
import { games } from 'arcade:games';
import { createHome } from './home.js';
import { createRouter } from './router.js';
import { createSession } from './session.js';
import { gameHasScreen, kit } from './kit.js';
import { store } from './store.js';
import page from './page.css';
import css from './shell.css';

// The page-wide look first, then the shell's own screens, as the cascade expects.
for (const text of [page, css]) {
  const style = document.createElement('style');
  style.textContent = text;
  document.head.append(style);
}

const ids = games.map((game) => game.meta.id);
const recent = []; // the games opened in this visit, the latest first

/**
 * The games with something to go back to, for the Continue row: those opened
 * in this visit, the latest first, then any other the phone has kept.
 */
const unfinished = () => {
  const live = ids.filter((id) => session.has(id));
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
  gameHasScreen(true);
  session.open(games[ids.indexOf(id)], resume);
};

const home = createHome(
  games.map((game) => game.meta),
  (id) => open(id),
  (id) => open(id, true),
);
document.body.append(home.el);

const session = createSession(document.body, kit, store, (depth) => {
  if (!depth) gameHasScreen(false);
  show(depth);
});
const router = createRouter(() => session.busy && session.back());
// A game the phone kept from an earlier visit is offered from the start.
home.show(true, unfinished());
