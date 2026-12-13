// One driver per game: the common shell specs open and play all fourteen from home.
import airHockey from './air-hockey.js';
import checkers from './checkers.js';
import chess from './chess.js';
import dominoes from './dominoes.js';
import fourInARow from './four-in-a-row.js';
import sudoku from './sudoku.js';
import ticTacToe from './tic-tac-toe.js';
import { dotsAndBoxes, gomoku, mancala } from './board-inventory.js';

import { snake, numberMerge, pegSolitaire } from './a4-native.js';
import { fifteen, lightsOut, minesweeper, nonograms } from './solo-inventory.js';

/** In the order the home screen lists them: by name. */
export const games = [airHockey, checkers, chess, dominoes, dotsAndBoxes, fifteen, fourInARow, gomoku, lightsOut, mancala, minesweeper, nonograms, numberMerge, pegSolitaire, snake, sudoku, ticTacToe];
