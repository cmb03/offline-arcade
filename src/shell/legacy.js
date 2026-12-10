// The bridge to the games that have not moved onto the app contract yet.
// This is the only shell file allowed to touch window.ARC, the old plug-in
// object from src/core/arc.js. It is deleted when the last game has moved.

/** Opens an old game at its own menu. */
export function openLegacy(id) {
  window.ARC.open[id]();
}

/** Calls fn(screen) each time the old code changes screen. 'home' means it handed control back. */
export function watchLegacy(fn) {
  window.ARC.watch(fn);
}
