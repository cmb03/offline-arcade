import { expect } from '@playwright/test';

/** 64 characters: b/r men, B/R kings, - empty */
const position = (page) =>
  page.locator('#ckBoard .ck-q').evaluateAll((squares) =>
    squares
      .map((q) => {
        const piece = q.querySelector('.ck-p');
        if (!piece) return '-';
        const side = piece.classList.contains('b') ? 'b' : 'r';
        return piece.classList.contains('k') ? side.toUpperCase() : side;
      })
      .join(''),
  );

/** Select the piece on `from`, then move it to the first highlighted square. */
async function move(page, press, from) {
  await press(`#ckBoard .ck-q[data-i="${from}"]`);
  const targets = page.locator('#ckBoard .ck-q.tg');
  await expect(targets).not.toHaveCount(0);
  await press(targets.first());
}

export default {
  id: 'checkers',
  position,
  name: 'Checkers',
  category: 'board',
  tile: '#home [data-game="checkers"]',
  menu: '#ckmenu',
  screen: '#ck',
  start: { 1: '#ckgo1', 2: '#ckgo2' },
  resume: '#ckResume',
  home: '#ckHome',
  rules: { open: '#ckHowM', overlay: '#ckrules', close: '#ckRulesOk' },

  async toMenu(page, press) {
    await press('#ckMenuBtn');
  },

  async solo(page, press) {
    await expect(page.locator('#ckStat')).toHaveText('Your turn');
    const initial = await position(page);
    expect(initial.split('b').length - 1).toBe(12);
    expect(initial.split('r').length - 1).toBe(12);

    await move(page, press, 42);
    const mine = await position(page);
    expect(mine[42]).toBe('-');
    expect(mine).not.toBe(initial);

    // The CPU moves one red piece and hands the turn back.
    await expect.poll(() => position(page)).not.toBe(mine);
    await expect(page.locator('#ckStat')).toHaveText('Your turn');

    await press('#ckUndo');
    expect(await position(page)).toBe(initial);
  },

  async duo(page, press) {
    const initial = await position(page);
    await expect(page.locator('#ckc1')).toHaveClass(/\bon\b/);
    await move(page, press, 42);
    await expect(page.locator('#ckc2')).toHaveClass(/\bon\b/);
    await move(page, press, 21);
    await expect(page.locator('#ckc1')).toHaveClass(/\bon\b/);
    const after = await position(page);
    expect(after[42]).toBe('-');
    expect(after[21]).toBe('-');
    expect(after).not.toBe(initial);
  },
};
