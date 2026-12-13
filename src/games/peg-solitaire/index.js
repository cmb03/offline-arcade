// Peg Solitaire: 33-hole English cross with center empty, tap peg then legal landing hole,
// visible blocked-move explanations, unlimited undo, center-finish vs one-peg vs stuck
// distinction, keyboard-selectable squares, and clear destination markers. Pure rules in engine.js.
import css from './style.css';
import {
  applyJump,
  CENTER_IDX,
  coordLabel,
  createInitialState,
  EMPTY,
  getLegalJumpsFrom,
  GRID_LEN,
  isValidIdx,
  moveCursor,
  PEG,
  undo,
  validateSavedState,
} from './engine.js';

export default {
  css,
  tagline: 'Jump pegs orthogonally on the 33-hole English cross until a single peg remains in the center.',
  sides: [{ name: 'Solo', color: '#d97706' }],
  options: [],
  rules: [
    '<b>English 33-hole cross.</b> Start with 32 pegs and the center hole (D4 ★) empty.',
    '<b>Jump to remove.</b> Tap a peg to highlight its legal landing holes, then tap a glowing dashed destination hole two spaces away to jump over and remove the middle peg.',
    '<b>Unlimited undo.</b> Undo any number of moves (Undo button or Z / Backspace) — even if you run out of legal jumps.',
    '<b>Win &amp; center finish.</b> Leaving 1 peg anywhere wins; finishing with that last peg on the center hole (D4 ★) earns a Perfect Center Finish.',
  ],
  rulesTip:
    'Clear one arm of the cross at a time in 3-peg blocks while preserving a bridge peg near the center for the final sweep.',

  mount(ctx) {
    const { root } = ctx;
    let state = null;
    let selected = -1;
    let cursor = 10; // D2 — starts on a movable peg right above the center hole
    let blockedIdx = -1;
    let feedbackText = '';
    let feedbackKind = 'normal';
    let paused = false;
    let endReported = false;
    let clearBlockedTimer = null;

    const cellsHtml = [];
    for (let i = 0; i < GRID_LEN; i++) {
      if (!isValidIdx(i)) {
        cellsHtml.push('<div class="ps-void" aria-hidden="true"></div>');
      } else {
        const isCenter = i === CENTER_IDX ? ' is-center' : '';
        cellsHtml.push(
          `<button type="button" class="ps-hole${isCenter}" data-idx="${i}"></button>`,
        );
      }
    }

    root.innerHTML = `
      <div class="ps-hud">
        <div class="ps-stat"><span class="ps-stat-label">Pegs Left</span><span class="ps-stat-val" data-pegs>32</span></div>
        <div class="ps-stat"><span class="ps-stat-label">Jumps</span><span class="ps-stat-val" data-jumps>0</span></div>
        <div class="ps-stat"><span class="ps-stat-label">Moves Open</span><span class="ps-stat-val" data-open>4</span></div>
      </div>
      <div class="ps-status" role="status" aria-live="polite" data-status></div>
      <div class="ps-board-shell">
        <div class="ps-grid" role="grid" aria-label="Peg Solitaire 33-hole English cross">
          ${cellsHtml.join('')}
        </div>
      </div>
      <div class="ps-actions">
        <button type="button" class="ps-btn" data-undo>Undo Move</button>
        <button type="button" class="ps-btn" data-restart>Restart Board</button>
      </div>
      <div class="ps-keys">Tap peg then glowing landing hole · Arrows + Enter/Space · Z undo · C clear · R restart</div>
    `;

    const pegsEl = root.querySelector('[data-pegs]');
    const jumpsEl = root.querySelector('[data-jumps]');
    const openEl = root.querySelector('[data-open]');
    const statusEl = root.querySelector('[data-status]');
    const undoBtn = root.querySelector('[data-undo]');
    const restartBtn = root.querySelector('[data-restart]');

    const holeMap = new Map();
    const holeBtns = Array.from(root.querySelectorAll('.ps-hole'));
    for (let i = 0; i < holeBtns.length; i++) {
      const idx = Number(holeBtns[i].dataset.idx);
      holeMap.set(idx, holeBtns[i]);
    }

    const cancelBlockedTimer = () => {
      if (clearBlockedTimer) {
        const cancel = clearBlockedTimer;
        clearBlockedTimer = null;
        cancel();
      }
    };

    const flashBlocked = (idx, message) => {
      cancelBlockedTimer();
      blockedIdx = idx;
      feedbackText = message;
      feedbackKind = 'warn';
      ctx.audio.tone(190, 0.06, 'sawtooth', 0.05);
      ctx.haptic(12);
      draw();
      clearBlockedTimer = ctx.time.after(650, () => {
        clearBlockedTimer = null;
        blockedIdx = -1;
        draw();
      });
    };

    const draw = () => {
      const destSet = new Set();
      if (selected >= 0 && state.board[selected] === PEG) {
        const jumps = getLegalJumpsFrom(state.board, selected);
        for (let i = 0; i < jumps.length; i++) destSet.add(jumps[i].to);
      }

      pegsEl.textContent = String(state.pegsLeft);
      pegsEl.className =
        state.status === 'center-win' ? 'ps-stat-val is-gold' : 'ps-stat-val';
      jumpsEl.textContent = String(state.history.length);
      openEl.textContent = String(state.legalCount);

      undoBtn.disabled = paused || state.history.length === 0;
      restartBtn.disabled = paused || state.history.length === 0;

      if (state.status === 'center-win') {
        statusEl.className = 'ps-status is-center-win';
        statusEl.textContent = `Perfect Center Finish! 1 peg remaining on D4 ★ in ${state.history.length} jumps.`;
      } else if (state.status === 'win') {
        statusEl.className = 'ps-status is-win';
        statusEl.textContent = `One peg left! Solved in ${state.history.length} jumps (finish on D4 ★ for a center win).`;
      } else if (state.status === 'stuck') {
        statusEl.className = 'ps-status is-stuck';
        statusEl.textContent = `No legal jumps left with ${state.pegsLeft} pegs remaining. Tap Undo to backtrack or Restart.`;
      } else if (paused) {
        statusEl.className = 'ps-status';
        statusEl.textContent = 'Paused — resume to continue jumping.';
      } else if (feedbackKind === 'warn' && feedbackText) {
        statusEl.className = 'ps-status is-warn';
        statusEl.textContent = feedbackText;
      } else if (selected >= 0) {
        statusEl.className = 'ps-status';
        statusEl.textContent = `Selected ${coordLabel(selected)} — tap a highlighted landing hole (${destSet.size} legal).`;
      } else if (feedbackText) {
        statusEl.className = 'ps-status';
        statusEl.textContent = feedbackText;
      } else {
        statusEl.className = 'ps-status';
        statusEl.textContent = 'Tap a peg to highlight its legal jumps toward the center (D4 ★).';
      }

      const lastTo = state.lastMove ? state.lastMove.to : -1;

      for (const [idx, btn] of holeMap.entries()) {
        const cell = state.board[idx];
        const isCenter = idx === CENTER_IDX;
        const isSelected = idx === selected;
        const isDest = destSet.has(idx);
        const isMovable = cell === PEG && getLegalJumpsFrom(state.board, idx).length > 0;
        const cls = ['ps-hole'];
        if (isCenter) cls.push('is-center');
        if (isMovable) cls.push('is-movable');
        if (isSelected) cls.push('is-selected');
        if (isDest) cls.push('is-dest');
        if (idx === lastTo && cell === PEG) cls.push('is-last');
        if (idx === blockedIdx) cls.push('is-blocked');
        if (idx === cursor) cls.push('is-cursor');
        btn.className = cls.join(' ');
        btn.disabled = paused;

        if (cell === PEG) {
          btn.innerHTML = '<span class="ps-peg" aria-hidden="true"></span>';
        } else if (isDest) {
          btn.innerHTML = '<span class="ps-dest-mark" aria-hidden="true"></span>';
        } else if (isCenter) {
          btn.innerHTML = '<span class="ps-center-mark" aria-hidden="true">★</span>';
        } else {
          btn.innerHTML = '';
        }

        const labelParts = [coordLabel(idx)];
        if (isCenter) labelParts.push('center');
        if (cell === PEG) {
          labelParts.push(isSelected ? 'selected peg' : isMovable ? 'movable peg' : 'peg, no legal jumps');
        } else {
          labelParts.push(isDest ? `legal landing from ${coordLabel(selected)}` : 'empty hole');
        }
        btn.setAttribute('aria-label', labelParts.join(', '));
        btn.tabIndex = idx === cursor ? 0 : -1;
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      }
    };

    const reportEndOnce = () => {
      if (endReported || !state.over) return;
      endReported = true;
      selected = -1;
      draw();
      ctx.changed();
      if (state.status === 'center-win') {
        ctx.audio.tone(660, 0.14, 'triangle', 0.1, 1040);
        ctx.haptic([20, 40, 30]);
        ctx.fx.confetti();
        ctx.end({
          title: 'Perfect Center Finish!',
          color: '#d97706',
          figure: '1 peg on D4 ★',
          text: `Cleared 31 pegs and landed the final peg squarely in the center hole.`,
          score: '1 peg (center)',
          look: 'See the board',
        });
      } else if (state.status === 'win') {
        ctx.audio.tone(600, 0.12, 'triangle', 0.09, 880);
        ctx.haptic([20, 30]);
        ctx.fx.confetti();
        ctx.end({
          title: 'One Peg Left!',
          color: '#10b981',
          figure: '1 peg remaining',
          text: 'Solved! Next challenge: land the final peg in the center hole (D4 ★).',
          score: '1 peg',
          look: 'See the board',
        });
      } else {
        ctx.audio.tone(220, 0.15, 'sawtooth', 0.07, 130);
        ctx.haptic([25, 25]);
        ctx.end({
          title: 'No Legal Jumps Left',
          color: '#dc2626',
          figure: `${state.pegsLeft} pegs left`,
          text: `No legal orthogonal jumps remain after ${state.history.length} jumps. Dismiss to undo and try another line.`,
          score: `${state.pegsLeft} pegs`,
          look: 'Review / Undo Board',
        });
      }
    };

    const handleHoleActivate = (idx) => {
      if (paused) return;
      cursor = idx;

      if (state.status === 'center-win' || state.status === 'win') {
        return;
      }

      const cell = state.board[idx];

      // Deselect if tapping the already-selected peg.
      if (selected === idx) {
        selected = -1;
        feedbackText = `Deselected ${coordLabel(idx)}.`;
        feedbackKind = 'normal';
        ctx.audio.tone(300, 0.04, 'sine', 0.04);
        draw();
        return;
      }

      // If a peg is currently selected, try jumping to an empty hole OR switch to another peg.
      if (selected >= 0) {
        if (cell === EMPTY) {
          const res = applyJump(state, selected, idx);
          if (res.ok) {
            state = res.state;
            selected = -1;
            blockedIdx = -1;
            feedbackText = res.message;
            feedbackKind = 'normal';
            ctx.audio.tone(480, 0.06, 'triangle', 0.07);
            ctx.haptic(8);
            if (state.over) {
              reportEndOnce();
              return;
            }
            draw();
            ctx.changed();
            return;
          }
          // Blocked empty-hole move: visibly explain why!
          flashBlocked(idx, res.message);
          return;
        }

        // Tapped another peg while one is selected: if movable, switch selection; otherwise explain.
        if (cell === PEG) {
          const jumps = getLegalJumpsFrom(state.board, idx);
          if (jumps.length > 0) {
            selected = idx;
            blockedIdx = -1;
            feedbackText = '';
            feedbackKind = 'normal';
            ctx.audio.tone(410, 0.04, 'triangle', 0.05);
            draw();
          } else {
            flashBlocked(
              idx,
              `Blocked: ${coordLabel(idx)} has no legal jumps — needs an adjacent peg and an empty hole beyond it.`,
            );
          }
          return;
        }
      }

      // No peg selected yet.
      if (cell === PEG) {
        const jumps = getLegalJumpsFrom(state.board, idx);
        if (jumps.length > 0) {
          selected = idx;
          blockedIdx = -1;
          feedbackText = '';
          feedbackKind = 'normal';
          ctx.audio.tone(410, 0.04, 'triangle', 0.05);
          draw();
        } else {
          flashBlocked(
            idx,
            `Blocked: ${coordLabel(idx)} has no legal jumps right now. Pick a peg that can jump over a neighbor into an empty hole.`,
          );
        }
      } else {
        flashBlocked(idx, `Tap a peg first, then tap an empty landing hole like ${coordLabel(idx)}.`);
      }
    };

    const doUndo = () => {
      if (paused || state.history.length === 0) return;
      cancelBlockedTimer();
      const res = undo(state);
      if (!res.undone) return;
      state = res.state;
      selected = -1;
      blockedIdx = -1;
      endReported = false;
      feedbackKind = 'normal';
      feedbackText = `Undid jump to ${coordLabel(res.undoneMove.to)}.`;
      ctx.audio.tone(310, 0.05, 'triangle', 0.06);
      draw();
      ctx.changed();
    };

    const restartBoard = () => {
      if (paused) return;
      cancelBlockedTimer();
      state = createInitialState();
      selected = -1;
      cursor = 10;
      blockedIdx = -1;
      endReported = false;
      feedbackKind = 'normal';
      feedbackText = 'Board reset to 32 pegs with center D4 ★ empty.';
      ctx.audio.tone(340, 0.05, 'triangle', 0.05);
      draw();
      ctx.changed();
    };

    for (const [idx, btn] of holeMap.entries()) {
      ctx.on(btn, 'click', () => handleHoleActivate(idx));
    }

    ctx.on(undoBtn, 'click', doUndo);
    ctx.on(restartBtn, 'click', restartBoard);

    ctx.onKey((event) => {
      if (paused) return;
      const k = event.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        event.preventDefault();
        cursor = moveCursor(cursor, 'up');
        holeMap.get(cursor)?.focus();
        draw();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        event.preventDefault();
        cursor = moveCursor(cursor, 'down');
        holeMap.get(cursor)?.focus();
        draw();
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        event.preventDefault();
        cursor = moveCursor(cursor, 'left');
        holeMap.get(cursor)?.focus();
        draw();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        event.preventDefault();
        cursor = moveCursor(cursor, 'right');
        holeMap.get(cursor)?.focus();
        draw();
      } else if ((k === 'Enter' || k === ' ') && (!event.target?.closest?.('button') || holeMap.get(cursor) === event.target)) {
        event.preventDefault();
        handleHoleActivate(cursor);
      } else if (k === 'z' || k === 'Z' || k === 'Backspace') {
        event.preventDefault();
        doUndo();
      } else if (k === 'c' || k === 'C') {
        event.preventDefault();
        selected = -1;
        feedbackText = 'Selection cleared.';
        feedbackKind = 'normal';
        draw();
      } else if (k === 'r' || k === 'R') {
        event.preventDefault();
        restartBoard();
      }
    });

    // Restore valid saved game
    if (ctx.saved && validateSavedState(ctx.saved)) {
      state = createInitialState({
        board: ctx.saved.board,
        history: ctx.saved.history,
      });
      endReported = state.over;
      draw();
    } else {
      state = createInitialState();
      draw();
    }

    return {
      save: () =>
        state.over
          ? null
          : {
              board: state.board.slice(),
              history: state.history.map((m) => ({ from: m.from, over: m.over, to: m.to })),
            },
      undo: doUndo,
      canUndo: () => !paused && state.history.length > 0,
      pause: () => {
        paused = true;
        cancelBlockedTimer();
        blockedIdx = -1;
        draw();
      },
      resume: () => {
        paused = false;
        draw();
      },
      status: () => {
        if (state.status === 'center-win') return 'Perfect center finish (1 peg on D4)';
        if (state.status === 'win') return 'Solved (1 peg left)';
        if (state.status === 'stuck') return `No legal jumps (${state.pegsLeft} pegs left)`;
        return `${state.pegsLeft} pegs left · ${state.legalCount} legal jump${state.legalCount === 1 ? '' : 's'}`;
      },
      unmount: () => {
        cancelBlockedTimer();
        paused = true;
      },
    };
  },
};
