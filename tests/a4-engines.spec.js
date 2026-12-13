import assert from "node:assert/strict";
import { test } from "@playwright/test";
import * as snakeEngine from "../src/games/snake/engine.js";
import * as mergeEngine from "../src/games/number-merge/engine.js";
import * as pegEngine from "../src/games/peg-solitaire/engine.js";
test('Snake: legal turns, no instant reversal, seeded food, solid/wrap walls, self collision, full-board win', () => {
  // 2a. Seeded food fixture is deterministic and never spawns on snake.
  const s1 = snakeEngine.createInitialState({ seed: 9999, speed: 'normal', wrap: false });
  const s2 = snakeEngine.createInitialState({ seed: 9999, speed: 'normal', wrap: false });
  assert.deepEqual(s1.food, s2.food, 'Identical seeds must spawn identical food');
  assert.ok(!s1.snake.some((seg) => seg.r === s1.food.r && seg.c === s1.food.c), 'Food must not spawn on snake');

  // 2b. Legal turns + blocked instant 180° reversal + 2-slot turn buffer.
  const rev = snakeEngine.queueDirection(s1, 'left');
  assert.equal(rev.accepted, false, 'Instant reversal from right to left must be rejected');

  const q1 = snakeEngine.queueDirection(s1, 'up');
  assert.equal(q1.accepted, true);
  // Queueing down immediately after up in buffer must be rejected (opposite of queued up).
  const revQueued = snakeEngine.queueDirection(q1.state, 'down');
  assert.equal(revQueued.accepted, false, 'Reversal against buffered turn must be rejected');
  // Queueing left after up IS legal (quick U-turn over 2 ticks!).
  const q2 = snakeEngine.queueDirection(q1.state, 'left');
  assert.equal(q2.accepted, true);
  const after1 = snakeEngine.step(q2.state).state;
  assert.equal(after1.dir, 'up');
  const after2 = snakeEngine.step(after1).state;
  assert.equal(after2.dir, 'left');

  // 2c. Bounded wall collision vs Wrap mode tunneling.
  const solidEdge = snakeEngine.createInitialState({
    cols: 6,
    rows: 6,
    wrap: false,
    dir: 'right',
    snake: [
      { r: 2, c: 5 },
      { r: 2, c: 4 },
      { r: 2, c: 3 },
    ],
    food: { r: 0, c: 0 },
  });
  const wallHit = snakeEngine.step(solidEdge);
  assert.equal(wallHit.event, 'wall');
  assert.equal(wallHit.state.over, true);
  assert.equal(wallHit.state.won, false);
  assert.equal(wallHit.state.reason, 'wall');

  const wrapEdge = snakeEngine.createInitialState({
    cols: 6,
    rows: 6,
    wrap: true,
    dir: 'right',
    snake: [
      { r: 2, c: 5 },
      { r: 2, c: 4 },
      { r: 2, c: 3 },
    ],
    food: { r: 0, c: 0 },
  });
  const wrapped = snakeEngine.step(wrapEdge);
  assert.equal(wrapped.state.over, false);
  assert.deepEqual(wrapped.state.snake[0], { r: 2, c: 0 }, 'Wrap mode must tunnel to column 0');

  // 2d. Self collision vs legally chasing vacating tail tip.
  // 2x2 square snake moving into its own tail cell (0,0) WITHOUT eating -> LEGAL!
  const chaseTail = snakeEngine.createInitialState({
    cols: 5,
    rows: 5,
    wrap: false,
    dir: 'up',
    snake: [
      { r: 1, c: 0 },
      { r: 1, c: 1 },
      { r: 0, c: 1 },
      { r: 0, c: 0 },
    ],
    food: { r: 4, c: 4 },
  });
  const tailOk = snakeEngine.step(chaseTail);
  assert.equal(tailOk.state.over, false, 'Moving into vacating tail cell without eating is legal');
  assert.deepEqual(tailOk.state.snake[0], { r: 0, c: 0 });

  // 5-segment snake turning into its own body -> SELF COLLISION!
  const selfTrap = snakeEngine.createInitialState({
    cols: 6,
    rows: 6,
    wrap: false,
    dir: 'left',
    snake: [
      { r: 2, c: 2 },
      { r: 1, c: 2 },
      { r: 1, c: 1 },
      { r: 2, c: 1 },
      { r: 3, c: 1 },
    ],
    food: { r: 5, c: 5 },
  });
  const selfHit = snakeEngine.step(selfTrap);
  assert.equal(selfHit.event, 'body');
  assert.equal(selfHit.state.over, true);
  assert.equal(selfHit.state.won, false);
  assert.equal(selfHit.state.reason, 'body');

  // 2e. Full-board win fixture (4x4 board, 15 segments, eats final 16th cell!).
  const almostFull = [
    { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 0, c: 3 },
    { r: 1, c: 3 }, { r: 1, c: 2 }, { r: 1, c: 1 }, { r: 1, c: 0 },
    { r: 2, c: 0 }, { r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 },
    { r: 3, c: 3 }, { r: 3, c: 2 }, { r: 3, c: 1 }, { r: 3, c: 0 },
  ];
  const preWin = snakeEngine.createInitialState({
    cols: 4,
    rows: 4,
    wrap: false,
    dir: 'left',
    snake: almostFull,
    food: { r: 0, c: 0 },
    score: 12,
  });
  const winRes = snakeEngine.step(preWin);
  assert.equal(winRes.event, 'win');
  assert.equal(winRes.ate, true);
  assert.equal(winRes.state.over, true);
  assert.equal(winRes.state.won, true);
  assert.equal(winRes.state.reason, 'full-board');
  assert.equal(winRes.state.snake.length, 16);
  assert.equal(winRes.state.food, null);
  assert.equal(winRes.state.score, 13);

  // 2f. Best score keys distinct per speed & wall mode.
  assert.notEqual(
    snakeEngine.bestScoreKey('slow', false),
    snakeEngine.bestScoreKey('fast', false)
  );
  assert.notEqual(
    snakeEngine.bestScoreKey('normal', false),
    snakeEngine.bestScoreKey('normal', true)
  );


});


test('Number Merge: one merge per tile per move, spawn only after legal move, one-step undo, 2048 continue, and game-over detection', () => {
  // 3a. Strict one-merge-per-tile-per-move cases.
  assert.deepEqual(mergeEngine.slideLine([2, 2, 2, 2]).line, [4, 4, 0, 0]);
  assert.equal(mergeEngine.slideLine([2, 2, 2, 2]).gained, 8);
  assert.deepEqual(mergeEngine.slideLine([2, 2, 4, 0]).line, [4, 4, 0, 0], 'Merged 4 must not chain-merge with adjacent 4 in same move');
  assert.deepEqual(mergeEngine.slideLine([4, 2, 2, 0]).line, [4, 4, 0, 0]);
  assert.deepEqual(mergeEngine.slideLine([2, 0, 2, 4]).line, [4, 4, 0, 0]);

  // 3b. Spawn ONLY after a legal move (blocked left slide does NOT spawn or alter score/undo).
  const blockedBoard = [
    2, 4, 8, 16,
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ];
  const st0 = mergeEngine.createInitialState({ board: blockedBoard, score: 100, seed: 55 });
  const illegal = mergeEngine.move(st0, 'left');
  assert.equal(illegal.moved, false);
  assert.deepEqual(illegal.state.board, blockedBoard, 'Blocked move must not spawn any tile');
  assert.equal(illegal.state.score, 100);
  assert.equal(mergeEngine.canUndoState(illegal.state), false);

  // Legal downward move shifts tiles and spawns exactly 1 new tile.
  const legal = mergeEngine.move(st0, 'down');
  assert.equal(legal.moved, true);
  const nonZeroCount = legal.state.board.filter((v) => v > 0).length;
  assert.equal(nonZeroCount, 5, 'Exactly one tile should spawn after a legal move');

  // 3c. One-step undo restores exact board and score, and cannot undo twice.
  const stPair = mergeEngine.createInitialState({
    board: [
      8, 8, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ],
    score: 40,
    seed: 12,
  });
  const m1 = mergeEngine.move(stPair, 'left');
  assert.equal(m1.state.score, 56);
  assert.equal(m1.state.board[0], 16);
  assert.equal(mergeEngine.canUndoState(m1.state), true);

  const undone = mergeEngine.undo(m1.state);
  assert.equal(undone.undone, true);
  assert.deepEqual(undone.state.board, stPair.board, 'Undo must restore exact board');
  assert.equal(undone.state.score, 40, 'Undo must restore exact score');
  assert.equal(mergeEngine.canUndoState(undone.state), false, 'Strictly one-step undo');

  // 3d. Reach 2048 -> optional continue -> merge past 2048 to 4096.
  const pre2048 = mergeEngine.createInitialState({
    board: [
      1024, 1024, 0, 0,
      2048, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ],
    score: 10000,
    won2048: false,
    seed: 9,
  });
  const hit2048 = mergeEngine.move(pre2048, 'left');
  assert.equal(hit2048.justReached2048, true);
  assert.equal(hit2048.state.won2048, true);
  assert.equal(hit2048.state.score, 12048);

  const cont = mergeEngine.continueAfter2048(hit2048.state);
  assert.equal(cont.continued, true);
  const hit4096 = mergeEngine.move(cont, 'up');
  assert.equal(hit4096.justReached2048, false, '2048 milestone must not re-fire in endless play');
  assert.equal(mergeEngine.maxTile(hit4096.state.board), 4096);

  // 3e. Game-over detection on full checkerboard with no equal neighbors.
  const locked = [
    2, 4, 8, 16,
    16, 8, 4, 2,
    2, 4, 8, 16,
    16, 8, 4, 2,
  ];
  assert.equal(mergeEngine.hasLegalMoves(locked), false);
  // One adjacent merge remaining at bottom-right -> still playable.
  const almostLocked = locked.slice();
  almostLocked[15] = 4;
  assert.equal(mergeEngine.hasLegalMoves(almostLocked), true);
});


test('Peg Solitaire: 33-hole cross, blocked move diagnosis, unlimited undo, center finish vs 1-peg win vs stuck, keyboard cursor', () => {
  const st = pegEngine.createInitialState();
  assert.equal(pegEngine.validateBoard(st.board), true);
  assert.equal(st.pegsLeft, 32, '33-hole cross starts with 32 pegs');
  assert.equal(st.board[pegEngine.CENTER_IDX], pegEngine.EMPTY, 'Center D4 (idx 24) starts empty');
  assert.equal(st.legalCount, 4, 'Exactly 4 opening jumps into center D4');

  // Legal jump D2 (idx 10) over D3 (idx 17) into D4 (idx 24).
  const j1 = pegEngine.applyJump(st, 10, 24);
  assert.equal(j1.ok, true);
  assert.equal(j1.state.pegsLeft, 31);
  assert.equal(j1.state.board[10], pegEngine.EMPTY);
  assert.equal(j1.state.board[17], pegEngine.EMPTY);
  assert.equal(j1.state.board[24], pegEngine.PEG);

  // Blocked move diagnoses return specific human-readable reasons.
  const diagOccupied = pegEngine.diagnoseMove(j1.state.board, 24, 38);
  assert.equal(diagOccupied.ok, false);
  assert.equal(diagOccupied.reason, 'occupied');

  const diagDiag = pegEngine.diagnoseMove(j1.state.board, 24, 16); // D4 to C3 (diagonal? wait 16 is r=2,c=2 which has peg; test diagonal to empty 10? from 18 (E3) to 10 (D2) is dr=-1, dc=-1)
  const diagDiagEmpty = pegEngine.diagnoseMove(j1.state.board, 18, 10);
  assert.equal(diagDiagEmpty.ok, false);
  assert.equal(diagDiagEmpty.reason, 'not-orthogonal');
  assert.ok(diagDiagEmpty.message.includes('diagonal'));

  const diagWrongDist = pegEngine.diagnoseMove(j1.state.board, 24, 17); // distance 1 to empty D3
  assert.equal(diagWrongDist.ok, false);
  assert.equal(diagWrongDist.reason, 'wrong-distance');

  const diagNoMiddle = pegEngine.diagnoseMove(j1.state.board, 24, 10); // D4 -> D2 over empty D3!
  assert.equal(diagNoMiddle.ok, false);
  assert.equal(diagNoMiddle.reason, 'no-peg-to-jump');
  assert.ok(diagNoMiddle.message.includes('empty'));

  void diagOccupied;
  void diagDiag;

  // Unlimited undo across multiple moves back to start.
  let cur = j1.state;
  const seq = [
    [22, 24], // wait: 24 is occupied; let's play legal jumps from getAllLegalJumps
  ];
  void seq;
  for (let k = 0; k < 5; k++) {
    const moves = pegEngine.getAllLegalJumps(cur.board);
    assert.ok(moves.length > 0);
    cur = pegEngine.applyJump(cur, moves[0].from, moves[0].to).state;
  }
  assert.equal(cur.history.length, 6);
  assert.equal(cur.pegsLeft, 26);
  for (let k = 0; k < 6; k++) {
    const u = pegEngine.undo(cur);
    assert.equal(u.undone, true);
    cur = u.state;
  }
  assert.equal(cur.history.length, 0);
  assert.equal(cur.pegsLeft, 32);
  assert.deepEqual(cur.board, st.board, 'Unlimited undo restores exact opening board');

  // Distinct end-state recognition: Center Finish vs One Peg Left (off-center) vs Stuck (2+ pegs, 0 jumps).
  const emptyCross = pegEngine.createEnglishBoard().map((v) => (v === pegEngine.PEG ? pegEngine.EMPTY : v));

  // Center finish fixture: pegs at D2 (10) and D3 (17) -> jump 10->24 leaves 1 peg on center D4!
  const centerFixture = emptyCross.slice();
  centerFixture[10] = pegEngine.PEG;
  centerFixture[17] = pegEngine.PEG;
  const centerRes = pegEngine.applyJump(pegEngine.createInitialState({ board: centerFixture }), 10, 24);
  assert.equal(centerRes.state.status, 'center-win');
  assert.equal(centerRes.state.centerFinish, true);
  assert.equal(centerRes.state.won, true);

  // Off-center 1-peg win fixture: pegs at C1 (2) and D1 (3) -> jump 2->4 leaves 1 peg on E1 (not center)!
  const offCenterFixture = emptyCross.slice();
  offCenterFixture[2] = pegEngine.PEG;
  offCenterFixture[3] = pegEngine.PEG;
  const offRes = pegEngine.applyJump(pegEngine.createInitialState({ board: offCenterFixture }), 2, 4);
  assert.equal(offRes.state.status, 'win');
  assert.equal(offRes.state.centerFinish, false);
  assert.equal(offRes.state.won, true);

  // Stuck (no legal jumps, 2 pegs isolated) fixture: pegs at C1 (2) and E7 (46).
  const stuckFixture = emptyCross.slice();
  stuckFixture[2] = pegEngine.PEG;
  stuckFixture[46] = pegEngine.PEG;
  const stuckState = pegEngine.createInitialState({ board: stuckFixture });
  assert.equal(stuckState.status, 'stuck');
  assert.equal(stuckState.over, true);
  assert.equal(stuckState.won, false);
  assert.equal(stuckState.pegsLeft, 2);

  // Keyboard cursor never leaves valid 33 holes.
  let cIdx = 14; // A3 (leftmost arm)
  cIdx = pegEngine.moveCursor(cIdx, 'up'); // clamps smoothly into valid hole
  assert.equal(pegEngine.isValidIdx(cIdx), true);
  cIdx = pegEngine.moveCursor(cIdx, 'right');
  assert.equal(pegEngine.isValidIdx(cIdx), true);
});
