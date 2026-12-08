// Checkers: the screen and the turn flow. The rules and the computer player
// are in engine.js. The shell draws the menu, the top bar, the rules and the
// result card from what this file declares and asks for.
import css from './style.css';
import { apply, choose, count, moves, start } from './engine.js';

const SIDES = [
  { name: 'Blue', color: '#1f6fff' },
  { name: 'Red', color: '#ff2d55' },
];
/** True when list `a` begins with every square in `prefix`. */
const startsWith = (a, prefix) => prefix.every((square, k) => a[k] === square);

export default {
  css,
  tagline: 'Jump them all. Crown your kings.',
  sides: SIDES,
  options: [
    { key: 'level', label: 'CPU level', values: ['Easy', 'Medium', 'Hard'], def: 1, wide: true },
    { key: 'must', label: 'Must jump', values: ['On', 'Off'], def: 0, rule: true },
  ],
  rules: [
    '<b>Set up.</b> Each player starts with 12 pieces on the dark squares. Blue moves first.',
    '<b>Move.</b> Slide one piece diagonally forward to an empty dark square.',
    "<b>Capture.</b> Jump diagonally over an opponent's piece onto the empty square behind it to remove it. If you land where another jump is possible, keep jumping in the same turn.",
    '<b>Must jump.</b> With this on, if any capture is available you have to take one. Pieces that can capture glow.',
    '<b>Kings.</b> Reach the far row and your piece is crowned. Kings move and jump backward too. Getting crowned ends your turn.',
    "<b>Win.</b> Take all your opponent's pieces or leave them with no legal move. 80 moves in a row with no capture is a draw.",
  ],
  rulesTip: "Tap a piece to see where it can go. For a double jump, tap each landing square in turn. Undo takes back your last move, and in 1-player games the CPU's reply too.",

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    const must = opts.must === 0;
    // Blue is side 1 and red is side -1. seats[0] plays blue.
    const seat = (side) => seats[side === 1 ? 0 : 1];
    const isCpu = (side) => seat(side).kind === 'cpu';
    // One person against the computer: the screen says "You" and "Your".
    const solo = seats.filter((s) => s.kind === 'human').length === 1;

    let board = start();
    let turn = 1;
    let list = []; // the moves the side to play may make
    const history = []; // one entry for each move made: what the game was before it, and the move's path
    let last = []; // the squares the newest move passed over
    let quiet = 0; // moves in a row with nothing taken
    let selected = -1; // the square of the piece a person has picked up
    let part = null; // the squares of a run of jumps a person has made so far
    let over = false;
    let result = null; // { winner, why } once the game is over; winner is 0 for a draw
    let thinking = false;
    let note = ''; // a line about the last move, or about a tap that did nothing
    let stopTurn = () => {}; // cancels the computer's move, or the demo's next game

    const canPlay = () => !demo && !over && !thinking && !isCpu(turn);

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><b></b><span></span></div>
        <button class="sc mid">Rules</button>
        <div class="sc"><b></b><span></span></div>
      </div>
      <div class="rim"><div class="squares">${Array.from({ length: 64 }, (_, i) => `<button class="sq${((i >> 3) + (i & 7)) % 2 ? ' dark"' : '" tabindex="-1" disabled'}></button>`).join('')}</div></div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint"></p>`;
    const [chip1, , chip2] = root.querySelectorAll('.sc');
    const chips = [chip1, chip2];
    const squares = [...root.querySelectorAll('.sq')];
    const status = root.querySelector('.status');
    const hint = root.querySelector('.hint');
    chips.forEach((chip, i) => {
      chip.firstChild.style.color = seats[i].color;
      chip.lastChild.textContent = seats[i].name;
    });

    /** What the status line says about a finished game. */
    const verdict = (winner) => (!winner ? 'Draw' : !solo ? `${seat(winner).name} wins!` : isCpu(winner) ? `${seat(winner).name} wins` : 'You win!');

    /** Makes the screen match the state. */
    const draw = () => {
      // A run of jumps half made is shown as far as it has got: the piece
      // stands where it landed, and what it has taken is faded.
      const shown = board.slice();
      let taken = [];
      let landed = -1;
      if (part) {
        const run = list.find((move) => startsWith(move.path, part));
        landed = part[part.length - 1];
        shown[landed] = shown[part[0]];
        shown[part[0]] = 0;
        taken = run.caps.slice(0, part.length - 1);
      }
      const open = canPlay();
      const forced = open && !part && list.length && list[0].caps.length && must;
      const movable = new Set(list.map((move) => move.path[0]));
      let targets = [];
      if (open && part) targets = list.filter((move) => startsWith(move.path, part)).map((move) => move.path[part.length]);
      else if (open && selected >= 0) targets = list.filter((move) => move.path[0] === selected).map((move) => move.path[1]);

      squares.forEach((square, i) => {
        const piece = shown[i];
        square.classList.toggle('trail', last.includes(i));
        square.classList.toggle('to', targets.includes(i));
        const colour = piece > 0 ? 'blue' : 'red';
        const king = Math.abs(piece) === 2;
        square.setAttribute('aria-label', `Row ${8 - (i >> 3)}, column ${(i & 7) + 1}${piece ? `, ${colour}${king ? ' king' : ''}` : ''}`);
        square.innerHTML = piece
          ? `<span class="piece ${colour}${king ? ' king' : ''}${i === selected || i === landed ? ' picked' : ''}${forced && movable.has(i) ? ' can' : ''}${taken.includes(i) ? ' gone' : ''}"></span>`
          : '';
      });
      chips.forEach((chip, i) => {
        const side = i ? -1 : 1;
        chip.firstChild.textContent = count(board, side);
        chip.classList.toggle('on', !over && turn === side);
      });

      let text;
      let colour = seat(turn).color;
      if (over && result) {
        text = verdict(result.winner);
        colour = result.winner ? seat(result.winner).color : '#ff7a1a';
      } else if (part) {
        text = 'Keep jumping!';
      } else if (isCpu(turn)) {
        text = demo ? `${seat(turn).name}'s turn` : `${seat(turn).name} is thinking…`;
      } else {
        text = solo ? 'Your turn' : `${seat(turn).name}'s turn`;
      }
      status.textContent = text;
      status.style.background = colour;

      if (over) hint.textContent = 'Undo takes back the last move, or tap Menu for a new game.';
      else if (part) hint.textContent = 'Tap the next landing square.';
      else if (forced && selected < 0) hint.textContent = 'A jump is available, so you have to take it.';
      else hint.textContent = note;
    };

    /** If the computer is to move, lets it think for a moment and then play. */
    const next = () => {
      if (over || !isCpu(turn)) return;
      thinking = true;
      draw();
      stopTurn = ctx.time.after(demo ? 650 : 450, () => {
        thinking = false;
        // The demo's two players are not very good, so its games move along.
        const move = choose(board, turn, demo ? (Math.random() < 0.5 ? 0 : 1) : opts.level, must);
        if (move) commit(move);
      });
    };

    const newGame = () => {
      stopTurn();
      board = start();
      turn = 1;
      history.length = 0;
      last = [];
      quiet = 0;
      selected = -1;
      part = null;
      over = thinking = false;
      result = null;
      note = '';
      list = moves(board, turn, must);
      draw();
      ctx.changed();
      next();
    };

    /** Puts a move on the board without sound or ceremony, and says whether the game goes on. */
    const advance = (move) => {
      history.push({ board, turn, quiet, last, path: move.path });
      const mover = seat(turn).name;
      const took = move.caps.length;
      board = apply(board, move);
      last = move.path;
      quiet = took ? 0 : quiet + 1;
      selected = -1;
      part = null;
      note = took ? `${mover} captured ${took} piece${took > 1 ? 's' : ''}${move.crown ? ' and got crowned' : ''}` : move.crown ? `${mover} got a king!` : '';
      turn = -turn;
      list = moves(board, turn, must);
      if (!list.length) result = { winner: -turn, why: count(board, turn) ? 'moves' : 'pieces' };
      else if (quiet >= 80) result = { winner: 0, why: 'quiet' };
      over = !!result;
    };

    /** Tells the shell the game is over, and plays it out. */
    const finish = () => {
      const { winner, why } = result;
      const loser = winner ? seat(-winner) : null;
      const who = loser && (solo && !isCpu(-winner) ? 'You have' : `${loser.name} has`);
      ctx.end({
        title: verdict(winner),
        // A draw keeps the card's own orange.
        color: winner ? seat(winner).color : null,
        text: why === 'quiet' ? '80 moves in a row with no capture.' : `${who} no ${why === 'pieces' ? 'pieces' : 'legal moves'} left.`,
        look: 'See the board',
      });
      if (winner && (!solo || !isCpu(winner))) {
        ctx.fx.confetti();
        ctx.haptic([40, 40, 80]);
        [523, 659, 784, 1046].forEach((tone, k) => ctx.audio.tone(tone, 0.18, 'square', 0.09, 0, 0.1 + k * 0.09));
      } else if (winner) {
        [392, 330, 262].forEach((tone, k) => ctx.audio.tone(tone, 0.25, 'triangle', 0.11, 0, 0.1 + k * 0.14));
      }
    };

    const commit = (move) => {
      const took = move.caps.length;
      advance(move);
      ctx.audio.tone(took ? 300 : 520, 0.08, 'triangle', 0.12);
      if (took) ctx.audio.tone(190, 0.1, 'square', 0.06, 0, 0.05);
      if (move.crown) [660, 880, 1100].forEach((tone, k) => ctx.audio.tone(tone, 0.1, 'square', 0.07, 0, 0.1 + k * 0.07));
      ctx.haptic(took ? 25 : 10);
      // A demo that goes on too long is stopped where it stands.
      const stale = demo && !over && history.length > 160;
      if (stale) over = true;
      draw();
      ctx.changed();
      if (demo) {
        // A demo that has stopped starts again after a pause.
        if (over) stopTurn = ctx.time.after(stale ? 1200 : 1800, newGame);
        else next();
      } else if (over) {
        finish();
      } else {
        next();
      }
    };

    /** Takes back a half-made run of jumps, or else moves until it is a person's turn again. */
    const undo = () => {
      if (demo) return;
      stopTurn();
      thinking = false;
      if (part) {
        part = null;
        draw();
        ctx.changed();
        return;
      }
      if (!history.length) return;
      let before = history.pop();
      while (isCpu(before.turn) && history.length) before = history.pop();
      ({ board, turn, quiet, last } = before);
      selected = -1;
      over = false;
      result = null;
      note = '';
      list = moves(board, turn, must);
      draw();
      // Undo always stops on a person's turn, so the computer has nothing to do.
      ctx.audio.tone(520, 0.12, 'triangle', 0.08, 260);
      ctx.changed();
    };

    /** A person has tapped as far as `path`. Makes the move if that is all of it; otherwise waits for the next landing square. */
    const stepTo = (path, runs) => {
      const whole = runs.find((move) => move.path.length === path.length);
      if (whole) return commit(whole);
      part = path;
      selected = -1;
      ctx.audio.tone(420, 0.06, 'triangle', 0.1);
      draw();
      ctx.changed();
    };

    const tap = (i) => {
      if (!canPlay()) return;
      if (part) {
        const runs = list.filter((move) => startsWith(move.path, part) && move.path[part.length] === i);
        if (runs.length) stepTo(part.concat(i), runs);
        return;
      }
      if (board[i] * turn > 0) {
        if (list.some((move) => move.path[0] === i)) {
          selected = selected === i ? -1 : i;
          note = '';
          ctx.audio.tone(700, 0.04, 'square', 0.04);
        } else {
          selected = -1;
          note = "That piece can't move right now.";
        }
        return draw();
      }
      if (selected >= 0) {
        const runs = list.filter((move) => move.path[0] === selected && move.path[1] === i);
        if (runs.length) return stepTo([selected, i], runs);
      }
      selected = -1;
      draw();
    };

    ctx.on(root.querySelector('.squares'), 'click', (event) => {
      const square = event.target.closest('.sq');
      if (square) tap(squares.indexOf(square));
    });
    ctx.on(root.querySelector('.mid'), 'click', () => ctx.rules());

    if (ctx.saved) {
      // Play the saved moves again to get the game back.
      list = moves(board, turn, must);
      for (const path of ctx.saved.moves) {
        const move = list.find((candidate) => candidate.path.join() === path.join());
        if (!move) break;
        advance(move);
      }
      // A run of jumps half made, or a piece picked up, is put back as it was.
      if (!over && ctx.saved.part && list.some((move) => startsWith(move.path, ctx.saved.part))) part = ctx.saved.part;
      else if (!over && list.some((move) => move.path[0] === ctx.saved.selected)) selected = ctx.saved.selected;
      draw();
      next();
    } else {
      newGame();
    }

    return {
      // A finished game leaves nothing to come back to.
      save: () => (over ? null : { moves: history.map((entry) => entry.path), part, selected }),
      undo,
      // A run of jumps cannot be half made before a person has moved, so this covers that too.
      canUndo: () => history.some((entry) => !isCpu(entry.turn)),
    };
  },
};
