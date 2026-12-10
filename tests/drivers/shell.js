// How to operate the screens the shell draws around a game built on the app
// contract: the menu card, the top bar, the rules, the result card, the Paused
// card and the card for passing the phone. Every such game has the same ones, so a game's
// driver spreads this in.
export default {
  menu: '.app-menu',
  start: { 1: '.app-menu [data-act="start"][data-n="1"]', 2: '.app-menu [data-act="start"][data-n="2"]' },
  resume: '.app-menu [data-act="resume"]',
  home: '.app-menu [data-act="home"]',
  rules: { open: '.app-menu [data-act="rules"]', overlay: '.app-rules', close: '.app-rules [data-act="ok"]' },
  /** The bits of confetti falling now. */
  confetti: '#conf i',
  /** The card the shell shows when a game says it is over. */
  result: {
    card: '.app-result',
    title: '.app-result h2',
    text: '.app-result .sub >> nth=0',
    points: '.app-result .app-points',
    picture: '.app-result .app-picture svg',
    score: '.app-result .sub >> nth=1',
    note: '.app-result .app-note',
    again: '.app-result [data-act="start"]',
    /** The button that puts the card away and leaves the finished game on screen. Only some games ask for it. */
    look: '.app-result [data-act="look"]',
    menu: '.app-result [data-act="menu"]',
  },
  /** The card over a game that has been paused. */
  paused: {
    card: '.app-pause',
    line: '.app-pause .sub',
    resume: '.app-pause [data-act="resume"]',
    restart: '.app-pause [data-act="start"]',
    menu: '.app-pause [data-act="menu"]',
  },
  /** The card that asks the player to pick one of a few things. */
  choose: {
    card: '.app-choose',
    title: '.app-choose h2',
    text: '.app-choose .sub',
    items: '.app-choose [data-act="item"]',
    item: (position) => `.app-choose [data-act="item"][data-i="${position}"]`,
    picture: '.app-choose [data-act="item"] svg',
    cancel: '.app-choose [data-act="cancel"]',
  },
  /** The card that covers a game while the phone changes hands. */
  pass: { card: '.app-pass', title: '.app-pass h2', text: '.app-pass .sub', ready: '.app-pass [data-act="ok"]' },
  /** One choice in a row of the menu, by the option's key and the choice's position. */
  option: (key, position) => `.app-menu [data-opt="${key}"] [data-v="${position}"]`,
  title: '.app .tt-top h2',
  undo: '.app .tt-top [data-act="undo"]',
  barRules: '.app .tt-top [data-act="rules"]',
  async toMenu(page, press) {
    await press('.app .tt-top [data-act="menu"]');
  },
};
