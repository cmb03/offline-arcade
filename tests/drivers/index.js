// One driver per game: the common shell specs open and play all ten from home.
import airHockey from './air-hockey.js';
import checkers from './checkers.js';
import chess from './chess.js';
import dominoes from './dominoes.js';
import fourInARow from './four-in-a-row.js';
import sudoku from './sudoku.js';
import ticTacToe from './tic-tac-toe.js';
import { dotsAndBoxes, gomoku, mancala } from './board-inventory.js';

/** In the order the home screen lists them: by name. */
export const games = [airHockey, checkers, chess, dominoes, dotsAndBoxes, fourInARow, gomoku, mancala, sudoku, ticTacToe];
