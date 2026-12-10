import css from './style.css';

const CELLS = 5;

export default {
  css,
  tagline: 'Mark a cell. The reply marks the next free one.',
  options: [
    { key: 'level', label: 'CPU level', values: ['Easy', 'Medium', 'Hard'], def: 1, wide: true },
    { key: 'wild', label: 'Wild', values: ['Off', 'On'], def: 0, rule: true },
  ],
  // The second tip is drawn from what the game has stored.
  tips: ['A tip from the fixture.', (read) => `Boards filled: ${read('filled', 0)}`],
  rules: ['<b>Mark.</b> Press a cell.', '<b>Wait.</b> The reply takes the first free cell.'],
  rulesTip: 'Undo takes back your move and its reply.',

  mount(ctx) {
    const { root, opts } = ctx;
    // 0 is empty, 1 is the player, 2 is the reply. `moves` lists the cells in the order they were taken.
    const cells = ctx.saved?.cells ?? Array(CELLS).fill(0);
    const moves = ctx.saved?.moves ?? [];
    let ticks = 0;
    let stopReply = () => {}; // cancels a reply still on its way

    root.dataset.level = opts.level;
    root.dataset.wild = opts.wild;
    root.dataset.humans = opts.humans;
    root.dataset.seats = opts.seats.map((seat) => `${seat.kind}:${seat.name}`).join(', ');
    root.innerHTML = `<p class="status"></p><button class="how">Rules</button><button class="hand-over">Pass</button><button class="round-over">Round</button><button class="pick">Pick</button><div class="row">${cells.map((_, i) => `<button class="cell" data-i="${i}"></button>`).join('')}</div>`;
    const render = () => {
      root.querySelectorAll('.cell').forEach((button, i) => (button.dataset.v = cells[i]));
      root.querySelector('.status').textContent = cells.includes(0) ? 'Your turn' : 'Full';
    };

    const take = (i, who) => {
      cells[i] = who;
      moves.push(i);
      ctx.audio.tone(440, 0.05);
      root.dataset.asked = Number(root.dataset.asked ?? 0) + 1; // how many notes it asked for
      render();
      ctx.changed();
      if (cells.includes(0)) return;
      // The board is full: the game is over. In a demo none of this does anything.
      ctx.clock.stop();
      ctx.store.set('filled', ctx.store.get('filled', 0) + 1);
      // With Wild on, the card also offers a look at the full row.
      ctx.end({ title: 'Full', text: `${moves.length} moves in ${ctx.clock.seconds} s`, note: 'A note from the fixture.', look: opts.wild ? 'See the row' : null });
    };
    const reply = (since) => {
      const free = cells.indexOf(0);
      if (free < 0) return;
      // How many clock ticks the reply took. Both stop while the game is paused.
      root.dataset.waited = ticks - since;
      take(free, 2);
    };
    const play = (i) => {
      if (i < 0 || cells[i]) return;
      take(i, 1);
      const since = ticks;
      stopReply = ctx.time.after(300, () => reply(since));
    };

    ctx.on(root, 'click', (event) => {
      const cell = event.target.closest('.cell');
      if (cell) play(Number(cell.dataset.i));
    });
    ctx.on(root.querySelector('.how'), 'click', () => ctx.rules());
    ctx.onKey((event) => {
      if (event.key >= '1' && event.key <= String(CELLS)) play(Number(event.key) - 1);
    });
    // A page-wide listener: the kind that outlives a game if it is not tied to ctx.
    ctx.on(document, 'pointerdown', () => (root.dataset.touched = 'yes'));
    ctx.time.every(100, () => (root.dataset.ticks = ++ticks));
    ctx.onResize(({ width }) => (root.dataset.width = width));
    // The same for one part of the game: the row of cells, which is narrower than the game.
    ctx.onResize(({ width }) => (root.dataset.row = width), root.querySelector('.row'));
    // Two cards the shell draws over a game: one while the phone changes hands, one when a round is over.
    const count = (name) => () => (root.dataset[name] = Number(root.dataset[name] ?? 0) + 1);
    const pass = () => ctx.ui.pass({ name: 'Player 2', color: '#ff2d55' }, count('passed'));
    const round = () =>
      ctx.round({ title: 'Round over', color: '#1f6fff', text: 'A line from the fixture.', points: '+3 points', picture: '<svg width="10" height="10"></svg>'.repeat(2), score: 'Three to nil', look: 'Never shown' }, count('rounds'));
    ctx.on(root.querySelector('.hand-over'), 'click', pass);
    // A third card: a choice. The game hears which item was picked, or null for Cancel. It is kept as JSON, so
    // a position given as text would show in quotes.
    const choose = () =>
      ctx.ui.choose({ title: 'Pick a side', text: 'A line from the fixture.', items: [{ label: 'Left', picture: '<svg width="20" height="20"></svg>' }, { label: 'Right' }] }, (position) => {
        root.dataset.picked = JSON.stringify(position);
        root.dataset.picks = Number(root.dataset.picks ?? 0) + 1;
      });
    ctx.on(root.querySelector('.pick'), 'click', choose);
    // A game has one card at a time. This asks for two, and the second must take the place of the first.
    ctx.on(root.querySelector('.round-over'), 'click', () => {
      pass();
      round();
    });
    // A demo asks for both and gets neither.
    if (opts.demo) {
      pass();
      round();
      choose();
    }
    // The shell counts the seconds of play.
    if (!opts.demo) ctx.clock.start((seconds) => (root.dataset.clock = seconds));
    // The demo behind the menu plays by itself.
    if (opts.demo) ctx.time.every(150, () => play(cells.indexOf(0)));
    render();

    return {
      // A full board is not one to come back to.
      save: () => (cells.includes(0) ? { cells, moves } : null),
      canUndo: () => moves.length > 0,
      undo() {
        // Take back the player's last move and the reply to it, or the reply still on its way.
        stopReply();
        for (let n = cells[moves[moves.length - 1]] === 2 ? 2 : 1; n > 0; n--) cells[moves.pop()] = 0;
        render();
        ctx.changed();
      },
    };
  },
};
