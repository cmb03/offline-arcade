// The tile art is a corner of the board. The discs are drawn by a loop,
// which is smaller than twenty circles written out.
const DISCS = ['.....', '..b..', '.rr..', 'bbbbr'];
const FILL = { '.': '#123c3c', b: '#1f6fff', r: '#ff2d55' };
const discs = DISCS.map((row, r) =>
  [...row].map((disc, c) => `<circle cx="${19 + c * 10.5}" cy="${23 + r * 11}" r="4.3" fill="${FILL[disc]}"/>`).join(''),
).join('');

export default {
  id: 'four-in-a-row',
  code: 6,
  name: 'Four in a Row',
  blurb: 'Drop discs, line up four.',
  category: 'board',
  seats: 2,
  humans: [1, 2],
  kind: 'turn',
  icon: `<svg viewBox="0 0 80 80" aria-hidden="true"><rect x="4" y="4" width="72" height="72" rx="14" fill="#ff7a1a" stroke="#2a1a10" stroke-width="3"/><rect x="11" y="15" width="58" height="50" rx="6" fill="#2a6b66" stroke="#2a1a10" stroke-width="2"/><g stroke="#2a1a10" stroke-width="1.6">${discs}</g></svg>`,
};
