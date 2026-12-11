// Gomoku: 15x15 freestyle board UI and contract lifecycle seam.
// Portable rules and threat-scoring CPU live in engine.js.
import css from './style.css';
import {
  apply,
  CENTER,
  choose,
  count,
  evaluateOutcome,
  formatCoord,
  isLegal,
  SIZE,
  start,
} from './engine.js';

const SIDES = [
  { name: 'Black', color: '#1e293b' },
  { name: 'White', color: '#b91c1c' },
];

const STAR_POINTS = new Set([
  3 * SIZE + 3,
  3 * SIZE + 11,
  7 * SIZE + 7,
  11 * SIZE + 3,
  11 * SIZE + 11,
]);

export default {
  css,
  tagline: 'Connect five or more stones in a row on a 15×15 board.',
  sides: SIDES,
  options: [
    {
      key: 'level',
      label: 'CPU level',
      values: ['Easy', 'Medium', 'Hard'],
      def: 1,
      wide: true,
    },
    {
      key: 'confirm',
      label: 'Tap confirm',
      values: ['Off', 'On'],
      def: 0,
    },
  ],
  rules: [
    '<b>Set up.</b> Players alternate placing stones on empty intersections of the 15×15 grid. Black moves first.',
    '<b>Freestyle five.</b> The first player to form an unbroken line of <b>five or more</b> stones horizontally, vertically, or diagonally wins. Overlines (six or more) also win—there are no Renju restrictions.',
    '<b>Draw.</b> If all 225 intersections are filled with no line of five, the game is a draw.',
    '<b>Phone accuracy.</b> Enable <b>Tap confirm</b> in game options to preview a spot before placing on small screens.',
  ],
  rulesTip:
    'Watch for open threes and open fours—an open four cannot be blocked in one turn. The gold pip marks the last stone placed.',

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    const confirmTap = opts.confirm === 1;
    const seat = (side) => seats[side === 1 ? 0 : 1];
    const isCpu = (side) => seat(side).kind === 'cpu';
    const solo = seats.filter((s) => s.kind === 'human').length === 1;

    let board = start();
    let turn = 1;
    const history = [];
    let lastMove = -1;
    let winningLine = [];
    let previewIndex = -1;
    let over = false;
    let winner = 0;
    let thinking = false;
    let paused = false;
    let note = '';
    let focusIndex = CENTER;
    let stopTurn = () => {};

    const canPlay = () => !demo && !over && !thinking && !paused && !isCpu(turn);

    const buildCellsHtml = () => {
      const html = [];
      for (let i = 0; i < SIZE * SIZE; i++) {
        const row = Math.floor(i / SIZE);
        const col = i % SIZE;
        const classes = ['pt'];
        if (col === 0) classes.push('edge-l');
        if (col === SIZE - 1) classes.push('edge-r');
        if (row === 0) classes.push('edge-t');
        if (row === SIZE - 1) classes.push('edge-b');
        if (STAR_POINTS.has(i)) classes.push('hoshi');
        html.push(
          `<button type="button" class="${classes.join(' ')}" data-idx="${i}" aria-label="Intersection ${formatCoord(i)}, empty">${STAR_POINTS.has(i) ? '<span class="star" aria-hidden="true"></span>' : ''}</button>`
        );
      }
      return html.join('');
    };

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><b>0</b><span></span></div>
        <button type="button" class="sc mid">Rules</button>
        <div class="sc"><b>0</b><span></span></div>
      </div>
      <div class="rim">
        <div class="board" role="grid" aria-label="Gomoku 15 by 15 intersection board">
          ${buildCellsHtml()}
        </div>
      </div>
      <div class="confirm-bar confirm-hidden" role="region" aria-label="Confirm stone placement">
        <span class="confirm-label"></span>
        <div class="confirm-actions">
          <button type="button" class="cancel-btn">Cancel</button>
          <button type="button" class="confirm-btn">Place Stone</button>
        </div>
      </div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint" aria-live="polite"></p>`;

    const [chip1, rulesBtn, chip2] = root.querySelectorAll('.sc');
    const chips = [chip1, chip2];
    const boardEl = root.querySelector('.board');
    const points = [...root.querySelectorAll('.pt')];
    const confirmBar = root.querySelector('.confirm-bar');
    const confirmLabel = root.querySelector('.confirm-label');
    const confirmBtn = root.querySelector('.confirm-btn');
    const cancelBtn = root.querySelector('.cancel-btn');
    const statusEl = root.querySelector('.status');
    const hintEl = root.querySelector('.hint');

    chips.forEach((chip, i) => {
      chip.firstChild.style.color = seats[i].color;
      chip.lastChild.textContent = seats[i].name;
    });

    const verdict = (winSide) => {
      if (!winSide) return 'Draw';
      if (!solo) return `${seat(winSide).name} wins!`;
      return isCpu(winSide) ? `${seat(winSide).name} wins` : 'You win!';
    };

    const statusSummary = () =>
      `Move ${history.length} · ${seats[0].name} ${count(board, 1)} / ${seats[1].name} ${count(board, -1)}`;

    const draw = () => {
      const winSet = new Set(winningLine);
      const open = canPlay();

      points.forEach((pt, i) => {
        const stone = board[i];
        const isLast = i === lastMove;
        const isWin = winSet.has(i);
        const isPreview = open && previewIndex === i && stone === 0;

        pt.classList.toggle('occupied', stone !== 0);
        pt.classList.toggle('preview', isPreview);

        const desc =
          stone === 1
            ? `${seats[0].name} stone${isLast ? ', last move' : ''}`
            : stone === -1
              ? `${seats[1].name} stone${isLast ? ', last move' : ''}`
              : isPreview
                ? 'selected preview'
                : 'empty';
        pt.setAttribute('aria-label', `Intersection ${formatCoord(i)}, ${desc}`);

        const starMarkup = STAR_POINTS.has(i)
          ? '<span class="star" aria-hidden="true"></span>'
          : '';

        if (stone !== 0) {
          const tone = stone === 1 ? 'black' : 'white';
          const cls = `stone ${tone}${isLast ? ' last fresh' : ''}${isWin ? ' win' : ''}`;
          pt.innerHTML = `${starMarkup}<span class="${cls}"></span>`;
        } else if (isPreview) {
          pt.innerHTML = `${starMarkup}<span class="ghost"></span>`;
        } else {
          pt.innerHTML = starMarkup;
        }
      });

      chips[0].firstChild.textContent = String(count(board, 1));
      chips[1].firstChild.textContent = String(count(board, -1));
      chips[0].classList.toggle('on', !over && turn === 1);
      chips[1].classList.toggle('on', !over && turn === -1);

      if (open && previewIndex >= 0 && board[previewIndex] === 0) {
        confirmBar.classList.remove('confirm-hidden');
        confirmLabel.textContent = `Previewing ${formatCoord(previewIndex)}`;
        confirmBtn.textContent = `Place at ${formatCoord(previewIndex)}`;
      } else {
        confirmBar.classList.add('confirm-hidden');
      }

      let text = '';
      let bg = turn ? seat(turn).color : '#d97706';
      if (over) {
        text = verdict(winner);
        bg = winner ? seat(winner).color : '#d97706';
      } else if (isCpu(turn)) {
        text = demo
          ? `${seat(turn).name}'s turn`
          : `${seat(turn).name} is thinking…`;
      } else {
        text = solo ? 'Your turn' : `${seat(turn).name}'s turn`;
      }

      statusEl.textContent = text;
      statusEl.style.background = bg;

      if (over) {
        hintEl.textContent =
          winningLine.length >= 5
            ? `${winningLine.length} in a row! Use Undo to step back or start a new game.`
            : 'All 225 intersections filled — draw game.';
      } else if (note) {
        hintEl.textContent = note;
      } else if (open) {
        hintEl.textContent = confirmTap
          ? 'Tap an intersection to preview, then tap again or press Place.'
          : 'Tap any empty intersection to place a stone. Five or more wins.';
      } else {
        hintEl.textContent = '';
      }
    };

    const scheduleCpu = () => {
      if (over || paused || !isCpu(turn)) return;
      thinking = true;
      draw();
      stopTurn = ctx.time.after(demo ? 450 : 320, () => {
        thinking = false;
        const level = demo ? 0 : opts.level;
        const idx = choose(board, turn, level);
        if (idx !== null) commit(idx);
      });
    };

    const finish = () => {
      ctx.end({
        title: verdict(winner),
        color: winner ? seat(winner).color : null,
        figure: winningLine.length >= 5 ? `${winningLine.length} in a row` : '225 / 225',
        text: winner
          ? `${seat(winner).name} connected ${winningLine.length} stones in a row on ${formatCoord(lastMove)}.`
          : 'The 15×15 board is full with no line of five.',
        look: 'See the board',
      });

      if (winner && (!solo || !isCpu(winner))) {
        ctx.fx.confetti();
        ctx.haptic([35, 35, 70]);
        [523, 659, 784, 1046].forEach((freq, k) =>
          ctx.audio.tone(freq, 0.16, 'square', 0.08, 0, 0.08 + k * 0.08)
        );
      } else if (winner) {
        [392, 330, 262].forEach((freq, k) =>
          ctx.audio.tone(freq, 0.2, 'triangle', 0.09, 0, 0.08 + k * 0.12)
        );
      }
    };

    const advance = (index) => {
      const movingSide = turn;
      history.push({ board, turn, lastMove, index, side: movingSide });
      board = apply(board, index, movingSide);
      lastMove = index;
      previewIndex = -1;

      const outcome = evaluateOutcome(board, index);
      if (outcome.over) {
        over = true;
        winner = outcome.winner;
        winningLine = outcome.line;
        turn = 0;
        note = '';
      } else {
        turn = -movingSide;
        note = `${seat(movingSide).name} placed at ${formatCoord(index)}.`;
      }
      return outcome;
    };

    const commit = (index) => {
      advance(index);
      ctx.audio.tone(turn === 0 ? 640 : 480, 0.06, 'triangle', 0.1);
      ctx.haptic(12);
      const stale = demo && !over && history.length > 70;
      if (stale) over = true;
      draw();
      ctx.changed();

      if (demo) {
        if (over) stopTurn = ctx.time.after(1500, newGame);
        else scheduleCpu();
      } else if (over) {
        finish();
      } else {
        scheduleCpu();
      }
    };

    const newGame = () => {
      stopTurn();
      board = start();
      turn = 1;
      history.length = 0;
      lastMove = -1;
      winningLine = [];
      previewIndex = -1;
      over = false;
      winner = 0;
      thinking = false;
      note = '';
      draw();
      ctx.changed();
      scheduleCpu();
    };

    const undo = () => {
      if (demo) return;
      stopTurn();
      thinking = false;

      if (previewIndex >= 0) {
        previewIndex = -1;
        draw();
        return;
      }
      if (!history.length) return;

      let before = history.pop();
      while (isCpu(before.turn) && history.length) {
        before = history.pop();
      }
      if (isCpu(before.turn)) {
        history.push(before);
        return;
      }

      board = before.board;
      turn = before.turn;
      lastMove = before.lastMove;
      winningLine = [];
      over = false;
      winner = 0;
      note = 'Undid last move.';
      draw();
      ctx.audio.tone(440, 0.1, 'triangle', 0.08, 260);
      ctx.changed();
    };

    const tapPoint = (index) => {
      if (!canPlay()) return;
      if (!isLegal(board, index)) {
        note = `${formatCoord(index)} already has a stone.`;
        ctx.audio.tone(190, 0.06, 'sawtooth', 0.04);
        draw();
        return;
      }
      focusIndex = index;
      if (confirmTap) {
        if (previewIndex === index) {
          commit(index);
        } else {
          previewIndex = index;
          note = `Tap ${formatCoord(index)} again or press Place to confirm.`;
          ctx.audio.tone(620, 0.04, 'sine', 0.05);
          draw();
        }
        return;
      }
      commit(index);
    };

    ctx.on(boardEl, 'click', (event) => {
      const btn = event.target.closest('.pt');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      if (Number.isInteger(idx)) tapPoint(idx);
    });

    ctx.on(confirmBtn, 'click', () => {
      if (canPlay() && previewIndex >= 0 && isLegal(board, previewIndex)) {
        commit(previewIndex);
      }
    });

    ctx.on(cancelBtn, 'click', () => {
      previewIndex = -1;
      note = '';
      draw();
    });

    ctx.on(rulesBtn, 'click', () => ctx.rules());

    ctx.onKey((event) => {
      if (!canPlay()) return;
      const active = root.ownerDocument.activeElement;
      const activeIdx = points.indexOf(active);
      if (activeIdx >= 0) focusIndex = activeIdx;

      const row = Math.floor(focusIndex / SIZE);
      const col = focusIndex % SIZE;
      let nextIdx = -1;

      if (event.key === 'ArrowUp') nextIdx = ((row + SIZE - 1) % SIZE) * SIZE + col;
      else if (event.key === 'ArrowDown') nextIdx = ((row + 1) % SIZE) * SIZE + col;
      else if (event.key === 'ArrowLeft') nextIdx = row * SIZE + ((col + SIZE - 1) % SIZE);
      else if (event.key === 'ArrowRight') nextIdx = row * SIZE + ((col + 1) % SIZE);

      if (nextIdx >= 0) {
        event.preventDefault();
        focusIndex = nextIdx;
        points[focusIndex].focus();
      }
    });

    if (ctx.saved && Array.isArray(ctx.saved.moves)) {
      for (const idx of ctx.saved.moves) {
        if (!isLegal(board, idx)) break;
        advance(idx);
        if (over) break;
      }
      draw();
      if (!over) scheduleCpu();
    } else {
      newGame();
    }

    return {
      save: () =>
        over
          ? null
          : {
              moves: history.map((h) => h.index),
            },
      undo,
      canUndo: () => history.some((entry) => !isCpu(entry.turn)),
      pause: () => {
        paused = true;
        stopTurn();
        thinking = false;
      },
      resume: () => {
        paused = false;
        draw();
        if (!over) scheduleCpu();
      },
      status: statusSummary,
      unmount: () => {
        stopTurn();
      },
    };
  },
};
