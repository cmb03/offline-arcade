import { expect } from '@playwright/test';

/** 42 characters, row by row from the top: b (blue), r (red) or - */
const position = (page) =>
  page.locator('#c4Board .c4-c').evaluateAll((cells) =>
    cells
      .map((c) => {
        const disc = c.querySelector('.c4-d');
        return !disc ? '-' : disc.classList.contains('b') ? 'b' : 'r';
      })
      .join(''),
  );

const count = (text, ch) => text.split(ch).length - 1;
const EMPTY = '-'.repeat(42);

export default {
  id: 'four-in-a-row',
  name: 'Four in a Row',
  category: 'board',
  tile: '#home [data-game="four-in-a-row"]',
  menu: '#c4menu',
  screen: '#c4',
  start: { 1: '#c4go1', 2: '#c4go2' },
  resume: '#c4Resume',
  home: '#c4Home',
  rules: { open: '#c4HowM', overlay: '#c4rules', close: '#c4RulesOk' },

  async toMenu(page, press) {
    await press('#c4MenuBtn');
  },

  async solo(page, press) {
    await expect(page.locator('#c4Stat')).toHaveText('Your turn');
    expect(await position(page)).toBe(EMPTY);

    // A disc dropped in the middle column lands on the bottom row.
    await press('#c4Board .c4-c[data-i="3"]');
    expect((await position(page))[38]).toBe('b');

    await expect.poll(async () => count(await position(page), 'r')).toBe(1);
    await expect(page.locator('#c4Stat')).toHaveText('Your turn');

    await press('#c4Undo');
    expect(await position(page)).toBe(EMPTY);
  },

  async duo(page, press) {
    await press('#c4Board .c4-c[data-i="3"]');
    await expect(page.locator('#c4c2')).toHaveClass(/\bon\b/);
    await press('#c4Board .c4-c[data-i="3"]');
    const after = await position(page);
    expect(after[38]).toBe('b');
    expect(after[31]).toBe('r'); // stacked on top of the first disc
    await expect(page.locator('#c4c1')).toHaveClass(/\bon\b/);
  },
};
