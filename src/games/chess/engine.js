// Chess: the rules and the computer player. This file imports nothing and
// touches nothing outside itself, so Node can test it without a browser.
//
// A position is { b, t, cs, ep, hm }. `b` is 64 squares, row by row from
// Black's back row: a letter for a piece (upper case White, lower case
// Black: K Q R B N P) or '' for an empty square. `t` is the side to move,
// 'w' or 'b'. `cs` holds the castling rights left, as in "KQkq". `ep` is the
// square a pawn may take en passant, or -1. `hm` counts half-moves since a
// capture or a pawn move.
//
// A move is { f, t, p, cap, pr, ep, cs }: from, to, the piece, the piece
// taken ('' for none), the piece a pawn becomes ('' for none), whether it
// takes en passant, and which castling it is ('' for none).

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAGONAL = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const STRAIGHT = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const ALL = DIAGONAL.concat(STRAIGHT);

export const isWhite = (p) => p !== '' && p === p.toUpperCase();
export const sideOf = (p) => (p === '' ? '' : isWhite(p) ? 'w' : 'b');
const onBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const other = (t) => (t === 'w' ? 'b' : 'w');

/** What each piece is worth to the computer, in hundredths of a pawn. */
export const VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

// Where each piece likes to stand, from White's side. Black reads it upside down.
const PLACE = {
  P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};

/** The position at the start of a game. */
export function start() {
  const back = 'rnbqkbnr';
  const b = Array(64).fill('');
  for (let c = 0; c < 8; c++) {
    b[c] = back[c];
    b[8 + c] = 'p';
    b[48 + c] = 'P';
    b[56 + c] = back[c].toUpperCase();
  }
  return { b, t: 'w', cs: 'KQkq', ep: -1, hm: 0 };
}

/** A position from the first four fields of a FEN string. */
export function fromFen(fen) {
  const [placement, t, cs, ep] = fen.split(' ');
  const b = [];
  for (const ch of placement.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) b.push('');
    else b.push(ch);
  }
  return { b, t, cs: cs === '-' ? '' : cs, ep: ep && ep !== '-' ? 'abcdefgh'.indexOf(ep[0]) + (8 - +ep[1]) * 8 : -1, hm: 0 };
}

/** Whether side `by` attacks square `sq`. */
export function attacked(b, sq, by) {
  const r = sq >> 3;
  const c = sq & 7;
  const w = by === 'w';
  const pr = w ? r + 1 : r - 1;
  const [P, N, K, B, R, Q] = w ? 'PNKBRQ' : 'pnkbrq';
  if (pr >= 0 && pr < 8) {
    if (c > 0 && b[pr * 8 + c - 1] === P) return true;
    if (c < 7 && b[pr * 8 + c + 1] === P) return true;
  }
  for (const [dr, dc] of KNIGHT) if (onBoard(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === N) return true;
  for (const [dr, dc] of KING) if (onBoard(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === K) return true;
  for (const [lines, a, d] of [[DIAGONAL, B, Q], [STRAIGHT, R, Q]]) {
    for (const [dr, dc] of lines) {
      let rr = r + dr;
      let cc = c + dc;
      while (onBoard(rr, cc)) {
        const p = b[rr * 8 + cc];
        if (p) {
          if (p === a || p === d) return true;
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
  }
  return false;
}

export const kingSquare = (b, t) => b.indexOf(t === 'w' ? 'K' : 'k');
/** Whether the side to move is in check. */
export const inCheck = (st) => attacked(st.b, kingSquare(st.b, st.t), other(st.t));

/** Every move by the side to move, before checking that it leaves its own king safe. */
function pseudo(st) {
  const list = [];
  const { b, t } = st;
  const o = other(t);
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || sideOf(p) !== t) continue;
    const r = i >> 3;
    const c = i & 7;
    const U = p.toUpperCase();
    const add = (to, extra) => list.push({ f: i, t: to, p, cap: b[to], pr: '', ep: false, cs: '', ...extra });
    if (U === 'P') {
      const d = t === 'w' ? -1 : 1;
      const r1 = r + d;
      const last = t === 'w' ? 0 : 7;
      const first = t === 'w' ? 6 : 1;
      // A pawn that reaches the far row becomes one of four pieces: four moves.
      const pawn = (to, extra) => {
        if (r1 === last) for (const q of 'QRBN') add(to, { ...extra, pr: t === 'w' ? q : q.toLowerCase() });
        else add(to, extra);
      };
      if (r1 >= 0 && r1 < 8) {
        if (!b[r1 * 8 + c]) {
          pawn(r1 * 8 + c);
          if (r === first && !b[(r + 2 * d) * 8 + c]) add((r + 2 * d) * 8 + c);
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (cc < 0 || cc > 7) continue;
          const to = r1 * 8 + cc;
          if (b[to] && sideOf(b[to]) === o) pawn(to);
          else if (to === st.ep) add(to, { ep: true, cap: t === 'w' ? 'p' : 'P' });
        }
      }
    } else if (U === 'N' || U === 'K') {
      for (const [dr, dc] of U === 'N' ? KNIGHT : KING) {
        if (!onBoard(r + dr, c + dc)) continue;
        const to = (r + dr) * 8 + c + dc;
        if (!b[to] || sideOf(b[to]) === o) add(to);
      }
      const home = t === 'w' ? 60 : 4;
      if (U === 'K' && i === home && !attacked(b, i, o)) {
        const [k, q, rook] = t === 'w' ? 'KQR' : 'kqr';
        if (st.cs.includes(k) && b[home + 3] === rook && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, o) && !attacked(b, home + 2, o)) add(home + 2, { cs: k });
        if (st.cs.includes(q) && b[home - 4] === rook && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, o) && !attacked(b, home - 2, o)) add(home - 2, { cs: q });
      }
    } else {
      for (const [dr, dc] of U === 'B' ? DIAGONAL : U === 'R' ? STRAIGHT : ALL) {
        let rr = r + dr;
        let cc = c + dc;
        while (onBoard(rr, cc)) {
          const to = rr * 8 + cc;
          if (!b[to]) add(to);
          else {
            if (sideOf(b[to]) === o) add(to);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  return list;
}

/** The position after a move. The position given is left as it was. */
export function make(st, m) {
  const b = st.b.slice();
  b[m.t] = m.pr || m.p;
  b[m.f] = '';
  if (m.ep) b[m.t + (st.t === 'w' ? 8 : -8)] = '';
  // Castling moves the rook too.
  if (m.cs === 'K') [b[61], b[63]] = ['R', ''];
  else if (m.cs === 'Q') [b[59], b[56]] = ['R', ''];
  else if (m.cs === 'k') [b[5], b[7]] = ['r', ''];
  else if (m.cs === 'q') [b[3], b[0]] = ['r', ''];
  let cs = st.cs;
  if (m.p === 'K') cs = cs.replace(/[KQ]/g, '');
  if (m.p === 'k') cs = cs.replace(/[kq]/g, '');
  // A rook that moves or is taken loses its side its castling that way.
  for (const [sq, right] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.f === sq || m.t === sq) cs = cs.replace(right, '');
  const U = m.p.toUpperCase();
  return { b, t: other(st.t), cs, ep: U === 'P' && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1, hm: U === 'P' || m.cap ? 0 : st.hm + 1 };
}

/** Every legal move for the side to move. */
export const legal = (st) =>
  pseudo(st).filter((m) => {
    const n = make(st, m);
    return !attacked(n.b, kingSquare(n.b, st.t), n.t);
  });

/** How many sequences of `depth` legal moves there are from a position. Used to check the rules against published counts. */
export function perft(st, depth) {
  if (!depth) return 1;
  let n = 0;
  for (const m of legal(st)) n += perft(make(st, m), depth - 1);
  return n;
}

/** How good the position looks to the side to move. */
function worth(st) {
  let v = 0;
  const b = st.b;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const U = p.toUpperCase();
    if (isWhite(p)) v += VALUE[U] + PLACE[U][i];
    else v -= VALUE[U] + PLACE[U][(7 - (i >> 3)) * 8 + (i & 7)];
  }
  return st.t === 'w' ? v : -v;
}

/** Which moves to look at first: big captures by small pieces, and promotions. */
const promise = (m) => (m.cap ? VALUE[m.cap.toUpperCase()] * 10 - VALUE[m.p.toUpperCase()] : 0) + (m.pr ? 8000 : 0);

/**
 * The computer's move for the side to move, or undefined if it has none.
 * `level` is 0 for Easy, 1 for Medium and 2 for Hard. The search stops when
 * its time is up, so `now` (milliseconds) is passed in as well as `random`,
 * the dice: with both fixed, the choice can be foretold.
 */
export function choose(st, level, { random = Math.random, now = Date.now } = {}) {
  let nodes = 0;
  let deadline = 0;
  let stop = false;
  const tick = () => {
    if ((++nodes & 1023) === 0 && now() > deadline) stop = true;
    return stop;
  };
  // Only captures and promotions, until things are quiet.
  const quiet = (s, a, beta, d) => {
    if (tick()) return 0;
    const here = worth(s);
    if (here >= beta) return here;
    if (here > a) a = here;
    if (d <= 0) return a;
    const list = pseudo(s).filter((m) => m.cap || m.pr).sort((x, y) => promise(y) - promise(x));
    for (const m of list) {
      const n = make(s, m);
      if (attacked(n.b, kingSquare(n.b, s.t), n.t)) continue;
      const v = -quiet(n, -beta, -a, d - 1);
      if (stop) return 0;
      if (v >= beta) return v;
      if (v > a) a = v;
    }
    return a;
  };
  const search = (s, d, a, beta, ply) => {
    if (tick()) return 0;
    if (d <= 0) return quiet(s, a, beta, 4);
    const list = pseudo(s).sort((x, y) => promise(y) - promise(x));
    let best = -1e9;
    let any = false;
    for (const m of list) {
      const n = make(s, m);
      if (attacked(n.b, kingSquare(n.b, s.t), n.t)) continue;
      any = true;
      const v = -search(n, d - 1, -beta, -a, ply + 1);
      if (stop) return 0;
      if (v > best) best = v;
      if (v > a) a = v;
      if (a >= beta) break;
    }
    // No move at all: mate is the worst there is, sooner worse than later; stalemate is even.
    if (!any) return inCheck(s) ? -100000 + ply : 0;
    return best;
  };

  const root = legal(st).sort((x, y) => promise(y) - promise(x));
  if (root.length < 2) return root[0];
  if (level === 0) {
    // Easy looks only at what can be taken next, and the dice count for a lot.
    deadline = now() + 400;
    let best = root[0];
    let bestValue = -1e9;
    for (const m of root) {
      const v = -quiet(make(st, m), -1e9, 1e9, 2) + random() * 140;
      if (v > bestValue) {
        bestValue = v;
        best = m;
      }
    }
    return best;
  }
  // Medium and Hard look deeper one step at a time, until the depth or the time runs out.
  const deepest = level === 1 ? 2 : 4;
  const noise = level === 1 ? 12 : 3;
  deadline = now() + (level === 1 ? 700 : 1500);
  let best = root[0];
  for (let d = 1; d <= deepest; d++) {
    let a = -1e9;
    let found = null;
    for (const m of root) {
      const v = -search(make(st, m), d - 1, -1e9, -a + noise, 1) + random() * noise;
      if (stop) break;
      if (!found || v > a) {
        a = v;
        found = m;
      }
    }
    if (stop) break;
    best = found;
    // The best move so far is looked at first next time.
    root.sort((x, y) => (y === found) - (x === found));
    if (now() > deadline) break;
  }
  return best;
}

/** What makes a position the same as another, for the rule of three. */
export const key = (st) => st.b.map((x) => x || '.').join('') + st.t + st.cs + st.ep;

/** Whether neither side has enough left to give mate: kings alone, or a king and one knight or bishop. */
export function lowMaterial(b) {
  const rest = b.filter((p) => p && p.toUpperCase() !== 'K');
  return !rest.length || (rest.length === 1 && 'NBnb'.includes(rest[0]));
}

/** A square's name: "e4". */
export const squareName = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
