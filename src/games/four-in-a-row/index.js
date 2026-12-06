// Four in a Row: the screen and the turn flow. The rules and the computer
// player are in engine.js. The shell draws the menu, the top bar and the
// rules from what this file declares.
import css from './style.css';
import { choose, drop, lineAt, undrop } from './engine.js';

const CELLS = 42;
const SIDES = [
  { name: 'Blue', color: '#1f6fff' },
  { name: 'Red', color: '#ff2d55' },
];

export default {
  css,
  tagline: 'Drop four in a row to win.',
  sides: SIDES,
  options: [{ key: 'level', label: 'CPU level', values: ['Easy', 'Medium', 'Hard'], def: 1, wide: true }],
  rules: [
    '<b>Drop.</b> Take turns dropping one disc into any of the 7 columns. It falls to the lowest empty spot.',
    '<b>Line up four.</b> The first to get four of their discs in a line wins: across, up and down, or diagonally.',
    "<b>Draw.</b> If all 42 spots fill up with no line of four, it's a draw.",
    '<b>Take turns starting.</b> Whoever went second last game goes first in the next one.',
  ],
  rulesTip:
    "Tap anywhere in a column to drop a disc there. Watch out for traps where your opponent has two ways to win at once. Undo takes back your last move, and in 1-player games the CPU's reply too.",

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    // Players are 1 and 2. seats[0] plays 1.
    const seat = (player) => seats[player - 1];
    const isCpu = (player) => seat(player).kind === 'cpu';
    // One person against the computer: the screen says "You" and "Your".
    const solo = seats.filter((s) => s.kind === 'human').length === 1;

    const board = Array(CELLS).fill(0);
    const heights = Array(7).fill(0);
    const moves = []; // the columns played this game, in order
    const tally = [0, 0]; // games won since the menu's start button
    let starter = 2; // who moves first this game. It swaps every game.
    let turn = 1;
    let win = null; // { player, cells } once someone has four in a line
    let over = false;
    let thinking = false;
    let last = -1; // the slot the newest disc is in
    let stopTurn = () => {}; // cancels the computer's move, or the demo's next game
    let stopGlow = () => {}; // cancels the glow on a winning line

    const mover = (index) => (index % 2 ? 3 - starter : starter);
    const canPlay = () => !demo && !over && !thinking && !isCpu(turn);

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><b></b><span></span></div>
        <button class="sc mid">Rules</button>
        <div class="sc"><b></b><span></span></div>
      </div>
      <div class="rack"><div class="slots">${'<button class="slot"></button>'.repeat(CELLS)}</div></div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint"></p>`;
    const [chip1, , chip2] = root.querySelectorAll('.sc');
    const chips = [chip1, chip2];
    const slots = [...root.querySelectorAll('.slot')];
    const status = root.querySelector('.status');
    const hint = root.querySelector('.hint');
    chips.forEach((chip, i) => {
      chip.firstChild.style.color = seats[i].color;
      chip.lastChild.textContent = seats[i].name;
    });

    /** Makes the screen match the state. `fall` lets the newest disc drop in. */
    const draw = (fall = true) => {
      const open = canPlay();
      slots.forEach((slot, i) => {
        const row = (i / 7) | 0;
        const col = i % 7;
        const player = board[i];
        let disc = slot.firstChild;
        if (!player && disc) disc.remove();
        if (player && !disc) {
          disc = document.createElement('span');
          disc.className = `disc p${player}`;
          disc.style.setProperty('--d', row + 1);
          slot.append(disc);
          }
        if (player) {
          disc.classList.toggle('falling', fall && i === last);
          disc.classList.toggle('glow', !fall && !!win && win.cells.includes(i));
        }
        slot.classList.toggle('next', open && !player && row === 5 - heights[col]);
        slot.setAttribute('aria-label', `Column ${col + 1}${player ? `, ${SIDES[player - 1].name.toLowerCase()}` : ''}`);
      });
      chips.forEach((chip, i) => {
        chip.firstChild.textContent = tally[i];
        chip.classList.toggle('on', !over && turn === i + 1);
      });

      let text;
      let colour = seat(turn).color;
      if (win) {
        const { name } = seat(win.player);
        text = !solo ? `${name} wins!` : isCpu(win.player) ? `${name} wins` : 'You win!';
        colour = seat(win.player).color;
      } else if (over) {
        text = 'Draw!';
        colour = '#ffd23f';
      } else if (solo) {
        text = isCpu(turn) ? `${seat(turn).name} is thinking…` : 'Your turn';
      } else {
        text = `${seat(turn).name}'s turn`;
      }
      status.textContent = text;
      status.style.background = colour;
      status.style.color = over && !win ? '#2a1a10' : '#fff';

      if (over) hint.textContent = 'Tap the board for the next game.';
      else if (moves.length) hint.textContent = '';
      else hint.textContent = solo && !isCpu(starter) ? 'You go first this game.' : `${seat(starter).name} goes first this game.`;
    };

    /** If the computer is to move, lets it think for a moment and then play. */
    const next = () => {
      if (over || !isCpu(turn)) return;
      thinking = true;
      draw();
      stopTurn = ctx.time.after(demo ? 750 : 420, () => {
        thinking = false;
        // The demo's two players are not very good, so its games are short.
        play(choose(board, heights, turn, demo ? (Math.random() < 0.5 ? 0 : 1) : opts.level));
      });
    };

    const newGame = () => {
      stopTurn();
      stopGlow();
      board.fill(0);
      heights.fill(0);
      moves.length = 0;
      over = thinking = false;
      win = null;
      last = -1;
      starter = 3 - starter;
      turn = starter;
      draw();
      ctx.changed();
      next();
    };

    const play = (col) => {
      if (over || heights[col] >= 6) return;
      const player = turn;
      const row = drop(board, heights, col, player);
      moves.push(col);
      last = row * 7 + col;
      // The lower the disc lands, the deeper the note and the later it sounds.
      ctx.audio.tone(300 - row * 15, 0.1, 'triangle', 0.14, 0, 0.14 + (row + 1) * 0.05);
      ctx.haptic(12);

      const line = lineAt(board, row, col, player);
      if (line) {
        over = true;
        win = { player, cells: line };
        if (!demo) tally[player - 1]++;
        draw();
        ctx.changed();
        stopGlow = ctx.time.after(520, () => line.forEach((i) => slots[i].firstChild.classList.add('glow')));
        if (demo) {
          stopTurn = ctx.time.after(2000, newGame);
        } else if (!solo || !isCpu(player)) {
          ctx.time.after(450, () => {
            ctx.fx.confetti();
            ctx.haptic([40, 40, 80]);
          });
          [523, 659, 784, 1046].forEach((note, i) => ctx.audio.tone(note, 0.18, 'square', 0.09, 0, 0.5 + i * 0.09));
        } else {
          [392, 330, 262].forEach((note, i) => ctx.audio.tone(note, 0.25, 'triangle', 0.11, 0, 0.5 + i * 0.14));
        }
        return;
      }
      if (moves.length === CELLS) {
        over = true;
        draw();
        ctx.changed();
        if (demo) {
          stopTurn = ctx.time.after(2000, newGame);
        } else {
          ctx.audio.tone(330, 0.18, 'square', 0.07, 0, 0.4);
          ctx.audio.tone(330, 0.18, 'square', 0.07, 0, 0.62);
        }
        return;
      }
      turn = 3 - player;
      draw();
      ctx.changed();
      next();
    };

    /** Takes back moves until it is a person's turn again. */
    const undo = () => {
      if (demo || !moves.length) return;
      stopTurn();
      stopGlow();
      thinking = false;
      if (win) tally[win.player - 1]--;
      over = false;
      win = null;
      do {
        undrop(board, heights, moves.pop());
        turn = mover(moves.length);
      } while (isCpu(turn) && moves.length);
      last = -1;
      draw(false);
      ctx.audio.tone(520, 0.12, 'triangle', 0.08, 260);
      ctx.changed();
      next();
    };

    ctx.on(root.querySelector('.slots'), 'click', (event) => {
      if (demo) return;
      if (over) return newGame();
      const slot = event.target.closest('.slot');
      if (!slot || !canPlay()) return;
      const col = slots.indexOf(slot) % 7;
      if (heights[col] >= 6) ctx.audio.tone(140, 0.08, 'square', 0.05);
      else play(col);
    });
    ctx.on(root.querySelector('.mid'), 'click', () => ctx.rules());

    if (ctx.saved) {
      // Play the saved moves again to get the board back.
      starter = turn = ctx.saved.starter;
      tally.splice(0, 2, ...ctx.saved.tally);
      for (const col of ctx.saved.moves) {
        const row = drop(board, heights, col, turn);
        moves.push(col);
        const line = lineAt(board, row, col, turn);
        if (line) win = { player: turn, cells: line };
        else turn = 3 - turn;
      }
      over = !!win || moves.length === CELLS;
      draw(false);
      next();
    } else {
      newGame();
    }

    return {
      save: () => ({ moves, starter, tally }),
      undo,
      canUndo: () => moves.some((_, index) => !isCpu(mover(index))),
    };
  },
};
