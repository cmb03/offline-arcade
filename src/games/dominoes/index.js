// Dominoes: the screen and the turn flow. The rules and the computer player
// are in engine.js. The shell draws the menu, the top bar, the card for
// passing the phone and the card at the end of a round.
import css from './style.css';
import { canPlay, choose, deal, lay, opener, settle, sides } from './engine.js';

const TARGETS = [50, 100, 150];
// Each number has its own colour, so a match is easy to spot: the pips on a
// tile, and a lighter shade for the ring round an open end.
const PIP = ['#2a1a10', '#e8344a', '#ff7a1a', '#c99700', '#1e9e55', '#1f6fff', '#8a4dff'];
const END = ['#ffffff', '#ff5a6e', '#ff9a4a', '#ffd23f', '#3fd47c', '#5c9dff', '#b28cff'];
// Where the pips sit on half a tile, for each number.
const SPOTS = [
  [],
  [[0.5, 0.5]],
  [[0.27, 0.27], [0.73, 0.73]],
  [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  [[0.27, 0.24], [0.73, 0.24], [0.27, 0.5], [0.73, 0.5], [0.27, 0.76], [0.73, 0.76]],
];

/** The pips of one half, with its corner at x, y. `u` is the side of a half. `turned` is for a tile lying on its side. */
const half = (value, x, y, u, turned) =>
  SPOTS[value]
    .map(([px, py]) => `<circle cx="${(x + (turned ? py : px) * u).toFixed(1)}" cy="${(y + (turned ? px : py) * u).toFixed(1)}" r="${(u * 0.095).toFixed(1)}" fill="${PIP[value]}"/>`)
    .join('');

/** One tile as SVG: standing up (a over b) or lying down (a left of b), with a ring in the colour `ring` if given. */
function tileSvg(a, b, x, y, u, upright, ring) {
  const w = upright ? u : 2 * u;
  const h = upright ? 2 * u : u;
  const r = u * 0.16;
  let out = '';
  if (ring) out += `<rect x="${x - u * 0.13}" y="${y - u * 0.13}" width="${w + u * 0.26}" height="${h + u * 0.26}" rx="${r * 1.6}" fill="none" stroke="${ring}" stroke-width="${u * 0.12}"/>`;
  out += `<rect x="${x + u * 0.05}" y="${y + u * 0.08}" width="${w}" height="${h}" rx="${r}" fill="rgba(0,0,0,.3)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fffaf0" stroke="#2a1a10" stroke-width="${u * 0.07}"/>`;
  out += upright
    ? `<line x1="${x + u * 0.18}" y1="${y + u}" x2="${x + u * 0.82}" y2="${y + u}" stroke="#2a1a10" stroke-width="${u * 0.05}"/>` + half(a, x, y, u, false) + half(b, x, y + u, u, false)
    : `<line x1="${x + u}" y1="${y + u * 0.18}" x2="${x + u}" y2="${y + u * 0.82}" stroke="#2a1a10" stroke-width="${u * 0.05}"/>` + half(a, x, y, u, true) + half(b, x + u, y, u, true);
  return out;
}
/** A tile in a hand, face up. `size` is extra attributes for one drawn outside the game, where its styles do not reach. */
const faceUp = (tile, size = '') => `<svg${size} viewBox="-4 -4 58 108" aria-hidden="true">${tileSvg(tile[0], tile[1], 0, 0, 50, true)}</svg>`;
const faceDown = (colour) =>
  `<svg viewBox="-4 -4 58 108" aria-hidden="true"><rect x="0" y="0" width="50" height="100" rx="8" fill="${colour}" stroke="#2a1a10" stroke-width="3.5"/><rect x="9" y="9" width="32" height="82" rx="5" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="3"/></svg>`;

export default {
  css,
  tagline: 'Match the ends. Empty your hand.',
  sides: [
    { name: 'Player 1', color: '#1f6fff' },
    { name: 'Player 2', color: '#ff2d55' },
  ],
  options: [
    { key: 'level', label: 'CPU level', values: ['Easy', 'Smart'], def: 1 },
    { key: 'target', label: 'Play to', values: TARGETS, def: 1 },
  ],
  rules: [
    '<b>Deal.</b> Each player gets 7 tiles. The rest stay face down in the <b>boneyard</b>.',
    '<b>Start.</b> Whoever holds the highest double (6–6, then 5–5, and so on) goes first and can play any tile.',
    '<b>Match an end.</b> On your turn, add one tile to either open end of the line. The touching numbers must match: a 4 goes next to a 4. Doubles sit crosswise.',
    '<b>Stuck?</b> Tap Draw to take tiles from the boneyard until one fits. If the boneyard is empty, you pass.',
    "<b>Win the round.</b> Play your last tile and you score every dot left in your opponent's hand.",
    "<b>Blocked.</b> If neither player can move, whoever holds fewer dots wins and scores the other player's dots.",
    '<b>Win the match.</b> First to the target score (100 unless you change it) wins.',
  ],
  rulesTip:
    'Tiles you can play glow and lift up. If a tile fits both ends, pick which number to play it on. Each number has its own pip colour, so matches are easy to spot. In 2-player mode, pass the phone between turns.',

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    const people = seats.filter((seat) => seat.kind === 'human').length;
    const solo = people === 1; // one person against the computer: the screen says "You" and "your"
    const duo = people === 2; // two people share the phone, so each turn starts behind a card
    const isCpu = (seat) => seats[seat].kind === 'cpu';
    const name = (seat) => (demo ? ['Blue', 'Red'][seat] : seats[seat].name);
    const colour = (seat) => seats[seat].color;
    const target = TARGETS[opts.target];

    let hands = [[], []];
    let bone = []; // the boneyard
    let line = []; // the line of play
    let turn = 0;
    const score = [0, 0];
    // 'play', 'handoff' while the phone changes hands, 'round' when a round is over, 'over' when the match is.
    let phase = 'play';
    let passes = 0; // turns passed in a row. Two block the round.
    let last = ''; // the end the newest tile went on: 'L', 'R', or '' before the first
    let note = ''; // what just happened, shown under the status
    let drawn = 0; // tiles drawn this turn
    let ended = null; // how the round ended, while its card is up: { winner, points, blocked }
    let picked = -1; // a tile that fits both ends, waiting for the player to choose one
    let stopTurn = () => {}; // cancels the computer's next step

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><b></b><span></span></div>
        <div class="sc"><b class="left"></b><span>Boneyard</span></div>
        <div class="sc"><b></b><span></span></div>
      </div>
      <div class="theirs"></div>
      <div class="felt"><svg role="img"></svg></div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint"></p>
      <div class="moves"></div>
      <div class="hand"></div>`;
    const [chip0, chipBone, chip1] = root.querySelectorAll('.sc');
    const chips = [chip0, chip1];
    const theirs = root.querySelector('.theirs');
    const felt = root.querySelector('.felt');
    const table = felt.firstChild;
    const status = root.querySelector('.status');
    const hint = root.querySelector('.hint');
    const moves = root.querySelector('.moves');
    const hand = root.querySelector('.hand');
    chips.forEach((chip, seat) => {
      chip.firstChild.style.color = colour(seat);
      chip.lastChild.textContent = name(seat);
    });

    /** Draws the line of play, as large as fits. A long line turns back on itself like a snake. */
    const drawLine = () => {
      const W = felt.clientWidth;
      const H = felt.clientHeight;
      if (!W || !H) return;
      table.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const n = line.length;
      if (!n) {
        table.innerHTML =
          phase === 'play' && !isCpu(turn)
            ? `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" dominant-baseline="middle" fill="rgba(255,255,255,.7)" font-family="Rubik,system-ui" font-size="16" font-weight="700">Play any tile to start</text>`
            : '';
        return;
      }
      // A double sits crosswise and takes one unit of the row. Any other tile takes two.
      const widths = line.map((tile) => (tile[0] === tile[1] ? 1 : 2));
      const total = widths.reduce((a, b) => a + b, 0);
      const pad = 18;
      const ROW = 2.3; // the height of a row, in units
      // Try each row length, and take the fewest rows among those whose tiles are nearly as large as the largest.
      const layouts = [];
      for (let perRow = 4; perRow <= 32; perRow++) {
        let rows = 1;
        let used = 0;
        for (const w of widths) {
          if (used + w > perRow) {
            rows++;
            used = 0;
          }
          used += w;
        }
        layouts.push({ perRow, rows, u: Math.min((W - 2 * pad) / (rows === 1 ? total : perRow), (H - 2 * pad) / (rows * ROW), 46) });
      }
      const largest = Math.max(...layouts.map((layout) => layout.u));
      let best = null;
      for (const layout of layouts) {
        if (layout.u >= largest * 0.85 && (!best || layout.rows < best.rows || (layout.rows === best.rows && layout.u > best.u))) best = layout;
      }
      const { perRow, u, rows } = best;
      const inRows = [[]];
      let used = 0;
      line.forEach((tile, i) => {
        if (used + widths[i] > perRow) {
          inRows.push([]);
          used = 0;
        }
        inRows[inRows.length - 1].push(i);
        used += widths[i];
      });
      const across = rows === 1 ? total : perRow;
      const x0 = (W - across * u) / 2;
      const y0 = (H - rows * ROW * u) / 2;
      const newest = last === 'L' ? 0 : n - 1;
      let out = '';
      inRows.forEach((row, r) => {
        const y = y0 + r * ROW * u;
        const leftward = r % 2 === 1; // every second row runs right to left
        let x = leftward ? x0 + across * u : x0;
        for (const i of row) {
          const tile = line[i];
          const w = widths[i] * u;
          if (leftward) x -= w;
          let ring = i === newest ? '#ffd23f' : '';
          // While a tile waits for its end to be chosen, each open end wears its number's colour.
          if (picked >= 0 && i === 0) ring = END[line[0][0]];
          if (picked >= 0 && i === n - 1) ring = END[line[n - 1][1]];
          out +=
            tile[0] === tile[1]
              ? tileSvg(tile[0], tile[1], x, y + ((ROW - 2) * u) / 2, u, true, ring)
              : tileSvg(leftward ? tile[1] : tile[0], leftward ? tile[0] : tile[1], x, y + ((ROW - 1) * u) / 2, u, false, ring);
          if (!leftward) x += w;
        }
      });
      table.innerHTML = out;
    };

    /** Makes the screen match the state. */
    const draw = () => {
      // The hand at the bottom is the first seat's, or with two people, that of whoever is to play.
      const bottom = duo ? turn : 0;
      const top = 1 - bottom;
      const playing = phase === 'play';
      const mine = playing && !isCpu(turn) && turn === bottom;
      const stuck = mine && !canPlay(line, hands[bottom]);

      chips.forEach((chip, seat) => {
        chip.firstChild.textContent = score[seat];
        chip.classList.toggle('on', playing && turn === seat);
      });
      chipBone.firstChild.textContent = bone.length;
      const held = hands[top].length;
      theirs.innerHTML = `<span>${name(top)} · ${held} tile${held === 1 ? '' : 's'}</span>` + `<i style="background:${colour(top)}"></i>`.repeat(held);

      const mineNow = hands[bottom];
      const perRow = Math.min(Math.max(mineNow.length, 1), 9);
      hand.style.setProperty('--tile', `${Math.max(28, Math.min(46, Math.floor(((hand.clientWidth || 340) + 6) / perRow) - 6))}px`);
      hand.innerHTML =
        phase === 'handoff'
          ? mineNow.map(() => `<span class="tile">${faceDown(colour(bottom))}</span>`).join('')
          : mineNow
              .map((tile, i) => {
                const fits = mine && sides(line, tile).length > 0;
                return `<button class="tile${mine ? (fits ? ' fits' : ' dull') : ''}${i === picked ? ' picked' : ''}" data-i="${i}" aria-label="Tile ${tile[0]} and ${tile[1]}${fits ? ', playable' : ''}">${faceUp(tile)}</button>`;
              })
              .join('');

      let buttons = '';
      if (mine && picked >= 0) {
        const ends = [line[0][0], line[line.length - 1][1]];
        buttons = ['L', 'R'].map((side, i) => `<button class="act" data-side="${side}" style="background:${END[ends[i]]};color:#2a1a10">Play on the ${ends[i]}</button>`).join('');
      } else if (stuck) {
        buttons = bone.length ? `<button class="act" data-act="draw">Draw a tile (${bone.length} left)</button>` : `<button class="act plain" data-act="pass">Pass</button>`;
      }
      moves.innerHTML = buttons;

      let text;
      let background = colour(turn);
      if (phase === 'round' || phase === 'over') {
        text = 'Round over';
        background = '#ff7a1a';
      } else if (phase === 'handoff') {
        text = 'Pass the phone';
      } else if (isCpu(turn)) {
        text = demo ? `${name(turn)}'s turn` : 'CPU is thinking…';
      } else {
        text = solo ? 'Your turn' : `${name(turn)}'s turn`;
      }
      status.textContent = text;
      status.style.background = background;
      hint.textContent =
        mine && picked >= 0 ? 'This tile fits both ends. Pick a number.' : stuck ? (bone.length ? 'No tile fits. Draw from the boneyard.' : 'No tile fits and the boneyard is empty.') : note;
      // The line in words, end to end, for a player who cannot see it.
      table.setAttribute('aria-label', `Line of play: ${line.map((tile) => tile.join('–')).join(', ') || 'empty'}`);
      drawLine();
    };

    /** What the card at the end of a round says. */
    const card = ({ winner, points, blocked }) => {
      const loser = 1 - winner;
      const you = winner >= 0 && solo && !isCpu(winner);
      const what = phase === 'over' ? 'match' : 'round';
      return {
        title: winner < 0 ? "Blocked: it's a tie" : solo ? (you ? `You win the ${what}!` : `CPU wins the ${what}`) : `${name(winner)} wins the ${what}!`,
        color: winner < 0 ? '#ff6a13' : colour(winner),
        text: blocked ? 'Nobody could move, so the hand with fewer dots wins.' : `Domino! ${name(winner)} played the last tile.`,
        points:
          winner < 0 ? 'Both hands had the same dots. No points this round.' : `+${points} points: the dots left in ${solo && !isCpu(loser) ? 'your' : `${name(loser)}'s`} hand`,
        picture: winner < 0 ? '' : hands[loser].map((tile) => faceUp(tile, ' width="24" height="48"')).join(''),
        score: `${name(0)} ${score[0]} · ${name(1)} ${score[1]} · playing to ${target}`,
      };
    };

    const startTurn = () => {
      stopTurn();
      if (phase === 'handoff') {
        ctx.ui.pass({ name: name(turn), color: colour(turn) }, () => {
          phase = 'play';
          draw();
          startTurn();
        });
      } else if (phase === 'play' && isCpu(turn)) {
        stopTurn = ctx.time.after(demo ? 850 : 700, cpuTurn);
      }
    };

    const newRound = () => {
      stopTurn();
      ({ hands, bone } = deal());
      line = [];
      picked = -1;
      passes = 0;
      last = '';
      drawn = 0;
      ended = null;
      turn = opener(hands);
      const you = solo && !isCpu(turn);
      note = `${name(turn)} ${you ? 'hold' : 'holds'} the highest tile and ${you ? 'go' : 'goes'} first`;
      phase = duo ? 'handoff' : 'play';
      draw();
      ctx.changed();
      startTurn();
    };

    const nextTurn = () => {
      turn = 1 - turn;
      picked = -1;
      drawn = 0;
      phase = duo ? 'handoff' : 'play';
      draw();
      ctx.changed();
      startTurn();
    };

    /** `out` is the seat that played its last tile, or -1 when nobody can move. */
    const endRound = (out) => {
      stopTurn();
      const { winner, points } = settle(hands, out);
      if (winner >= 0 && !demo) score[winner] += points;
      phase = winner >= 0 && !demo && score[winner] >= target ? 'over' : 'round';
      ended = { winner, points, blocked: out < 0 };
      draw();
      ctx.changed();
      if (demo) {
        // A finished round stays up for a moment.
        stopTurn = ctx.time.after(2400, newRound);
        return;
      }
      if (phase === 'over') ctx.end(card(ended));
      else ctx.round(card(ended), newRound);
      if (winner < 0) return;
      if (duo || !isCpu(winner)) {
        ctx.fx.confetti();
        ctx.haptic([40, 40, 80]);
        [523, 659, 784, 1046].forEach((pitch, k) => ctx.audio.tone(pitch, 0.18, 'square', 0.09, 0, 0.1 + k * 0.09));
      } else {
        [392, 330, 262].forEach((pitch, k) => ctx.audio.tone(pitch, 0.25, 'triangle', 0.11, 0, 0.1 + k * 0.14));
      }
    };

    const playTile = (index, side) => {
      const seat = turn;
      const [tile] = hands[seat].splice(index, 1);
      lay(line, tile, side);
      last = side;
      passes = 0;
      picked = -1;
      note = `${name(seat)}${drawn ? ` drew ${drawn} and` : ''} played ${tile[0]}–${tile[1]}`;
      ctx.audio.tone(260 + 30 * (tile[0] + tile[1]), 0.07, 'triangle', 0.13);
      ctx.audio.tone(160, 0.05, 'square', 0.05, 0, 0.03);
      ctx.haptic(10);
      if (hands[seat].length) nextTurn();
      else endRound(seat);
    };

    const drawTile = (seat) => {
      hands[seat].push(bone.pop());
      drawn++;
      ctx.audio.tone(520, 0.07, 'sine', 0.08, 760);
    };

    const pass = (seat) => {
      passes++;
      note = `${name(seat)}${drawn ? ` drew ${drawn} and` : ''} passed (no moves)`;
      ctx.audio.tone(220, 0.12, 'triangle', 0.07, 160);
      if (passes >= 2) endRound(-1);
      else nextTurn();
    };

    /** One step for the computer: play a tile, or draw one and come back, or pass. */
    const cpuTurn = () => {
      if (phase !== 'play' || !isCpu(turn)) return;
      const seat = turn;
      const pick = choose(line, hands[seat], demo ? 1 : opts.level);
      if (pick) return playTile(pick.index, pick.side);
      if (!bone.length) return pass(seat);
      drawTile(seat);
      note = `${name(seat)} is drawing…`;
      draw();
      ctx.changed();
      stopTurn = ctx.time.after(demo ? 480 : 430, cpuTurn);
    };

    ctx.on(hand, 'click', (event) => {
      const button = event.target.closest('button.tile');
      if (!button || phase !== 'play' || isCpu(turn)) return;
      const index = Number(button.dataset.i);
      const fits = sides(line, hands[turn][index]);
      if (!fits.length) {
        // Start the shake over, even if it is already running.
        button.classList.remove('wrong');
        button.getBoundingClientRect();
        button.classList.add('wrong');
        ctx.audio.tone(140, 0.08, 'square', 0.05);
      } else if (fits.length === 1) {
        playTile(index, fits[0]);
      } else {
        picked = picked === index ? -1 : index;
        draw();
      }
    });
    ctx.on(moves, 'click', (event) => {
      const button = event.target.closest('button');
      if (!button || phase !== 'play' || isCpu(turn)) return;
      if (button.dataset.side && picked >= 0) {
        playTile(picked, button.dataset.side);
      } else if (button.dataset.act === 'draw') {
        drawTile(turn);
        draw();
        ctx.changed();
      } else if (button.dataset.act === 'pass') {
        pass(turn);
      }
    });
    // The line is drawn to fit the table, and the hand to fit the screen's width.
    ctx.onResize(drawLine, felt);
    let wide = 0;
    ctx.onResize(({ width }) => {
      if (width !== wide) draw();
      wide = width;
    });

    if (ctx.saved) {
      // A copy, because the shell keeps the one it handed over.
      const kept = JSON.parse(JSON.stringify(ctx.saved));
      ({ hands, bone, line, turn, phase, passes, last, note, drawn, ended } = kept);
      score.splice(0, 2, ...kept.score);
      // A hand that was face up when two people left the game is face down when they come back.
      if (phase === 'play' && duo) phase = 'handoff';
      draw();
      if (phase === 'round') ctx.round(card(ended), newRound);
      else startTurn();
    } else {
      newRound();
    }

    return {
      // A finished match is not one to come back to.
      save: () => (phase === 'over' ? null : { hands, bone, line, turn, score, phase, passes, last, note, drawn, ended }),
    };
  },
};
