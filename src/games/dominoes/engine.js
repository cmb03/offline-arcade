// The rules of Dominoes, the draw game with a double-six set, and the
// computer player.
//
// A tile is a pair of numbers, [a, b]. The line of play is a list of tiles,
// each turned so that neighbours touch on equal numbers: the first tile's
// first number is the open left end, and the last tile's second number is
// the open right end. Seats are 0 and 1.
// Nothing here touches the page, so Node can run it. tests/engines.spec.js does.
//
// The shuffle and the computer still call Math.random. That goes in step 5,
// when games get a seed.

/** Shuffles the 28 tiles and deals seven to each seat. The rest are the boneyard. */
export function deal() {
  const tiles = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push([a, b]);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return { hands: [tiles.splice(0, 7), tiles.splice(0, 7)], bone: tiles };
}

/**
 * The seat that plays first: whoever holds the highest double. If nobody
 * holds a double, whoever holds the heaviest tile.
 */
export function opener(hands) {
  const rank = (tile) => (tile[0] === tile[1] ? 100 : 0) + tile[0] + tile[1];
  const top = (seat) => Math.max(...hands[seat].map(rank));
  return top(0) > top(1) ? 0 : 1;
}

/**
 * The ends a tile may go on: 'L', 'R', both or neither. Any tile may start
 * an empty line. When both ends show the same number there is nothing to
 * choose between, so only one is offered.
 */
export function sides(line, tile) {
  if (!line.length) return ['R'];
  const left = line[0][0];
  const right = line[line.length - 1][1];
  const fits = [];
  if (tile[0] === left || tile[1] === left) fits.push('L');
  if ((tile[0] === right || tile[1] === right) && !(left === right && fits.length)) fits.push('R');
  return fits;
}

/** True when some tile in the hand fits the line. */
export const canPlay = (line, hand) => hand.some((tile) => sides(line, tile).length > 0);

/** The number a tile would leave open at the end it is played on. */
export function openAfter(line, tile, side) {
  if (!line.length) return tile[1];
  const end = side === 'L' ? line[0][0] : line[line.length - 1][1];
  return tile[0] === end ? tile[1] : tile[0];
}

/** Puts a tile on one end of the line, turned to fit. Changes the line, and returns the tile as it lies. */
export function lay(line, tile, side) {
  let lies;
  if (!line.length) {
    lies = tile.slice();
    line.push(lies);
  } else if (side === 'L') {
    lies = tile[1] === line[0][0] ? [tile[0], tile[1]] : [tile[1], tile[0]];
    line.unshift(lies);
  } else {
    lies = tile[0] === line[line.length - 1][1] ? [tile[0], tile[1]] : [tile[1], tile[0]];
    line.push(lies);
  }
  return lies;
}

/** The dots on every tile in a hand. */
export const dots = (hand) => hand.reduce((sum, tile) => sum + tile[0] + tile[1], 0);

/**
 * How a round ends. `out` is the seat that played its last tile, or -1 when
 * nobody can move: then the hand with fewer dots wins. The winner scores
 * the dots left in the other hand. Equal hands tie: winner -1, no points.
 */
export function settle(hands, out) {
  let winner = out;
  if (out < 0) {
    const [mine, theirs] = hands.map(dots);
    winner = mine < theirs ? 0 : theirs < mine ? 1 : -1;
  }
  return { winner, points: winner < 0 ? 0 : dots(hands[1 - winner]) };
}

/**
 * The computer's move: { index, side } for a tile in its hand, or null when
 * nothing fits. Level 0 plays any tile that fits. Level 1 likes heavy tiles
 * and doubles out of its hand, and ends it can follow up on.
 */
export function choose(line, hand, level) {
  const options = [];
  hand.forEach((tile, index) => sides(line, tile).forEach((side) => options.push({ index, side })));
  if (!options.length) return null;
  let pick = options[(Math.random() * options.length) | 0];
  if (level === 1) {
    let best = -1e9;
    for (const option of options) {
      const tile = hand[option.index];
      const open = openAfter(line, tile, option.side);
      const followUps = hand.filter((other, j) => j !== option.index && (other[0] === open || other[1] === open)).length;
      const value = tile[0] + tile[1] + (tile[0] === tile[1] ? 4 : 0) + followUps * 3 + Math.random();
      if (value > best) {
        best = value;
        pick = option;
      }
    }
  }
  return pick;
}
