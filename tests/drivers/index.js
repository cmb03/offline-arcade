// One driver per game. A driver knows how to operate that game's screen,
// so the specs can state what must be true without naming element ids.
import airHockey from './air-hockey.js';
import checkers from './checkers.js';
import chess from './chess.js';
import dominoes from './dominoes.js';
import fourInARow from './four-in-a-row.js';
import sudoku from './sudoku.js';
import ticTacToe from './tic-tac-toe.js';

/** In the order the home screen lists them: by name. */
export const games = [airHockey, checkers, chess, dominoes, fourInARow, sudoku, ticTacToe];
