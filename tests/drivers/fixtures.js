// How to operate the fixture games in tests/fixtures/games.
const tile = (id) => `#home [data-game="${id}"]`;

export const turns = {
  tile: tile('turns'),
  root: '.g-turns',
  status: '.g-turns .status',
  cell: (i) => `.g-turns .cell[data-i="${i}"]`,
  /** One character per cell: - empty, P the player, R the reply. */
  cells: (page) => page.locator('.g-turns .cell').evaluateAll((cells) => cells.map((c) => '-PR'[c.dataset.v]).join('')),
  ticks: (page) => page.locator('.g-turns').evaluate((root) => Number(root.dataset.ticks ?? 0)),
  /** How many of the game's 100 ms clock ticks passed between the last move and its reply, which is due after 300 ms. */
  waited: (page) => page.locator('.g-turns').evaluate((root) => Number(root.dataset.waited)),
  all: '.app',
};

export const loop = {
  tile: tile('loop'),
  root: '.g-loop',
  frames: (page) => page.locator('.g-loop').evaluate((root) => Number(root.dataset.frames ?? 0)),
  state: (page) => page.locator('.g-loop').evaluate((root) => root.dataset.state),
};

export const faulty = {
  tile: tile('faulty'),
  root: '.g-faulty',
  button: '.g-faulty .boom',
};
