// The shell: everything in the arcade that is not a game.
// For now it draws the home screen and opens games through the bridge.
import { games } from 'arcade:games';
import { createHome } from './home.js';
import { openLegacy, watchLegacy } from './legacy.js';

const home = createHome(
  games.map((game) => game.meta),
  (id) => openLegacy(id),
);
document.body.append(home.el);
watchLegacy((screen) => home.show(screen === 'home'));
