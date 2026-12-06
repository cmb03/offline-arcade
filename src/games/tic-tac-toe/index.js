// Tic Tac Toe: the screen and the turn flow. The rules and the computer
// player are in engine.js. The shell draws the menu and the top bar from
// what this file declares.
import css from './style.css';
import { choose, other, play, start, winner } from './engine.js';

const MARKS = ['X', 'O'];
const DRAW = {
  X: '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="stroke edge" pathLength="100" d="M25 25L75 75"/><path class="stroke edge second" pathLength="100" d="M75 25L25 75"/><path class="stroke ink" pathLength="100" d="M25 25L75 75"/><path class="stroke ink second" pathLength="100" d="M75 25L25 75"/></svg>',
  O: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="stroke edge" pathLength="100" cx="50" cy="50" r="27"/><circle class="stroke ink" pathLength="100" cx="50" cy="50" r="27"/></svg>',
};

export default {
  css,
  tagline: 'Three in a row wins.',
  sides: [
    { name: 'X', color: '#1f6fff' },
    { name: 'O', color: '#ff2d55' },
  ],
  options: [
    { key: 'level', label: 'CPU level', values: ['Easy', 'Smart', 'Unbeatable'], def: 1, wide: true },
    { key: 'vanish', label: 'Vanish', values: ['Off', 'On'], def: 0, rule: true },
  ],
  tips: [
    'Vanish mode: you only keep your 3 newest marks. Your oldest one fades, then disappears when you play again. No more draws!',
    'Tapped the wrong square? Hit Undo at the top.',
  ],

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    const vanish = !!opts.vanish;
    // seats[0] plays X.
    const seat = (mark) => seats[MARKS.indexOf(mark)];
    const isCpu = (mark) => seat(mark).kind === 'cpu';
    // One person against the computer: the screen says "You" and "Your".
    const solo = seats.filter((s) => s.kind === 'human').length === 1;

    let position = start();
    const moves = []; // the squares played this round, in order
    const tally = [0, 0, 0]; // rounds won by X, by O, and drawn, since the menu's start button
    let starter = 'O'; // who moves first this round. It swaps every round.
    let turn = 'X';
    let win = null; // { mark, line } once someone has three in a line
    let over = false;
    let thinking = false;
    let stopTurn = () => {}; // cancels the computer's move

    const mover = (index) => (index % 2 ? other(starter) : starter);
    /** Adds a finished round to the score: 0 for X, 1 for O, 2 for a draw. A demo keeps no score. */
    const count = (index) => {
      if (!demo) tally[index]++;
    };

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><b></b><span></span></div>
        <div class="sc"><b class="draws"></b><span>Draws</span></div>
        <div class="sc"><b></b><span></span></div>
      </div>
      <div class="tray"><div class="squares">${'<button class="square" data-v=""></button>'.repeat(9)}
        <svg class="strike" viewBox="0 0 300 300" aria-hidden="true"><line class="edge" pathLength="100"/><line class="ink" pathLength="100"/></svg>
      </div></div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint"></p>`;
    const [chipX, chipDraws, chipO] = root.querySelectorAll('.sc');
    const chips = [chipX, chipO];
    const tray = root.querySelector('.tray');
    const squares = [...root.querySelectorAll('.square')];
    const strike = root.querySelector('.strike');
    const status = root.querySelector('.status');
    const hint = root.querySelector('.hint');
    chips.forEach((chip, i) => {
      chip.firstChild.style.color = seats[i].color;
      chip.lastChild.textContent = seats[i].name;
    });

    /** Makes the screen match the state. */
    const draw = () => {
      const { board, queue } = position;
      // In Vanish mode, the mark that goes when this player plays again.
      const fading = vanish && !over && queue[turn].length === 3 ? queue[turn][0] : -1;
      squares.forEach((square, i) => {
        const mark = board[i];
        if (square.dataset.v !== mark) {
          square.dataset.v = mark;
          if (mark) {
            square.classList.remove('popping');
            square.innerHTML = DRAW[mark];
            square.classList.add('fresh');
            square.classList.toggle('by-x', mark === 'X');
            square.classList.toggle('by-o', mark === 'O');
          } else if (!square.classList.contains('popping')) {
            square.innerHTML = '';
            square.classList.remove('by-x', 'by-o', 'fresh');
          }
        }
        square.classList.toggle('fading', i === fading);
        square.classList.toggle('won', !!win && win.line.includes(i));
        square.setAttribute('aria-label', `Square ${i + 1}${mark ? `, ${mark}` : ', empty'}`);
      });
      chips.forEach((chip, i) => {
        chip.firstChild.textContent = tally[i];
        chip.classList.toggle('on', !over && turn === MARKS[i]);
      });
      chipDraws.firstChild.textContent = tally[2];

      let text;
      let colour = seat(turn).color;
      if (win) {
        text = solo && !isCpu(win.mark) ? 'You win!' : `${seat(win.mark).name} wins!`;
        colour = seat(win.mark).color;
      } else if (over) {
        text = 'Draw!';
        colour = '#ffd23f';
      } else if (thinking) {
        text = `${seat(turn).name} is thinking…`;
      } else {
        text = solo ? 'Your turn' : `${seat(turn).name}'s turn`;
      }
      status.textContent = text;
      status.style.background = colour;
      status.style.color = over && !win ? '#2a1a10' : '#fff';

      if (over) hint.textContent = 'Tap the board for the next round';
      else if (fading < 0) hint.textContent = '';
      else hint.textContent = solo && !isCpu(turn) ? 'Your faded mark vanishes when you play' : `${seat(turn).name}'s faded mark vanishes on this move`;
    };

    /** Strikes a line through three squares, from a little before the first to a little past the last. */
    const strikeThrough = (line) => {
      const centre = (i) => [(i % 3) * 100 + 50, ((i / 3) | 0) * 100 + 50];
      const from = centre(line[0]);
      const to = centre(line[2]);
      const dx = (to[0] - from[0]) * 0.2;
      const dy = (to[1] - from[1]) * 0.2;
      for (const part of strike.children) {
        part.setAttribute('x1', from[0] - dx);
        part.setAttribute('y1', from[1] - dy);
        part.setAttribute('x2', to[0] + dx);
        part.setAttribute('y2', to[1] + dy);
      }
      again(strike, 'drawn');
    };
    /** Starts a CSS animation over, even if it is already running. */
    const again = (el, name) => {
      el.classList.remove(name);
      el.getBoundingClientRect();
      el.classList.add(name);
    };

    /** A vanished mark pops, and its square is emptied when the pop is done. */
    const pop = (i) => {
      const square = squares[i];
      square.classList.remove('fading');
      square.classList.add('popping');
      square.dataset.v = '';
      ctx.time.after(320, () => {
        if (square.dataset.v) return;
        square.innerHTML = '';
        square.classList.remove('popping', 'by-x', 'by-o', 'fresh');
      });
    };

    const cpuTurn = () => {
      thinking = true;
      draw();
      stopTurn();
      stopTurn = ctx.time.after(480, () => {
        thinking = false;
        if (!over) place(choose(position, turn, opts.level, vanish));
      });
    };

    const newRound = () => {
      stopTurn();
      thinking = false;
      position = start();
      moves.length = 0;
      starter = other(starter);
      turn = starter;
      over = false;
      win = null;
      strike.classList.remove('drawn');
      draw();
      ctx.changed();
      if (!demo && isCpu(turn)) cpuTurn();
    };

    const place = (i) => {
      if (over || position.board[i]) return;
      const mark = turn;
      const { board, queue, gone } = play(position, i, mark, vanish);
      position = { board, queue };
      moves.push(i);
      ctx.audio.tone(mark === 'X' ? 620 : 430, 0.1, 'triangle', 0.13);
      ctx.haptic(12);
      if (gone >= 0) {
        pop(gone);
        ctx.audio.tone(950, 0.2, 'sine', 0.05, 260, 0.05);
      }

      win = winner(board);
      if (win) {
        over = true;
        count(MARKS.indexOf(mark));
        draw();
        strikeThrough(win.line);
        ctx.changed();
        if (demo) return;
        if (!solo || !isCpu(mark)) {
          ctx.fx.confetti();
          ctx.haptic([40, 40, 80]);
          [523, 659, 784, 1046].forEach((note, k) => ctx.audio.tone(note, 0.18, 'square', 0.09, 0, 0.15 + k * 0.09));
        } else {
          again(tray, 'shake');
          [392, 330, 262].forEach((note, k) => ctx.audio.tone(note, 0.25, 'triangle', 0.11, 0, 0.15 + k * 0.14));
        }
        return;
      }
      if (!board.includes('')) {
        over = true;
        count(2);
        draw();
        ctx.changed();
        if (!demo) {
          again(tray, 'shake');
          ctx.audio.tone(330, 0.18, 'square', 0.07, 0, 0.1);
          ctx.audio.tone(330, 0.18, 'square', 0.07, 0, 0.32);
        }
        return;
      }
      turn = other(mark);
      draw();
      ctx.changed();
      if (!demo && isCpu(turn)) cpuTurn();
    };

    /** Plays a list of squares from an empty board. This is how a saved round and Undo get the position back. */
    const replay = (list) => {
      position = start();
      moves.length = 0;
      turn = starter;
      win = null;
      for (const i of list) {
        const { board, queue } = play(position, i, turn, vanish);
        position = { board, queue };
        moves.push(i);
        win = winner(board);
        if (!win) turn = other(turn);
      }
      over = !!win || !position.board.includes('');
    };

    /** Takes back moves until it is a person's turn again. */
    const undo = () => {
      if (demo || !moves.length) return;
      stopTurn();
      thinking = false;
      if (over) tally[win ? MARKS.indexOf(win.mark) : 2]--;
      const kept = moves.slice(0, -1);
      while (kept.length && isCpu(mover(kept.length))) kept.pop();
      replay(kept);
      strike.classList.remove('drawn');
      draw();
      ctx.audio.tone(520, 0.12, 'triangle', 0.08, 260);
      ctx.changed();
      if (isCpu(turn) && !over) cpuTurn();
    };

    ctx.on(root.querySelector('.squares'), 'click', (event) => {
      if (demo) return;
      if (over) return newRound();
      const square = event.target.closest('.square');
      if (!square || thinking || isCpu(turn)) return;
      place(squares.indexOf(square));
    });

    if (ctx.saved) {
      starter = ctx.saved.starter;
      tally.splice(0, 3, ...ctx.saved.tally);
      replay(ctx.saved.moves);
      draw();
      if (win) strikeThrough(win.line);
      if (isCpu(turn) && !over) cpuTurn();
    } else {
      newRound();
    }

    if (demo) {
      // Two computer players, neither of them easy. A finished round stays up for a moment.
      const step = () => {
        if (over) newRound();
        else place(choose(position, turn, Math.random() < 0.5 ? 1 : 2, vanish));
        ctx.time.after(over ? 1700 : 750, step);
      };
      ctx.time.after(600, step);
    }

    return {
      save: () => ({ moves, starter, tally }),
      undo,
      canUndo: () => moves.some((_, index) => !isCpu(mover(index))),
    };
  },
};
