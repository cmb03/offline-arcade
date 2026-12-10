// How to operate the screens the shell draws around a game built on the app
// contract: the menu card, the top bar and the rules. Every such game has
// the same ones, so a game's driver spreads this in.
export default {
  menu: '.app-menu',
  start: { 1: '.app-menu [data-act="start"][data-n="1"]', 2: '.app-menu [data-act="start"][data-n="2"]' },
  resume: '.app-menu [data-act="resume"]',
  home: '.app-menu [data-act="home"]',
  rules: { open: '.app-menu [data-act="rules"]', overlay: '.app-rules', close: '.app-rules [data-act="ok"]' },
  /** The card the shell shows when a game says it is over. */
  result: { card: '.app-result', title: '.app-result h2', text: '.app-result .sub', note: '.app-result .app-note', again: '.app-result [data-act="start"]', menu: '.app-result [data-act="menu"]' },
  /** One choice in a row of the menu, by the option's key and the choice's position. */
  option: (key, position) => `.app-menu [data-opt="${key}"] [data-v="${position}"]`,
  title: '.app .tt-top h2',
  undo: '.app .tt-top [data-act="undo"]',
  barRules: '.app .tt-top [data-act="rules"]',
  async toMenu(page, press) {
    await press('.app .tt-top [data-act="menu"]');
  },
};
