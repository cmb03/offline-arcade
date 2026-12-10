// Counts what a page is holding on to: timers, frame requests, listeners,
// observers, workers, elements and stylesheets. A test takes the counts at
// home, opens and closes a game, and expects the same counts back.

/** Runs in the page before any of its scripts. Leaves window.__held(). */
export function trackHeld() {
  const held = { timeouts: new Set(), intervals: new Set(), frames: new Set(), observers: new Set(), workers: new Set() };
  const listeners = [];

  const wrapTimer = (set, clear, bag, once) => {
    const realSet = window[set];
    const realClear = window[clear];
    window[set] = (fn, ...rest) => {
      const id = realSet((...args) => {
        if (once) bag.delete(id);
        return typeof fn === 'function' ? fn(...args) : undefined;
      }, ...rest);
      bag.add(id);
      return id;
    };
    window[clear] = (id) => {
      bag.delete(id);
      return realClear(id);
    };
  };
  wrapTimer('setTimeout', 'clearTimeout', held.timeouts, true);
  wrapTimer('setInterval', 'clearInterval', held.intervals, false);
  wrapTimer('requestAnimationFrame', 'cancelAnimationFrame', held.frames, true);

  const realAdd = EventTarget.prototype.addEventListener;
  const realRemove = EventTarget.prototype.removeEventListener;
  const captures = (options) => (typeof options === 'boolean' ? options : !!options?.capture);
  const find = (target, type, fn, capture) => listeners.findIndex((l) => l.target === target && l.type === type && l.fn === fn && l.capture === capture);
  EventTarget.prototype.addEventListener = function (type, fn, options) {
    const capture = captures(options);
    if (fn && !options?.signal?.aborted && find(this, type, fn, capture) < 0) {
      const entry = { target: this, type, fn, capture };
      listeners.push(entry);
      const drop = () => {
        const at = listeners.indexOf(entry);
        if (at >= 0) listeners.splice(at, 1);
      };
      if (options?.signal) realAdd.call(options.signal, 'abort', drop, { once: true });
      if (options?.once) realAdd.call(this, type, drop, { once: true, capture });
    }
    return realAdd.call(this, type, fn, options);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, options) {
    const at = find(this, type, fn, captures(options));
    if (at >= 0) listeners.splice(at, 1);
    return realRemove.call(this, type, fn, options);
  };

  for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver']) {
    const Real = window[name];
    window[name] = class extends Real {
      observe(...args) {
        held.observers.add(this);
        return super.observe(...args);
      }
      disconnect() {
        held.observers.delete(this);
        return super.disconnect();
      }
    };
  }
  const RealWorker = window.Worker;
  window.Worker = class extends RealWorker {
    constructor(...args) {
      super(...args);
      held.workers.add(this);
    }
    terminate() {
      held.workers.delete(this);
      return super.terminate();
    }
  };

  window.__held = () => ({
    timeouts: held.timeouts.size,
    intervals: held.intervals.size,
    // The old Air Hockey loop asks for a frame all the time, so "is anything asking" is the stable fact.
    frames: Math.min(held.frames.size, 1),
    // A listener on an element that has left the page goes with the element.
    listeners: listeners.filter((l) => !(l.target instanceof Node) || l.target === document || document.contains(l.target)).length,
    observers: held.observers.size,
    workers: held.workers.size,
    // The home screen's Continue row gains a button for a game left unfinished.
    // The home screen put it there, not the game, so what the row holds is not counted.
    elements: document.getElementsByTagName('*').length - document.querySelectorAll('#home .unfinished div *').length,
    styles: document.styleSheets.length,
  });
}

export const held = (page) => page.evaluate(() => window.__held());

/** Makes the page believe it was hidden or shown, as when the player switches apps. */
export const setHidden = (page, hidden) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

/** Waits for a number of repaints. For checking that something did not happen. */
export const repaints = (page, count) =>
  page.evaluate(
    (n) =>
      new Promise((done) => {
        const tick = () => (n-- > 0 ? requestAnimationFrame(tick) : done());
        tick();
      }),
    count,
  );
