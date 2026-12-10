# Fixture arcade

A two-game arcade that exists only for `tests/packaging.spec.js`. It is built
with the real build script, to prove how games are packed into one file:

- a game's `meta.js` is there at startup;
- a game's `index.js` does not run until its `load()` is called;
- loading one game does not run another.

Each fixture game writes its name to `globalThis.__ran` as its first line.
That is the canary. Real games must not do anything when they load; this is
how the test would know if the packaging ever started running them early.

`eager.html` builds the same games the wrong way, imported up front, so the
test can show that the canary notices.
