// Snake: fixed-step accumulator loop, swipe + D-pad + arrow keys, no instant reversal,
// seeded food, 3 speeds, solid/wrap walls, best score by speed/wall mode, native shell
// pause, and strict timer/frame cleanup on unmount. Pure rules in engine.js.
import css from './style.css';
import {
  bestScoreKey,
  createInitialState,
  DEFAULT_COLS,
  DEFAULT_ROWS,
  queueDirection,
  SPEEDS,
  step,
  validateSavedState,
  WALL_MODES,
} from './engine.js';

const SWIPE_MIN_PX = 22;
const MAX_SUBSTEPS = 3;

export default {
  css,
  tagline: 'Guide the snake to eat apples without colliding with walls or yourself.',
  sides: [{ name: 'Solo', color: '#10b981' }],
  options: [
    {
      key: 'speed',
      label: 'Speed',
      values: SPEEDS.map((s) => s.label),
      def: 1,
      rule: true,
    },
    {
      key: 'walls',
      label: 'Walls',
      values: WALL_MODES.map((w) => w.label),
      def: 1,
      rule: true,
    },
  ],
  rules: [
    '<b>Steer smoothly.</b> Use swipe gestures on the board, the on-screen D-pad, or Arrow / WASD keys. Instant 180° reversals are blocked.',
    '<b>Eat apples to grow.</b> Each apple adds 1 point and grows your tail by one segment. Fill every square on the board for a full-board victory.',
    '<b>Walls &amp; speed.</b> Choose Slow, Normal, or Fast pace and Solid walls (crash on edge) or Wrap walls (tunnel to the opposite edge).',
    '<b>Best scores per mode.</b> Best scores save separately for each Speed + Walls combination.',
  ],
  rulesTip:
    'Follow the outer edges in wide loops as your tail lengthens so you always leave an escape lane back to open space.',

  mount(ctx) {
    const { root, opts } = ctx;
    const speedIdx = Number.isInteger(opts.speed) && SPEEDS[opts.speed] ? opts.speed : 1;
    const wallIdx = Number.isInteger(opts.walls) && WALL_MODES[opts.walls] ? opts.walls : 1;
    const speedSpec = SPEEDS[speedIdx];
    const wallSpec = WALL_MODES[wallIdx];
    const storeKey = bestScoreKey(speedSpec.id, wallSpec.wrap);

    let seed = 14042026 + speedIdx * 997 + wallIdx * 313;
    let state = null;
    let best = Number(ctx.store.get(storeKey, 0)) || 0;
    let running = false;
    let paused = false;
    let endReported = false;
    let accMs = 0;
    let stopLoop = null;
    let cellEls = [];
    let renderedCols = 0;
    let renderedRows = 0;
    let touchStartX = null;
    let touchStartY = null;
    let activePointerId = null;

    root.innerHTML = `
      <div class="sn-hud">
        <div class="sn-stat"><span class="sn-stat-label">Score</span><span class="sn-stat-val" data-score>0</span></div>
        <div class="sn-stat"><span class="sn-stat-label">Best</span><span class="sn-stat-val is-best" data-best>0</span></div>
        <div class="sn-stat"><span class="sn-stat-label">Mode</span><span class="sn-stat-val" data-mode></span></div>
      </div>
      <div class="sn-status" role="status" aria-live="polite" data-status></div>
      <div class="sn-board-shell" data-shell>
        <div class="sn-grid" role="img" aria-label="Snake game board" data-grid></div>
      </div>
      <div class="sn-controls-row">
        <div class="sn-dpad" role="group" aria-label="Directional pad">
          <button type="button" class="sn-dpad-btn sn-dpad-up" data-dir="up" aria-label="Steer Up">▲</button>
          <button type="button" class="sn-dpad-btn sn-dpad-left" data-dir="left" aria-label="Steer Left">◀</button>
          <button type="button" class="sn-dpad-btn sn-dpad-down" data-dir="down" aria-label="Steer Down">▼</button>
          <button type="button" class="sn-dpad-btn sn-dpad-right" data-dir="right" aria-label="Steer Right">▶</button>
        </div>
      </div>
      <div class="sn-actions">
        <button type="button" class="sn-btn is-primary" data-toggle>Start</button>
        <button type="button" class="sn-btn" data-restart>Restart</button>
      </div>
      <div class="sn-keys">Swipe board, tap D-pad, or press Arrows / WASD · Space start/pause · P pause · R restart</div>
    `;

    const scoreEl = root.querySelector('[data-score]');
    const bestEl = root.querySelector('[data-best]');
    const modeEl = root.querySelector('[data-mode]');
    const statusEl = root.querySelector('[data-status]');
    const shellEl = root.querySelector('[data-shell]');
    const gridEl = root.querySelector('[data-grid]');
    const toggleBtn = root.querySelector('[data-toggle]');
    const restartBtn = root.querySelector('[data-restart]');
    const dpadBtns = Array.from(root.querySelectorAll('[data-dir]'));

    const buildGrid = (cols, rows) => {
      if (renderedCols === cols && renderedRows === rows && cellEls.length === cols * rows) {
        return;
      }
      renderedCols = cols;
      renderedRows = rows;
      gridEl.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      gridEl.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
      const parts = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const alt = (r + c) % 2 === 1 ? ' is-alt' : '';
          parts.push(`<div class="sn-cell${alt}" data-r="${r}" data-c="${c}"></div>`);
        }
      }
      gridEl.innerHTML = parts.join('');
      cellEls = Array.from(gridEl.querySelectorAll('.sn-cell'));
    };

    const stopFixedLoop = () => {
      if (stopLoop) {
        const cancel = stopLoop;
        stopLoop = null;
        cancel();
      }
      accMs = 0;
    };

    const syncBest = (score) => {
      if (score > best) {
        best = score;
        ctx.store.set(storeKey, best);
      }
    };

    const draw = () => {
      buildGrid(state.cols, state.rows);
      scoreEl.textContent = String(state.score);
      bestEl.textContent = String(best);
      modeEl.textContent = `${speedSpec.short} · ${wallSpec.label}`;
      shellEl.className = state.wrap ? 'sn-board-shell is-wrap' : 'sn-board-shell';

      // Reset classes cleanly on all cells.
      for (let i = 0; i < cellEls.length; i++) {
        const r = Math.floor(i / state.cols);
        const c = i % state.cols;
        cellEls[i].className = (r + c) % 2 === 1 ? 'sn-cell is-alt' : 'sn-cell';
      }

      if (state.food) {
        const fIdx = state.food.r * state.cols + state.food.c;
        if (cellEls[fIdx]) cellEls[fIdx].classList.add('is-food');
      }

      for (let i = state.snake.length - 1; i >= 0; i--) {
        const seg = state.snake[i];
        const idx = seg.r * state.cols + seg.c;
        if (!cellEls[idx]) continue;
        if (i === 0) {
          cellEls[idx].classList.add('is-head');
        } else if (i === state.snake.length - 1) {
          cellEls[idx].classList.add('is-tail');
        } else {
          cellEls[idx].classList.add('is-body');
        }
      }

      if (state.over) {
        if (state.won) {
          statusEl.className = 'sn-status is-win';
          statusEl.textContent = `Full-board victory! Score ${state.score} · Best ${best}.`;
        } else {
          statusEl.className = 'sn-status is-loss';
          const cause = state.reason === 'wall' ? 'Hit the wall' : 'Ran into your tail';
          statusEl.textContent = `${cause}. Final score ${state.score} · Best ${best}.`;
        }
        toggleBtn.textContent = 'Finished';
        toggleBtn.disabled = true;
      } else if (paused) {
        statusEl.className = 'sn-status';
        statusEl.textContent = 'Paused — resume when ready.';
        toggleBtn.textContent = 'Resume';
        toggleBtn.disabled = false;
      } else if (!running) {
        statusEl.className = 'sn-status';
        statusEl.textContent =
          state.steps > 0
            ? 'Saved run loaded — tap Start or press any direction.'
            : 'Press any direction, swipe, or tap Start to move.';
        toggleBtn.textContent = 'Start';
        toggleBtn.disabled = false;
      } else {
        statusEl.className = 'sn-status';
        statusEl.textContent = `Length ${state.snake.length}/${state.cols * state.rows} · ${wallSpec.label} walls`;
        toggleBtn.textContent = 'Pause';
        toggleBtn.disabled = false;
      }
    };

    const reportEndOnce = () => {
      if (endReported || !state.over) return;
      endReported = true;
      stopFixedLoop();
      running = false;
      syncBest(state.score);
      draw();
      ctx.changed();
      if (state.won) {
        ctx.audio.tone(660, 0.12, 'triangle', 0.1, 980);
        ctx.haptic([20, 40, 30]);
        ctx.fx.confetti();
        ctx.end({
          title: 'Full-Board Victory!',
          color: '#10b981',
          figure: `${state.score} apples`,
          text: `Filled all ${state.cols * state.rows} squares (${speedSpec.label} · ${wallSpec.label}). Best: ${best}.`,
          score: String(state.score),
          look: 'See the board',
        });
      } else {
        ctx.audio.tone(210, 0.18, 'sawtooth', 0.08, 110);
        ctx.haptic([30, 30]);
        ctx.end({
          title: 'Game Over',
          color: '#dc2626',
          figure: `Score ${state.score}`,
          text: `${state.reason === 'wall' ? 'Wall collision' : 'Self collision'} (${speedSpec.label} · ${wallSpec.label}). Best: ${best}.`,
          score: String(state.score),
          look: 'See the board',
        });
      }
    };

    const advanceOneStep = () => {
      if (paused || !running || state.over) return;
      const res = step(state);
      state = res.state;
      if (res.ate) {
        syncBest(state.score);
        ctx.audio.tone(540, 0.06, 'triangle', 0.08, 720);
        ctx.haptic(8);
        ctx.changed();
      }
      if (state.over) {
        reportEndOnce();
        return;
      }
      draw();
    };

    const startFixedLoop = () => {
      if (stopLoop || paused || state.over || !running) return;
      accMs = 0;
      stopLoop = ctx.time.frame((dtSec) => {
        if (paused || !running || state.over) return;
        const clampedMs = Math.min(250, Math.max(0, dtSec * 1000));
        accMs += clampedMs;
        let stepsTaken = 0;
        while (accMs >= speedSpec.stepMs && stepsTaken < MAX_SUBSTEPS && !paused && !state.over && running) {
          accMs -= speedSpec.stepMs;
          advanceOneStep();
          stepsTaken += 1;
        }
        if (stepsTaken >= MAX_SUBSTEPS) accMs = 0;
      });
    };

    const steer = (dir) => {
      if (paused || state.over) return;
      const q = queueDirection(state, dir);
      state = q.state;
      if (!running) {
        running = true;
        startFixedLoop();
        draw();
        ctx.changed();
      } else if (q.accepted) {
        ctx.audio.tone(360, 0.03, 'sine', 0.03);
      }
    };

    const startFresh = () => {
      stopFixedLoop();
      seed = ((seed * 1664525 + 1013904223) >>> 0) || 1;
      state = createInitialState({
        cols: DEFAULT_COLS,
        rows: DEFAULT_ROWS,
        wrap: wallSpec.wrap,
        speed: speedSpec.id,
        seed,
      });
      running = false;
      paused = false;
      endReported = false;
      draw();
      ctx.changed();
    };

    const pauseRun = () => {
      paused = true;
      stopFixedLoop();
      draw();
    };

    const resumeRun = () => {
      if (!paused) return;
      paused = false;
      if (running && !state.over) {
        startFixedLoop();
      }
      draw();
    };

    // D-pad controls
    for (let i = 0; i < dpadBtns.length; i++) {
      const btn = dpadBtns[i];
      ctx.on(btn, 'click', () => {
        steer(btn.dataset.dir);
      });
    }

    // Start / Pause / Resume cabinet button
    ctx.on(toggleBtn, 'click', () => {
      if (state.over) return;
      if (paused) {
        resumeRun();
      } else if (!running) {
        running = true;
        startFixedLoop();
        draw();
        ctx.changed();
      } else {
        ctx.pause();
      }
    });

    ctx.on(restartBtn, 'click', () => {
      ctx.audio.tone(310, 0.05, 'triangle', 0.05);
      startFresh();
    });

    // Swipe gesture on board shell (Pointer + Touch fallback safe)
    ctx.on(shellEl, 'pointerdown', (e) => {
      if (paused || state.over) return;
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
        steer(dx > 0 ? 'right' : 'left');
      } else {
        steer(dy > 0 ? 'down' : 'up');
      }
    });

    const clearSwipe = () => {
      touchStartX = null;
      touchStartY = null;
      activePointerId = null;
    };
    ctx.on(shellEl, 'pointercancel', clearSwipe);
    ctx.on(shellEl, 'lostpointercapture', clearSwipe);

    // Keyboard controls
    ctx.onKey((event) => {
      if (state.over) return;
      const k = event.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        event.preventDefault();
        steer('up');
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        event.preventDefault();
        steer('down');
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        event.preventDefault();
        steer('left');
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        event.preventDefault();
        steer('right');
      } else if (k === ' ' && !event.target?.closest?.('button')) {
        event.preventDefault();
        if (paused) {
          resumeRun();
        } else if (!running) {
          running = true;
          startFixedLoop();
          draw();
        } else {
          ctx.pause();
        }
      } else if (k === 'r' || k === 'R') {
        event.preventDefault();
        startFresh();
      }
    });

    // Restore valid same-session save matching speed & wall mode
    if (
      ctx.saved &&
      ctx.saved.speed === speedSpec.id &&
      Boolean(ctx.saved.wrap) === wallSpec.wrap &&
      validateSavedState(ctx.saved)
    ) {
      state = {
        cols: ctx.saved.cols,
        rows: ctx.saved.rows,
        wrap: Boolean(ctx.saved.wrap),
        speed: speedSpec.id,
        seed: Number(ctx.saved.seed) || seed,
        prngState: (Number(ctx.saved.prngState) >>> 0) || seed,
        snake: ctx.saved.snake.map((seg) => ({ r: seg.r, c: seg.c })),
        dir: ctx.saved.dir,
        queue: [],
        food: ctx.saved.food ? { r: ctx.saved.food.r, c: ctx.saved.food.c } : null,
        score: Number(ctx.saved.score) || 0,
        steps: Number(ctx.saved.steps) || 0,
        over: Boolean(ctx.saved.over),
        won: Boolean(ctx.saved.won),
        reason: ctx.saved.reason ?? null,
      };
      syncBest(state.score);
      running = false;
      endReported = state.over;
      draw();
    } else {
      state = createInitialState({
        cols: DEFAULT_COLS,
        rows: DEFAULT_ROWS,
        wrap: wallSpec.wrap,
        speed: speedSpec.id,
        seed,
      });
      draw();
    }

    return {
      save: () =>
        state.over
          ? null
          : {
              cols: state.cols,
              rows: state.rows,
              wrap: state.wrap,
              speed: state.speed,
              seed: state.seed,
              prngState: state.prngState,
              snake: state.snake.map((seg) => ({ r: seg.r, c: seg.c })),
              dir: state.dir,
              food: state.food ? { r: state.food.r, c: state.food.c } : null,
              score: state.score,
              steps: state.steps,
              over: false,
              won: false,
              reason: null,
            },
      pause: pauseRun,
      resume: resumeRun,
      status: () =>
        state.over
          ? state.won
            ? `Full-board win (${state.score})`
            : `Game over (${state.score})`
          : `Score ${state.score} · Best ${best} (${speedSpec.label} · ${wallSpec.label})`,
      unmount: () => {
        stopFixedLoop();
        running = false;
        paused = true;
      },
    };
  },
};
