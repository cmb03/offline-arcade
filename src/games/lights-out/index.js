// Lights Out: 5x5 orthogonal toggle UI, built-in short tutorial, exact GF(2) sound hint,
// undo, save/reopen, and contract lifecycle seam. Pure rules + solver live in engine.js.
import css from './style.css';
import {
  CELL_COUNT,
  generate,
  getHint,
  isSolved,
  litCount,
  makePrng,
  neighbors,
  PRESETS,
  press,
  SIZE,
} from './engine.js';

const PRESET_KEYS = ['easy', 'medium', 'hard'];

export default {
  css,
  tagline: 'Flip a tile and its orthogonal neighbors until all 25 lights go dark.',
  sides: [{ name: 'Solo', color: '#d97706' }],
  options: [
    {
      key: 'preset',
      label: 'Difficulty',
      values: ['Easy (4)', 'Medium (7)', 'Hard (11)'],
      def: 1,
      rule: true,
    },
  ],
  rules: [
    '<b>Plus-shaped toggle.</b> Tapping any tile flips that tile and its up, down, left, and right neighbors (edges do not wrap).',
    '<b>Always reachable.</b> Every board is generated from the solved dark grid and checked to require the selected minimum number of presses.',
    '<b>Self-inverse moves.</b> Pressing the same tile twice cancels itself out, and press order does not matter.',
    '<b>Sound Hint.</b> Hint runs an exact GF(2) linear solver on the current 5×5 board and highlights a guaranteed shortest-path move.',
  ],
  rulesTip:
    'Use arrow keys + Enter/Space to play on keyboard, H for a verified hint, or R to restart the current board.',

  mount(ctx) {
    const { root, opts } = ctx;
    const presetIdx = Number.isInteger(opts.preset) ? opts.preset : 1;
    const presetId = PRESET_KEYS[presetIdx] ?? 'medium';

    let seed = 314159 + presetIdx * 997;
    let startBoard = [];
    let board = [];
    let history = [];
    let moves = 0;
    let over = false;
    let endReported = false;
    let paused = false;
    let cursor = 12;
    let lastIdx = -1;
    let lastFlipped = new Set();
    let hintCell = -1;
    let hintRemaining = 0;
    let hintsUsed = 0;
    let showTutorial = true;

    root.innerHTML = `
      <div class="lo-hud">
        <div class="lo-stat"><span class="lo-stat-label">Lights On</span><span class="lo-stat-val is-lit" data-lit>0</span></div>
        <div class="lo-stat"><span class="lo-stat-label">Moves</span><span class="lo-stat-val" data-moves>0</span></div>
        <div class="lo-stat"><span class="lo-stat-label">Best Left</span><span class="lo-stat-val" data-opt>0</span></div>
      </div>
      <div class="lo-tutorial" role="note" data-tutorial>
        <div><strong>Quick guide:</strong> Tap any tile to flip it and its up/down/left/right neighbors (+ shape, no wrap). Turn every tile dark to win.</div>
        <button type="button" class="lo-tutorial-close" data-close-tip aria-label="Hide quick guide">Got it</button>
      </div>
      <div class="lo-status" role="status" aria-live="polite" data-status></div>
      <div class="lo-board-shell">
        <div class="lo-grid" role="grid" aria-label="Lights Out 5 by 5 board">
          ${Array.from({ length: CELL_COUNT }, (_, i) => {
            const r = Math.floor(i / SIZE) + 1;
            const c = (i % SIZE) + 1;
            return `<button type="button" class="lo-cell" role="gridcell" data-idx="${i}" aria-label="Row ${r} Column ${c}"><span class="lo-symbol" aria-hidden="true">·</span><span class="lo-tag" aria-hidden="true">OFF</span><span class="lo-hint-pill" aria-hidden="true" style="display:none">HINT</span></button>`;
          }).join('')}
        </div>
      </div>
      <div class="lo-controls">
        <button type="button" class="lo-btn is-hint-btn" data-hint>Hint</button>
        <button type="button" class="lo-btn" data-restart>Restart</button>
        <button type="button" class="lo-btn" data-new>New Board</button>
        <button type="button" class="lo-btn" data-tip-toggle>Hide Guide</button>
      </div>
      <div class="lo-keys">Arrows move · Enter/Space flip · H hint · R restart</div>
    `;

    const litVal = root.querySelector('[data-lit]');
    const movesVal = root.querySelector('[data-moves]');
    const optVal = root.querySelector('[data-opt]');
    const tutorialEl = root.querySelector('[data-tutorial]');
    const closeTipBtn = root.querySelector('[data-close-tip]');
    const statusEl = root.querySelector('[data-status]');
    const hintBtn = root.querySelector('[data-hint]');
    const restartBtn = root.querySelector('[data-restart]');
    const newBtn = root.querySelector('[data-new]');
    const tipToggleBtn = root.querySelector('[data-tip-toggle]');
    const cellEls = Array.from(root.querySelectorAll('.lo-cell'));

    const statusSummary = () =>
      over
        ? `Cleared in ${moves} move${moves === 1 ? '' : 's'}`
        : `${litCount(board)} lit · ${moves} move${moves === 1 ? '' : 's'}`;

    const draw = () => {
      const lit = litCount(board);
      const optimal = over ? 0 : (getHint(board)?.remainingOptimal ?? 0);

      litVal.textContent = String(lit);
      litVal.className = `lo-stat-val ${lit === 0 ? 'is-clear' : 'is-lit'}`;
      movesVal.textContent = String(moves);
      optVal.textContent = String(optimal);

      tutorialEl.style.display = showTutorial ? 'flex' : 'none';
      tipToggleBtn.textContent = showTutorial ? 'Hide Guide' : 'Show Guide';

      if (over) {
        statusEl.className = 'lo-status is-win';
        statusEl.textContent = `Board cleared in ${moves} move${moves === 1 ? '' : 's'}!`;
      } else if (hintCell >= 0) {
        const hr = Math.floor(hintCell / SIZE) + 1;
        const hc = (hintCell % SIZE) + 1;
        statusEl.className = 'lo-status';
        statusEl.textContent = `Hint: press Row ${hr}, Col ${hc} (${hintRemaining} optimal press${hintRemaining === 1 ? '' : 'es'} left).`;
      } else {
        statusEl.className = 'lo-status';
        statusEl.textContent = `${lit} light${lit === 1 ? '' : 's'} remaining · ${PRESETS[presetId].label}`;
      }

      hintBtn.disabled = paused || over;
      restartBtn.disabled = paused || (moves === 0 && !over);

      for (let i = 0; i < CELL_COUNT; i++) {
        const btn = cellEls[i];
        const on = board[i] === 1;
        const isHint = i === hintCell && !over;
        const r = Math.floor(i / SIZE) + 1;
        const c = (i % SIZE) + 1;

        const cls = ['lo-cell'];
        if (on) cls.push('is-on');
        if (i === cursor) cls.push('is-cursor');
        if (i === lastIdx) cls.push('is-last');
        if (lastFlipped.has(i)) cls.push('is-flipped');
        if (isHint) cls.push('is-hint');

        btn.className = cls.join(' ');
        btn.disabled = paused || over;
        btn.querySelector('.lo-symbol').textContent = on ? '☀' : '·';
        btn.querySelector('.lo-tag').textContent = on ? 'ON' : 'OFF';
        btn.querySelector('.lo-hint-pill').style.display = isHint ? 'inline-block' : 'none';
        btn.setAttribute(
          'aria-label',
          `Row ${r} Column ${c}, ${on ? 'Lit' : 'Dark'}${isHint ? ', Hinted move' : ''}`,
        );
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    };

    const startFresh = () => {
      const rand = makePrng(seed);
      const gen = generate(presetId, rand);
      startBoard = gen.board.slice();
      board = gen.board.slice();
      history = [];
      moves = 0;
      over = false;
      endReported = false;
      lastIdx = -1;
      lastFlipped = new Set();
      hintCell = -1;
      hintRemaining = 0;
      hintsUsed = 0;
      cursor = 12;
      draw();
      ctx.changed();
    };

    const doPress = (idx) => {
      if (paused || over) return;
      if (!Number.isInteger(idx) || idx < 0 || idx >= CELL_COUNT) return;

      board = press(board, idx);
      history.push(idx);
      moves += 1;
      cursor = idx;
      lastIdx = idx;
      lastFlipped = new Set(neighbors(idx));
      hintCell = -1;
      hintRemaining = 0;

      if (isSolved(board)) {
        over = true;
        ctx.audio.tone(660, 0.12, 'triangle', 0.1, 880);
        ctx.haptic([20, 40, 30]);
        ctx.fx.confetti();
        draw();
        ctx.changed();
        if (!endReported) {
          endReported = true;
          ctx.end({
            title: 'All Lights Out!',
            color: '#d97706',
            text: `${PRESETS[presetId].label} cleared cleanly.`,
            figure: `${moves} moves`,
            score: `${moves} moves${hintsUsed ? ` · ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}` : ''}`,
            note: 'Every square is dark.',
          });
        }
        return;
      }

      ctx.audio.tone(board[idx] ? 520 : 360, 0.06, 'triangle', 0.07);
      ctx.haptic(8);
      draw();
      ctx.changed();
    };

    const requestHint = () => {
      if (paused || over) return;
      const h = getHint(board);
      if (!h) return;
      hintCell = h.cell;
      hintRemaining = h.remainingOptimal;
      hintsUsed += 1;
      cursor = h.cell;
      ctx.audio.tone(580, 0.07, 'sine', 0.07, 700);
      draw();
    };

    const restartBoard = () => {
      if (paused) return;
      board = startBoard.slice();
      history = [];
      moves = 0;
      over = false;
      endReported = false;
      lastIdx = -1;
      lastFlipped = new Set();
      hintCell = -1;
      hintRemaining = 0;
      ctx.audio.tone(320, 0.06, 'triangle', 0.06);
      draw();
      ctx.changed();
    };

    for (let i = 0; i < cellEls.length; i++) {
      ctx.on(cellEls[i], 'click', () => doPress(i));
    }

    ctx.on(closeTipBtn, 'click', () => {
      showTutorial = false;
      draw();
      ctx.changed();
    });

    ctx.on(tipToggleBtn, 'click', () => {
      showTutorial = !showTutorial;
      draw();
      ctx.changed();
    });

    ctx.on(hintBtn, 'click', requestHint);
    ctx.on(restartBtn, 'click', restartBoard);
    ctx.on(newBtn, 'click', () => {
      if (paused) return;
      seed = ((seed * 1664525 + 1013904223) >>> 0) || 1;
      ctx.audio.tone(420, 0.06, 'triangle', 0.06);
      startFresh();
    });

    ctx.onKey((event) => {
      if (paused || over) return;
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        cursor = cursor >= SIZE ? cursor - SIZE : cursor;
        draw();
        cellEls[cursor].focus();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        cursor = cursor < CELL_COUNT - SIZE ? cursor + SIZE : cursor;
        draw();
        cellEls[cursor].focus();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        cursor = cursor % SIZE > 0 ? cursor - 1 : cursor;
        draw();
        cellEls[cursor].focus();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        cursor = cursor % SIZE < SIZE - 1 ? cursor + 1 : cursor;
        draw();
        cellEls[cursor].focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        const active = root.ownerDocument.activeElement;
        const activeIdx = cellEls.indexOf(active);
        if (activeIdx >= 0) {
          event.preventDefault();
          doPress(activeIdx);
        } else {
          event.preventDefault();
          doPress(cursor);
        }
      } else if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        requestHint();
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        restartBoard();
      }
    });

    // Restore same-session save if preset matches.
    if (
      ctx.saved &&
      ctx.saved.presetId === presetId &&
      Array.isArray(ctx.saved.board) &&
      ctx.saved.board.length === CELL_COUNT &&
      Array.isArray(ctx.saved.startBoard) &&
      ctx.saved.startBoard.length === CELL_COUNT
    ) {
      seed = Number(ctx.saved.seed) || seed;
      startBoard = ctx.saved.startBoard.map((v) => (v ? 1 : 0));
      board = ctx.saved.board.map((v) => (v ? 1 : 0));
      history = Array.isArray(ctx.saved.history) ? ctx.saved.history.slice() : [];
      moves = Number(ctx.saved.moves) || 0;
      over = isSolved(board);
      endReported = over;
      cursor = Number.isInteger(ctx.saved.cursor)
        ? Math.max(0, Math.min(CELL_COUNT - 1, ctx.saved.cursor))
        : 12;
      lastIdx = Number.isInteger(ctx.saved.lastIdx) ? ctx.saved.lastIdx : -1;
      hintsUsed = Number(ctx.saved.hintsUsed) || 0;
      showTutorial = ctx.saved.showTutorial !== undefined ? Boolean(ctx.saved.showTutorial) : true;
      draw();
    } else {
      startFresh();
    }

    return {
      save: () =>
        over
          ? null
          : {
              presetId,
              seed,
              startBoard: startBoard.slice(),
              board: board.slice(),
              history: history.slice(),
              moves,
              cursor,
              lastIdx,
              hintsUsed,
              showTutorial,
            },
      undo: () => {
        if (paused || over || history.length === 0) return;
        const prevIdx = history.pop();
        board = press(board, prevIdx);
        moves = Math.max(0, moves - 1);
        lastIdx = history.length > 0 ? history[history.length - 1] : -1;
        lastFlipped = new Set(neighbors(prevIdx));
        hintCell = -1;
        hintRemaining = 0;
        ctx.audio.tone(320, 0.05, 'triangle', 0.06);
        draw();
        ctx.changed();
      },
      canUndo: () => history.length > 0 && !over && !paused,
      pause: () => {
        paused = true;
        draw();
      },
      resume: () => {
        paused = false;
        draw();
      },
      status: statusSummary,
      unmount: () => {},
    };
  },
};
