// Dots and Boxes: UI, unambiguous 360px preview/confirm taps, keyboard nav,
// and contract lifecycle seam. Pure rules & CPU live in engine.js.
import css from './style.css';
import {
  apply,
  choose,
  edgeInfo,
  edgeLabel,
  hEdge,
  isLegal,
  scores,
  SIZES,
  start,
  vEdge,
} from './engine.js';

const SIDES = [
  { name: 'Blue', color: '#1d4ed8' },
  { name: 'Orange', color: '#c2410c' },
];

const SYMBOLS = ['●', '◆'];

export default {
  css,
  tagline: 'Claim edges, close boxes for extra turns, and outsmart chains.',
  sides: SIDES,
  options: [
    {
      key: 'size',
      label: 'Board',
      values: ['3×3', '4×4', '5×5'],
      def: 1,
      rule: true,
    },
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
      values: ['On', 'Off'],
      def: 0,
    },
  ],
  rules: [
    '<b>Choose a board.</b> Play on 3×3 (9 boxes), 4×4 (16 boxes), or 5×5 (25 boxes).',
    '<b>Claim one edge.</b> On your turn, select any free horizontal or vertical line between two dots. With Tap Confirm on, tap once to preview the exact edge and tap Claim (or tap the same edge again) to lock it in.',
    '<b>Complete boxes for bonus turns.</b> Closing the fourth side of one or two boxes claims both boxes for your side and grants you another turn immediately.',
    '<b>Win.</b> Play continues until every edge is claimed. Most boxes wins; equal scores on even boards (such as 8–8 on 4×4) are a draw.',
  ],
  rulesTip:
    'Players are marked by both color and shape/initials (● Blue/You vs ◆ Orange/CPU). Use arrow keys to step across edges and Enter to preview or claim.',

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    const sizeIdx = Number.isInteger(opts.size) ? opts.size : 1;
    const boardSize = SIZES[sizeIdx] ?? 4;
    const useConfirm = opts.confirm !== 1;
    const seat = (side) => seats[side === 1 ? 0 : 1];
    const isCpu = (side) => seat(side).kind === 'cpu';
    const solo = seats.filter((s) => s.kind === 'human').length === 1;
    const boxStamp = (side) =>
      side === 1 ? (solo ? 'YOU' : 'P1') : solo ? 'CPU' : 'P2';
    const symFor = (side) => (side === 1 ? SYMBOLS[0] : SYMBOLS[1]);

    let state = start(boardSize);
    let turn = 1;
    const history = [];
    let lastEdge = -1;
    let lastBoxes = [];
    let previewEdge = -1;
    let over = false;
    let winner = 0;
    let thinking = false;
    let paused = false;
    let note = useConfirm
      ? 'Tap any free edge to preview it, then tap Claim Edge (or double-tap it).'
      : 'Tap any free edge to claim it.';
    let focusEdge = 0;
    let stopTurn = () => {};

    const canPlay = () => !demo && !over && !thinking && !paused && !isCpu(turn);

    // Build exact (2N+1) x (2N+1) disjoint grid HTML.
    const cells = [];
    const dim = boardSize * 2 + 1;
    for (let gr = 0; gr < dim; gr++) {
      for (let gc = 0; gc < dim; gc++) {
        const rEven = gr % 2 === 0;
        const cEven = gc % 2 === 0;
        if (rEven && cEven) {
          cells.push('<span class="dot" aria-hidden="true"></span>');
        } else if (rEven && !cEven) {
          const r = gr >> 1;
          const c = gc >> 1;
          const eIdx = hEdge(boardSize, r, c);
          cells.push(
            `<button type="button" class="edge h free" data-edge="${eIdx}" aria-label="${edgeLabel(boardSize, eIdx)}, free"><span class="bar"></span></button>`
          );
        } else if (!rEven && cEven) {
          const r = gr >> 1;
          const c = gc >> 1;
          const eIdx = vEdge(boardSize, r, c);
          cells.push(
            `<button type="button" class="edge v free" data-edge="${eIdx}" aria-label="${edgeLabel(boardSize, eIdx)}, free"><span class="bar"></span></button>`
          );
        } else {
          const br = gr >> 1;
          const bc = gc >> 1;
          const bIdx = br * boardSize + bc;
          cells.push(
            `<div class="box" data-box="${bIdx}" aria-label="Box ${bIdx + 1}, unclaimed"><span class="b-sym"></span><span class="b-tag"></span></div>`
          );
        }
      }
    }

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><span class="sym" aria-hidden="true">${SYMBOLS[0]}</span><b>0</b><span></span><em class="turn-mark">TURN ▶</em></div>
        <button type="button" class="sc mid">Rules</button>
        <div class="sc"><span class="sym" aria-hidden="true">${SYMBOLS[1]}</span><b>0</b><span></span><em class="turn-mark">TURN ▶</em></div>
      </div>
      <div class="board-frame">
        <div class="dab-grid sz-${boardSize}" role="group" aria-label="Dots and Boxes ${boardSize} by ${boardSize} board">
          ${cells.join('')}
        </div>
      </div>
      <div class="confirm-bar confirm-hidden" role="region" aria-label="Confirm selected edge">
        <span class="confirm-label"></span>
        <div class="confirm-actions">
          <button type="button" class="cancel-btn">Cancel</button>
          <button type="button" class="confirm-btn">Claim Edge</button>
        </div>
      </div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint" aria-live="polite"></p>`;

    const [chip0, rulesBtn, chip1] = root.querySelectorAll('.sc');
    const chips = [chip0, chip1];
    const gridEl = root.querySelector('.dab-grid');
    const edgeMap = new Map();
    root.querySelectorAll('.edge').forEach((el) => {
      edgeMap.set(Number(el.dataset.edge), el);
    });
    const boxMap = new Map();
    root.querySelectorAll('.box').forEach((el) => {
      boxMap.set(Number(el.dataset.box), el);
    });
    const confirmBar = root.querySelector('.confirm-bar');
    const confirmLabel = root.querySelector('.confirm-label');
    const cancelBtn = root.querySelector('.cancel-btn');
    const confirmBtn = root.querySelector('.confirm-btn');
    const statusEl = root.querySelector('.status');
    const hintEl = root.querySelector('.hint');

    chips.forEach((chip, i) => {
      const b = chip.querySelector('b');
      const sym = chip.querySelector('.sym');
      const nameSpan = chip.querySelectorAll('span')[1];
      if (b) b.style.color = seats[i].color;
      if (sym) sym.style.color = seats[i].color;
      if (nameSpan) nameSpan.textContent = seats[i].name;
    });

    const verdict = (winSide) => {
      if (!winSide) return 'Draw';
      if (!solo) return `${symFor(winSide)} ${seat(winSide).name} wins!`;
      return isCpu(winSide)
        ? `${symFor(winSide)} ${seat(winSide).name} wins`
        : `${symFor(winSide)} You win!`;
    };

    const statusSummary = () => {
      const sc = scores(state);
      return `${SYMBOLS[0]} ${seats[0].name} ${sc.p1} – ${sc.p2} ${seats[1].name} ${SYMBOLS[1]}`;
    };

    const draw = () => {
      const sc = scores(state);
      const freshSet = new Set(lastBoxes);

      for (const [eIdx, el] of edgeMap.entries()) {
        const owner = state.edges[eIdx];
        const isFree = owner === 0;
        const isPrev = isFree && eIdx === previewEdge;
        el.classList.toggle('free', isFree);
        el.classList.toggle('taken', !isFree);
        el.classList.toggle('p1', owner === 1);
        el.classList.toggle('p2', owner === -1);
        el.classList.toggle('preview', isPrev);
        el.classList.toggle('last', eIdx === lastEdge);

        const stateText = isFree
          ? isPrev
            ? 'previewed, press Claim or Enter again to confirm'
            : 'free'
          : `claimed by ${seat(owner).name} (${boxStamp(owner)})`;
        el.setAttribute('aria-label', `${edgeLabel(boardSize, eIdx)}, ${stateText}`);
      }

      for (const [bIdx, el] of boxMap.entries()) {
        const owner = state.boxes[bIdx];
        el.classList.toggle('p1', owner === 1);
        el.classList.toggle('p2', owner === -1);
        el.classList.toggle('fresh', freshSet.has(bIdx));
        const symEl = el.querySelector('.b-sym');
        const tagEl = el.querySelector('.b-tag');
        if (owner === 0) {
          if (symEl) symEl.textContent = '';
          if (tagEl) tagEl.textContent = '';
          el.setAttribute('aria-label', `Box ${bIdx + 1}, unclaimed`);
        } else {
          if (symEl) symEl.textContent = symFor(owner);
          if (tagEl) tagEl.textContent = boxStamp(owner);
          el.setAttribute(
            'aria-label',
            `Box ${bIdx + 1}, owned by ${seat(owner).name} (${boxStamp(owner)})`
          );
        }
      }

      const b0 = chips[0].querySelector('b');
      const b1 = chips[1].querySelector('b');
      if (b0) b0.textContent = String(sc.p1);
      if (b1) b1.textContent = String(sc.p2);
      chips[0].classList.toggle('on', !over && turn === 1);
      chips[1].classList.toggle('on', !over && turn === -1);

      if (previewEdge >= 0 && canPlay()) {
        confirmBar.classList.remove('confirm-hidden');
        confirmLabel.textContent = `Selected: ${edgeLabel(boardSize, previewEdge)}`;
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
          ? `${symFor(turn)} ${seat(turn).name}'s turn`
          : `${symFor(turn)} ${seat(turn).name} is thinking…`;
      } else {
        text = solo
          ? `${symFor(turn)} Your turn`
          : `${symFor(turn)} ${seat(turn).name}'s turn`;
      }
      statusEl.textContent = text;
      statusEl.style.background = bg;

      hintEl.textContent = over
        ? `${statusSummary()}. Every edge is claimed.`
        : note;
    };

    const finish = () => {
      const sc = scores(state);
      ctx.end({
        title: verdict(winner),
        color: winner ? seat(winner).color : null,
        figure: `${sc.p1} – ${sc.p2}`,
        text: winner
          ? `All ${boardSize * boardSize} boxes completed. Final score: ${statusSummary()}.`
          : `All ${boardSize * boardSize} boxes completed in a ${sc.p1}–${sc.p2} draw.`,
        look: 'See the board',
      });

      if (winner && (!solo || !isCpu(winner))) {
        ctx.fx.confetti();
        ctx.haptic([35, 35, 70]);
        [523, 659, 784, 1046].forEach((freq, k) =>
          ctx.audio.tone(freq, 0.14, 'square', 0.08, 0, 0.08 + k * 0.08)
        );
      } else if (winner) {
        [392, 330, 262].forEach((freq, k) =>
          ctx.audio.tone(freq, 0.18, 'triangle', 0.08, 0, 0.08 + k * 0.11)
        );
      }
    };

    const scheduleCpu = () => {
      if (over || paused || !isCpu(turn)) return;
      thinking = true;
      previewEdge = -1;
      draw();
      stopTurn = ctx.time.after(demo ? 480 : 320, () => {
        thinking = false;
        const level = demo ? 0 : opts.level;
        const pick = choose(state, turn, level);
        if (pick >= 0) commit(pick);
      });
    };

    const advance = (edgeIdx) => {
      const movingSide = turn;
      history.push({
        state,
        turn: movingSide,
        lastEdge,
        lastBoxes: lastBoxes.slice(),
        note,
        edge: edgeIdx,
        side: movingSide,
      });

      const res = apply(state, edgeIdx, movingSide);
      state = res.state;
      lastEdge = edgeIdx;
      lastBoxes = res.completed.slice();
      previewEdge = -1;
      over = res.over;
      winner = res.winner;
      turn = res.over ? 0 : res.nextTurn;

      const actor = `${symFor(movingSide)} ${seat(movingSide).name}`;
      const lbl = edgeLabel(boardSize, edgeIdx);
      if (res.completed.length === 2) {
        note = res.over
          ? `${actor} claimed ${lbl} and completed 2 boxes!`
          : `${actor} claimed ${lbl} — double box (+2)! Extra turn earned.`;
      } else if (res.completed.length === 1) {
        note = res.over
          ? `${actor} claimed ${lbl} and completed the final box!`
          : `${actor} claimed ${lbl} — closed a box (+1)! Extra turn earned.`;
      } else {
        note = `${actor} claimed ${lbl}.`;
      }
      return res;
    };

    const commit = (edgeIdx) => {
      const res = advance(edgeIdx);
      if (res.completed.length === 2) {
        ctx.audio.tone(660, 0.08, 'triangle', 0.1);
        ctx.audio.tone(880, 0.12, 'triangle', 0.09, 0, 0.07);
        ctx.haptic([18, 22, 26]);
      } else if (res.completed.length === 1) {
        ctx.audio.tone(587, 0.08, 'triangle', 0.09);
        ctx.haptic(16);
      } else {
        ctx.audio.tone(420, 0.055, 'triangle', 0.07);
        ctx.haptic(8);
      }
      draw();
      ctx.changed();

      if (demo) {
        if (over) {
          stopTurn = ctx.time.after(1500, newGame);
        } else {
          scheduleCpu();
        }
      } else if (over) {
        finish();
      } else {
        scheduleCpu();
      }
    };

    const newGame = () => {
      stopTurn();
      state = start(boardSize);
      turn = 1;
      history.length = 0;
      lastEdge = -1;
      lastBoxes = [];
      previewEdge = -1;
      over = false;
      winner = 0;
      thinking = false;
      note = useConfirm
        ? 'Tap any free edge to preview it, then tap Claim Edge (or double-tap it).'
        : 'Tap any free edge to claim it.';
      focusEdge = 0;
      draw();
      ctx.changed();
      scheduleCpu();
    };

    const undo = () => {
      if (demo || !history.length) return;
      stopTurn();
      thinking = false;
      previewEdge = -1;

      let before = history.pop();
      while (isCpu(before.turn) && history.length) {
        before = history.pop();
      }
      if (isCpu(before.turn)) {
        history.push(before);
        return;
      }

      state = before.state;
      turn = before.turn;
      lastEdge = before.lastEdge;
      lastBoxes = before.lastBoxes.slice();
      over = false;
      winner = 0;
      note = 'Undid last move.';
      draw();
      ctx.audio.tone(440, 0.09, 'triangle', 0.08, 280);
      ctx.changed();
    };

    const selectEdge = (edgeIdx) => {
      if (!canPlay()) return;
      if (!isLegal(state, edgeIdx)) {
        note = `${edgeLabel(boardSize, edgeIdx)} is already claimed.`;
        ctx.audio.tone(190, 0.06, 'sawtooth', 0.04);
        draw();
        return;
      }
      focusEdge = edgeIdx;
      if (useConfirm) {
        if (previewEdge === edgeIdx) {
          commit(edgeIdx);
        } else {
          previewEdge = edgeIdx;
          note = `Previewing ${edgeLabel(boardSize, edgeIdx)} — tap Claim Edge or tap it again to confirm.`;
          ctx.audio.tone(510, 0.04, 'sine', 0.05);
          draw();
        }
      } else {
        commit(edgeIdx);
      }
    };

    ctx.on(gridEl, 'click', (event) => {
      const btn = event.target.closest('.edge');
      if (!btn) return;
      const eIdx = Number(btn.dataset.edge);
      if (Number.isInteger(eIdx)) selectEdge(eIdx);
    });

    ctx.on(confirmBtn, 'click', () => {
      if (previewEdge >= 0 && canPlay() && isLegal(state, previewEdge)) {
        commit(previewEdge);
      }
    });

    ctx.on(cancelBtn, 'click', () => {
      previewEdge = -1;
      note = 'Preview cleared. Select any free edge.';
      draw();
    });

    ctx.on(rulesBtn, 'click', () => ctx.rules());

    // Spatial keyboard navigation across horizontal & vertical edges.
    const stepFocusEdge = (curEdge, key) => {
      const info = edgeInfo(boardSize, curEdge);
      if (info.kind === 'h') {
        if (key === 'ArrowLeft') return hEdge(boardSize, info.r, (info.c + boardSize - 1) % boardSize);
        if (key === 'ArrowRight') return hEdge(boardSize, info.r, (info.c + 1) % boardSize);
        if (key === 'ArrowDown') {
          return info.r < boardSize
            ? vEdge(boardSize, info.r, info.c)
            : hEdge(boardSize, 0, info.c);
        }
        if (key === 'ArrowUp') {
          return info.r > 0
            ? vEdge(boardSize, info.r - 1, info.c)
            : hEdge(boardSize, boardSize, info.c);
        }
      } else {
        if (key === 'ArrowUp') return hEdge(boardSize, info.r, Math.min(info.c, boardSize - 1));
        if (key === 'ArrowDown') return hEdge(boardSize, info.r + 1, Math.min(info.c, boardSize - 1));
        if (key === 'ArrowLeft') {
          return vEdge(boardSize, info.r, (info.c + boardSize) % (boardSize + 1));
        }
        if (key === 'ArrowRight') {
          return vEdge(boardSize, info.r, (info.c + 1) % (boardSize + 1));
        }
      }
      return curEdge;
    };

    ctx.onKey((event) => {
      if (!canPlay()) return;
      const active = root.ownerDocument.activeElement;
      const activeEdge = active && active.dataset ? Number(active.dataset.edge) : NaN;
      if (Number.isInteger(activeEdge)) focusEdge = activeEdge;

      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight'
      ) {
        event.preventDefault();
        focusEdge = stepFocusEdge(focusEdge, event.key);
        edgeMap.get(focusEdge)?.focus();
      } else if (event.key === 'Backspace' && previewEdge >= 0) {
        event.preventDefault();
        previewEdge = -1;
        note = 'Preview cleared.';
        draw();
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (active && active.classList && active.classList.contains('edge')) return;
        event.preventDefault();
        if (previewEdge >= 0 && isLegal(state, previewEdge)) {
          commit(previewEdge);
        } else {
          selectEdge(focusEdge);
        }
      }
    });

    if (
      ctx.saved &&
      ctx.saved.size === boardSize &&
      Array.isArray(ctx.saved.moves)
    ) {
      for (const entry of ctx.saved.moves) {
        const edgeIdx = typeof entry === 'number' ? entry : entry && entry.edge;
        if (over || !isLegal(state, edgeIdx)) break;
        advance(edgeIdx);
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
              size: boardSize,
              moves: history.map((h) => ({ edge: h.edge, side: h.side })),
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
