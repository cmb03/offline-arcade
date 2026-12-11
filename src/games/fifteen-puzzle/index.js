// Fifteen Puzzle: 4x4 sliding tiles UI, keyboard arrows, undo, save/reopen,
// strict single-solve completion guard, and contract lifecycle seam. Pure rules live in engine.js.
import css from './style.css';
import {
  canSlide,
  inPlaceCount,
  isSolved,
  makePrng,
  PRESETS,
  shuffle,
  SIZE,
  slide,
  slideDirection,
  TILE_COUNT,
  validateBoard,
} from './engine.js';

const PRESET_KEYS = ['standard', 'warmup'];

export default {
  css,
  tagline: 'Slide numbered tiles into order 1–15 with the blank at bottom-right.',
  sides: [{ name: 'Solo', color: '#0891b2' }],
  options: [
    {
      key: 'preset',
      label: 'Shuffle',
      values: ['Standard', 'Warm-Up (20)'],
      def: 0,
      rule: true,
    },
  ],
  rules: [
    '<b>Slide adjacent tiles.</b> Tap any numbered tile directly next to the empty space to slide it into the gap.',
    '<b>Keyboard arrows.</b> Press Up, Down, Left, or Right to slide an adjacent tile in that direction into the empty space.',
    '<b>Always solvable.</b> Every shuffle is verified with the 4×4 inversion-parity invariant so unsolvable permutations are never dealt.',
    '<b>Home markers.</b> Tiles resting in their solved slot display a green checkmark (✓). Order 1–15 with the blank bottom-right to win.',
  ],
  rulesTip:
    'Solve row 1 (1–4) and row 2 (5–8) first, then place 9 and 13 together before finishing the final 2×3 corner.',

  mount(ctx) {
    const { root, opts } = ctx;
    const presetIdx = Number.isInteger(opts.preset) ? opts.preset : 0;
    const presetId = PRESET_KEYS[presetIdx] ?? 'standard';

    let seed = 271828 + presetIdx * 1009;
    let startTiles = [];
    let tiles = [];
    let history = [];
    let moves = 0;
    let over = false;
    let endReported = false;
    let paused = false;
    let lastMovedTo = -1;

    root.innerHTML = `
      <div class="fp-hud">
        <div class="fp-stat"><span class="fp-stat-label">Moves</span><span class="fp-stat-val" data-moves>0</span></div>
        <div class="fp-stat"><span class="fp-stat-label">In Place</span><span class="fp-stat-val" data-home>0/15</span></div>
        <div class="fp-stat"><span class="fp-stat-label">Mode</span><span class="fp-stat-val" data-mode>Std</span></div>
      </div>
      <div class="fp-status" role="status" aria-live="polite" data-status></div>
      <div class="fp-board-shell">
        <div class="fp-grid" role="grid" aria-label="Fifteen Puzzle 4 by 4 board">
          ${Array.from(
            { length: TILE_COUNT },
            (_, i) =>
              `<button type="button" class="fp-tile" role="gridcell" data-idx="${i}"><span class="fp-num"></span><span class="fp-home-mark" aria-hidden="true" style="display:none">✓</span></button>`,
          ).join('')}
        </div>
      </div>
      <div class="fp-controls">
        <button type="button" class="fp-btn" data-restart>Restart Shuffle</button>
        <button type="button" class="fp-btn" data-new>New Shuffle</button>
      </div>
      <div class="fp-keys">Tap a highlighted tile or press Arrow keys to slide into the gap · R restart</div>
    `;

    const movesVal = root.querySelector('[data-moves]');
    const homeVal = root.querySelector('[data-home]');
    const modeVal = root.querySelector('[data-mode]');
    const statusEl = root.querySelector('[data-status]');
    const restartBtn = root.querySelector('[data-restart]');
    const newBtn = root.querySelector('[data-new]');
    const tileEls = Array.from(root.querySelectorAll('.fp-tile'));

    const statusSummary = () =>
      over
        ? `Solved in ${moves} move${moves === 1 ? '' : 's'}`
        : `${inPlaceCount(tiles)}/15 in place · ${moves} move${moves === 1 ? '' : 's'}`;

    const draw = () => {
      const home = inPlaceCount(tiles);
      movesVal.textContent = String(moves);
      homeVal.textContent = `${home}/15`;
      homeVal.className = `fp-stat-val ${home === 15 ? 'is-done' : ''}`;
      modeVal.textContent = presetId === 'warmup' ? 'Warm' : 'Std';

      if (over) {
        statusEl.className = 'fp-status is-win';
        statusEl.textContent = `Solved! All 15 tiles ordered in ${moves} move${moves === 1 ? '' : 's'}.`;
      } else {
        statusEl.className = 'fp-status';
        statusEl.textContent = `Slide tiles adjacent to the empty space (${home} of 15 in place).`;
      }

      restartBtn.disabled = paused || (moves === 0 && !over);

      for (let i = 0; i < TILE_COUNT; i++) {
        const val = tiles[i];
        const btn = tileEls[i];
        const numEl = btn.querySelector('.fp-num');
        const markEl = btn.querySelector('.fp-home-mark');
        const r = Math.floor(i / SIZE) + 1;
        const c = (i % SIZE) + 1;

        if (val === 0) {
          btn.className = 'fp-tile is-blank';
          btn.disabled = true;
          numEl.textContent = '';
          markEl.style.display = 'none';
          btn.setAttribute('aria-label', `Row ${r} Column ${c}, Empty space`);
          continue;
        }

        const movable = !paused && !over && canSlide(tiles, i);
        const isHome = val === i + 1;
        const cls = ['fp-tile'];
        if (movable) cls.push('is-movable');
        if (isHome) cls.push('is-home');
        if (i === lastMovedTo) cls.push('is-last');

        btn.className = cls.join(' ');
        btn.disabled = !movable;
        numEl.textContent = String(val);
        markEl.style.display = isHome ? 'inline' : 'none';
        btn.setAttribute(
          'aria-label',
          `Tile ${val}, Row ${r} Column ${c}${isHome ? ', in home position' : ''}${movable ? ', movable' : ''}`,
        );
      }
    };

    const startFresh = () => {
      const rand = makePrng(seed);
      const dealt = shuffle(presetId, rand);
      startTiles = dealt.slice();
      tiles = dealt.slice();
      history = [];
      moves = 0;
      over = false;
      endReported = false;
      lastMovedTo = -1;
      draw();
      ctx.changed();
    };

    const applyMove = (res) => {
      if (!res || over || paused) return;
      history.push({ from: res.from, to: res.to });
      tiles = res.tiles;
      moves += 1;
      lastMovedTo = res.to;

      if (res.solved) {
        over = true;
        ctx.audio.tone(660, 0.12, 'triangle', 0.1, 920);
        ctx.haptic([20, 40, 30]);
        ctx.fx.confetti();
        draw();
        ctx.changed();
        if (!endReported) {
          endReported = true;
          ctx.end({
            title: 'Fifteen Puzzle Solved!',
            color: '#0891b2',
            text: `${PRESETS[presetId].label} ordered 1–15.`,
            figure: `${moves} moves`,
            score: `${moves} moves`,
            note: 'Every tile locked into order.',
          });
        }
        return;
      }

      ctx.audio.tone(440, 0.05, 'triangle', 0.06);
      ctx.haptic(6);
      draw();
      ctx.changed();
    };

    const restartShuffle = () => {
      if (paused) return;
      tiles = startTiles.slice();
      history = [];
      moves = 0;
      over = false;
      endReported = false;
      lastMovedTo = -1;
      ctx.audio.tone(320, 0.05, 'triangle', 0.06);
      draw();
      ctx.changed();
    };

    for (let i = 0; i < tileEls.length; i++) {
      ctx.on(tileEls[i], 'click', () => {
        if (paused || over) return;
        const res = slide(tiles, i);
        if (res) applyMove(res);
      });
    }

    ctx.on(restartBtn, 'click', restartShuffle);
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
        const res = slideDirection(tiles, 'up');
        if (res) applyMove(res);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        const res = slideDirection(tiles, 'down');
        if (res) applyMove(res);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const res = slideDirection(tiles, 'left');
        if (res) applyMove(res);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        const res = slideDirection(tiles, 'right');
        if (res) applyMove(res);
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        restartShuffle();
      }
    });

    // Restore same-session save if valid & matching preset.
    if (
      ctx.saved &&
      ctx.saved.presetId === presetId &&
      validateBoard(ctx.saved.tiles).ok &&
      validateBoard(ctx.saved.startTiles).ok
    ) {
      seed = Number(ctx.saved.seed) || seed;
      startTiles = ctx.saved.startTiles.slice();
      tiles = ctx.saved.tiles.slice();
      history = Array.isArray(ctx.saved.history) ? ctx.saved.history.slice() : [];
      moves = Number(ctx.saved.moves) || 0;
      over = isSolved(tiles);
      endReported = over;
      lastMovedTo = -1;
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
              startTiles: startTiles.slice(),
              tiles: tiles.slice(),
              history: history.slice(),
              moves,
            },
      undo: () => {
        if (paused || over || history.length === 0) return;
        const prev = history.pop();
        const next = tiles.slice();
        next[prev.from] = next[prev.to];
        next[prev.to] = 0;
        tiles = next;
        moves = Math.max(0, moves - 1);
        lastMovedTo = prev.from;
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
