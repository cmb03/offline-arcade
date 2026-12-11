// Nonograms: UI, sticky row/col clues, fill/cross tools, optional drag,
// clue completion markers, opt-in mistake check, undo, and contract seam.
// Pure rules & uniqueness solver live in engine.js.
import css from './style.css';
import {
  CROSS,
  EMPTY,
  evaluateBoard,
  FILL,
  setCell,
  SIZES,
  start,
} from './engine.js';

export default {
  css,
  tagline: 'Follow row and column run clues to reveal a unique pixel picture.',
  sides: [{ name: 'Solo', color: '#1d4ed8' }],
  options: [
    {
      key: 'size',
      label: 'Grid',
      values: ['5×5', '10×10', '15×15'],
      def: 0,
      rule: true,
    },
    {
      key: 'check',
      label: 'Mistake check',
      values: ['Off', 'On'],
      def: 0,
    },
  ],
  rules: [
    '<b>Read the clues.</b> Numbers beside each row and above each column show the lengths of consecutive filled blocks in order, separated by at least one blank square.',
    '<b>Fill or cross out.</b> Switch between Fill (■) and Cross (×) to mark filled squares and rule out blanks. Tap any cell (or drag across cells on 5×5 and 10×10).',
    '<b>Sticky clues on 15×15.</b> Pan inside the board on narrow screens — row and column clues stay pinned so you never lose your place.',
    '<b>Clue completion & opt-in mistake check.</b> Matched rows and columns highlight in green with a check. Turn on Mistake check anytime if you want wrong fills flagged with !.',
  ],
  rulesTip:
    'Every puzzle is verified to have exactly one solution. Use arrow keys + Enter to mark, X for Cross mode, and Next Puzzle to cycle through curated boards.',

  mount(ctx) {
    const { root, opts } = ctx;
    const sizeIdx = Number.isInteger(opts.size) ? opts.size : 0;
    const size = SIZES[sizeIdx] ?? 5;
    const mistakeCheck = opts.check === 1;

    let puzzleIndex = 0;
    let state = start(size, puzzleIndex);
    let tool = FILL;
    let over = false;
    let paused = false;
    let activeRow = 0;
    let activeCol = 0;
    let dragVal = -1;
    let dragPending = null;
    const history = [];
    let note = 'Every puzzle is proved to have a single unique solution.';

    const buildBoardHtml = () => {
      const { puzzle } = state;
      const N = puzzle.size;
      const colHeaders = puzzle.colClues
        .map((cl, c) => {
          const bRight = (c + 1) % 5 === 0 && c < N - 1 ? ' b-right' : '';
          return `<th class="col-clue${bRight}" data-col="${c}" scope="col"><div class="clue-stack">${cl
            .map((n) => `<span>${n}</span>`)
            .join('')}</div></th>`;
        })
        .join('');

      const rowsHtml = puzzle.rowClues
        .map((cl, r) => {
          const bBottom = (r + 1) % 5 === 0 && r < N - 1 ? ' b-bottom' : '';
          const tds = Array.from({ length: N }, (_, c) => {
            const idx = r * N + c;
            const bRight = (c + 1) % 5 === 0 && c < N - 1 ? ' b-right' : '';
            return `<td class="ng-td${bRight}${bBottom}"><button type="button" class="ng-cell" data-idx="${idx}" data-r="${r}" data-c="${c}" aria-label="Row ${r + 1} Col ${c + 1}, empty"></button></td>`;
          }).join('');
          return `<tr><th class="row-clue${bBottom}" data-row="${r}" scope="row">${cl.join(' ')}</th>${tds}</tr>`;
        })
        .join('');

      return `
        <table class="ng-table sz-${N}" role="grid" aria-label="Nonogram ${N} by ${N} puzzle ${puzzle.title}">
          <thead>
            <tr>
              <th class="ng-corner" scope="col">${N}×${N}</th>
              ${colHeaders}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;
    };

    root.innerHTML = `
      <div class="ng-hud">
        <div class="sc"><b class="puz-title"></b></div>
        <button type="button" class="sc mid">Rules</button>
        <button type="button" class="sc next-btn">Next Board</button>
      </div>
      <div class="tool-row">
        <div class="tool-group" role="group" aria-label="Marking tool">
          <button type="button" class="tool-btn fill-btn active" aria-pressed="true">■ Fill</button>
          <button type="button" class="tool-btn cross-btn" aria-pressed="false">× Cross</button>
        </div>
      </div>
      <div class="ng-viewport"></div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint" aria-live="polite"></p>`;

    const titleEl = root.querySelector('.puz-title');
    const rulesBtn = root.querySelector('.mid');
    const nextBtn = root.querySelector('.next-btn');
    const fillBtn = root.querySelector('.fill-btn');
    const crossBtn = root.querySelector('.cross-btn');
    const viewportEl = root.querySelector('.ng-viewport');
    const statusEl = root.querySelector('.status');
    const hintEl = root.querySelector('.hint');

    let cellEls = [];
    let rowClueEls = [];
    let colClueEls = [];

    const mountTable = () => {
      viewportEl.innerHTML = buildBoardHtml();
      cellEls = [...viewportEl.querySelectorAll('.ng-cell')];
      rowClueEls = [...viewportEl.querySelectorAll('.row-clue')];
      colClueEls = [...viewportEl.querySelectorAll('.col-clue')];
    };

    const statusSummary = () => {
      const ev = evaluateBoard(state);
      return `${state.puzzle.size}×${state.puzzle.size} ${state.puzzle.title} · ${ev.filledCount}/${ev.targetCount} filled`;
    };

    const draw = () => {
      const ev = evaluateBoard(state);
      const N = state.puzzle.size;
      const mistakeSet = new Set(mistakeCheck ? ev.mistakes : []);

      titleEl.textContent = `${state.puzzle.title} (${state.puzzle.index + 1}/${state.puzzle.totalInSize})`;
      fillBtn.classList.toggle('active', tool === FILL);
      fillBtn.setAttribute('aria-pressed', String(tool === FILL));
      crossBtn.classList.toggle('active', tool === CROSS);
      crossBtn.setAttribute('aria-pressed', String(tool === CROSS));

      rowClueEls.forEach((el, r) => {
        el.classList.toggle('done', ev.rowDone[r]);
        el.classList.toggle('active-line', !over && r === activeRow);
        const base = state.puzzle.rowClues[r].join(' ');
        el.textContent = ev.rowDone[r] ? `✓ ${base}` : base;
      });

      colClueEls.forEach((el, c) => {
        el.classList.toggle('done', ev.colDone[c]);
        el.classList.toggle('active-line', !over && c === activeCol);
      });

      cellEls.forEach((el, i) => {
        const val = state.cells[i];
        const isMistake = mistakeSet.has(i);
        el.className = 'ng-cell';
        if (isMistake) {
          el.classList.add('mistake');
          el.textContent = '!';
        } else if (val === FILL) {
          el.classList.add('fill');
          el.textContent = '';
        } else if (val === CROSS) {
          el.classList.add('cross');
          el.textContent = '×';
        } else {
          el.textContent = '';
        }

        const r = Math.floor(i / N) + 1;
        const c = (i % N) + 1;
        const desc = isMistake
          ? 'wrong fill'
          : val === FILL
            ? 'filled'
            : val === CROSS
              ? 'crossed out'
              : 'empty';
        el.setAttribute('aria-label', `Row ${r} Col ${c}, ${desc}`);
      });

      if (over) {
        statusEl.textContent = `Solved: ${state.puzzle.title}!`;
        statusEl.style.background = '#15803d';
      } else if (mistakeCheck && ev.mistakes.length > 0) {
        statusEl.textContent = `${ev.mistakes.length} mistake${ev.mistakes.length === 1 ? '' : 's'} marked`;
        statusEl.style.background = '#b91c1c';
      } else {
        statusEl.textContent = `${ev.filledCount} / ${ev.targetCount} squares filled`;
        statusEl.style.background = '#1d4ed8';
      }

      hintEl.textContent = over
        ? `Picture revealed: ${state.puzzle.title}. Tap Next Board for another verified puzzle.`
        : note;
    };

    const finish = () => {
      over = true;
      draw();
      ctx.end({
        title: `Solved: ${state.puzzle.title}!`,
        color: '#15803d',
        figure: `${state.puzzle.size}×${state.puzzle.size}`,
        text: `All row and column clues satisfied on verified puzzle "${state.puzzle.title}".`,
        look: 'See the picture',
      });
      ctx.fx.confetti();
      ctx.haptic([30, 30, 60]);
      [523, 659, 784, 1046].forEach((f, k) =>
        ctx.audio.tone(f, 0.14, 'square', 0.08, 0, 0.06 + k * 0.08)
      );
    };

    const applyCellChange = (idx, nextVal, recordSnapshot = true) => {
      if (over || paused) return false;
      if (recordSnapshot) {
        history.push(state.cells.slice());
      }
      const res = setCell(state, idx, nextVal);
      if (!res.changed) {
        if (recordSnapshot) history.pop();
        return false;
      }
      state = res.state;
      activeRow = Math.floor(idx / state.puzzle.size);
      activeCol = idx % state.puzzle.size;

      const ev = evaluateBoard(state);
      if (mistakeCheck && nextVal === FILL && ev.mistakes.includes(idx)) {
        ctx.audio.tone(200, 0.08, 'sawtooth', 0.06);
        note = 'Mistake check: that square is not part of the unique solution.';
      } else {
        ctx.audio.tone(nextVal === FILL ? 520 : nextVal === CROSS ? 360 : 280, 0.04, 'triangle', 0.06);
        note =
          ev.rowDone[activeRow] && ev.colDone[activeCol]
            ? `Row ${activeRow + 1} and Col ${activeCol + 1} clues matched!`
            : `Active cell: Row ${activeRow + 1}, Col ${activeCol + 1}.`;
      }

      ctx.haptic(6);
      draw();
      ctx.changed();
      if (!over && ev.solved) finish();
      return true;
    };

    const toggleCellWithTool = (idx, activeTool) => {
      const cur = state.cells[idx];
      const nextVal = cur === activeTool ? EMPTY : activeTool;
      return applyCellChange(idx, nextVal, true);
    };

    const undo = () => {
      if (!history.length || paused) return;
      const prev = history.pop();
      state = { ...state, cells: prev };
      over = false;
      note = 'Undid last mark.';
      draw();
      ctx.audio.tone(440, 0.08, 'triangle', 0.07, 280);
      ctx.changed();
    };

    const loadPuzzle = (nextIdx) => {
      puzzleIndex = nextIdx;
      state = start(size, puzzleIndex);
      history.length = 0;
      over = false;
      activeRow = 0;
      activeCol = 0;
      note = `Loaded verified ${size}×${size} puzzle: ${state.puzzle.title}.`;
      mountTable();
      draw();
      ctx.changed();
    };

    ctx.on(fillBtn, 'click', () => {
      tool = FILL;
      draw();
    });

    ctx.on(crossBtn, 'click', () => {
      tool = CROSS;
      draw();
    });

    ctx.on(rulesBtn, 'click', () => ctx.rules());

    ctx.on(nextBtn, 'click', () => {
      loadPuzzle((puzzleIndex + 1) % state.puzzle.totalInSize);
    });

    // Tap-first interaction (works on all sizes + simulated DOM).
    ctx.on(viewportEl, 'click', (event) => {
      // Suppress the click synthesized by a completed drag, not a later tap.
      const dragged = dragPending?.moved && event.detail > 0;
      dragPending = null;
      if (dragged) return;
      const btn = event.target.closest('.ng-cell');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      if (Number.isInteger(idx)) toggleCellWithTool(idx, tool);
    });

    ctx.on(viewportEl, 'contextmenu', (event) => {
      const btn = event.target.closest('.ng-cell');
      if (!btn) return;
      event.preventDefault();
      const idx = Number(btn.dataset.idx);
      if (Number.isInteger(idx)) toggleCellWithTool(idx, CROSS);
    });

    // Optional drag painting on 5x5 and 10x10 (15x15 keeps touch drag free for smooth panning).
    ctx.on(viewportEl, 'pointerdown', (event) => {
      if (size === 15 || !event.isPrimary || event.button !== 0) return;
      const btn = event.target.closest('.ng-cell');
      if (!btn || over || paused) return;
      const idx = Number(btn.dataset.idx);
      if (!Number.isInteger(idx)) return;
      const cur = state.cells[idx];
      dragVal = cur === tool ? EMPTY : tool;
      dragPending = { pointerId: event.pointerId, startIdx: idx, moved: false, snapshotSaved: false };
    });

    const resetDrag = () => {
      dragVal = -1;
      dragPending = null;
    };
    const dragTo = (event, target) => {
      if (dragVal < 0 || dragPending?.pointerId !== event.pointerId || over || paused) return;
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
        resetDrag();
        return;
      }
      const btn = target?.closest('.ng-cell');
      if (!btn || !viewportEl.contains(btn)) return;
      const idx = Number(btn.dataset.idx);
      if (!Number.isInteger(idx)) return;
      if (idx !== dragPending.startIdx) {
        if (!dragPending.snapshotSaved) {
          history.push(state.cells.slice());
          dragPending.snapshotSaved = true;
          applyCellChange(dragPending.startIdx, dragVal, false);
        }
        dragPending.moved = true;
        applyCellChange(idx, dragVal, false);
      }
    };
    ctx.on(viewportEl, 'pointerover', (event) => dragTo(event, event.target));
    ctx.on(viewportEl, 'pointermove', (event) => {
      // Touch has implicit pointer capture; use the cell beneath the contact.
      if (dragVal >= 0 && event.pointerType !== 'mouse') {
        dragTo(event, root.ownerDocument.elementFromPoint(event.clientX, event.clientY));
      }
    });

    ctx.on(root.ownerDocument, 'pointerup', (event) => {
      if (dragPending?.pointerId !== event.pointerId) return;
      if (viewportEl.contains(event.target)) dragVal = -1;
      else resetDrag();
    }, { capture: true });
    ctx.on(root.ownerDocument, 'pointercancel', (event) => {
      if (dragPending?.pointerId === event.pointerId) resetDrag();
    }, { capture: true });

    ctx.onKey((event) => {
      if (over || paused) return;
      const N = state.puzzle.size;
      const active = root.ownerDocument.activeElement;
      const activeIdx = cellEls.indexOf(active);
      if (activeIdx >= 0) {
        activeRow = Math.floor(activeIdx / N);
        activeCol = activeIdx % N;
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        activeRow = (activeRow + N - 1) % N;
        cellEls[activeRow * N + activeCol]?.focus();
        draw();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        activeRow = (activeRow + 1) % N;
        cellEls[activeRow * N + activeCol]?.focus();
        draw();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        activeCol = (activeCol + N - 1) % N;
        cellEls[activeRow * N + activeCol]?.focus();
        draw();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        activeCol = (activeCol + 1) % N;
        cellEls[activeRow * N + activeCol]?.focus();
        draw();
      } else if (event.key === 'x' || event.key === 'X') {
        event.preventDefault();
        tool = tool === CROSS ? FILL : CROSS;
        draw();
      }
    });

    if (
      ctx.saved &&
      ctx.saved.size === size &&
      Number.isInteger(ctx.saved.puzzleIndex) &&
      Array.isArray(ctx.saved.cells) &&
      ctx.saved.cells.length === size * size
    ) {
      puzzleIndex = ctx.saved.puzzleIndex;
      state = start(size, puzzleIndex);
      state.cells = ctx.saved.cells.slice();
      note = `Resumed ${state.puzzle.title}.`;
      mountTable();
      draw();
    } else {
      mountTable();
      draw();
    }

    return {
      save: () =>
        over
          ? null
          : {
              size: state.puzzle.size,
              puzzleIndex,
              cells: state.cells,
            },
      undo,
      canUndo: () => history.length > 0,
      pause: () => {
        paused = true;
        resetDrag();
      },
      resume: () => {
        paused = false;
        draw();
      },
      status: statusSummary,
      unmount: resetDrag,
    };
  },
};
