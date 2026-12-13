// Number Merge: 4x4 sliding-merge puzzle, swipe/arrows/D-pad, one merge per tile per move,
// spawn only after a legal move, score + best score, one-step undo restoring board & score,
// optional continue after 2048, and game-over detection. Pure rules in engine.js.
import css from './style.css';
import {
  canUndoState,
  CELL_COUNT,
  continueAfter2048,
  createInitialState,
  maxTile,
  move,
  TARGET_TILE,
  undo,
  validateSavedState,
} from './engine.js';

const SWIPE_MIN_PX = 24;
const BEST_STORE_KEY = 'best-score';

export default {
  css,
  tagline: 'Combine matching numbered tiles to reach 2048 — then keep going for a higher score.',
  sides: [{ name: 'Solo', color: '#4f46e5' }],
  options: [],
  rules: [
    '<b>Slide all tiles.</b> Swipe the board, tap the D-pad, or press Arrow / WASD keys to slide every tile in one direction.',
    '<b>One merge per tile per move.</b> Matching tiles collide and double once per move, adding their merged value to your score. A new 2 or 4 spawns only when a move actually shifts the board.',
    '<b>One-step undo.</b> Press Undo (or Z) to revert your previous move and restore both the board and score.',
    '<b>Reach 2048 or keep going.</b> Hitting 2048 celebrates your milestone with the choice to Continue Playing for higher tiles or finish and record your run.',
  ],
  rulesTip:
    'Anchor your highest tile in one corner and build descending values along that edge so big merges stay within reach.',

  mount(ctx) {
    const { root } = ctx;
    let seed = 20482026;
    let state = null;
    let best = Number(ctx.store.get(BEST_STORE_KEY, 0)) || 0;
    let paused = false;
    let endReported = false;
    let awaiting2048Choice = false;
    let touchStartX = null;
    let touchStartY = null;
    let activePointerId = null;

    root.innerHTML = `
      <div class="nm-hud">
        <div class="nm-stat"><span class="nm-stat-label">Score</span><span class="nm-stat-val" data-score>0</span></div>
        <div class="nm-stat"><span class="nm-stat-label">Best</span><span class="nm-stat-val is-best" data-best>0</span></div>
        <div class="nm-stat"><span class="nm-stat-label">Top Tile</span><span class="nm-stat-val" data-top>0</span></div>
      </div>
      <div class="nm-status" role="status" aria-live="polite" data-status></div>
      <div class="nm-milestone" data-milestone style="display:none">
        <div class="nm-milestone-title">2048 Tile Reached!</div>
        <div class="nm-milestone-sub">Continue playing for 4096+ or finish and record this run.</div>
        <div class="nm-milestone-actions">
          <button type="button" class="nm-btn is-primary" data-continue>Continue Playing</button>
          <button type="button" class="nm-btn" data-finish>Finish &amp; Record</button>
        </div>
      </div>
      <div class="nm-board-shell" data-shell>
        <div class="nm-grid" role="grid" aria-label="Number Merge 4 by 4 grid">
          ${Array.from(
            { length: CELL_COUNT },
            (_, i) => `<div class="nm-cell" role="gridcell" data-idx="${i}"></div>`,
          ).join('')}
        </div>
      </div>
      <div class="nm-dpad" role="group" aria-label="Move direction controls">
        <button type="button" class="nm-dpad-btn nm-up" data-dir="up" aria-label="Slide Up">▲</button>
        <button type="button" class="nm-dpad-btn nm-left" data-dir="left" aria-label="Slide Left">◀</button>
        <button type="button" class="nm-dpad-btn nm-down" data-dir="down" aria-label="Slide Down">▼</button>
        <button type="button" class="nm-dpad-btn nm-right" data-dir="right" aria-label="Slide Right">▶</button>
      </div>
      <div class="nm-actions">
        <button type="button" class="nm-btn" data-undo>Undo (1 Step)</button>
        <button type="button" class="nm-btn" data-restart>New Game</button>
      </div>
      <div class="nm-keys">Swipe board, tap D-pad, or press Arrows / WASD · Z undo · R new game</div>
    `;

    const scoreEl = root.querySelector('[data-score]');
    const bestEl = root.querySelector('[data-best]');
    const topEl = root.querySelector('[data-top]');
    const statusEl = root.querySelector('[data-status]');
    const milestoneEl = root.querySelector('[data-milestone]');
    const continueBtn = root.querySelector('[data-continue]');
    const finishBtn = root.querySelector('[data-finish]');
    const shellEl = root.querySelector('[data-shell]');
    const cellEls = Array.from(root.querySelectorAll('.nm-cell'));
    const dpadBtns = Array.from(root.querySelectorAll('[data-dir]'));
    const undoBtn = root.querySelector('[data-undo]');
    const restartBtn = root.querySelector('[data-restart]');

    const syncBest = (score) => {
      if (score > best) {
        best = score;
        ctx.store.set(BEST_STORE_KEY, best);
      }
    };

    const tileClassFor = (val) => {
      if (val === 0) return '';
      if (val <= 2048) return `v-${val}`;
      return 'v-super';
    };

    const draw = () => {
      const top = maxTile(state.board);
      scoreEl.textContent = String(state.score);
      bestEl.textContent = String(best);
      topEl.textContent = String(top);

      milestoneEl.style.display = awaiting2048Choice && !state.over ? 'flex' : 'none';

      const controlsLocked = paused || state.over || awaiting2048Choice;
      for (let i = 0; i < dpadBtns.length; i++) {
        dpadBtns[i].disabled = controlsLocked;
      }
      undoBtn.disabled = paused || !canUndoState(state);

      if (state.over) {
        statusEl.className = 'nm-status is-over';
        statusEl.textContent = state.won2048
          ? `No legal moves left. Reached ${top} · Score ${state.score} · Best ${best}.`
          : `Game over — no legal moves left. Score ${state.score} · Best ${best}.`;
      } else if (awaiting2048Choice) {
        statusEl.className = 'nm-status is-win';
        statusEl.textContent = `2048 reached in ${state.moves} moves! Choose Continue Playing or Finish.`;
      } else if (paused) {
        statusEl.className = 'nm-status';
        statusEl.textContent = 'Paused — resume to keep merging.';
      } else if (state.continued) {
        statusEl.className = 'nm-status is-win';
        statusEl.textContent = `Endless mode active (top tile ${top}) · Slide to chase a new best.`;
      } else {
        statusEl.className = 'nm-status';
        statusEl.textContent = `Slide matching numbers to merge toward ${TARGET_TILE}.`;
      }

      const mergedSet = new Set(state.lastMerged || []);
      for (let i = 0; i < CELL_COUNT; i++) {
        const val = state.board[i];
        const cell = cellEls[i];
        const cls = ['nm-cell'];
        if (val > 0) cls.push(tileClassFor(val));
        if (i === state.lastSpawned && val > 0) cls.push('is-spawn');
        if (mergedSet.has(i) && val > 0) cls.push('is-merge');
        cell.className = cls.join(' ');
        cell.textContent = val > 0 ? String(val) : '';
        const r = Math.floor(i / 4) + 1;
        const c = (i % 4) + 1;
        cell.setAttribute(
          'aria-label',
          val > 0 ? `Row ${r} Column ${c}, tile ${val}` : `Row ${r} Column ${c}, empty`,
        );
      }
    };

    const reportEndOnce = (finishedEarly = false) => {
      if (endReported) return;
      endReported = true;
      awaiting2048Choice = false;
      syncBest(state.score);
      const top = maxTile(state.board);
      draw();
      ctx.changed();
      if (finishedEarly || state.won2048) {
        ctx.audio.tone(660, 0.12, 'triangle', 0.1, 980);
        ctx.haptic([20, 40, 30]);
        ctx.fx.confetti();
      } else {
        ctx.audio.tone(220, 0.16, 'sawtooth', 0.08, 120);
        ctx.haptic([25, 25]);
      }
      ctx.end({
        title: finishedEarly
          ? '2048 Victory!'
          : state.won2048
            ? 'Endless Run Complete'
            : 'No Moves Left',
        color: state.won2048 ? '#4f46e5' : '#dc2626',
        figure: `Score ${state.score}`,
        text: `Top tile ${top} · Best score ${best} · ${state.moves} moves.`,
        score: String(state.score),
        look: 'See the board',
      });
    };

    const doMove = (dir) => {
      if (paused || state.over || awaiting2048Choice) return;
      const res = move(state, dir);
      if (!res.moved) {
        ctx.audio.tone(180, 0.04, 'sine', 0.04);
        return;
      }
      state = res.state;
      syncBest(state.score);

      if (res.justReached2048 && !state.over) {
        awaiting2048Choice = true;
        ctx.audio.tone(660, 0.12, 'triangle', 0.1, 960);
        ctx.haptic([20, 35, 25]);
        ctx.fx.confetti();
        draw();
        ctx.changed();
        return;
      }

      if (state.over) {
        reportEndOnce(false);
        return;
      }

      if (res.gained > 0) {
        ctx.audio.tone(480 + Math.min(320, res.gained), 0.06, 'triangle', 0.07);
        ctx.haptic(8);
      } else {
        ctx.audio.tone(330, 0.04, 'triangle', 0.04);
      }
      draw();
      ctx.changed();
    };

    const doUndo = () => {
      if (paused || !canUndoState(state)) return;
      const res = undo(state);
      if (!res.undone) return;
      state = res.state;
      awaiting2048Choice = false;
      endReported = false;
      ctx.audio.tone(300, 0.05, 'triangle', 0.06);
      draw();
      ctx.changed();
    };

    const startFresh = () => {
      seed = ((seed * 1664525 + 1013904223) >>> 0) || 1;
      state = createInitialState({ seed });
      awaiting2048Choice = false;
      endReported = false;
      paused = false;
      ctx.audio.tone(360, 0.05, 'triangle', 0.05);
      draw();
      ctx.changed();
    };

    for (let i = 0; i < dpadBtns.length; i++) {
      const btn = dpadBtns[i];
      ctx.on(btn, 'click', () => doMove(btn.dataset.dir));
    }

    ctx.on(undoBtn, 'click', doUndo);
    ctx.on(restartBtn, 'click', () => {
      if (!paused) startFresh();
    });

    ctx.on(continueBtn, 'click', () => {
      if (paused || !awaiting2048Choice) return;
      state = continueAfter2048(state);
      awaiting2048Choice = false;
      ctx.audio.tone(520, 0.07, 'triangle', 0.07);
      draw();
      ctx.changed();
    });

    ctx.on(finishBtn, 'click', () => {
      if (paused || !awaiting2048Choice) return;
      state = { ...state, over: true, prevSnapshot: null };
      reportEndOnce(true);
    });

    // Swipe controls on board
    ctx.on(shellEl, 'pointerdown', (e) => {
      if (paused || state.over || awaiting2048Choice) return;
      if (!e.isPrimary || e.button !== 0) return;
      activePointerId = e.pointerId;
      shellEl.setPointerCapture(e.pointerId);
      touchStartX = e.clientX;
      touchStartY = e.clientY;
    });

    ctx.on(shellEl, 'pointerup', (e) => {
      if (touchStartX === null || touchStartY === null) return;
      if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) {
        return;
      }
      const dx = e.clientX - touchStartX;
      const dy = e.clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      activePointerId = null;
      if (Math.hypot(dx, dy) < SWIPE_MIN_PX) return;
      if (Math.abs(dx) >= Math.abs(dy)) {
        doMove(dx > 0 ? 'right' : 'left');
      } else {
        doMove(dy > 0 ? 'down' : 'up');
      }
    });

    const clearSwipe = () => {
      touchStartX = null;
      touchStartY = null;
      activePointerId = null;
    };
    ctx.on(shellEl, 'pointercancel', clearSwipe);
    ctx.on(shellEl, 'lostpointercapture', clearSwipe);

    ctx.onKey((event) => {
      if (paused) return;
      const k = event.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        event.preventDefault();
        doMove('up');
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        event.preventDefault();
        doMove('down');
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        event.preventDefault();
        doMove('left');
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        event.preventDefault();
        doMove('right');
      } else if (k === 'z' || k === 'Z') {
        event.preventDefault();
        doUndo();
      } else if (k === 'r' || k === 'R') {
        event.preventDefault();
        startFresh();
      }
    });

    // Restore valid saved game
    if (ctx.saved && validateSavedState(ctx.saved)) {
      state = createInitialState({
        board: ctx.saved.board,
        score: ctx.saved.score,
        moves: ctx.saved.moves,
        seed: ctx.saved.seed || seed,
        won2048: Boolean(ctx.saved.won2048),
        continued: Boolean(ctx.saved.continued),
      });
      state.prngState = (Number(ctx.saved.prngState) >>> 0) || state.prngState;
      state.prevSnapshot = ctx.saved.prevSnapshot
        ? {
            board: ctx.saved.prevSnapshot.board.slice(),
            score: Number(ctx.saved.prevSnapshot.score) || 0,
            moves: Number(ctx.saved.prevSnapshot.moves) || 0,
            won2048: Boolean(ctx.saved.prevSnapshot.won2048),
            continued: Boolean(ctx.saved.prevSnapshot.continued),
            prngState: (Number(ctx.saved.prevSnapshot.prngState) >>> 0) || state.prngState,
          }
        : null;
      syncBest(state.score);
      awaiting2048Choice = Boolean(state.won2048 && !state.continued && !state.over);
      endReported = state.over;
      draw();
    } else {
      state = createInitialState({ seed });
      draw();
    }

    return {
      save: () =>
        state.over
          ? null
          : {
              board: state.board.slice(),
              score: state.score,
              moves: state.moves,
              seed: state.seed,
              prngState: state.prngState,
              won2048: state.won2048,
              continued: state.continued,
              prevSnapshot: state.prevSnapshot
                ? {
                    board: state.prevSnapshot.board.slice(),
                    score: state.prevSnapshot.score,
                    moves: state.prevSnapshot.moves,
                    won2048: state.prevSnapshot.won2048,
                    continued: state.prevSnapshot.continued,
                    prngState: state.prevSnapshot.prngState,
                  }
                : null,
            },
      undo: doUndo,
      canUndo: () => !paused && canUndoState(state),
      pause: () => {
        paused = true;
        draw();
      },
      resume: () => {
        paused = false;
        draw();
      },
      status: () =>
        state.over
          ? `Finished · Score ${state.score} (Best ${best})`
          : `Score ${state.score} · Top ${maxTile(state.board)} · Best ${best}`,
      unmount: () => {
        paused = true;
      },
    };
  },
};
