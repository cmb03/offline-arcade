// Lets a test choose the tiles a Dominoes round is dealt. The game shuffles
// with Math.random, so the test works out the numbers that shuffle needs
// and hands them over at the moment of the deal.

// The 28 tiles, in the order the engine lays them out before it shuffles.
const ALL = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) ALL.push(`${a}${b}`);

const list = (text) =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((tile) => [...tile].sort().join(''));

/**
 * The numbers Math.random must give for the shuffle to deal these tiles.
 * `first` and `second` are the two hands, seven tiles each, as "66 64 01".
 * `boneyard` lists tiles in the order they will be drawn. Tiles not named
 * are drawn after those.
 */
export function diceFor({ first, second, boneyard = '' }) {
  const hands = [list(first), list(second)];
  const drawn = list(boneyard);
  const named = [...hands[0], ...hands[1], ...drawn];
  if (hands[0].length !== 7 || hands[1].length !== 7 || new Set(named).size !== named.length || named.some((tile) => !ALL.includes(tile))) throw new Error('not a deal');
  // The engine deals the first seven, then the next seven, and draws from the end of what is left.
  const wanted = [...named.slice(0, 14), ...ALL.filter((tile) => !named.includes(tile)), ...drawn.reverse()];
  // Its shuffle walks from the last place to the second, swapping in the tile at a random earlier place.
  const tiles = ALL.slice();
  const dice = [];
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = tiles.indexOf(wanted[i]);
    dice.push((j + 0.5) / (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return dice;
}

/**
 * Fixes the next deal on this page. The dice are loaded by the press that
 * starts a game or a round, because the deal follows at once: nothing else
 * can take them first. With `steady`, every other random number is 0.5, so
 * the computer plays the same way each time.
 */
export async function deal(page, hands, { steady = false } = {}) {
  await page.evaluate(
    ({ dice, steady }) => {
      if (!window.__deals) {
        const real = Math.random;
        let loaded = [];
        window.__deals = [];
        addEventListener('click', (event) => event.target.closest?.('[data-act="start"]') && window.__deals.length && (loaded = window.__deals.shift()), true);
        Math.random = () => (loaded.length ? loaded.shift() : window.__steady ? 0.5 : real());
      }
      window.__steady = steady;
      window.__deals.push(dice);
    },
    { dice: diceFor(hands), steady },
  );
}
