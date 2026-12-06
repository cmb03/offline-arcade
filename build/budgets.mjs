// Size budgets, in bytes. CB sets these. Raising one needs his say-so.
// A kilobyte here is 1,000 bytes, the same as everywhere else in this repo.
export const BUDGET = {
  total: 1_000_000, // the whole file at v1.0
  shell: 40_000, // everything that is not a font or a game
  game: 30_000, // any one game
  games: { 'word-guess': 150_000 }, // games with their own agreed ceiling
};
