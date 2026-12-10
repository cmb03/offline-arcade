import css from './style.css';

const CELLS = 5;

export default {
  css,
  mount(ctx) {
    const { root } = ctx;
    // 0 is empty, 1 is the player, 2 is the reply.
    const cells = ctx.saved?.cells ?? Array(CELLS).fill(0);
    let ticks = 0;

    root.innerHTML = `<p class="status"></p><div class="row">${cells.map((_, i) => `<button class="cell" data-i="${i}"></button>`).join('')}</div>`;
    const render = () => {
      root.querySelectorAll('.cell').forEach((button, i) => (button.dataset.v = cells[i]));
      root.querySelector('.status').textContent = cells.includes(0) ? 'Your turn' : 'Full';
    };

    const reply = (since) => {
      const free = cells.indexOf(0);
      if (free < 0) return;
      cells[free] = 2;
      // How many clock ticks the reply took. Both stop while the game is paused.
      root.dataset.waited = ticks - since;
      ctx.audio.tone(440, 0.05);
      render();
      ctx.changed();
    };
    const play = (i) => {
      if (cells[i]) return;
      cells[i] = 1;
      render();
      ctx.changed();
      const since = ticks;
      ctx.time.after(300, () => reply(since));
    };

    ctx.on(root, 'click', (event) => {
      const cell = event.target.closest('.cell');
      if (cell) play(Number(cell.dataset.i));
    });
    ctx.onKey((event) => {
      if (event.key >= '1' && event.key <= String(CELLS)) play(Number(event.key) - 1);
    });
    // A page-wide listener: the kind that outlives a game if it is not tied to ctx.
    ctx.on(document, 'pointerdown', () => (root.dataset.touched = 'yes'));
    ctx.time.every(100, () => (root.dataset.ticks = ++ticks));
    ctx.onResize(({ width }) => (root.dataset.width = width));
    render();

    return {
      save: () => ({ cells }),
    };
  },
};
