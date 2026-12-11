// Mancala (Kalah): UI, sowing animation, keyboard controls, and contract seam.
// Pure rules and CPU search live in engine.js.
import css from './style.css';
import {
  apply,
  choose,
  isLegal,
  moves,
  NORTH_STORE,
  pitLabel,
  scores,
  SOUTH_STORE,
  start,
} from './engine.js';

const SIDES = [
  { name: 'South', color: '#1d4ed8' },
  { name: 'North', color: '#b45309' },
];

// Top row renders North pits right-to-left (12..7) so counter-clockwise sowing flows visually.
const NORTH_ORDER = [12, 11, 10, 9, 8, 7];
const SOUTH_ORDER = [0, 1, 2, 3, 4, 5];

const renderStonePips = (count, seedBase, maxPips = 12) => {
  const shown = Math.min(count, maxPips);
  let out = '';
  for (let i = 0; i < shown; i++) {
    out += `<span class="stone c${(seedBase + i) & 3}"></span>`;
  }
  return out;
};

export default {
  css,
  tagline: 'Sow counter-clockwise, chain extra turns, and capture across pits.',
  sides: SIDES,
  options: [
    {
      key: 'level',
      label: 'CPU level',
      values: ['Easy', 'Medium', 'Hard'],
      def: 1,
      wide: true,
    },
  ],
  rules: [
    '<b>Set up.</b> Six pits per side start with 4 stones each (48 stones total) and two empty stores at the ends.',
    '<b>Sow counter-clockwise.</b> Pick any non-empty pit on your side. Stones drop one per pit moving counter-clockwise, dropping into your store and skipping your opponent’s store.',
    '<b>Extra turn.</b> If your last stone lands in your own store, you take another turn.',
    '<b>Capture.</b> If your last stone lands in an empty pit on your side and the opposite pit has stones, you capture both into your store.',
    '<b>Sweep & win.</b> When all six pits on one side become empty, the other player sweeps all remaining stones on their side into their store. Most stones wins; 24–24 is a draw.',
  ],
  rulesTip:
    'Pit S3 (4 stones) reaches South’s store on the first move for an opening extra turn. Use arrow keys and Enter to play by keyboard.',

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    const seat = (side) => seats[side === 0 ? 0 : 1];
    const isCpu = (side) => seat(side).kind === 'cpu';
    const solo = seats.filter((s) => s.kind === 'human').length === 1;

    const prefersReducedMotion = () => {
      try {
        const view = root.ownerDocument && root.ownerDocument.defaultView;
        return Boolean(
          view &&
            typeof view.matchMedia === 'function' &&
            view.matchMedia('(prefers-reduced-motion: reduce)').matches
        );
      } catch {
        return false;
      }
    };

    let board = start();
    let displayBoard = board.slice();
    let turn = 0;
    const history = [];
    let lastLand = -1;
    let lastCaptured = [];
    let sowingIdx = -1;
    let animating = false;
    let over = false;
    let winner = -1;
    let thinking = false;
    let paused = false;
    let pendingCompletion = null;
    let reason = 'Select any pit on your row (S1–S6) to sow stones counter-clockwise.';
    let reasonBonus = false;
    let focusPit = 0;
    let stopTurn = () => {};
    let stopAnim = () => {};

    const canPlay = () =>
      !demo && !over && !thinking && !animating && !paused && !isCpu(turn);

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><b>0</b><span></span><em class="turn-mark">▶</em></div>
        <button type="button" class="sc mid">Rules</button>
        <div class="sc"><b>0</b><span></span><em class="turn-mark">▶</em></div>
      </div>
      <div class="board-shell">
        <div class="side-banner top">
          <span class="north-label"></span>
          <span class="north-dir">← Counter-clockwise</span>
        </div>
        <div class="kalah-grid" role="group" aria-label="Mancala Kalah board">
          <div class="store north" data-hole="${NORTH_STORE}" aria-label="North store, 0 stones">
            <span class="store-lbl"></span>
            <div class="pips"></div>
            <span class="store-num">0</span>
          </div>
          ${NORTH_ORDER.map(
            (idx) =>
              `<button type="button" class="pit north-pit" data-pit="${idx}" aria-label="Pit ${pitLabel(idx)}, 4 stones">
                <span class="pit-tag">${pitLabel(idx)}</span>
                <div class="pips"></div>
                <span class="pit-num">4</span>
              </button>`
          ).join('')}
          ${SOUTH_ORDER.map(
            (idx) =>
              `<button type="button" class="pit south-pit" data-pit="${idx}" aria-label="Pit ${pitLabel(idx)}, 4 stones">
                <span class="pit-tag">${pitLabel(idx)}</span>
                <div class="pips"></div>
                <span class="pit-num">4</span>
              </button>`
          ).join('')}
          <div class="store south" data-hole="${SOUTH_STORE}" aria-label="South store, 0 stones">
            <span class="store-lbl"></span>
            <div class="pips"></div>
            <span class="store-num">0</span>
          </div>
        </div>
        <div class="side-banner bottom">
          <span class="south-dir">Counter-clockwise →</span>
          <span class="south-label"></span>
        </div>
      </div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="reason-box" aria-live="polite"></p>`;

    const [chip0, rulesBtn, chip1] = root.querySelectorAll('.sc');
    const chips = [chip0, chip1];
    const gridEl = root.querySelector('.kalah-grid');
    const northStoreEl = root.querySelector('.store.north');
    const southStoreEl = root.querySelector('.store.south');
    const pitEls = [...root.querySelectorAll('.pit')];
    const pitMap = new Map();
    pitEls.forEach((el) => pitMap.set(Number(el.dataset.pit), el));
    const statusEl = root.querySelector('.status');
    const reasonEl = root.querySelector('.reason-box');
    const northLabelEl = root.querySelector('.north-label');
    const southLabelEl = root.querySelector('.south-label');

    chips.forEach((chip, i) => {
      const b = chip.querySelector('b');
      const sp = chip.querySelector('span');
      if (b) b.style.color = seats[i].color;
      if (sp) sp.textContent = seats[i].name;
    });
    if (southLabelEl) southLabelEl.textContent = `${seats[0].name} (South · S1–S6)`;
    if (northLabelEl) northLabelEl.textContent = `${seats[1].name} (North · N1–N6)`;
    const sLbl = southStoreEl.querySelector('.store-lbl');
    const nLbl = northStoreEl.querySelector('.store-lbl');
    if (sLbl) sLbl.textContent = seats[0].name;
    if (nLbl) nLbl.textContent = seats[1].name;

    const sideName = (side) => seat(side).name;

    const verdict = (winSide) => {
      if (winSide < 0) return 'Draw (24 – 24)';
      if (!solo) return `${sideName(winSide)} wins!`;
      return isCpu(winSide) ? `${sideName(winSide)} wins` : 'You win!';
    };

    const statusSummary = () => {
      const sc = scores(board);
      return `${seats[0].name} ${sc.south} – ${sc.north} ${seats[1].name}`;
    };

    const describeOutcome = (res) => {
      const actor = sideName(res.side);
      const startLbl = pitLabel(res.pit);
      const landLbl = pitLabel(res.lastIndex);
      const parts = [`${actor} sowed ${res.stones} from ${startLbl} → landed in ${landLbl}.`];

      if (res.captured > 0) {
        parts.push(
          `Captured ${res.captured} stones (empty ${landLbl} + ${res.capturedOppStones} opposite from ${pitLabel(res.capturedFrom)})!`
        );
      }
      if (res.over) {
        if (res.swept > 0 && res.sweptSide >= 0) {
          parts.push(
            `One side emptied — swept ${res.swept} remaining stones to ${sideName(res.sweptSide)}'s store.`
          );
        } else {
          parts.push('Both sides emptied — final stores scored.');
        }
      } else if (res.extraTurn) {
        parts.push(`Extra turn: last stone landed in ${actor}'s own store!`);
      }

      return {
        text: parts.join(' '),
        bonus: Boolean(res.extraTurn || res.captured > 0 || res.over),
      };
    };

    const updateStoreEl = (el, holeIdx, count, labelName) => {
      const numEl = el.querySelector('.store-num');
      const pipsEl = el.querySelector('.pips');
      if (numEl) numEl.textContent = String(count);
      if (pipsEl) pipsEl.innerHTML = renderStonePips(count, holeIdx * 3, 18);
      el.classList.toggle('sowing', animating && sowingIdx === holeIdx);
      el.classList.toggle('last-land', !animating && lastLand === holeIdx);

      const oldBadge = el.querySelector('.land-badge');
      if (oldBadge) oldBadge.remove();
      if (!animating && lastLand === holeIdx && typeof el.append === 'function') {
        const doc = root.ownerDocument;
        if (doc && typeof doc.createElement === 'function') {
          const badge = doc.createElement('span');
          badge.className = 'land-badge';
          badge.textContent = 'LAST';
          el.append(badge);
        }
      }
      el.setAttribute(
        'aria-label',
        `${labelName} store, ${count} stone${count === 1 ? '' : 's'}${!animating && lastLand === holeIdx ? ', last stone landed here' : ''}`
      );
    };

    const draw = () => {
      const open = canPlay();
      const legalSet = new Set(open ? moves(board, turn) : []);
      const capSet = new Set(animating ? [] : lastCaptured);
      const shown = animating ? displayBoard : board;

      for (const [idx, el] of pitMap.entries()) {
        const count = shown[idx];
        const playable = legalSet.has(idx);
        const isLast = !animating && lastLand === idx;
        const isCap = capSet.has(idx);

        el.classList.toggle('playable', playable);
        el.classList.toggle('sowing', animating && sowingIdx === idx);
        el.classList.toggle('last-land', isLast);
        el.classList.toggle('captured', isCap);

        const numEl = el.querySelector('.pit-num');
        const pipsEl = el.querySelector('.pips');
        if (numEl) numEl.textContent = String(count);
        if (pipsEl) pipsEl.innerHTML = renderStonePips(count, idx * 5, 12);

        const oldBadge = el.querySelector('.land-badge');
        if (oldBadge) oldBadge.remove();
        if (isLast && typeof el.append === 'function') {
          const doc = root.ownerDocument;
          if (doc && typeof doc.createElement === 'function') {
            const badge = doc.createElement('span');
            badge.className = 'land-badge';
            badge.textContent = 'LAST';
            el.append(badge);
          }
        }

        const ownerDesc = idx < 6 ? seats[0].name : seats[1].name;
        el.setAttribute(
          'aria-label',
          `Pit ${pitLabel(idx)} (${ownerDesc}), ${count} stone${count === 1 ? '' : 's'}${playable ? ', playable' : ''}${isLast ? ', last stone landed here' : ''}`
        );
      }

      updateStoreEl(southStoreEl, SOUTH_STORE, shown[SOUTH_STORE], seats[0].name);
      updateStoreEl(northStoreEl, NORTH_STORE, shown[NORTH_STORE], seats[1].name);

      const chip0Num = chips[0].querySelector('b');
      const chip1Num = chips[1].querySelector('b');
      if (chip0Num) chip0Num.textContent = String(shown[SOUTH_STORE]);
      if (chip1Num) chip1Num.textContent = String(shown[NORTH_STORE]);
      chips[0].classList.toggle('on', !over && turn === 0);
      chips[1].classList.toggle('on', !over && turn === 1);

      let text = '';
      let bg = turn >= 0 ? seat(turn).color : '#d97706';
      if (over) {
        text = verdict(winner);
        bg = winner >= 0 ? seat(winner).color : '#d97706';
      } else if (animating) {
        text = `Sowing stones…`;
      } else if (isCpu(turn)) {
        text = demo ? `${sideName(turn)}'s turn` : `${sideName(turn)} is thinking…`;
      } else {
        text = solo ? 'Your turn (South)' : `${sideName(turn)}'s turn`;
      }

      statusEl.textContent = text;
      statusEl.style.background = bg;

      reasonEl.textContent = reason;
      reasonEl.classList.toggle('bonus', reasonBonus);
    };

    const finish = () => {
      const sc = scores(board);
      const summary = `${seats[0].name} ${sc.south} – ${sc.north} ${seats[1].name}`;
      ctx.end({
        title: verdict(winner),
        color: winner >= 0 ? seat(winner).color : null,
        figure: `${sc.south} – ${sc.north}`,
        text:
          winner >= 0
            ? `Final store count: ${summary}.`
            : `Both stores finished tied at 24 stones each.`,
        look: 'See the board',
      });

      if (winner >= 0 && (!solo || !isCpu(winner))) {
        ctx.fx.confetti();
        ctx.haptic([35, 35, 70]);
        [523, 659, 784, 1046].forEach((freq, k) =>
          ctx.audio.tone(freq, 0.14, 'square', 0.08, 0, 0.08 + k * 0.08)
        );
      } else if (winner >= 0) {
        [392, 330, 262].forEach((freq, k) =>
          ctx.audio.tone(freq, 0.18, 'triangle', 0.08, 0, 0.08 + k * 0.11)
        );
      }
    };

    const scheduleCpu = () => {
      if (over || paused || animating || !isCpu(turn)) return;
      thinking = true;
      draw();
      stopTurn = ctx.time.after(demo ? 480 : 340, () => {
        thinking = false;
        const level = demo ? 0 : opts.level;
        const pit = choose(board, turn, level);
        if (pit >= 0) commit(pit);
      });
    };

    const advance = (pitIndex) => {
      const beforeBoard = board.slice();
      const movingSide = turn;
      history.push({
        board: beforeBoard,
        turn: movingSide,
        lastLand,
        lastCaptured: lastCaptured.slice(),
        reason,
        reasonBonus,
        pit: pitIndex,
        side: movingSide,
      });

      const res = apply(board, pitIndex, movingSide);
      board = res.board;
      displayBoard = res.board.slice();
      lastLand = res.lastIndex;
      lastCaptured =
        res.captured > 0 ? [res.lastIndex, res.capturedFrom] : [];
      over = res.over;
      winner = res.winner;
      turn = res.over ? -1 : res.nextTurn;

      const msg = describeOutcome(res);
      reason = msg.text;
      reasonBonus = msg.bonus;
      return { res, beforeBoard };
    };

    const afterMoveComplete = (res) => {
      animating = false;
      sowingIdx = -1;
      displayBoard = board.slice();
      if (res.captured > 0) {
        ctx.audio.tone(660, 0.09, 'triangle', 0.1);
        ctx.audio.tone(880, 0.12, 'triangle', 0.09, 0, 0.07);
        ctx.haptic([18, 25, 25]);
      } else if (res.extraTurn) {
        ctx.audio.tone(587, 0.08, 'sine', 0.09);
        ctx.audio.tone(784, 0.1, 'sine', 0.09, 0, 0.07);
        ctx.haptic(16);
      } else {
        ctx.haptic(10);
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

    // The board has advanced even if the animation is interrupted. Settle the
    // move (including a final result) once when animation ends or play resumes.
    const completeSow = () => {
      if (!pendingCompletion) return;
      const result = pendingCompletion;
      pendingCompletion = null;
      afterMoveComplete(result);
    };

    const commit = (pitIndex) => {
      stopAnim();
      const { res, beforeBoard } = advance(pitIndex);
      pendingCompletion = res;

      if (prefersReducedMotion() || res.path.length === 0) {
        ctx.audio.tone(480, 0.06, 'triangle', 0.08);
        completeSow();
        return;
      }

      // Quick step-by-step sowing animation using ctx.time.after (cleanly cancelled on pause/undo/unmount).
      animating = true;
      displayBoard = beforeBoard.slice();
      displayBoard[pitIndex] = 0;
      const stepMs = res.path.length > 9 ? 55 : 78;
      let stepIdx = 0;

      const tick = () => {
        if (stepIdx < res.path.length) {
          const hole = res.path[stepIdx];
          displayBoard[hole] += 1;
          sowingIdx = hole;
          ctx.audio.tone(360 + Math.min(stepIdx, 10) * 28, 0.045, 'triangle', 0.06);
          stepIdx += 1;
          draw();
          stopAnim = ctx.time.after(stepMs, tick);
        } else {
          completeSow();
        }
      };

      draw();
      stopAnim = ctx.time.after(45, tick);
    };

    const newGame = () => {
      stopTurn();
      stopAnim();
      board = start();
      displayBoard = board.slice();
      turn = 0;
      history.length = 0;
      pendingCompletion = null;
      lastLand = -1;
      lastCaptured = [];
      sowingIdx = -1;
      animating = false;
      over = false;
      winner = -1;
      thinking = false;
      reason = 'Select any pit on your row (S1–S6) to sow stones counter-clockwise.';
      reasonBonus = false;
      focusPit = 0;
      draw();
      ctx.changed();
      scheduleCpu();
    };

    const undo = () => {
      if (demo || !history.length) return;
      stopTurn();
      stopAnim();
      thinking = false;
      animating = false;
      sowingIdx = -1;

      let before = history.pop();
      while (isCpu(before.turn) && history.length) {
        before = history.pop();
      }
      if (isCpu(before.turn)) {
        history.push(before);
        return;
      }

      pendingCompletion = null;
      board = before.board.slice();
      displayBoard = board.slice();
      turn = before.turn;
      lastLand = before.lastLand;
      lastCaptured = before.lastCaptured.slice();
      over = false;
      winner = -1;
      reason = 'Undid last move.';
      reasonBonus = false;
      draw();
      ctx.audio.tone(440, 0.09, 'triangle', 0.08, 280);
      ctx.changed();
    };

    const tapPit = (pitIndex) => {
      if (!canPlay()) return;
      if (!isLegal(board, pitIndex, turn)) {
        const ownRange = turn === 0 ? 'S1–S6' : 'N1–N6';
        reason =
          board[pitIndex] === 0
            ? `${pitLabel(pitIndex)} is empty. Pick a pit with stones on your row (${ownRange}).`
            : `${pitLabel(pitIndex)} belongs to your opponent. Pick a pit on your row (${ownRange}).`;
        reasonBonus = false;
        ctx.audio.tone(190, 0.06, 'sawtooth', 0.04);
        draw();
        return;
      }
      focusPit = pitIndex;
      commit(pitIndex);
    };

    ctx.on(gridEl, 'click', (event) => {
      const btn = event.target.closest('.pit');
      if (!btn) return;
      const pit = Number(btn.dataset.pit);
      if (Number.isInteger(pit)) tapPit(pit);
    });

    ctx.on(rulesBtn, 'click', () => ctx.rules());

    ctx.onKey((event) => {
      if (!canPlay()) return;
      const rowOrder = turn === 0 ? SOUTH_ORDER : NORTH_ORDER;
      const active = root.ownerDocument.activeElement;
      const activePit = active && active.dataset ? Number(active.dataset.pit) : NaN;
      let pos = rowOrder.indexOf(activePit);
      if (pos < 0) pos = rowOrder.indexOf(focusPit);
      if (pos < 0) pos = 0;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        pos = (pos + 5) % 6;
        focusPit = rowOrder[pos];
        pitMap.get(focusPit)?.focus();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        pos = (pos + 1) % 6;
        focusPit = rowOrder[pos];
        pitMap.get(focusPit)?.focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (active && active.classList && active.classList.contains('pit')) return;
        event.preventDefault();
        tapPit(rowOrder[pos]);
      }
    });

    if (ctx.saved && Array.isArray(ctx.saved.moves)) {
      for (const entry of ctx.saved.moves) {
        const pit = typeof entry === 'number' ? entry : entry && entry.pit;
        if (over || !isLegal(board, pit, turn)) break;
        advance(pit);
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
              moves: history.map((h) => ({ pit: h.pit, side: h.side })),
            },
      undo,
      canUndo: () => history.some((entry) => !isCpu(entry.turn)),
      pause: () => {
        paused = true;
        stopTurn();
        stopAnim();
        thinking = false;
        if (animating) {
          animating = false;
          sowingIdx = -1;
          displayBoard = board.slice();
          draw();
        }
      },
      resume: () => {
        paused = false;
        if (pendingCompletion) completeSow();
        else {
          draw();
          if (!over) scheduleCpu();
        }
      },
      status: statusSummary,
      unmount: () => {
        pendingCompletion = null;
        stopTurn();
        stopAnim();
      },
    };
  },
};
