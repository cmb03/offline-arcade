// Chess: the screen and the turn flow. The rules and the computer player are
// in engine.js. The shell draws the menu, the top bar, the rules, the result
// card and the chooser for a pawn's promotion from what this file declares
// and asks for.
import css from './style.css';
import { VALUE, choose, inCheck, isWhite, key, kingSquare, legal, lowMaterial, make, sideOf, squareName, start } from './engine.js';

const GLYPH = { K: '♚︎', Q: '♛︎', R: '♜︎', B: '♝︎', N: '♞︎', P: '♟︎' };
const NAMES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
const SIDES = [
  { name: 'White', color: '#fffaf0' },
  { name: 'Black', color: '#2a1a10' },
];
// The chooser is drawn by the shell, outside the game's own styles, so a piece in it carries its look with it.
const LOOK = {
  w: 'color:#fffaf0;text-shadow:-1.5px 0 #2a1a10,1.5px 0 #2a1a10,0 -1.5px #2a1a10,0 1.5px #2a1a10,-1px -1px #2a1a10,1px 1px #2a1a10,1px -1px #2a1a10,-1px 1px #2a1a10,0 3px 0 rgba(0,0,0,.35)',
  b: 'color:#2a1a10;text-shadow:0 0 1px #fffaf0,0 2px 0 rgba(255,255,255,.25)',
};
const FONT = `font:40px/1 "Segoe UI Symbol","Apple Symbols","Noto Sans Symbols 2","DejaVu Sans",serif`;
const WHY = {
  mate: 'The king is attacked and has no way out.',
  stalemate: 'Stalemate: no legal moves, but the king is not in check.',
  fifty: '50 moves each with no capture or pawn move.',
  rep: 'The same position came up three times.',
  material: 'Not enough pieces left for either side to checkmate.',
};
/** What the pieces on the board are worth: White's less Black's. */
const material = (b) => b.reduce((sum, p) => sum + (p ? (isWhite(p) ? 1 : -1) * VALUE[p.toUpperCase()] : 0), 0);

export default {
  css,
  tagline: 'Trap the king. Win the game.',
  sides: SIDES,
  options: [{ key: 'level', label: 'CPU level', values: ['Easy', 'Medium', 'Hard'], def: 1, wide: true }],
  tips: ['In 1-player games you play White and move first.'],
  rules: [
    '<b>Goal.</b> Checkmate the other king: attack it so it has no safe square and the attack can\'t be blocked or captured.',
    '<b>King</b> moves 1 square in any direction. <b>Queen</b> moves any distance in a straight line or diagonal. <b>Rook</b> moves in straight lines. <b>Bishop</b> moves on diagonals. <b>Knight</b> moves in an L (2 then 1) and can hop over pieces.',
    '<b>Pawns</b> move forward 1 square (or 2 on their first move) and capture 1 square diagonally forward.',
    '<b>Check.</b> If your king is attacked you must get it out of danger. You can never make a move that leaves your king in check.',
    "<b>Castling.</b> Once per game, if the king and a rook haven't moved and the squares between them are empty, tap the king and then the square two steps toward the rook. You can't castle out of, through or into check.",
    '<b>En passant.</b> If a pawn jumps 2 squares and lands beside your pawn, you can capture it as if it had moved 1, but only on your very next move.',
    '<b>Promotion.</b> A pawn that reaches the far row becomes a queen, rook, bishop or knight. You choose.',
    '<b>Draws.</b> Stalemate (no legal move but not in check), 50 moves each with no capture or pawn move, the same position three times, or too few pieces left to checkmate.',
  ],
  rulesTip: "Tap a piece to see its moves: dots are moves, rings are captures. Undo takes back your last move, and in 1-player games the CPU's reply too.",

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, seats } = opts;
    // White is 'w' and plays from seats[0].
    const seat = (t) => seats[t === 'w' ? 0 : 1];
    const isCpu = (t) => seat(t).kind === 'cpu';
    // One person against the computer: the screen says "You" and "Your".
    const solo = seats.filter((s) => s.kind === 'human').length === 1;

    let st = start();
    let list = []; // the legal moves of the side to move
    const history = []; // one entry for each move made: the position before it, what was shown, and the move
    let keys = [key(st)]; // every position so far, for the rule of three
    let last = null; // the newest move, { f, t }
    let selected = -1; // the square of the piece a person has picked up
    let over = false;
    let result = null; // { w, why } once the game is over: the winner ('' for a draw) and why
    let note = ''; // a line about the last move, or about a tap that did nothing
    let stopTurn = () => {}; // cancels the computer's move, or the demo's next game

    // While the computer thinks it is the computer's turn, so a person's taps do nothing.
    const canPlay = () => !demo && !over && !isCpu(st.t);

    root.innerHTML = `
      <div class="tt-score">
        <div class="sc"><span class="dot"></span><span></span></div>
        <button class="sc mid">Rules</button>
        <div class="sc"><span class="dot"></span><span></span></div>
      </div>
      <div class="tray"></div>
      <div class="rim"><div class="squares">${'<button class="sq"></button>'.repeat(64)}</div></div>
      <div class="tray"></div>
      <div class="tt-stat"><span class="status" role="status"></span></div>
      <p class="hint"></p>`;
    const [chipW, , chipB] = root.querySelectorAll('.sc');
    const chips = { w: chipW, b: chipB };
    const [trayTop, trayBottom] = root.querySelectorAll('.tray');
    const board = root.querySelector('.squares');
    const squares = [...board.children];
    const status = root.querySelector('.status');
    const hint = root.querySelector('.hint');
    for (const t of ['w', 'b']) {
      chips[t].firstChild.style.background = seat(t).color;
      chips[t].lastChild.textContent = seat(t).name;
    }
    squares.forEach((square, i) => square.classList.toggle('dark', ((i >> 3) + (i & 7)) % 2 === 1));
    // The pieces are letters, sized to the squares.
    ctx.onResize(({ width }) => board.style.setProperty('--fs', `${Math.max(18, (width / 8) * 0.82)}px`), board);

    /** The pieces a side has taken, in order of worth, as they are drawn in a tray. */
    const tray = (by) => {
      const taken = history.filter((entry) => entry.st.t === by && entry.move.cap).map((entry) => entry.move.cap.toUpperCase());
      const colour = by === 'w' ? 'black' : 'white';
      return [...'QRBNP'].map((U) => `<span class="${colour}">${GLYPH[U]}</span>`.repeat(taken.filter((x) => x === U).length)).join('');
    };

    /** Makes the screen match the state. */
    const draw = () => {
      const { b } = st;
      const open = canPlay();
      const moves = [];
      const takes = [];
      if (open && selected >= 0) for (const m of list) if (m.f === selected) (m.cap ? takes : moves).push(m.t);
      const check = inCheck(st) ? kingSquare(b, st.t) : -1;
      squares.forEach((square, i) => {
        const r = i >> 3;
        const c = i & 7;
        const p = b[i];
        square.classList.toggle('trail', !!last && (last.f === i || last.t === i));
        square.classList.toggle('picked', i === selected);
        square.classList.toggle('to', moves.includes(i));
        square.classList.toggle('take', takes.includes(i));
        square.classList.toggle('check', i === check);
        square.setAttribute('aria-label', `${squareName(i)}${p ? `, ${isWhite(p) ? 'white' : 'black'} ${NAMES[p.toUpperCase()]}` : ''}`);
        square.innerHTML =
          (c === 0 ? `<i class="rank">${8 - r}</i>` : '') +
          (r === 7 ? `<i class="file">${'abcdefgh'[c]}</i>` : '') +
          (p ? `<span class="piece ${isWhite(p) ? 'white' : 'black'}">${GLYPH[p.toUpperCase()]}</span>` : '');
      });

      // Each tray holds what one side has taken, and the side ahead in material says by how much.
      const ahead = Math.trunc(material(b) / 100);
      trayTop.innerHTML = tray('b') + (ahead < 0 ? `<b>+${-ahead}</b>` : '');
      trayBottom.innerHTML = tray('w') + (ahead > 0 ? `<b>+${ahead}</b>` : '');
      for (const t of ['w', 'b']) chips[t].classList.toggle('on', !over && st.t === t);

      let text;
      if (over && result) text = result.why !== 'mate' ? 'Draw' : !solo ? `${seat(result.w).name} wins!` : isCpu(result.w) ? `${seat(result.w).name} wins` : 'You win!';
      else if (over) text = 'Game over';
      else if (isCpu(st.t)) text = demo ? `${seat(st.t).name} to move` : `${seat(st.t).name} is thinking…`;
      else text = (solo ? 'Your move' : `${seat(st.t).name} to move`) + (check >= 0 ? ': check!' : '');
      status.textContent = text;
      status.style.background = over ? '#ff7a1a' : st.t === 'w' ? '#fffaf0' : '#2a1a10';
      status.style.color = !over && st.t === 'w' ? '#2a1a10' : '#fff';

      if (over) hint.textContent = 'Undo takes back the last move, or tap Menu for a new game.';
      else if (open && check >= 0 && selected < 0) hint.textContent = 'Check! Protect your king.';
      else if (open && selected >= 0) hint.textContent = 'Dots are moves, rings are captures.';
      else hint.textContent = note;
    };

    /** If the computer is to move, lets it think for a moment and then play. */
    const next = () => {
      if (over || !isCpu(st.t)) return;
      draw();
      stopTurn = ctx.time.after(demo ? 750 : 300, () => {
        // The demo's two players are not very good, so its games move along.
        const move = choose(st, demo ? (Math.random() < 0.6 ? 0 : 1) : opts.level);
        if (move) commit(move);
      });
    };

    const newGame = () => {
      stopTurn();
      st = start();
      list = legal(st);
      history.length = 0;
      keys = [key(st)];
      last = null;
      selected = -1;
      over = false;
      result = null;
      note = '';
      draw();
      ctx.changed();
      next();
    };

    /** Puts a move on the board without sound or ceremony, and says whether the game goes on. */
    const advance = (move) => {
      history.push({ st, last, move });
      const mover = st.t;
      const U = move.p.toUpperCase();
      st = make(st, move);
      list = legal(st);
      last = { f: move.f, t: move.t };
      keys.push(key(st));
      selected = -1;
      note = `${seat(mover).name}: ${
        move.cs
          ? move.cs.toUpperCase() === 'K'
            ? 'castled kingside'
            : 'castled queenside'
          : `${NAMES[U]} ${squareName(move.f)} → ${squareName(move.t)}${move.cap ? `, took the ${NAMES[move.cap.toUpperCase()]}` : ''}${move.pr ? `, promoted to ${NAMES[move.pr.toUpperCase()]}` : ''}`
      }`;
      const now = keys[keys.length - 1];
      if (!list.length) result = inCheck(st) ? { w: mover, why: 'mate' } : { w: '', why: 'stalemate' };
      else if (st.hm >= 100) result = { w: '', why: 'fifty' };
      else if (keys.filter((k) => k === now).length >= 3) result = { w: '', why: 'rep' };
      else if (lowMaterial(st.b)) result = { w: '', why: 'material' };
      over = !!result;
    };

    /** Tells the shell the game is over, and plays it out. */
    const finish = () => {
      const { w, why } = result;
      const mate = why === 'mate';
      const title = !mate ? 'Draw' : !solo ? `Checkmate! ${seat(w).name} wins` : isCpu(w) ? `Checkmate. ${seat(w).name} wins` : 'Checkmate! You win';
      ctx.end({ title, color: mate ? (w === 'w' ? '#1f6fff' : '#ff2d55') : null, text: WHY[why], look: 'See the board' });
      if (mate && !isCpu(w)) {
        ctx.fx.confetti();
        ctx.haptic([40, 40, 80]);
        [523, 659, 784, 1046].forEach((tone, k) => ctx.audio.tone(tone, 0.18, 'square', 0.09, 0, 0.1 + k * 0.09));
      } else if (mate) {
        [392, 330, 262].forEach((tone, k) => ctx.audio.tone(tone, 0.25, 'triangle', 0.11, 0, 0.1 + k * 0.14));
      }
    };

    const commit = (move) => {
      advance(move);
      ctx.audio.tone(move.cap ? 300 : 480, 0.07, 'triangle', 0.12);
      if (move.cap) ctx.audio.tone(180, 0.08, 'square', 0.05, 0, 0.04);
      ctx.haptic(move.cap ? 20 : 8);
      if (!over && inCheck(st)) ctx.audio.tone(880, 0.15, 'square', 0.07, 0, 0.08);
      // A demo that goes on too long is stopped where it stands.
      const stale = demo && !over && history.length > 160;
      if (stale) over = true;
      draw();
      ctx.changed();
      if (demo) {
        // A demo that has stopped starts again after a pause.
        if (over) stopTurn = ctx.time.after(stale ? 1200 : 2200, newGame);
        else next();
      } else if (over) {
        finish();
      } else {
        next();
      }
    };

    /** Takes moves back until it is a person's turn again. */
    const undo = () => {
      if (demo || !history.length) return;
      stopTurn();
      let before;
      do {
        before = history.pop();
        keys.pop();
      } while (isCpu(before.st.t) && history.length);
      ({ st, last } = before);
      list = legal(st);
      selected = -1;
      over = false;
      result = null;
      note = '';
      draw();
      // Undo always stops on a person's turn, so the computer has nothing to do.
      ctx.audio.tone(520, 0.12, 'triangle', 0.08, 260);
      ctx.changed();
    };

    /** A pawn has reached the far row: the player picks what it becomes, or changes their mind. */
    const promote = (choices) =>
      ctx.ui.choose(
        {
          title: 'Promote your pawn',
          text: 'Pick what it becomes.',
          items: [...'QRBN'].map((q) => ({ label: NAMES[q], picture: `<span style='${FONT};${LOOK[st.t]}'>${GLYPH[q]}</span>` })),
        },
        (position) => {
          if (position == null || !canPlay()) return;
          const move = choices.find((m) => m.pr.toUpperCase() === 'QRBN'[position]);
          if (move) commit(move);
        },
      );

    const tap = (i) => {
      if (!canPlay()) return;
      const p = st.b[i];
      if (selected >= 0) {
        const choices = list.filter((m) => m.f === selected && m.t === i);
        if (choices.length > 1) return promote(choices);
        if (choices.length === 1) return commit(choices[0]);
      }
      if (p && sideOf(p) === st.t) {
        if (list.some((m) => m.f === i)) {
          selected = selected === i ? -1 : i;
          ctx.audio.tone(700, 0.04, 'square', 0.04);
        } else {
          selected = -1;
          // In check, the hint says so instead.
          note = 'That piece has no legal moves.';
        }
        return draw();
      }
      selected = -1;
      draw();
    };

    ctx.on(board, 'click', (event) => {
      const square = event.target.closest('.sq');
      if (square) tap(squares.indexOf(square));
    });
    ctx.on(root.querySelector('.mid'), 'click', () => ctx.rules());

    if (ctx.saved) {
      // Play the saved moves again to get the game back.
      list = legal(st);
      for (const [f, t, pr] of ctx.saved.moves) {
        const move = list.find((m) => m.f === f && m.t === t && m.pr === pr);
        if (!move) break;
        advance(move);
      }
      // A piece picked up is put back in the hand.
      if (!over && list.some((m) => m.f === ctx.saved.selected)) selected = ctx.saved.selected;
      draw();
      next();
    } else {
      newGame();
    }

    return {
      // A finished game leaves nothing to come back to.
      save: () => (over ? null : { moves: history.map(({ move }) => [move.f, move.t, move.pr]), selected }),
      undo,
      canUndo: () => history.some((entry) => !isCpu(entry.st.t)),
    };
  },
};
