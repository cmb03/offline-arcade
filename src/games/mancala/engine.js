// Mancala (Kalah) pure rules and bounded CPU search.
// Zero imports, zero browser globals, zero top-level mutable state.

export const PITS_PER_SIDE = 6;
export const INITIAL_STONES = 4;
export const SOUTH_STORE = 6;
export const NORTH_STORE = 13;
export const TOTAL_HOLES = 14;

export const start = () => [
  4, 4, 4, 4, 4, 4, 0,
  4, 4, 4, 4, 4, 4, 0,
];

export const ownStore = (side) => (side === 0 ? SOUTH_STORE : NORTH_STORE);
export const oppStore = (side) => (side === 0 ? NORTH_STORE : SOUTH_STORE);

export const isOwnPit = (side, idx) =>
  side === 0 ? idx >= 0 && idx <= 5 : idx >= 7 && idx <= 12;

export const oppositePit = (idx) => {
  if (idx >= 0 && idx <= 5) return 12 - idx;
  if (idx >= 7 && idx <= 12) return 12 - idx;
  return -1;
};

export const pitLabel = (idx) => {
  if (idx >= 0 && idx <= 5) return `S${idx + 1}`;
  if (idx === SOUTH_STORE) return 'South store';
  if (idx >= 7 && idx <= 12) return `N${idx - 6}`;
  if (idx === NORTH_STORE) return 'North store';
  return `Pit ${idx}`;
};

export const scores = (board) => {
  let southPits = 0;
  let northPits = 0;
  for (let i = 0; i < 6; i++) southPits += board[i];
  for (let i = 7; i < 13; i++) northPits += board[i];
  return {
    south: board[SOUTH_STORE],
    north: board[NORTH_STORE],
    southPits,
    northPits,
  };
};

export const moves = (board, side) => {
  const base = side === 0 ? 0 : 7;
  const out = [];
  for (let i = 0; i < 6; i++) {
    if (board[base + i] > 0) out.push(base + i);
  }
  return out;
};

export const isLegal = (board, pitIndex, side) =>
  Number.isInteger(pitIndex) &&
  (side === 0 || side === 1) &&
  isOwnPit(side, pitIndex) &&
  board[pitIndex] > 0;

export const apply = (board, pitIndex, side) => {
  if (!isLegal(board, pitIndex, side)) {
    throw new Error(`Illegal Mancala move: pit ${pitIndex} for side ${side}`);
  }

  const next = board.slice();
  const stones = next[pitIndex];
  next[pitIndex] = 0;

  const myStore = ownStore(side);
  const skipStore = oppStore(side);
  const path = [];

  let cursor = pitIndex;
  for (let s = 0; s < stones; s++) {
    cursor = (cursor + 1) % TOTAL_HOLES;
    if (cursor === skipStore) {
      cursor = (cursor + 1) % TOTAL_HOLES;
    }
    next[cursor] += 1;
    path.push(cursor);
  }

  const lastIndex = path[path.length - 1];
  const landedInStore = lastIndex === myStore;

  let captured = 0;
  let capturedFrom = -1;
  let capturedOppStones = 0;

  if (!landedInStore && isOwnPit(side, lastIndex) && next[lastIndex] === 1) {
    const opp = oppositePit(lastIndex);
    if (opp >= 0 && next[opp] > 0) {
      capturedOppStones = next[opp];
      captured = capturedOppStones + 1;
      capturedFrom = opp;
      next[myStore] += captured;
      next[lastIndex] = 0;
      next[opp] = 0;
    }
  }

  let southRem = 0;
  let northRem = 0;
  for (let i = 0; i < 6; i++) southRem += next[i];
  for (let i = 7; i < 13; i++) northRem += next[i];

  let over = false;
  let winner = -1;
  let swept = 0;
  let sweptSide = -1;
  let extraTurn = false;
  let nextTurn = 1 - side;

  if (southRem === 0 || northRem === 0) {
    over = true;
    if (southRem > 0) {
      swept = southRem;
      sweptSide = 0;
      next[SOUTH_STORE] += southRem;
      for (let i = 0; i < 6; i++) next[i] = 0;
    } else if (northRem > 0) {
      swept = northRem;
      sweptSide = 1;
      next[NORTH_STORE] += northRem;
      for (let i = 7; i < 13; i++) next[i] = 0;
    }
    winner =
      next[SOUTH_STORE] > next[NORTH_STORE]
        ? 0
        : next[NORTH_STORE] > next[SOUTH_STORE]
          ? 1
          : -1;
    extraTurn = false;
    nextTurn = -1;
  } else if (landedInStore) {
    extraTurn = true;
    nextTurn = side;
  }

  return {
    board: next,
    side,
    pit: pitIndex,
    stones,
    path,
    lastIndex,
    landedInStore,
    extraTurn,
    captured,
    capturedOppStones,
    capturedFrom,
    swept,
    sweptSide,
    over,
    winner,
    nextTurn,
    scores: scores(next),
  };
};

// Fast internal step without allocating path arrays for CPU search.
const fastStep = (board, pitIndex, side) => {
  const next = board.slice();
  let stones = next[pitIndex];
  next[pitIndex] = 0;
  const myStore = side === 0 ? SOUTH_STORE : NORTH_STORE;
  const skipStore = side === 0 ? NORTH_STORE : SOUTH_STORE;
  let cursor = pitIndex;
  while (stones > 0) {
    cursor = (cursor + 1) % TOTAL_HOLES;
    if (cursor === skipStore) cursor = (cursor + 1) % TOTAL_HOLES;
    next[cursor] += 1;
    stones -= 1;
  }
  const landedInStore = cursor === myStore;
  let captured = 0;
  if (!landedInStore && isOwnPit(side, cursor) && next[cursor] === 1) {
    const opp = 12 - cursor;
    if (next[opp] > 0) {
      captured = next[opp] + 1;
      next[myStore] += captured;
      next[cursor] = 0;
      next[opp] = 0;
    }
  }
  let southRem = 0;
  let northRem = 0;
  for (let i = 0; i < 6; i++) southRem += next[i];
  for (let i = 7; i < 13; i++) northRem += next[i];
  if (southRem === 0 || northRem === 0) {
    if (southRem > 0) {
      next[SOUTH_STORE] += southRem;
      for (let i = 0; i < 6; i++) next[i] = 0;
    } else if (northRem > 0) {
      next[NORTH_STORE] += northRem;
      for (let i = 7; i < 13; i++) next[i] = 0;
    }
    return { board: next, over: true, extraTurn: false, captured };
  }
  return { board: next, over: false, extraTurn: landedInStore, captured };
};

const evaluate = (board, rootSide, activeSide) => {
  const myStore = rootSide === 0 ? board[SOUTH_STORE] : board[NORTH_STORE];
  const oppSt = rootSide === 0 ? board[NORTH_STORE] : board[SOUTH_STORE];
  const myBase = rootSide === 0 ? 0 : 7;
  const oppBase = rootSide === 0 ? 7 : 0;

  let myPits = 0;
  let oppPits = 0;
  let myExtraReady = 0;
  let myEmptyDefense = 0;

  for (let i = 0; i < 6; i++) {
    const mine = board[myBase + i];
    const theirs = board[oppBase + i];
    myPits += mine;
    oppPits += theirs;
    if (mine === 6 - i) myExtraReady += 1;
    if (mine === 0 && board[12 - (myBase + i)] > 0) myEmptyDefense += 1;
  }

  let score =
    (myStore - oppSt) * 32 +
    (myPits - oppPits) * 4 +
    myExtraReady * 6 +
    myEmptyDefense * 2;

  if (myStore >= 25) score += 600;
  else if (oppSt >= 25) score -= 600;

  if (activeSide === rootSide) score += 3;
  else score -= 3;

  return score;
};

const orderMoves = (board, side, legal) => {
  const myStore = side === 0 ? SOUTH_STORE : NORTH_STORE;
  const scored = legal.map((pit) => {
    const stones = board[pit];
    let priority = pit - (side === 0 ? 0 : 7); // prefer closer to store
    const dist = myStore - pit;
    if (stones === dist) priority += 40; // immediate extra turn
    else if (stones > 0 && stones < dist && board[pit + stones] === 0 && board[12 - (pit + stones)] > 0) {
      priority += 25 + board[12 - (pit + stones)]; // immediate capture
    }
    return { pit, priority };
  });
  scored.sort((a, b) => b.priority - a.priority);
  return scored.map((entry) => entry.pit);
};

export const choose = (board, side, level = 1, rand = Math.random) => {
  const legal = moves(board, side);
  if (!legal.length) return -1;
  if (legal.length === 1) return legal[0];

  // Easy: mostly playful random play with occasional extra-turn recognition.
  if (level === 0) {
    const myStore = ownStore(side);
    const extraTurns = legal.filter((p) => board[p] === myStore - p);
    if (extraTurns.length && rand() < 0.35) {
      return extraTurns[Math.floor(rand() * extraTurns.length)];
    }
    return legal[Math.floor(rand() * legal.length)];
  }

  const maxDepth = level === 1 ? 4 : 9;
  const nodeBudget = level === 1 ? 3500 : 24000;
  const jitter = level === 1 ? 3 : 0;

  const counter = { nodes: 0, aborted: false };

  const search = (pos, active, depth, alpha, beta) => {
    counter.nodes += 1;
    if (counter.nodes >= nodeBudget) {
      counter.aborted = true;
      return evaluate(pos, side, active);
    }

    const avail = moves(pos, active);
    if (!avail.length) {
      const mySt = side === 0 ? pos[SOUTH_STORE] : pos[NORTH_STORE];
      const opSt = side === 0 ? pos[NORTH_STORE] : pos[SOUTH_STORE];
      if (mySt > opSt) return 100000 + (mySt - opSt) * 100 + depth;
      if (opSt > mySt) return -100000 + (mySt - opSt) * 100 - depth;
      return 0;
    }

    if (depth <= 0) {
      return evaluate(pos, side, active);
    }

    const ordered = orderMoves(pos, active, avail);
    const maximizing = active === side;

    if (maximizing) {
      let best = -Infinity;
      for (const pit of ordered) {
        const res = fastStep(pos, pit, active);
        let val;
        if (res.over) {
          const mySt = side === 0 ? res.board[SOUTH_STORE] : res.board[NORTH_STORE];
          const opSt = side === 0 ? res.board[NORTH_STORE] : res.board[SOUTH_STORE];
          val = mySt > opSt
            ? 100000 + (mySt - opSt) * 100 + depth
            : opSt > mySt
              ? -100000 + (mySt - opSt) * 100 - depth
              : 0;
        } else {
          const nextActive = res.extraTurn ? active : 1 - active;
          val = search(res.board, nextActive, depth - 1, alpha, beta);
        }
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha || counter.aborted) break;
      }
      return best;
    }

    let best = Infinity;
    for (const pit of ordered) {
      const res = fastStep(pos, pit, active);
      let val;
      if (res.over) {
        const mySt = side === 0 ? res.board[SOUTH_STORE] : res.board[NORTH_STORE];
        const opSt = side === 0 ? res.board[NORTH_STORE] : res.board[SOUTH_STORE];
        val = mySt > opSt
          ? 100000 + (mySt - opSt) * 100 + depth
          : opSt > mySt
            ? -100000 + (mySt - opSt) * 100 - depth
            : 0;
      } else {
        const nextActive = res.extraTurn ? active : 1 - active;
        val = search(res.board, nextActive, depth - 1, alpha, beta);
      }
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha || counter.aborted) break;
    }
    return best;
  };

  // Iterative deepening so node budget always yields a complete shallow result first.
  const orderedRoot = orderMoves(board, side, legal);
  let bestMove = orderedRoot[0];
  const startDepth = level === 1 ? 2 : 3;

  for (let d = startDepth; d <= maxDepth; d++) {
    let iterBest = bestMove;
    let iterScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (const pit of orderedRoot) {
      const res = fastStep(board, pit, side);
      let val;
      if (res.over) {
        const mySt = side === 0 ? res.board[SOUTH_STORE] : res.board[NORTH_STORE];
        const opSt = side === 0 ? res.board[NORTH_STORE] : res.board[SOUTH_STORE];
        val = mySt > opSt
          ? 100000 + (mySt - opSt) * 100 + d
          : opSt > mySt
            ? -100000 + (mySt - opSt) * 100 - d
            : 0;
      } else {
        const nextActive = res.extraTurn ? side : 1 - side;
        val = search(res.board, nextActive, d - 1, alpha, beta);
      }
      if (jitter > 0) val += (rand() - 0.5) * jitter;
      if (counter.aborted) break;
      if (val > iterScore) {
        iterScore = val;
        iterBest = pit;
      }
      if (iterScore > alpha) alpha = iterScore;
    }

    if (!counter.aborted) {
      bestMove = iterBest;
      // Move bestMove to front for next iteration ordering.
      const idx = orderedRoot.indexOf(bestMove);
      if (idx > 0) {
        orderedRoot.splice(idx, 1);
        orderedRoot.unshift(bestMove);
      }
      if (iterScore >= 90000) break;
    } else {
      break;
    }
  }

  return bestMove;
};
