// Sudoku: the screen and what the player can do on it. The solver and the
// puzzle generator are in engine.js. The shell draws the menu, the top bar,
// the rules and the "Solved!" card from what this file declares, counts the
// time, and keeps the puzzle in progress and the best times between visits.
import css from './style.css';
import { PEERS, candidates, makePuzzle } from './engine.js';

const LEVELS = ['Easy', 'Medium', 'Hard'];
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const clockText = (seconds) => `${(seconds / 60) | 0}:${String(seconds % 60).padStart(2, '0')}`;
const many = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

const icon = (shape) => `<svg viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`;
const line = (d, width = 2.2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ICONS = {
  undo: icon(line('M7 5L3 9l4 4M3.5 9H13a5 5 0 010 10H9', 2.4)),
  erase: icon(line('M14 4l6 6-9 9H6l-3-3zM9 9l6 6M11 19h9')),
  pencil: icon(line('M4 20l1.5-5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5')),
  hint: icon(line('M9 17h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z')),
  notes: icon(`<g fill="currentColor">${[6, 12, 18].map((y) => [6, 12, 18].map((x) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('')).join('')}</g>`),
};

export default {
  css,
  tagline: 'Fill every row, column and box with 1 to 9.',
  noun: 'puzzle',
  options: [
    { key: 'level', label: 'Difficulty', values: LEVELS, def: 1, wide: true, rule: true },
    { key: 'mistakes', label: 'Mistakes', values: ['Show', 'Hide'], def: 0 },
  ],
  tips: [
    (read) => {
      const best = read('best', {});
      const times = LEVELS.map((name, level) => (best[level] ? `${name} ${clockText(best[level])}` : '')).filter(Boolean);
      return times.length ? `Best times: ${times.join(' · ')}` : '';
    },
  ],
  rules: [
    '<b>Goal.</b> Fill the grid so every row, every column and every 3×3 box has each number from 1 to 9 exactly once.',
    "<b>Place a number.</b> Tap a square, then tap a number. Tap the same number again to clear it. Dark numbers are part of the puzzle and can't change.",
    "<b>Pencil marks.</b> Turn Pencil on to jot small notes of what could go in a square. When you place a number, it's erased from the notes in that row, column and box.",
    '<b>All notes</b> pencils in every possible number for every empty square at once.',
    '<b>Hint</b> fills in the selected square (or a random one). <b>Undo</b> steps back one action at a time.',
    "<b>Mistakes.</b> With Show on, wrong numbers turn red. With Hide on, you're on your own until the grid is full.",
  ],
  rulesTip: 'Every puzzle has exactly one solution. Your puzzle in progress is saved, so you can leave and come back.',

  mount(ctx) {
    const { root, opts } = ctx;
    const { demo, level } = opts;
    const showMistakes = opts.mistakes === 0;

    // The puzzle and what the player has put in it.
    let given; // the squares the puzzle starts with, 0 where it is empty
    let solution;
    let values; // what is in each square now
    let notes; // the pencil marks in each square, as a bit mask of digits
    let mistakes = 0;
    let hints = 0;
    // Each entry undoes one action: the squares it changed, as [square, value, notes, ...].
    let history = [];
    let selected = -1;
    let pencil = false;
    let done = false;
    let popped = -1; // the square that was just filled, which pops once
    let seconds = 0;

    root.innerHTML = `
      <div class="facts"><span class="level"></span><span>Time <b class="time"></b></span><span class="slips">Mistakes <b></b></span></div>
      <div class="mat"><div class="cells">${'<button class="cell"></button>'.repeat(81)}</div></div>
      <div class="tools">
        <button class="tool" data-tool="undo">${ICONS.undo}Undo</button>
        <button class="tool" data-tool="erase">${ICONS.erase}Erase</button>
        <button class="tool" data-tool="pencil">${ICONS.pencil}<span></span></button>
        <button class="tool" data-tool="notes">${ICONS.notes}All notes</button>
        <button class="tool" data-tool="hint">${ICONS.hint}Hint</button>
      </div>
      <div class="pad">${DIGITS.map((d) => `<button class="key" data-digit="${d}">${d}<small></small></button>`).join('')}</div>`;
    const find = (selector) => root.querySelector(selector);
    const levelLabel = find('.level');
    const timeLabel = find('.time');
    const slips = find('.slips');
    const board = find('.cells');
    const cells = [...board.children];
    const pad = find('.pad');
    const keys = [...pad.children];
    const undoTool = find('[data-tool="undo"]');
    const pencilTool = find('[data-tool="pencil"]');
    cells.forEach((cell, i) => {
      const column = i % 9;
      const row = (i / 9) | 0;
      if (column % 3 === 2 && column < 8) cell.classList.add('edge-r');
      if (row % 3 === 2 && row < 8) cell.classList.add('edge-b');
    });

    /** Makes the screen match the state. */
    const draw = () => {
      const picked = selected >= 0 ? values[selected] : 0;
      cells.forEach((cell, i) => {
        const value = values[i];
        const fixed = !!given[i];
        const wrong = !demo && showMistakes && value && !fixed && value !== solution[i];
        const mark = i === selected ? 'picked' : picked && value === picked ? 'same' : selected >= 0 && PEERS[selected].includes(i) ? 'peer' : '';
        for (const name of ['picked', 'same', 'peer']) cell.classList.toggle(name, name === mark);
        cell.classList.toggle('given', fixed);
        cell.classList.toggle('wrong', !!wrong);
        if (i !== popped) cell.classList.remove('fresh');

        // The digit, or the pencil marks, with the picked digit lit among them.
        let inside = value ? String(value) : '';
        if (!value && notes[i]) inside = `<span class="notes">${DIGITS.map((d) => `<span${picked === d && notes[i] & (1 << d) ? ' class="lit"' : ''}>${notes[i] & (1 << d) ? d : ''}</span>`).join('')}</span>`;
        if (cell.innerHTML !== inside) cell.innerHTML = inside;
        cell.setAttribute('aria-label', `Row ${((i / 9) | 0) + 1} column ${(i % 9) + 1}${value ? `, ${value}` : ', empty'}`);
      });

      // Each key shows how many of its digit are still to place.
      const placed = Array(10).fill(0);
      values.forEach((value, i) => value && value === solution[i] && placed[value]++);
      pad.classList.toggle('pencil', pencil);
      keys.forEach((key, k) => {
        const digit = k + 1;
        key.classList.toggle('used', placed[digit] >= 9);
        key.lastChild.textContent = 9 - placed[digit] || '';
        key.setAttribute('aria-label', `${digit}${pencil ? ' pencil' : ''}`);
      });
      pencilTool.classList.toggle('on', pencil);
      pencilTool.lastChild.textContent = pencil ? 'Pencil on' : 'Pencil off';
      undoTool.disabled = !history.length || done;

      if (demo) {
        levelLabel.textContent = 'Demo';
        timeLabel.textContent = '–';
        slips.lastChild.textContent = '0';
        return;
      }
      const full = values.every(Boolean);
      levelLabel.textContent = LEVELS[level] + (done ? ' · solved' : !showMistakes && full ? ': not quite right' : '');
      timeLabel.textContent = clockText(seconds);
      slips.lastChild.textContent = mistakes;
      slips.style.visibility = showMistakes ? 'visible' : 'hidden';
    };

    /** Lets the square that was just filled pop, once. */
    const pop = (i) => {
      popped = i;
      if (i < 0) return;
      cells[i].classList.remove('fresh');
      cells[i].getBoundingClientRect(); // so the animation starts over
      cells[i].classList.add('fresh');
    };

    /** Runs one action and remembers how to undo it. */
    const act = (change) => {
      const before = [values.slice(), notes.slice()];
      popped = -1;
      change();
      const undo = [];
      for (let i = 0; i < 81; i++) if (values[i] !== before[0][i] || notes[i] !== before[1][i]) undo.push(i, before[0][i], before[1][i]);
      history.push(undo);
      if (history.length > 300) history.shift();
      const filled = popped;
      if (values.every((value, i) => value === solution[i])) solved();
      draw();
      pop(filled);
      ctx.changed();
    };

    /** Puts a digit in a square. A right one clears itself from the notes around it. */
    const place = (i, digit) => {
      values[i] = digit;
      notes[i] = 0;
      popped = i;
      if (digit === solution[i]) {
        for (const j of PEERS[i]) notes[j] &= ~(1 << digit);
        ctx.audio.tone(560 + digit * 30, 0.07, 'triangle', 0.11);
      } else {
        mistakes++;
        if (showMistakes) {
          ctx.audio.tone(160, 0.14, 'square', 0.06);
          ctx.haptic(30);
        } else {
          ctx.audio.tone(560 + digit * 30, 0.07, 'triangle', 0.11);
        }
      }
    };

    const solved = () => {
      done = true;
      selected = -1;
      ctx.clock.stop();
      // A solve with hints does not count toward the best time.
      const best = ctx.store.get('best', {});
      const before = best[level];
      const record = !hints && (!before || seconds < before);
      if (record) ctx.store.set('best', { ...best, [level]: seconds });
      const text = [`${LEVELS[level]} puzzle in ${clockText(seconds)}`, mistakes && many(mistakes, 'mistake'), hints && many(hints, 'hint')].filter(Boolean).join(' · ');
      const note = hints
        ? 'Hints were used, so this one doesn’t count toward your best time.'
        : record && before
          ? 'New best time!'
          : record
            ? `Your first ${LEVELS[level].toLowerCase()} solve without hints!`
            : `Best: ${clockText(before)}`;
      ctx.time.after(500, () => {
        ctx.end({ title: 'Solved!', text, note });
        ctx.fx.confetti();
        ctx.haptic([40, 40, 80]);
        [523, 659, 784, 1046, 1318].forEach((note, k) => ctx.audio.tone(note, 0.18, 'square', 0.09, 0, k * 0.09));
      });
    };

    const digit = (d) => {
      const i = selected;
      if (done || i < 0 || given[i]) return;
      if (pencil) {
        if (values[i]) return;
        act(() => {
          notes[i] ^= 1 << d;
          ctx.audio.tone(900, 0.03, 'square', 0.03);
        });
      } else {
        act(() => {
          if (values[i] === d) values[i] = 0;
          else place(i, d);
        });
      }
    };

    const erase = () => {
      const i = selected;
      if (done || i < 0 || given[i] || (!values[i] && !notes[i])) return;
      act(() => {
        values[i] = 0;
        notes[i] = 0;
      });
    };

    /** Fills in the selected square, or a random one if that one is already right. */
    const hint = () => {
      if (done) return;
      let i = selected;
      if (i < 0 || given[i] || values[i] === solution[i]) {
        const open = [...Array(81).keys()].filter((k) => values[k] !== solution[k]);
        if (!open.length) return;
        i = open[(Math.random() * open.length) | 0];
      }
      act(() => {
        hints++;
        selected = i;
        values[i] = solution[i];
        notes[i] = 0;
        popped = i;
        for (const j of PEERS[i]) notes[j] &= ~(1 << solution[i]);
        ctx.audio.tone(740, 0.12, 'sine', 0.08, 1100);
      });
    };

    const allNotes = () => {
      if (done) return;
      act(() => {
        for (let i = 0; i < 81; i++) if (!values[i]) notes[i] = candidates(values, i);
        ctx.audio.tone(700, 0.1, 'sine', 0.06, 1000);
      });
    };

    const undo = () => {
      if (done || !history.length) return;
      const changes = history.pop();
      for (let k = 0; k < changes.length; k += 3) {
        values[changes[k]] = changes[k + 1];
        notes[changes[k]] = changes[k + 2];
      }
      popped = -1;
      ctx.audio.tone(520, 0.1, 'triangle', 0.07, 260);
      draw();
      ctx.changed();
    };

    const togglePencil = (quiet) => {
      pencil = !pencil;
      if (!quiet) ctx.audio.tone(pencil ? 880 : 660, 0.05, 'square', 0.05);
      draw();
    };

    const select = (i) => {
      selected = i;
      popped = -1;
      draw();
    };

    if (demo) {
      // A puzzle that fills itself in, one square at a time.
      const step = () => {
        const open = values ? [...Array(81).keys()].filter((i) => !values[i]) : [];
        if (open.length) {
          const i = open[(Math.random() * open.length) | 0];
          values[i] = solution[i];
          draw();
          pop(i);
        } else {
          ({ given, solution } = makePuzzle(level));
          values = given.slice();
          notes = Array(81).fill(0);
          popped = -1;
          draw();
        }
        ctx.time.after(values.every(Boolean) ? 1800 : 280, step);
      };
      step();
    } else {
      const saved = ctx.saved;
      ({ given, solution } = saved ?? makePuzzle(level));
      values = saved?.values ?? given.slice();
      notes = saved?.notes ?? Array(81).fill(0);
      mistakes = saved?.mistakes ?? 0;
      hints = saved?.hints ?? 0;
      history = saved?.history ?? [];
      selected = saved?.selected ?? -1;
      pencil = saved?.pencil ?? false;
      ctx.clock.start((now) => {
        seconds = now;
        timeLabel.textContent = clockText(seconds);
      });
      draw();

      ctx.on(board, 'click', (event) => {
        const cell = event.target.closest('.cell');
        if (!cell || done) return;
        const i = cells.indexOf(cell);
        select(selected === i ? -1 : i);
      });
      ctx.on(pad, 'click', (event) => {
        const key = event.target.closest('.key');
        if (key) digit(Number(key.dataset.digit));
      });
      ctx.on(find('.tools'), 'click', (event) => {
        const tool = event.target.closest('.tool')?.dataset.tool;
        if (tool === 'undo') undo();
        else if (tool === 'erase') erase();
        else if (tool === 'pencil') togglePencil();
        else if (tool === 'notes') allNotes();
        else if (tool === 'hint') hint();
      });
      ctx.onKey((event) => {
        if (done) return;
        const { key } = event;
        if (/^[1-9]$/.test(key)) digit(Number(key));
        else if (key === 'Backspace' || key === 'Delete' || key === '0') erase();
        else if (key === 'p' || key === 'n') togglePencil(true);
        else if (key === 'z' && (event.metaKey || event.ctrlKey)) undo();
        else if (key.startsWith('Arrow')) {
          event.preventDefault();
          // The arrows move the selection, and wrap round the edges. They start from the middle.
          const from = selected < 0 ? 40 : selected;
          const row = (from / 9) | 0;
          const column = from % 9;
          select(key === 'ArrowUp' ? ((row + 8) % 9) * 9 + column : key === 'ArrowDown' ? ((row + 1) % 9) * 9 + column : key === 'ArrowLeft' ? row * 9 + ((column + 8) % 9) : row * 9 + ((column + 1) % 9));
        }
      });
    }
    // The type in a square follows the size of the square.
    ctx.onResize(() => board.style.setProperty('--cell', `${board.clientWidth / 9}px`));

    return {
      // A solved puzzle is not one to come back to.
      save: () => (done ? null : { given, solution, values, notes, mistakes, hints, history, selected, pencil }),
    };
  },
};
