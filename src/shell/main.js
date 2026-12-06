// The shell: everything in the arcade that is not a game.
// For now it draws the home screen, opens games through the bridge, and
// handles the phone's Back button.
import { games } from 'arcade:games';
import { createHome } from './home.js';
import { createRouter } from './router.js';
import { backLegacy, openLegacy, watchLegacy } from './legacy.js';

const home = createHome(
  games.map((game) => game.meta),
  (id) => openLegacy(id),
);
document.body.append(home.el);

const router = createRouter(backLegacy);
watchLegacy((depth) => {
  home.show(depth === 0);
  router.set(depth);
});
