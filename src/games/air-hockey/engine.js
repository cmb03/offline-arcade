// The Air Hockey table: paddles, pucks, power-ups, the computer player and
// the score. It imports nothing and touches no page, so Node can test it.
//
// A table is 600 wide. Its length depends on the screen. Player 1 has the
// near end (large y) and player 2 the far end. createTable() makes a match
// and step(dt) moves it on. The game's index.js draws what the table holds.

export const W = 600;
export const RIM = 22;
export const GOAL = 210; // the width of a goal mouth
export const ORB = 26; // the radius of a power-up
const PAD = 40;
const PUCK = 22;
const TOP_SPEED = 2300;

/** The two players' colours. */
export const COLORS = { 1: '#1f6fff', 2: '#ff2d55' };

/** The power-ups: a colour, a name for the menu, what the table shouts, and what the player got. */
export const POWERS = {
  giant: { color: '#ffd23f', name: 'Giant paddle', shout: 'GIANT!', got: 'paddle' },
  multi: { color: '#b15cff', name: 'Multi-puck', shout: 'MULTI-PUCK!', got: 'chaos' },
  shield: { color: '#22c55e', name: 'Goal shield', shout: 'SHIELD!', got: 'goal locked' },
  freeze: { color: '#5cc8ff', name: 'Freeze rival', shout: 'FREEZE!', got: 'rival slowed' },
};

// The computer player at each level: how fast its paddle moves, how far off
// its aim may be, and how long it waits between looks at the table.
const CPU_SPEED = [480, 800, 1150, 1650];
const CPU_ERROR = [70, 34, 12, 0];
const CPU_WAIT = [0.14, 0.07, 0.03, 0];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

/** How long a table is on a screen of this size, so that it fills the screen. */
export const tableLength = (width, height) => {
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  return clamp((long / short) * (W + 2 * RIM) - 2 * RIM, W * 1.3, W * 2);
};

/**
 * What the card at the end of a match says. `winner` is 1 or 2, `score` the
 * goals by player, `names` what each player is called. One person against
 * the computer is spoken to as "You".
 */
export const verdict = (winner, score, solo, names) => ({
  title: solo && winner === 1 ? 'You win!' : `${names[winner]} wins!`,
  color: COLORS[winner],
  figure: `${score[1]} – ${score[2]}`,
});

/** A record of matches against the computer, with one more win or loss. */
export const tally = ({ w = 0, l = 0 } = {}, won) => ({ w: w + (won ? 1 : 0), l: l + (won ? 0 : 1) });

/** The line about that record, or nothing before the first match. */
export const recordLine = ({ w = 0, l = 0 } = {}) => (w + l ? `Your record vs CPU: ${w} win${w === 1 ? '' : 's'}, ${l} loss${l === 1 ? '' : 'es'}` : '');

/**
 * A match.
 *   height   the table's length
 *   solo     one person plays, against the computer in seat 2
 *   demo     the computer plays both paddles, nothing is announced and nobody wins
 *   level    the computer's level, 0 to 3
 *   target   the goals that win the match
 *   powers   whether power-ups appear
 *   names    what each player is called, by 1 and 2
 *   tone, buzz   called to make a sound or a vibration
 *   over(winner) called once, when the match has been won
 */
export function createTable({ height, solo = true, demo = false, level = 1, target = 7, powers = true, names = { 1: 'Blue', 2: 'Red' }, tone = () => {}, buzz = () => {}, over = () => {} }) {
  let H = height;
  let state = 'play'; // play | goal (waiting for the next serve) | ending (the last goal is sinking in) | over
  let score = { 1: 0, 2: 0 };
  let pucks = [];
  let pows = [];
  let parts = [];
  let banners = [];
  let shake = 0;
  let goalTimer = 0;
  let endTimer = 0;
  let winner = 0;
  let flash = { p: 0, t: 0 };
  const cpuTimer = { 1: 0, 2: 0 };

  const makePad = (p) => {
    const y = p === 1 ? H * 0.84 : H * 0.16;
    return { p, x: W / 2, y, tx: W / 2, ty: y, vx: 0, vy: 0, R: PAD, giant: 0, frozen: 0, shield: 0 };
  };
  const makePuck = (x, y, vx = 0, vy = 0) => ({ x, y, vx, vy, r: PUCK, last: 0, trail: [], hc: 0, dead: false, stuck: 0 });
  const serve = (p) => pucks.push(makePuck(W / 2 + rnd(-60, 60), p === 1 ? H * 0.66 : H * 0.34));

  const pads = { 1: makePad(1), 2: makePad(2) };
  let powTimer = rnd(5, 8);
  serve(Math.random() < 0.5 ? 1 : 2);

  const isCpu = (p) => demo || (solo && p === 2);

  /* ---------- the computer player (it always thinks it is the far player) ---------- */
  const reflect = (x) => {
    const r = PUCK;
    const w = W - 2 * r;
    let t = (x - r) % (2 * w);
    if (t < 0) t += 2 * w;
    return r + (t > w ? 2 * w - t : t);
  };
  function think(p, dt) {
    const d = pads[p];
    const lvl = demo ? 1 : level;
    const m = (y) => (p === 2 ? y : H - y);
    const mv = (v) => (p === 2 ? v : -v);
    cpuTimer[p] -= dt;
    if (cpuTimer[p] > 0) return;
    cpuTimer[p] = CPU_WAIT[lvl];
    let k = null;
    let best = 1e9;
    for (const q of pucks) {
      const s = m(q.y) + (mv(q.vy) < 0 ? -250 : 0);
      if (s < best) {
        best = s;
        k = q;
      }
    }
    let tx = W / 2;
    let ty = H * 0.14;
    if (k) {
      const ky = m(k.y);
      const kvy = mv(k.vy);
      const dy = m(d.y);
      const err = CPU_ERROR[lvl];
      if (ky < H / 2 && kvy > -650) {
        // The puck is in its half and not racing at it: go and hit it.
        if (dy < ky - 8 && ky > d.R + k.r + 6) {
          const gx = W / 2 + rnd(-0.3, 0.3) * GOAL;
          const gy = H + 60;
          const L = Math.hypot(gx - k.x, gy - ky) || 1;
          tx = k.x + ((gx - k.x) / L) * 34 + rnd(-err, err) * 0.3;
          ty = ky + ((gy - ky) / L) * 34;
        } else if (ky > d.R + k.r + 6) {
          tx = k.x + (d.x < k.x ? -1 : 1) * (d.R + k.r + 4);
          ty = ky - (d.R + k.r + 12);
        } else {
          const side = k.x < W / 2 ? -1 : 1;
          const wx = k.x + side * (d.R + k.r - 14);
          if (wx > d.R && wx < W - d.R) {
            tx = wx;
            ty = Math.max(d.R, ky);
          } else {
            tx = W / 2 - side * 60;
            ty = H * 0.24;
          }
        }
      } else {
        // Guard the goal where the puck will arrive.
        let px = k.x;
        if (kvy < 0) {
          const t = (ky - H * 0.16) / -kvy;
          px = reflect(k.x + k.vx * t);
        }
        tx = W / 2 + (px - W / 2) * (kvy < -650 ? 0.85 : 0.55) + rnd(-err, err);
        ty = kvy < -650 ? H * 0.1 : H * 0.15;
      }
    }
    d.tx = tx;
    d.ty = p === 2 ? ty : H - ty;
  }

  /* ---------- physics ---------- */
  function spark(x, y, col, n, spd, life = 0.5, size = 5) {
    for (let i = 0; i < n && parts.length < 400; i++) {
      const a = rnd(0, 6.28);
      const s = rnd(0.2, 1) * spd;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rnd(0.6, 1) * life, col, size: rnd(0.5, 1) * size });
    }
  }
  function wall(k) {
    if (k.hc <= 0) {
      tone(150, 0.05, 'square', 0.05);
      k.hc = 0.05;
    }
  }
  function post(k, px, py) {
    const dx = k.x - px;
    const dy = k.y - py;
    const L = Math.hypot(dx, dy);
    if (L < k.r && L > 0) {
      const nx = dx / L;
      const ny = dy / L;
      k.x = px + nx * k.r;
      k.y = py + ny * k.r;
      const vn = k.vx * nx + k.vy * ny;
      if (vn < 0) {
        k.vx -= 1.85 * vn * nx;
        k.vy -= 1.85 * vn * ny;
        wall(k);
      }
    }
  }
  function banner(text, sub, col) {
    if (demo) return;
    banners = banners.filter((b) => b.t > 0.15);
    banners.push({ t: 0, dur: 1.3, text, sub, col });
  }
  function goal(scorer, k) {
    k.dead = true;
    if (state === 'ending') return;
    score[scorer]++;
    const gy = scorer === 1 ? 0 : H;
    spark(k.x, gy, COLORS[scorer], 60, 900, 1.1, 8);
    spark(k.x, gy, '#ffd23f', 30, 700, 1, 6);
    shake = 22;
    flash = { p: scorer, t: 0.5 };
    buzz([60, 40, 90]);
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.09, 0, i * 0.08));
    if (demo) {
      if (score[scorer] > 98) score = { 1: 0, 2: 0 };
      return;
    }
    banner('GOAL!', solo ? (scorer === 1 ? 'Nice shot' : `${names[2]} scores`) : `${names[scorer]} scores`, COLORS[scorer]);
    if (score[scorer] >= target) {
      state = 'ending';
      endTimer = 1.5;
      winner = scorer;
    }
  }
  function stepPuck(k, h) {
    if (k.dead) return;
    k.x += k.vx * h;
    k.y += k.vy * h;
    const fr = 1 - 0.28 * h;
    k.vx *= fr;
    k.vy *= fr;
    for (const p of [1, 2]) {
      const d = pads[p];
      let dx = k.x - d.x;
      let dy = k.y - d.y;
      let L = Math.hypot(dx, dy);
      const m = d.R + k.r;
      if (L < m) {
        if (L < 1e-3) {
          dx = 0;
          dy = p === 1 ? -1 : 1;
          L = 1;
        }
        const nx = dx / L;
        const ny = dy / L;
        k.x = d.x + nx * m;
        k.y = d.y + ny * m;
        const vn = (k.vx - d.vx) * nx + (k.vy - d.vy) * ny;
        if (vn < 0) {
          const j = -1.9 * vn;
          k.vx += j * nx;
          k.vy += j * ny;
          k.last = p;
          if (k.hc <= 0) {
            const s = Math.min(j, 2400);
            tone(200 + s * 0.3, 0.08, 'triangle', 0.08 + s / 9000);
            if (s > 700) {
              spark(k.x - nx * k.r, k.y - ny * k.r, COLORS[p], Math.min(18, (s / 90) | 0), s * 0.35);
              shake = Math.max(shake, s / 320);
            }
            k.hc = 0.06;
          }
        }
      }
    }
    const sp = Math.hypot(k.vx, k.vy);
    if (sp > TOP_SPEED) {
      k.vx *= TOP_SPEED / sp;
      k.vy *= TOP_SPEED / sp;
    }
    if (k.x < k.r) {
      k.x = k.r;
      if (k.vx < 0) {
        k.vx = -k.vx * 0.92;
        wall(k);
      }
    } else if (k.x > W - k.r) {
      k.x = W - k.r;
      if (k.vx > 0) {
        k.vx = -k.vx * 0.92;
        wall(k);
      }
    }
    const gl = W / 2 - GOAL / 2;
    const gr = W / 2 + GOAL / 2;
    for (const [end, def, scorer] of [
      [0, 2, 1],
      [H, 1, 2],
    ]) {
      const far = end === 0 ? k.y < k.r : k.y > H - k.r;
      if (!far) continue;
      const mouth = k.x > gl && k.x < gr;
      const open = mouth && !pads[def].shield;
      if (open) {
        post(k, gl, end);
        post(k, gr, end);
        if (end === 0 ? k.y < 0 : k.y > H) k.x = clamp(k.x, gl + k.r, gr - k.r);
        if (end === 0 ? k.y < -k.r : k.y > H + k.r) goal(scorer, k);
      } else {
        k.y = end === 0 ? k.r : H - k.r;
        const into = end === 0 ? k.vy < 0 : k.vy > 0;
        if (into) {
          k.vy = -k.vy * 0.92;
          wall(k);
          if (mouth) {
            spark(k.x, end, '#22c55e', 10, 500);
            tone(900, 0.12, 'sine', 0.08, 400);
          }
        }
      }
    }
    if (k.dead) return;
    // A puck pressed against a paddle pushes the paddle back.
    for (const p of [1, 2]) {
      const d = pads[p];
      const dx = k.x - d.x;
      const dy = k.y - d.y;
      const L = Math.hypot(dx, dy);
      const m = d.R + k.r;
      if (L < m && L > 1e-3) {
        d.x = clamp(k.x - (dx / L) * m, d.R, W - d.R);
        d.y = p === 1 ? clamp(k.y - (dy / L) * m, H / 2 + d.R * 0.15, H - d.R) : clamp(k.y - (dy / L) * m, d.R, H / 2 - d.R * 0.15);
      }
    }
  }
  function puckPuck(a, b) {
    if (a.dead || b.dead) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy);
    const m = a.r + b.r;
    if (L < m && L > 0) {
      const nx = dx / L;
      const ny = dy / L;
      const o = (m - L) / 2;
      a.x -= nx * o;
      a.y -= ny * o;
      b.x += nx * o;
      b.y += ny * o;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (vn < 0) {
        a.vx += vn * nx;
        a.vy += vn * ny;
        b.vx -= vn * nx;
        b.vy -= vn * ny;
        wall(a);
      }
    }
  }
  function grab(p, o) {
    const power = POWERS[o.type];
    const opp = p === 1 ? 2 : 1;
    if (o.type === 'giant') pads[p].giant = 8;
    else if (o.type === 'shield') pads[p].shield = 7;
    else if (o.type === 'freeze') pads[opp].frozen = 4;
    else {
      const dir = p === 1 ? -1 : 1;
      for (let i = 0; i < 2 && pucks.length < 5; i++) {
        const q = makePuck(o.x + (i ? 28 : -28), o.y, (i ? 1 : -1) * rnd(250, 450), dir * rnd(450, 700));
        q.last = p;
        pucks.push(q);
      }
    }
    spark(o.x, o.y, power.color, 36, 650, 0.8, 7);
    tone(300, 0.3, 'sawtooth', 0.08, 1300);
    buzz(40);
    const who = solo ? (p === 1 ? 'You' : names[2]) : names[p];
    const whom = solo ? (p === 1 ? `the ${names[2]}` : 'you') : names[opp];
    banner(power.shout, who + (o.type === 'freeze' ? ` froze ${whom}` : ` got ${power.got}`), power.color);
  }

  function update(dt) {
    for (const p of [1, 2]) {
      const d = pads[p];
      d.giant = Math.max(0, d.giant - dt);
      d.frozen = Math.max(0, d.frozen - dt);
      d.shield = Math.max(0, d.shield - dt);
      d.R += ((d.giant ? 66 : PAD) - d.R) * Math.min(1, dt * 10);
    }
    for (const p of [1, 2]) if (isCpu(p)) think(p, dt);
    // Paddles and pucks move in eight small steps, so a fast puck cannot pass through a paddle.
    const N = 8;
    const h = dt / N;
    const st = {};
    for (const p of [1, 2]) {
      const d = pads[p];
      const R = d.R;
      const tx = clamp(d.tx, R, W - R);
      const ty = p === 1 ? clamp(d.ty, H / 2 + R * 0.15, H - R) : clamp(d.ty, R, H / 2 - R * 0.15);
      let mx = isCpu(p) ? CPU_SPEED[demo ? 1 : level] : 5000;
      if (d.frozen) mx = Math.min(mx, 330);
      let dx = tx - d.x;
      let dy = ty - d.y;
      const L = Math.hypot(dx, dy);
      const m = mx * dt;
      if (L > m) {
        dx *= m / L;
        dy *= m / L;
      }
      st[p] = { x: d.x, y: d.y, dx, dy };
      d.vx = dx / dt;
      d.vy = dy / dt;
    }
    for (let i = 1; i <= N; i++) {
      for (const p of [1, 2]) {
        const d = pads[p];
        const s = st[p];
        d.x += s.dx / N;
        d.y += s.dy / N;
      }
      for (const k of pucks) stepPuck(k, h);
      for (let a = 0; a < pucks.length; a++) for (let b = a + 1; b < pucks.length; b++) puckPuck(pucks[a], pucks[b]);
    }
    for (const k of pucks) {
      k.hc -= dt;
      k.trail.push(k.x, k.y);
      if (k.trail.length > 20) k.trail.splice(0, 2);
    }
    pucks = pucks.filter((k) => !k.dead);
    // A slow puck in a corner, where no paddle can reach it, is kicked out.
    for (const k of pucks) {
      const cx = k.x < PAD + k.r + 6 || k.x > W - PAD - k.r - 6;
      const cy = k.y < PAD + k.r + 6 || k.y > H - PAD - k.r - 6;
      if (cx && cy && Math.hypot(k.vx, k.vy) < 200) {
        k.stuck += dt;
        if (k.stuck > 0.6) {
          k.vx = (k.x < W / 2 ? 1 : -1) * rnd(550, 750);
          k.vy = (k.y < H / 2 ? 1 : -1) * rnd(380, 520);
          k.stuck = 0;
          spark(k.x, k.y, '#ffffff', 18, 380, 0.5, 6);
          tone(700, 0.14, 'sine', 0.06, 280);
        }
      } else k.stuck = 0;
    }
    if (!pucks.length && state === 'play') {
      state = 'goal';
      goalTimer = 1.2;
    }
    if (state === 'goal') {
      goalTimer -= dt;
      if (goalTimer <= 0) {
        // The player who let the last goal in gets the puck.
        const last = flash.p || 1;
        serve(last === 1 ? 2 : 1);
        state = 'play';
      }
    }
    if (state === 'ending') {
      endTimer -= dt;
      if (endTimer <= 0) {
        state = 'over';
        over(winner);
      }
    }
    if (powers && state === 'play') {
      powTimer -= dt;
      if (powTimer <= 0 && !pows.length) {
        const types = Object.keys(POWERS);
        pows.push({ x: rnd(90, W - 90), y: H / 2 + rnd(-0.17, 0.17) * H, type: types[(Math.random() * types.length) | 0], t: 0 });
        powTimer = rnd(7, 11);
      }
    }
    for (const o of pows) {
      o.t += dt;
      for (const k of pucks)
        if (!o.gone && k.last && Math.hypot(k.x - o.x, k.y - o.y) < k.r + ORB) {
          o.gone = true;
          grab(k.last, o);
        }
      if (o.t > 10) o.gone = true;
    }
    pows = pows.filter((o) => !o.gone);
  }
  function updateFx(dt) {
    for (const q of parts) {
      q.t += dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 1 - 3 * dt;
      q.vy *= 1 - 3 * dt;
    }
    parts = parts.filter((q) => q.t < q.life);
    for (const b of banners) b.t += dt;
    banners = banners.filter((b) => b.t < b.dur);
    shake = Math.max(0, shake - dt * 50);
    flash.t = Math.max(0, flash.t - dt);
  }

  banner('FACE OFF!', `First to ${target}`, '#ff7a1a');

  return {
    pads,
    get height() {
      return H;
    },
    get state() {
      return state;
    },
    get score() {
      return score;
    },
    get pucks() {
      return pucks;
    },
    get pows() {
      return pows;
    },
    get parts() {
      return parts;
    },
    get banners() {
      return banners;
    },
    get shake() {
      return shake;
    },
    get flash() {
      return flash;
    },
    /** Sends a player's paddle towards a point on the table. */
    aim(p, x, y) {
      pads[p].tx = x;
      pads[p].ty = y;
    },
    /** The screen changed shape: everything keeps its place along the new length. */
    setHeight(next) {
      const k = next / H;
      H = next;
      for (const o of [...pucks, ...pows, pads[1], pads[2]]) {
        o.y *= k;
        if ('ty' in o) o.ty *= k;
      }
    },
    /** Moves the table on by dt seconds. Sparks and banners carry on after the match is over. */
    step(dt) {
      if (state !== 'over') update(dt);
      updateFx(dt);
    },
  };
}
