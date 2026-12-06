// The shell: everything in the arcade that is not a game.
// It draws the home screen, opens games, and handles the phone's Back button.
// Games built on the app contract run in the host. The old ones still open
// through the bridge.
import { games } from 'arcade:games';
import { createHome } from './home.js';
import { createHost } from './host.js';
import { createRouter } from './router.js';
import { backLegacy, legacyKit, openLegacy, shellHasScreen, watchLegacy } from './legacy.js';
import css from './shell.css';

const style = document.createElement('style');
style.textContent = css;
document.head.append(style);

const show = (depth) => {
  home.show(depth === 0);
  router.set(depth);
};

/** Closes the game in the host and goes home. */
const leave = () => {
  host.unmount();
  shellHasScreen(false);
  show(0);
};

const home = createHome(
  games.map((game) => game.meta),
  (id) => {
    const game = games.find((entry) => entry.meta.id === id);
    if (!game.load) return openLegacy(id);
    shellHasScreen(true);
    show(1);
    host.mount(game);
  },
);
document.body.append(home.el);

const host = createHost(document.body, legacyKit, leave);
const router = createRouter(() => (host.busy ? leave() : backLegacy()));
watchLegacy(show);
