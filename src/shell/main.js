// The shell: everything in the arcade that is not a game.
// It draws the home screen, opens games, and handles the phone's Back button.
// Games built on the app contract run in a session. The old ones still open
// through the bridge.
import { games } from 'arcade:games';
import { createHome } from './home.js';
import { createRouter } from './router.js';
import { createSession } from './session.js';
import { backLegacy, legacyKit, legacySettings, openLegacy, shellHasScreen, watchLegacy } from './legacy.js';
import css from './shell.css';

const style = document.createElement('style');
style.textContent = css;
document.head.append(style);

/** How deep the player is: 0 home, 1 a game's menu, 2 in play. */
const show = (depth) => {
  home.show(depth === 0);
  router.set(depth);
};

const home = createHome(
  games.map((game) => game.meta),
  (id) => {
    const game = games.find((entry) => entry.meta.id === id);
    if (!game.load) return openLegacy(id);
    shellHasScreen(true);
    session.open(game);
  },
);
document.body.append(home.el);

const session = createSession(document.body, legacyKit, legacySettings, (depth) => {
  if (!depth) shellHasScreen(false);
  show(depth);
});
const router = createRouter(() => (session.busy ? session.back() : backLegacy()));
watchLegacy(show);
