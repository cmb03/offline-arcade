// How to operate the fixture games in tests/fixtures/games.
import shell from './shell.js';

const tile = (id) => `#home [data-game="${id}"]`;
const data = (root, name) => (page) => page.locator(root).evaluate((el, key) => el.dataset[key], name);

export const turns = {
  ...shell,
  name: 'Fixture Turns',
  tile: tile('turns'),
  root: '.g-turns',
  status: '.g-turns .status',
  cell: (i) => `.g-turns .cell[data-i="${i}"]`,
  /** One character per cell: - empty, P the player, R the reply. */
  cells: (page) => page.locator('.g-turns .cell').evaluateAll((cells) => cells.map((c) => '-PR'[c.dataset.v]).join('')),
  ticks: async (page) => Number((await data('.g-turns', 'ticks')(page)) ?? 0),
  /** How many notes the game has asked the shell to play. */
  asked: async (page) => Number((await data('.g-turns', 'asked')(page)) ?? 0),
  /** How many of the game's 100 ms clock ticks passed between the last move and its reply, which is due after 300 ms. */
  waited: async (page) => Number(await data('.g-turns', 'waited')(page)),
  /** What the game was started with, as text: the level's position, the Wild rule's position, the number of people. */
  level: data('.g-turns', 'level'),
  wild: data('.g-turns', 'wild'),
  humans: data('.g-turns', 'humans'),
  /** Who the game was told is playing, as text: "human:You, cpu:CPU". */
  seats: data('.g-turns', 'seats'),
  /** The seconds of play the shell has counted for the game. */
  clock: async (page) => Number(await data('.g-turns', 'clock')(page)),
  /** The tip the game draws from what it has stored. */
  filled: '.app-menu .tip >> nth=1',
  /** The Rules button the game draws for itself. */
  ownRules: '.g-turns .how',
  /** Buttons that ask the shell for its two cards, and how many times each card has been answered. */
  handOver: '.g-turns .hand-over',
  roundOver: '.g-turns .round-over',
  passed: async (page) => Number((await data('.g-turns', 'passed')(page)) ?? 0),
  /** The button that asks the shell for its chooser, how many answers came back, and the last: a position, or "null" for Cancel. */
  pick: '.g-turns .pick',
  picks: async (page) => Number((await data('.g-turns', 'picks')(page)) ?? 0),
  picked: data('.g-turns', 'picked'),
  rounds: async (page) => Number((await data('.g-turns', 'rounds')(page)) ?? 0),
  /** The width the game was told its row of cells has, and the width that row has. */
  rowTold: async (page) => Number(await data('.g-turns', 'row')(page)),
  widthTold: async (page) => Number(await data('.g-turns', 'width')(page)),
  rowWidth: (page) => page.locator('.g-turns .row').evaluate((row) => row.clientWidth),
  /** Makes the row of cells that wide, as a change of layout would. */
  squeezeRow: (page, width) => page.locator('.g-turns .row').evaluate((row, px) => ((row.style.width = `${px}px`), (row.style.overflow = 'hidden')), width),
  all: '.app',
};

export const loop = {
  ...shell,
  name: 'Fixture Loop',
  tile: tile('loop'),
  root: '.g-loop',
  frames: async (page) => Number((await data('.g-loop', 'frames')(page)) ?? 0),
  state: data('.g-loop', 'state'),
  humans: data('.g-loop', 'humans'),
  /** The shortest step, in seconds, that a frame of the game has been handed. */
  leastStep: async (page) => Number(await data('.g-loop', 'least')(page)),
};

export const full = {
  ...shell,
  name: 'Fixture Full',
  tile: tile('full'),
  root: '.g-full',
  /** The game's own pause button. It has no top bar. */
  stop: '.g-full .stop',
  frames: async (page) => Number((await data('.g-full', 'frames')(page)) ?? 0),
  state: data('.g-full', 'state'),
  /** The size the game was told it has, as "390x844". */
  size: data('.g-full', 'size'),
};

export const faulty = {
  ...shell,
  name: 'Fixture Faulty',
  tile: tile('faulty'),
  root: '.g-faulty',
  button: '.g-faulty .boom',
};

/**
 * Counts the notes the arcade plays from now on: each note is one
 * oscillator made by the page's sound. Call it before the first tap in a
 * game. Returns a function that reads the count.
 */
export async function countTones(page) {
  await page.evaluate(() => {
    const real = AudioContext.prototype.createOscillator;
    window.__tones = 0;
    AudioContext.prototype.createOscillator = function (...args) {
      window.__tones++;
      return real.apply(this, args);
    };
  });
  return () => page.evaluate(() => window.__tones);
}
