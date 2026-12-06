// Timers and the frame loop for one mounted game. They stop while the game
// is on hold (the page is hidden, or the shell has paused it) and carry on
// from where they were. stop() clears everything, so nothing a game started
// can outlive it.

/** `guard(fn)` wraps a callback so that an error inside it is reported, not thrown. */
export function createTime(guard) {
  const timers = new Set();
  const frames = new Set();
  let running = true;
  let request = 0;
  let last = 0;

  const arm = (timer) => {
    timer.due = performance.now() + timer.left;
    timer.handle = setTimeout(() => {
      if (timer.every) {
        timer.left = timer.every;
        arm(timer);
      } else {
        timers.delete(timer);
      }
      timer.fn();
    }, timer.left);
  };

  const add = (ms, fn, every) => {
    const timer = { left: ms, every, fn: guard(fn) };
    timers.add(timer);
    if (running) arm(timer);
    return () => {
      clearTimeout(timer.handle);
      timers.delete(timer);
    };
  };

  const tick = (now) => {
    request = 0;
    // Seconds since the last frame. Capped, so a long stall is not one giant
    // step, and never less than nothing, should the clock ever step back.
    const dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 1 / 60;
    last = now;
    for (const fn of [...frames]) fn(dt);
    loop();
  };
  const loop = () => {
    if (running && frames.size && !request) request = requestAnimationFrame(tick);
  };

  const pause = () => {
    running = false;
    for (const timer of timers) {
      clearTimeout(timer.handle);
      timer.left = Math.max(0, timer.due - performance.now());
    }
    cancelAnimationFrame(request);
    request = 0;
  };

  return {
    /** Calls fn once, after ms of running time. Returns a function that cancels it. */
    after: (ms, fn) => add(ms, fn, 0),
    /** Calls fn every ms of running time. Returns a function that cancels it. */
    every: (ms, fn) => add(ms, fn, ms),
    /** Calls fn(dt) before each repaint, dt in seconds. Returns a function that cancels it. */
    frame(fn) {
      const guarded = guard(fn);
      frames.add(guarded);
      loop();
      return () => frames.delete(guarded);
    },
    pause,
    resume() {
      running = true;
      last = 0;
      for (const timer of timers) arm(timer);
      loop();
    },
    stop() {
      pause();
      timers.clear();
      frames.clear();
    },
  };
}
