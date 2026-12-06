// How to operate the home screen.
import { games } from './index.js';

export default {
  screen: '#home',
  /** The names on the tiles that are showing, in order. */
  shown: '#home .game:visible b',
  /** The filter chip for one category, or for every game when no category is given. */
  chip: (category = '') => `#home nav [data-category="${category}"]`,
  two: '#home [data-two]',
  empty: '#home .none',
  /** The Continue row, the names of the games in it in order, and the button for one game. */
  unfinished: '#home .unfinished',
  waiting: '#home .again b',
  again: (game) => `#home [data-continue="${game.id}"]`,
  showAll: '#home .none button',

  /** Categories that have at least one game, as the drivers know them. */
  categories: [...new Set(games.map((game) => game.category))],
  names: (list) => list.map((game) => game.name),
};
