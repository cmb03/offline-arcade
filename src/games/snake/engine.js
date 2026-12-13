// Pure, import-free Snake rules engine.
// Zero browser globals, zero top-level mutable state.

export const DEFAULT_COLS = 15;
export const DEFAULT_ROWS = 15;

export const SPEEDS = [
  { id: 'slow', label: 'Slow', short: 'Slow', stepMs: 185 },
  { id: 'normal', label: 'Normal', short: 'Norm', stepMs: 130 },
  { id: 'fast', label: 'Fast', short: 'Fast', stepMs: 88 },
];

export const WALL_MODES = [
  { id: 'solid', label: 'Solid', wrap: false },
  { id: 'wrap', label: 'Wrap', wrap: true },
];

export const DIRS = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

export const OPPOSITE = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

export function nextRand(prngState) {
  const next = (Math.imul(prngState >>> 0, 1664525) + 1013904223) >>> 0;
  return { state: next, value: next / 4294967296 };
}

export function isValidDir(dir) {
  return dir === 'up' || dir === 'down' || dir === 'left' || dir === 'right';
}

export function isOpposite(a, b) {
  return OPPOSITE[a] === b;
}

export function cellKey(r, c, cols) {
  return r * cols + c;
}

export function bestScoreKey(speedId, wrap) {
  return `best:${speedId}:${wrap ? 'wrap' : 'solid'}`;
}

export function spawnFood(snake, cols, rows, prngState) {
  const total = cols * rows;
  if (snake.length >= total) {
    return { food: null, prngState };
  }
  const occupied = new Uint8Array(total);
  for (let i = 0; i < snake.length; i++) {
    const seg = snake[i];
    const idx = seg.r * cols + seg.c;
    if (idx >= 0 && idx < total) occupied[idx] = 1;
  }
  const free = [];
  for (let idx = 0; idx < total; idx++) {
    if (!occupied[idx]) free.push(idx);
  }
  if (free.length === 0) {
    return { food: null, prngState };
  }
  const r = nextRand(prngState);
  const pick = free[Math.floor(r.value * free.length)];
  return {
    food: { r: Math.floor(pick / cols), c: pick % cols },
    prngState: r.state,
  };
}

export function createInitialState(config = {}) {
  const cols = Number.isInteger(config.cols) && config.cols >= 3 ? config.cols : DEFAULT_COLS;
  const rows = Number.isInteger(config.rows) && config.rows >= 3 ? config.rows : DEFAULT_ROWS;
  const wrap = Boolean(config.wrap);
  const speed = SPEEDS.some((s) => s.id === config.speed) ? config.speed : 'normal';
  const dir = isValidDir(config.dir) ? config.dir : 'right';
  const seed = (Number(config.seed) >>> 0) || 14042026;

  let snake;
  if (Array.isArray(config.snake) && config.snake.length > 0) {
    snake = config.snake.map((seg) => ({ r: seg.r, c: seg.c }));
  } else {
    const midR = Math.floor(rows / 2);
    const headC = Math.min(cols - 2, Math.max(2, Math.floor(cols / 2)));
    snake = [
      { r: midR, c: headC },
      { r: midR, c: headC - 1 },
      { r: midR, c: headC - 2 },
    ];
  }

  let food = null;
  let prngState = seed;
  if (config.food && Number.isInteger(config.food.r) && Number.isInteger(config.food.c)) {
    food = { r: config.food.r, c: config.food.c };
  } else {
    const spawned = spawnFood(snake, cols, rows, prngState);
    food = spawned.food;
    prngState = spawned.prngState;
  }

  const fullBoard = snake.length >= cols * rows;

  return {
    cols,
    rows,
    wrap,
    speed,
    seed,
    prngState,
    snake,
    dir,
    queue: [],
    food,
    score: Number.isInteger(config.score) && config.score >= 0 ? config.score : 0,
    steps: 0,
    over: fullBoard,
    won: fullBoard,
    reason: fullBoard ? 'full-board' : null,
  };
}

export function queueDirection(state, nextDir) {
  if (state.over || !isValidDir(nextDir)) {
    return { state, accepted: false };
  }
  const queue = state.queue.slice();
  const effectiveDir = queue.length > 0 ? queue[queue.length - 1] : state.dir;
  if (nextDir === effectiveDir || isOpposite(effectiveDir, nextDir)) {
    return { state, accepted: false };
  }
  if (queue.length >= 2) {
    queue[1] = nextDir;
  } else {
    queue.push(nextDir);
  }
  return {
    state: { ...state, queue },
    accepted: true,
  };
}

export function step(state) {
  if (state.over) {
    return { state, ate: false, event: 'over' };
  }

  const queue = state.queue.slice();
  let dir = state.dir;
  while (queue.length > 0) {
    const candidate = queue.shift();
    if (isValidDir(candidate) && !isOpposite(dir, candidate)) {
      dir = candidate;
      break;
    }
  }

  const delta = DIRS[dir];
  const head = state.snake[0];
  let nr = head.r + delta.dr;
  let nc = head.c + delta.dc;

  if (state.wrap) {
    nr = (nr + state.rows) % state.rows;
    nc = (nc + state.cols) % state.cols;
  } else if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols) {
    return {
      state: {
        ...state,
        dir,
        queue: [],
        over: true,
        won: false,
        reason: 'wall',
      },
      ate: false,
      event: 'wall',
    };
  }

  const ate = Boolean(state.food && state.food.r === nr && state.food.c === nc);
  // If not eating, the tail vacates its cell on this exact step.
  const bodyCheckLen = ate ? state.snake.length : state.snake.length - 1;
  for (let i = 0; i < bodyCheckLen; i++) {
    const seg = state.snake[i];
    if (seg.r === nr && seg.c === nc) {
      return {
        state: {
          ...state,
          dir,
          queue: [],
          over: true,
          won: false,
          reason: 'body',
        },
        ate: false,
        event: 'body',
      };
    }
  }

  const nextSnake = [{ r: nr, c: nc }];
  const copyLen = ate ? state.snake.length : state.snake.length - 1;
  for (let i = 0; i < copyLen; i++) {
    nextSnake.push({ r: state.snake[i].r, c: state.snake[i].c });
  }

  const score = ate ? state.score + 1 : state.score;
  const steps = state.steps + 1;
  const totalCells = state.cols * state.rows;

  if (nextSnake.length >= totalCells) {
    return {
      state: {
        ...state,
        snake: nextSnake,
        dir,
        queue: [],
        food: null,
        score,
        steps,
        over: true,
        won: true,
        reason: 'full-board',
      },
      ate,
      event: 'win',
    };
  }

  let food = state.food;
  let prngState = state.prngState;
  if (ate) {
    const spawned = spawnFood(nextSnake, state.cols, state.rows, prngState);
    food = spawned.food;
    prngState = spawned.prngState;
  }

  return {
    state: {
      ...state,
      snake: nextSnake,
      dir,
      queue,
      food,
      prngState,
      score,
      steps,
    },
    ate,
    event: ate ? 'eat' : 'move',
  };
}

export function validateSavedState(saved) {
  if (!saved || typeof saved !== 'object') return false;
  const cols = saved.cols;
  const rows = saved.rows;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 3 || rows < 3) {
    return false;
  }
  if (!Array.isArray(saved.snake) || saved.snake.length < 1 || saved.snake.length > cols * rows) {
    return false;
  }
  const seen = new Set();
  for (let i = 0; i < saved.snake.length; i++) {
    const seg = saved.snake[i];
    if (
      !seg ||
      !Number.isInteger(seg.r) ||
      !Number.isInteger(seg.c) ||
      seg.r < 0 ||
      seg.r >= rows ||
      seg.c < 0 ||
      seg.c >= cols
    ) {
      return false;
    }
    const key = seg.r * cols + seg.c;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  if (!isValidDir(saved.dir)) return false;
  if (saved.food !== null) {
    if (
      !saved.food ||
      !Number.isInteger(saved.food.r) ||
      !Number.isInteger(saved.food.c) ||
      saved.food.r < 0 ||
      saved.food.r >= rows ||
      saved.food.c < 0 ||
      saved.food.c >= cols
    ) {
      return false;
    }
  }
  return true;
}
