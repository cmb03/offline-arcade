// Dots and Boxes pure rules and bounded tactical/alpha-beta CPU search.
// Supports 3x3, 4x4, and 5x5 box boards.
// Zero imports, zero browser globals, zero top-level mutable state.

export const SIZES = [3, 4, 5];

export const edgeCounts = (size) => {
  const h = (size + 1) * size;
  const v = size * (size + 1);
  return { h, v, total: h + v, boxes: size * size };
};

export const hEdge = (size, r, c) => r * size + c;
export const vEdge = (size, r, c) => (size + 1) * size + r * (size + 1) + c;

export const edgeInfo = (size, edgeIdx) => {
  const hCount = (size + 1) * size;
  if (edgeIdx < hCount) {
    return { kind: 'h', r: Math.floor(edgeIdx / size), c: edgeIdx % size };
  }
  const v = edgeIdx - hCount;
  return { kind: 'v', r: Math.floor(v / (size + 1)), c: v % (size + 1) };
};

export const edgeLabel = (size, edgeIdx) => {
  const info = edgeInfo(size, edgeIdx);
  const colChar = (c) => String.fromCharCode(65 + c);
  if (info.kind === 'h') {
    return `H ${colChar(info.c)}${info.r + 1}–${colChar(info.c + 1)}${info.r + 1}`;
  }
  return `V ${colChar(info.c)}${info.r + 1}–${colChar(info.c)}${info.r + 2}`;
};

export const boxEdges = (size, boxIdx) => {
  const r = Math.floor(boxIdx / size);
  const c = boxIdx % size;
  return [
    hEdge(size, r, c),
    hEdge(size, r + 1, c),
    vEdge(size, r, c),
    vEdge(size, r, c + 1),
  ];
};

export const adjacentBoxes = (size, edgeIdx) => {
  const info = edgeInfo(size, edgeIdx);
  const out = [];
  if (info.kind === 'h') {
    if (info.r > 0) out.push((info.r - 1) * size + info.c);
    if (info.r < size) out.push(info.r * size + info.c);
  } else {
    if (info.c > 0) out.push(info.r * size + (info.c - 1));
    if (info.c < size) out.push(info.r * size + info.c);
  }
  return out;
};

export const start = (size = 4) => {
  const s = SIZES.includes(size) ? size : 4;
  const counts = edgeCounts(s);
  return {
    size: s,
    edges: Array(counts.total).fill(0),
    boxes: Array(counts.boxes).fill(0),
  };
};

export const moves = (state) => {
  const out = [];
  for (let i = 0; i < state.edges.length; i++) {
    if (state.edges[i] === 0) out.push(i);
  }
  return out;
};

export const isLegal = (state, edgeIdx) =>
  Number.isInteger(edgeIdx) &&
  edgeIdx >= 0 &&
  edgeIdx < state.edges.length &&
  state.edges[edgeIdx] === 0;

export const boxDegree = (edges, size, boxIdx) => {
  const list = boxEdges(size, boxIdx);
  let count = 0;
  for (let i = 0; i < 4; i++) {
    if (edges[list[i]] !== 0) count += 1;
  }
  return count;
};

export const scores = (state) => {
  let p1 = 0;
  let p2 = 0;
  let remainingBoxes = 0;
  for (let i = 0; i < state.boxes.length; i++) {
    if (state.boxes[i] === 1) p1 += 1;
    else if (state.boxes[i] === -1) p2 += 1;
    else remainingBoxes += 1;
  }
  let remainingEdges = 0;
  for (let i = 0; i < state.edges.length; i++) {
    if (state.edges[i] === 0) remainingEdges += 1;
  }
  return { p1, p2, remainingBoxes, remainingEdges };
};

export const apply = (state, edgeIdx, side) => {
  if (!isLegal(state, edgeIdx) || (side !== 1 && side !== -1)) {
    throw new Error(`Illegal Dots and Boxes edge: ${edgeIdx} for side ${side}`);
  }
  const edges = state.edges.slice();
  const boxes = state.boxes.slice();
  edges[edgeIdx] = side;

  const completed = [];
  const adj = adjacentBoxes(state.size, edgeIdx);
  for (let i = 0; i < adj.length; i++) {
    const b = adj[i];
    if (boxes[b] === 0 && boxDegree(edges, state.size, b) === 4) {
      boxes[b] = side;
      completed.push(b);
    }
  }

  const nextState = { size: state.size, edges, boxes };
  const sc = scores(nextState);
  const over = sc.remainingEdges === 0;
  const extraTurn = !over && completed.length > 0;
  const winner = over ? (sc.p1 > sc.p2 ? 1 : sc.p2 > sc.p1 ? -1 : 0) : 0;
  const nextTurn = over ? 0 : extraTurn ? side : -side;

  return {
    state: nextState,
    edge: edgeIdx,
    side,
    completed,
    extraTurn,
    over,
    winner,
    nextTurn,
    scores: sc,
  };
};

// Precomputes edge -> adjacent box indices and box -> edge indices for fast CPU search.
const buildTopology = (size) => {
  const { total, boxes } = edgeCounts(size);
  const e2b = Array.from({ length: total }, (_, e) => adjacentBoxes(size, e));
  const b2e = Array.from({ length: boxes }, (_, b) => boxEdges(size, b));
  return { total, boxes, e2b, b2e };
};

const computeDegrees = (edges, topo) => {
  const deg = new Uint8Array(topo.boxes);
  for (let b = 0; b < topo.boxes; b++) {
    const be = topo.b2e[b];
    let c = 0;
    if (edges[be[0]] !== 0) c++;
    if (edges[be[1]] !== 0) c++;
    if (edges[be[2]] !== 0) c++;
    if (edges[be[3]] !== 0) c++;
    deg[b] = c;
  }
  return deg;
};

// Simulates how many boxes an opponent immediately sweeps after playing sacrificeEdge.
const measureGiveaway = (edges, deg, topo, sacrificeEdge) => {
  const eCopy = edges.slice();
  const dCopy = deg.slice();
  eCopy[sacrificeEdge] = 1;
  const queue = [];
  const adj = topo.e2b[sacrificeEdge];
  for (let i = 0; i < adj.length; i++) {
    const b = adj[i];
    dCopy[b] += 1;
    if (dCopy[b] === 3) queue.push(b);
  }

  let taken = 0;
  while (queue.length > 0) {
    const b = queue.pop();
    if (dCopy[b] !== 3) continue;
    const be = topo.b2e[b];
    let freeE = -1;
    for (let i = 0; i < 4; i++) {
      if (eCopy[be[i]] === 0) {
        freeE = be[i];
        break;
      }
    }
    if (freeE < 0) continue;
    eCopy[freeE] = 1;
    const adj2 = topo.e2b[freeE];
    for (let i = 0; i < adj2.length; i++) {
      const nb = adj2[i];
      dCopy[nb] += 1;
      if (dCopy[nb] === 4) taken += 1;
      else if (dCopy[nb] === 3) queue.push(nb);
    }
  }
  return taken;
};

// Evaluates taking a whole chain vs leaving a double-cross sacrifice when no safe edges exist.
const greedyRolloutDiff = (edges, size, startingSide, rootSide, topo) => {
  const eCopy = edges.slice();
  const deg = computeDegrees(eCopy, topo);
  let turn = startingSide;
  let diff = 0;

  let remaining = 0;
  for (let i = 0; i < topo.total; i++) if (eCopy[i] === 0) remaining++;

  while (remaining > 0) {
    let pick = -1;
    let bestCaps = 0;
    for (let e = 0; e < topo.total; e++) {
      if (eCopy[e] !== 0) continue;
      const adj = topo.e2b[e];
      let caps = 0;
      for (let i = 0; i < adj.length; i++) if (deg[adj[i]] === 3) caps++;
      if (caps > bestCaps) {
        bestCaps = caps;
        pick = e;
      }
    }

    if (pick < 0) {
      let bestGive = Infinity;
      for (let e = 0; e < topo.total; e++) {
        if (eCopy[e] !== 0) continue;
        const adj = topo.e2b[e];
        let safe = true;
        for (let i = 0; i < adj.length; i++) if (deg[adj[i]] === 2) safe = false;
        if (safe) {
          pick = e;
          break;
        }
        const g = measureGiveaway(eCopy, deg, topo, e);
        if (g < bestGive) {
          bestGive = g;
          pick = e;
        }
      }
    }

    if (pick < 0) break;
    eCopy[pick] = turn;
    remaining--;
    let gained = 0;
    const adj = topo.e2b[pick];
    for (let i = 0; i < adj.length; i++) {
      const b = adj[i];
      deg[b] += 1;
      if (deg[b] === 4) gained += 1;
    }
    if (gained > 0) {
      diff += turn === rootSide ? gained : -gained;
    } else {
      turn = -turn;
    }
  }
  return diff;
};

export const choose = (state, side, level = 1, rand = Math.random) => {
  const legal = moves(state);
  if (!legal.length) return -1;
  if (legal.length === 1) return legal[0];

  const topo = buildTopology(state.size);
  const deg = computeDegrees(state.edges, topo);

  const scoring = [];
  const safe = [];
  const sacrifice = [];

  for (let i = 0; i < legal.length; i++) {
    const e = legal[i];
    const adj = topo.e2b[e];
    let caps = 0;
    let makesThree = false;
    for (let j = 0; j < adj.length; j++) {
      const d = deg[adj[j]];
      if (d === 3) caps += 1;
      else if (d === 2) makesThree = true;
    }
    if (caps > 0) scoring.push({ e, caps, makesThree });
    else if (!makesThree) safe.push(e);
    else sacrifice.push(e);
  }

  // Easy: takes obvious boxes ~65% of the time, otherwise random free edge.
  if (level === 0) {
    if (scoring.length && rand() < 0.65) {
      return scoring[Math.floor(rand() * scoring.length)].e;
    }
    return legal[Math.floor(rand() * legal.length)];
  }

  // Medium: takes scoring boxes (doubles first), else random safe edge, else smallest giveaway.
  if (level === 1) {
    if (scoring.length) {
      scoring.sort((a, b) => b.caps - a.caps);
      const top = scoring[0].caps;
      const best = scoring.filter((x) => x.caps === top);
      return best[Math.floor(rand() * best.length)].e;
    }
    if (safe.length) {
      return safe[Math.floor(rand() * safe.length)];
    }
    let minGive = Infinity;
    let bestSac = [];
    for (let i = 0; i < sacrifice.length; i++) {
      const e = sacrifice[i];
      const g = measureGiveaway(state.edges, deg, topo, e);
      if (g < minGive) {
        minGive = g;
        bestSac = [e];
      } else if (g === minGive) {
        bestSac.push(e);
      }
    }
    return bestSac[Math.floor(rand() * bestSac.length)];
  }

  // Hard (level === 2):
  // 1) Exact bounded alpha-beta search in the endgame (<= 11 remaining edges)
  if (legal.length <= 11) {
    const counter = { nodes: 0, limit: 18000 };
    const eWork = state.edges.slice();
    const dWork = deg.slice();

    const ab = (active, rem, scoreDiff, alpha, beta) => {
      counter.nodes += 1;
      if (rem === 0) return scoreDiff;
      if (counter.nodes >= counter.limit) {
        return scoreDiff + greedyRolloutDiff(eWork, state.size, active, side, topo);
      }

      // Order candidate edges: scoring first, then safe, then sacrifice.
      const cands = [];
      for (let e = 0; e < topo.total; e++) {
        if (eWork[e] !== 0) continue;
        const adj = topo.e2b[e];
        let prio = 0;
        for (let j = 0; j < adj.length; j++) {
          const d = dWork[adj[j]];
          if (d === 3) prio += 10;
          else if (d === 2) prio -= 5;
        }
        cands.push({ e, prio });
      }
      cands.sort((a, b) => b.prio - a.prio);

      const maximizing = active === side;
      let best = maximizing ? -Infinity : Infinity;

      for (let i = 0; i < cands.length; i++) {
        const e = cands[i].e;
        eWork[e] = active;
        const adj = topo.e2b[e];
        let gained = 0;
        for (let j = 0; j < adj.length; j++) {
          dWork[adj[j]] += 1;
          if (dWork[adj[j]] === 4) gained += 1;
        }

        const nextDiff =
          gained > 0
            ? scoreDiff + (active === side ? gained : -gained)
            : scoreDiff;
        const nextActive = gained > 0 ? active : -active;
        const val = ab(nextActive, rem - 1, nextDiff, alpha, beta);

        eWork[e] = 0;
        for (let j = 0; j < adj.length; j++) dWork[adj[j]] -= 1;

        if (maximizing) {
          if (val > best) best = val;
          if (best > alpha) alpha = best;
        } else {
          if (val < best) best = val;
          if (best < beta) beta = best;
        }
        if (beta <= alpha) break;
      }
      return best;
    };

    const rootCands = legal.map((e) => {
      const adj = topo.e2b[e];
      let prio = 0;
      for (let j = 0; j < adj.length; j++) {
        if (deg[adj[j]] === 3) prio += 10;
        else if (deg[adj[j]] === 2) prio -= 5;
      }
      return { e, prio };
    });
    rootCands.sort((a, b) => b.prio - a.prio);

    let bestEdge = rootCands[0].e;
    let bestVal = -Infinity;
    let alpha = -Infinity;

    for (let i = 0; i < rootCands.length; i++) {
      const e = rootCands[i].e;
      eWork[e] = side;
      const adj = topo.e2b[e];
      let gained = 0;
      for (let j = 0; j < adj.length; j++) {
        dWork[adj[j]] += 1;
        if (dWork[adj[j]] === 4) gained += 1;
      }
      const nextActive = gained > 0 ? side : -side;
      const val = ab(nextActive, legal.length - 1, gained, alpha, Infinity);
      eWork[e] = 0;
      for (let j = 0; j < adj.length; j++) dWork[adj[j]] -= 1;

      if (val > bestVal) {
        bestVal = val;
        bestEdge = e;
      }
      if (bestVal > alpha) alpha = bestVal;
    }
    return bestEdge;
  }

  // 2) Midgame/chain tactics for Hard when > 11 edges remain:
  if (scoring.length) {
    // Double-cross awareness: when no safe moves remain and only 1 chain-tail (<=2 boxes) is open,
    // compare taking the scoring edge vs sacrificing the double-cross edge to retain chain control.
    if (safe.length === 0 && scoring.length === 1 && sacrifice.length > 0) {
      const takeEdge = scoring[0].e;
      const takeAfter = state.edges.slice();
      takeAfter[takeEdge] = side;
      const takeScore =
        scoring[0].caps + greedyRolloutDiff(takeAfter, state.size, side, side, topo);

      let bestChoice = takeEdge;
      let bestScore = takeScore;

      // Test up to 6 smallest-giveaway double-cross sacrifices.
      const sacList = sacrifice
        .map((e) => ({ e, g: measureGiveaway(state.edges, deg, topo, e) }))
        .sort((a, b) => a.g - b.g)
        .slice(0, 6);

      for (let i = 0; i < sacList.length; i++) {
        const sacAfter = state.edges.slice();
        sacAfter[sacList[i].e] = side;
        const sacScore = greedyRolloutDiff(sacAfter, state.size, -side, side, topo);
        if (sacScore > bestScore) {
          bestScore = sacScore;
          bestChoice = sacList[i].e;
        }
      }
      return bestChoice;
    }

    scoring.sort((a, b) => {
      if (b.caps !== a.caps) return b.caps - a.caps;
      return Number(a.makesThree) - Number(b.makesThree);
    });
    return scoring[0].e;
  }

  if (safe.length) {
    // Prefer safe edges that keep box degrees low (avoiding building long 2-degree chains early).
    let bestScore = -Infinity;
    let bestSafe = [];
    for (let i = 0; i < safe.length; i++) {
      const e = safe[i];
      const adj = topo.e2b[e];
      let s = 0;
      for (let j = 0; j < adj.length; j++) {
        const d = deg[adj[j]];
        if (d === 0) s += 4;
        else if (d === 1) s -= 2; // creates a 2-degree box
      }
      if (adj.length === 1) s += 1; // border edge creates fewer future chains
      if (s > bestScore) {
        bestScore = s;
        bestSafe = [e];
      } else if (s === bestScore) {
        bestSafe.push(e);
      }
    }
    return bestSafe[Math.floor(rand() * bestSafe.length)];
  }

  // Forced sacrifice: choose the edge with strictly minimal chain giveaway (then best rollout).
  const ranked = sacrifice
    .map((e) => ({ e, g: measureGiveaway(state.edges, deg, topo, e) }))
    .sort((a, b) => a.g - b.g);

  const minG = ranked[0].g;
  const tied = ranked.filter((x) => x.g === minG).slice(0, 6);
  if (tied.length === 1) return tied[0].e;

  let bestEdge = tied[0].e;
  let bestRollout = -Infinity;
  for (let i = 0; i < tied.length; i++) {
    const after = state.edges.slice();
    after[tied[i].e] = side;
    const val = greedyRolloutDiff(after, state.size, -side, side, topo);
    if (val > bestRollout) {
      bestRollout = val;
      bestEdge = tied[i].e;
    }
  }
  return bestEdge;
};
