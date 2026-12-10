// The home screen: one tile per game, drawn from each game's meta.js, and
// above them a Continue row for the games the player has left unfinished.
import css from './home.css';

// The order here is the order of the filter chips. A category gets a chip
// once at least one game is in it.
const CATEGORIES = {
  board: 'Board',
  cards: 'Cards & tiles',
  arcade: 'Arcade',
  puzzle: 'Puzzle',
  word: 'Word',
};

/** "1 player", "1 or 2 players": how many people can play. */
const players = (humans) => `${humans.join(' or ')} player${humans[humans.length - 1] === 1 ? '' : 's'}`;

const forTwo = (meta) => meta.humans.some((n) => n >= 2);

const tile = (meta) => `
  <button class="game" data-game="${meta.id}">
    ${meta.icon}
    <b>${meta.name}</b>
    <small>${meta.blurb}</small>
    <i>${players(meta.humans)}</i>
  </button>`;

/** A game to go straight back into. Not a tile: the filters leave these alone. */
const again = (meta) => `<button class="again" data-continue="${meta.id}">${meta.icon}<b>${meta.name}</b></button>`;

const chip = (attr, label, pressed) => `<button class="chip" ${attr} aria-pressed="${pressed}">${label}</button>`;

/**
 * Builds the home screen. `open(id)` is called when a tile is pressed, and
 * `resume(id)` when a game in the Continue row is.
 * Returns { el, show(visible, unfinished) }. `unfinished` lists the ids of
 * the games with something to go back to, in the order to show them.
 */
export function createHome(metas, open, resume) {
  const games = [...metas].sort((a, b) => a.name.localeCompare(b.name));
  const categories = Object.keys(CATEGORIES).filter((key) => games.some((meta) => meta.category === key));
  const filter = { category: '', two: false };

  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  const el = document.createElement('main');
  el.id = 'home';
  el.innerHTML = `
    <header>
      <h1>Offline Arcade</h1>
      <p>Pick a game for the flight.</p>
    </header>
    <section class="unfinished" hidden>
      <h2>Continue</h2>
      <div></div>
    </section>
    <nav aria-label="Filter the games">
      ${chip('data-category=""', 'All', true)}
      ${categories.map((key) => chip(`data-category="${key}"`, CATEGORIES[key], false)).join('')}
      ${chip('data-two', '2 players', false)}
    </nav>
    <div class="grid">${games.map(tile).join('')}</div>
    <p class="none" hidden>No two-player games here yet. <button class="chip" data-reset>Show all</button></p>`;

  const apply = () => {
    let shown = 0;
    for (const button of el.querySelectorAll('[data-game]')) {
      const meta = games.find((game) => game.id === button.dataset.game);
      const match = (!filter.category || meta.category === filter.category) && (!filter.two || forTwo(meta));
      button.hidden = !match;
      if (match) shown++;
    }
    for (const button of el.querySelectorAll('[data-category]')) {
      button.setAttribute('aria-pressed', button.dataset.category === filter.category);
    }
    el.querySelector('[data-two]').setAttribute('aria-pressed', filter.two);
    el.querySelector('.none').hidden = shown > 0;
  };

  el.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if ('game' in button.dataset) return open(button.dataset.game);
    if ('continue' in button.dataset) return resume(button.dataset.continue);
    if ('two' in button.dataset) filter.two = !filter.two;
    else filter.category = button.dataset.category ?? '';
    if ('reset' in button.dataset) filter.two = false;
    apply();
  });

  return {
    el,
    show(visible, unfinished = []) {
      el.hidden = !visible;
      if (!visible) return;
      const section = el.querySelector('.unfinished');
      section.hidden = !unfinished.length;
      section.lastElementChild.innerHTML = unfinished.map((id) => again(games.find((meta) => meta.id === id))).join('');
    },
  };
}
