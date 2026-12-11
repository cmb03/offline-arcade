// Minesweeper: UI, explicit Flag mode, chord, timer, and contract seam.
// Pure rules live in engine.js.
import css from './style.css';
import {
  chord,
  counts,
  createEmpty,
  neighbors,
  PRESETS,
  reveal,
  toggleFlag,
} from './engine.js';

const formatTime = (sec) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export default {
  css,
  tagline: 'Reveal safe tiles, flag every mine, and chord numbered cells.',
  sides: [{ name: 'Solo', color: '#1d4ed8' }],
  options: [
    {
      key: 'preset',
      label: 'Board',
      values: PRESETS.map((p) => p.label),
      def: 0,
      rule: true,
    },
  ],
  rules: [
    '<b>First tap is always safe.</b> Mines are placed after your opening reveal so your first move never hits a mine.',
    '<b>Numbers show adjacent mines.</b> Each revealed number tells you how many of the 8 surrounding tiles minesweeper-hidden a mine.',
    '<b>Explicit Flag mode (no long-press required).</b> Switch between Reveal and Flag above the board to mark mines (or right-click / press F on desktop).',
    '<b>Chord numbered tiles.</b> Tap a revealed number once that exact count of flags is placed around it to open all remaining neighbors at once. Wrong flags will detonate an unflagged mine!',
  ],
  rulesTip:
    'Use arrow keys to move, Enter to reveal/chord, and F to flag. Timer pauses automatically when you open Rules or Pause.',

  mount(ctx) {
    const { root, opts } = ctx;
    const presetIdx = Number.isInteger(opts.preset) ? opts.preset : 0;
    const preset = PRESETS[presetIdx] ?? PRESETS[0];

    let state = createEmpty(preset.rows, preset.cols, preset.mines);
    let flagMode = false;
    let elapsed = 0;
    let paused = false;
    let focusIdx = 0;
    let note = 'Tap any tile to start — first reveal is always safe.';
    let stopTick = () => {};

    const total = preset.rows * preset.cols;

    root.innerHTML = `
      <div class="ms-hud">
        <div class="sc"><span aria-hidden="true">⚑</span><b class="mines-left">${preset.mines}</b><span>left</span></div>
        <button type="button" class="sc mid">Rules</button>
        <div class="sc"><span aria-hidden="true">⏱</span><b class="timer-val">00:00</b></div>
      </div>
      <div class="tool-row">
        <div class="tool-group" role="group" aria-label="Tap action mode">
          <button type="button" class="tool-btn reveal-btn active" aria-pressed="true">Reveal</button>
          <button type="button" class="tool-btn flag-btn flag-on" aria-pressed="false">⚑ Flag</button>
        </div>
      </div>
      <div class="board-rim">
        <div class="ms-grid cols-${preset.cols}" role="grid" aria-label="Minesweeper ${preset.rows} by ${preset.cols} board">
          ${Array.from(
            { length: total },
            (_, i) =>
              `<button type="button" class="cell" data-idx="${i}" aria-label="Row ${Math.floor(i / preset.cols) + 1} Col ${(i % preset.cols) + 1}, hidden"></button>`
          ).join('')}
        </div>
      </div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint" aria-live="polite"></p>`;

    const minesLeftEl = root.querySelector('.mines-left');
    const rulesBtn = root.querySelector('.mid');
    const timerEl = root.querySelector('.timer-val');
    const revealBtn = root.querySelector('.reveal-btn');
    const flagBtn = root.querySelector('.flag-btn');
    const gridEl = root.querySelector('.ms-grid');
    const cells = [...root.querySelectorAll('.cell')];
    const statusEl = root.querySelector('.status');
    const hintEl = root.querySelector('.hint');

    const startTimer = () => {
      stopTick();
      if (state.over || paused || !state.placed) return;
      stopTick = ctx.time.every(1000, () => {
        if (!paused && !state.over && state.placed) {
          elapsed += 1;
          timerEl.textContent = formatTime(elapsed);
        }
      });
    };

    const statusSummary = () => {
      const c = counts(state);
      return `${preset.label} · ${c.minesLeft} mines left · ${formatTime(elapsed)}`;
    };

    const draw = () => {
      const c = counts(state);
      minesLeftEl.textContent = String(c.minesLeft);
      timerEl.textContent = formatTime(elapsed);

      revealBtn.classList.toggle('active', !flagMode);
      revealBtn.setAttribute('aria-pressed', String(!flagMode));
      flagBtn.classList.toggle('active', flagMode);
      flagBtn.setAttribute('aria-pressed', String(flagMode));

      cells.forEach((el, i) => {
        const isOpen = state.revealed[i];
        const isFlag = state.flagged[i];
        const isMine = state.mines[i];
        const adj = state.adj[i];

        el.className = 'cell';
        let label = '';
        let ariaState = 'hidden';

        if (state.over && !state.won) {
          if (i === state.exploded) {
            el.classList.add('open', 'exploded');
            label = '✹';
            ariaState = 'detonated mine';
          } else if (isFlag && !isMine) {
            el.classList.add('wrong-flag');
            label = '✕';
            ariaState = 'wrong flag';
          } else if (isMine && !isFlag) {
            el.classList.add('open', 'mine');
            label = '✹';
            ariaState = 'mine';
          } else if (isFlag && isMine) {
            el.classList.add('flagged');
            label = '⚑';
            ariaState = 'flagged mine';
          } else if (isOpen) {
            el.classList.add('open');
            if (adj > 0) {
              el.classList.add(`n${adj}`);
              label = String(adj);
              ariaState = `${adj} adjacent mines`;
            } else {
              ariaState = 'clear';
            }
          }
        } else if (isOpen) {
          el.classList.add('open');
          if (adj > 0) {
            el.classList.add(`n${adj}`);
            label = String(adj);
            ariaState = `${adj} adjacent mines`;
            const nbs = neighbors(state.rows, state.cols, i);
            const flg = nbs.filter((n) => state.flagged[n]).length;
            const hid = nbs.filter((n) => !state.revealed[n] && !state.flagged[n]).length;
            if (!state.over && flg === adj && hid > 0) {
              el.classList.add('chordable');
              ariaState += ', tap to chord';
            }
          } else {
            ariaState = 'clear';
          }
        } else if (isFlag) {
          el.classList.add('flagged');
          label = '⚑';
          ariaState = 'flagged';
        }

        el.textContent = label;
        const r = Math.floor(i / state.cols) + 1;
        const col = (i % state.cols) + 1;
        el.setAttribute('aria-label', `Row ${r} Col ${col}, ${ariaState}`);
      });

      if (state.over) {
        statusEl.textContent = state.won ? 'Board Cleared!' : 'Mine Detonated';
        statusEl.style.background = state.won ? '#15803d' : '#b91c1c';
      } else {
        statusEl.textContent = flagMode ? 'Flag Mode (⚑)' : 'Reveal Mode';
        statusEl.style.background = flagMode ? '#b45309' : '#1d4ed8';
      }
      hintEl.textContent = note;
    };

    const finish = () => {
      stopTick();
      if (state.won) {
        ctx.end({
          title: 'You cleared the field!',
          color: '#15803d',
          figure: formatTime(elapsed),
          text: `All ${total - state.mineCount} safe tiles revealed on ${preset.label}.`,
          look: 'See the board',
        });
        ctx.fx.confetti();
        ctx.haptic([30, 30, 60]);
        [523, 659, 784, 1046].forEach((f, k) =>
          ctx.audio.tone(f, 0.14, 'square', 0.08, 0, 0.06 + k * 0.08)
        );
      } else {
        ctx.end({
          title: 'Mine Hit',
          color: '#b91c1c',
          figure: formatTime(elapsed),
          text: `Hit a mine on ${preset.label}. Wrong flags are marked with ✕.`,
          look: 'See the board',
        });
        ctx.haptic([60, 40, 80]);
        [260, 180].forEach((f, k) =>
          ctx.audio.tone(f, 0.18, 'sawtooth', 0.08, 0, 0.04 + k * 0.1)
        );
      }
    };

    const doFlag = (idx) => {
      if (state.over || paused) return;
      const res = toggleFlag(state, idx);
      if (!res.changed) return;
      state = res.state;
      note = state.flagged[idx]
        ? 'Placed flag. Tap a numbered cell when its flags match to chord.'
        : 'Removed flag.';
      ctx.audio.tone(state.flagged[idx] ? 520 : 340, 0.05, 'triangle', 0.07);
      ctx.haptic(10);
      draw();
      ctx.changed();
    };

    const doRevealOrChord = (idx) => {
      if (state.over || paused) return;
      const wasPlaced = state.placed;

      if (state.revealed[idx] && state.adj[idx] > 0) {
        const res = chord(state, idx);
        if (!res.changed) {
          note = `Need ${state.adj[idx]} flags around this cell to chord (${res.flagCount} placed).`;
          ctx.audio.tone(210, 0.05, 'sine', 0.04);
          draw();
          return;
        }
        state = res.state;
        note = res.hitMine
          ? 'Wrong flag — chording revealed a mine!'
          : `Chorded ${res.opened.length} tile${res.opened.length === 1 ? '' : 's'}.`;
        ctx.audio.tone(res.hitMine ? 160 : 620, 0.07, 'triangle', 0.09);
        ctx.haptic(res.hitMine ? 40 : 14);
        draw();
        ctx.changed();
        if (state.over) finish();
        return;
      }

      if (state.flagged[idx]) {
        note = 'Tile is flagged. Switch to Flag mode to unflag it first.';
        draw();
        return;
      }

      const res = reveal(state, idx);
      if (!res.changed) return;
      state = res.state;
      if (!wasPlaced && state.placed && !state.over) startTimer();
      note = res.hitMine
        ? 'Detonated a mine.'
        : res.opened.length > 1
          ? `Opened ${res.opened.length} safe tiles.`
          : 'Tile revealed.';
      ctx.audio.tone(res.hitMine ? 160 : 480, 0.055, 'triangle', 0.07);
      ctx.haptic(res.opened.length > 4 ? 14 : 8);
      draw();
      ctx.changed();
      if (state.over) finish();
    };

    ctx.on(revealBtn, 'click', () => {
      flagMode = false;
      note = 'Reveal mode: tap hidden tiles to open, or tap satisfied numbers to chord.';
      draw();
    });

    ctx.on(flagBtn, 'click', () => {
      flagMode = true;
      note = 'Flag mode: tap hidden tiles to place or remove flags.';
      draw();
    });

    ctx.on(rulesBtn, 'click', () => ctx.rules());

    ctx.on(gridEl, 'click', (event) => {
      const btn = event.target.closest('.cell');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      if (!Number.isInteger(idx)) return;
      focusIdx = idx;
      if (flagMode && !state.revealed[idx]) doFlag(idx);
      else doRevealOrChord(idx);
    });

    ctx.on(gridEl, 'contextmenu', (event) => {
      // An explicit right click can flag; a touch context menu never does.
      if (event.button !== 2 || event.pointerType === 'touch' || event.pointerType === 'pen') return;
      const btn = event.target.closest('.cell');
      if (!btn) return;
      event.preventDefault();
      const idx = Number(btn.dataset.idx);
      if (Number.isInteger(idx)) doFlag(idx);
    });

    ctx.onKey((event) => {
      if (state.over || paused) return;
      const active = root.ownerDocument.activeElement;
      const activeIdx = cells.indexOf(active);
      if (activeIdx >= 0) focusIdx = activeIdx;

      const r = Math.floor(focusIdx / state.cols);
      const c = focusIdx % state.cols;
      let nextIdx = -1;

      if (event.key === 'ArrowUp') nextIdx = ((r + state.rows - 1) % state.rows) * state.cols + c;
      else if (event.key === 'ArrowDown') nextIdx = ((r + 1) % state.rows) * state.cols + c;
      else if (event.key === 'ArrowLeft') nextIdx = r * state.cols + ((c + state.cols - 1) % state.cols);
      else if (event.key === 'ArrowRight') nextIdx = r * state.cols + ((c + 1) % state.cols);
      else if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        doFlag(focusIdx);
        return;
      }

      if (nextIdx >= 0) {
        event.preventDefault();
        focusIdx = nextIdx;
        cells[focusIdx].focus();
      }
    });

    // Restore same-session save if preset dimensions match.
    if (
      ctx.saved &&
      ctx.saved.rows === preset.rows &&
      ctx.saved.cols === preset.cols &&
      Array.isArray(ctx.saved.mines) &&
      ctx.saved.mines.length === total
    ) {
      state = {
        rows: ctx.saved.rows,
        cols: ctx.saved.cols,
        mineCount: ctx.saved.mineCount,
        placed: Boolean(ctx.saved.placed),
        mines: ctx.saved.mines.slice(),
        adj: ctx.saved.adj.slice(),
        revealed: ctx.saved.revealed.slice(),
        flagged: ctx.saved.flagged.slice(),
        over: false,
        won: false,
        exploded: -1,
      };
      elapsed = Number(ctx.saved.elapsed) || 0;
      note = 'Resumed saved board.';
      draw();
      startTimer();
    } else {
      draw();
    }

    return {
      save: () =>
        state.over || !state.placed
          ? null
          : {
              rows: state.rows,
              cols: state.cols,
              mineCount: state.mineCount,
              placed: state.placed,
              mines: state.mines,
              adj: state.adj,
              revealed: state.revealed,
              flagged: state.flagged,
              elapsed,
            },
      undo: () => {},
      canUndo: () => false,
      pause: () => {
        paused = true;
        stopTick();
      },
      resume: () => {
        paused = false;
        draw();
        startTimer();
      },
      status: statusSummary,
      unmount: () => {
        stopTick();
      },
    };
  },
};
