// The screens the shell draws around every game: the menu card, the top bar,
// the rules and the result card. A game describes them (options, tips, rules); it does not
// build them. They use the shared look in src/core until the old core goes.

const UNDO =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3L1.5 6.5 5 10M2 6.5h7a4.5 4.5 0 010 9H6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const el = (html) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return box.firstElementChild;
};

/** Calls act(name, button) when a button carrying data-act is pressed. */
const wire = (root, act) =>
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-act]');
    if (button && !button.disabled) act(button.dataset.act, button);
  });

/** A row of choices. `picked` is the position of the one that is on. */
const row = (key, label, choices, picked, wide) => `
  <div class="opt${wide ? ' full' : ''}"><span>${label}</span><div class="seg" data-opt="${key}">${choices
    .map((choice, i) => `<button data-act="pick" data-v="${i}"${i === picked ? ' class="on"' : ''}>${choice}</button>`)
    .join('')}</div></div>`;

/**
 * The card a game opens on.
 * `app` is the game's index.js, `values` its option values by key, `sound`
 * 0 for on and 1 for off, `live` true when there is a game to resume.
 * act(name, detail): 'home', 'resume', 'rules', 'start' with the number of
 * people, 'option' with [key, position]. A tip may be a function of
 * `read(key, fallback)`, which reads what the game has stored: a best time, say.
 */
export function menuCard({ meta, app, values, sound, live, read }, act) {
  const noun = app.noun ?? 'game';
  const start = meta.humans.includes(2)
    ? `<div class="btns"><button class="btn b1" data-act="start" data-n="1">1 Player</button><button class="btn b2" data-act="start" data-n="2">2 Players</button></div>`
    : `<button class="btn b2 wide" data-act="start" data-n="1">New ${noun}</button>`;
  const card = el(`
    <div class="ov app-menu"><div class="card">
      <button class="ib back" data-act="home">&lsaquo; All games</button>
      <h1>${meta.name}</h1>
      <p class="sub">${app.tagline ?? meta.blurb}</p>
      <button class="btn b1 wide" data-act="resume"${live ? '' : ' hidden'}>Resume ${noun}</button>
      ${start}
      ${(app.options ?? []).map((option) => row(option.key, option.label, option.values, values[option.key], option.wide)).join('')}
      ${row('sound', 'Sound', ['On', 'Off'], sound)}
      ${(app.tips ?? []).map((tip) => `<p class="tip">${typeof tip === 'function' ? tip(read) : tip}</p>`).join('')}
      ${app.rules ? '<button class="btn bw wide" data-act="rules">How to play</button>' : ''}
    </div></div>`);
  wire(card, (name, button) => {
    if (name === 'start') return act('start', Number(button.dataset.n));
    if (name !== 'pick') return act(name);
    for (const other of button.parentNode.children) other.classList.toggle('on', other === button);
    act('option', [button.parentNode.dataset.opt, Number(button.dataset.v)]);
  });
  return card;
}

/**
 * The bar above a game: Menu, the game's name, and Undo or Rules.
 * act(name): 'menu', 'undo', 'rules'. Returns { el, undo(can) } where
 * undo(true or false) switches the Undo button on or off, and undo(null)
 * means the game has no Undo, so the slot shows Rules if there are any.
 */
export function topBar({ meta, app }, act) {
  const bar = el(`
    <div class="tt-top">
      <button class="ib" data-act="menu">&lsaquo; Menu</button>
      <h2${meta.name.length > 11 ? ' class="long"' : ''}>${meta.name}</h2>
      <button class="ib" data-act="undo" hidden>${UNDO}Undo</button>
      <button class="ib" data-act="rules" hidden>Rules</button>
      <span hidden></span>
    </div>`);
  const [, , undo, rules, blank] = bar.children;
  wire(bar, act);
  return {
    el: bar,
    undo(can) {
      undo.hidden = can === null;
      undo.disabled = !can;
      rules.hidden = can !== null || !app.rules;
      blank.hidden = !(undo.hidden && rules.hidden);
    },
  };
}

/** The rules, over whatever is on screen. act('ok') when the player is done. */
export function rulesCard(app, act) {
  const card = el(`
    <div class="ov app-rules"><div class="card">
      <h2>How to play</h2>
      <ol>${app.rules.map((rule) => `<li>${rule}</li>`).join('')}</ol>
      ${app.rulesTip ? `<p class="tip">${app.rulesTip}</p>` : ''}
      <button class="btn wide" data-act="ok">Got it</button>
    </div></div>`);
  wire(card, act);
  return card;
}

/**
 * The card shown when a game is over. `result` is what the game gave
 * ctx.end(): a title, a line of text and a closing note.
 * act(name): 'start' for another game, or 'menu'.
 */
export function resultCard(app, { title, text = '', note = '' }, act) {
  const card = el(`
    <div class="ov app-result"><div class="card">
      <h2>${title}</h2>
      <p class="sub">${text}</p>
      <p class="app-note">${note}</p>
      <div class="stack"><button class="btn" data-act="start">New ${app.noun ?? 'game'}</button><button class="btn bw" data-act="menu">Menu</button></div>
    </div></div>`);
  wire(card, act);
  return card;
}
