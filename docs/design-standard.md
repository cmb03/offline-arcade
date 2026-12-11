# Offline Arcade design standard

**Reference:** Play Checkers, then Lights Out, in the built HTML. This is a lively arcade cabinet, not a dashboard or a collection of donor UIs. A board should look and behave like the game it represents; its frame and controls should look like Arcade.

- **Shell:** deep plum stage, Bungee display headings, and bundled Rubik for controls and copy. Keep Menu, title, and Undo/Rules on the shared top bar. Give them room on a 360×640 phone without changing the rule sets or hiding the actions.
- **Frame:** use the shell's `--cabinet-rim` and `--cabinet-depth` on new framed boards, with an ink edge, inset surface and visible bottom lip. Inner boards, pieces, spacing and player colors are game-specific. Checkers and Sudoku show two distinct inner looks. Air Hockey uses a true full-screen rink and reachable 44px Pause instead. Dominoes uses an expandable felt table.
- **Controls:** cream with dark ink for ordinary actions; gold for a primary action or current focus. Name the action, don't rely on color alone. Action buttons need ≥44×44 CSS px; dense board cells are distinct from action buttons. When cells are necessarily smaller, verify accurate taps, a clear preview and a comfortably sized confirm action when appropriate. Keep keyboard focus visible including against the dark stage; don't replace a reliable focus ring with color-only text.
- **Readability:** active copy, hints and counter labels need at least 4.5:1 contrast against the rendered background. Use `--cabinet-guidance` in the plum stage, `--cabinet-paper` with `--cabinet-ink` for controls, and `--cabinet-panel` where needed around a compact score readout. Never depend on unbundled fonts or remote assets.

## Acceptance on every new game or UI port

1. Use the **canonical built file**, not a donor preview. Play an actual move and check its visible state (e.g. edge preview/confirmation, capture, hint, or counter update). Test touch at **360×640 and 390×844** and mouse/keyboard at desktop. Record screenshot evidence before and after for changed play states; don't treat a catalogue or menu screenshot as proof of game UI.
2. Add one real-play entry in [`tests/cabinet-design.spec.js`](../tests/cabinet-design.spec.js), with a concrete board selector plus any new design assertions or documented exception. This is verification registration only, not a new runtime game index. The test compares its keys to the bundled-game discovery and rendered home; adding a game without a check fails the normal suite.
3. Run `npm test -- tests/cabinet-design.spec.js` for an early read, `npm run lint`, then `npm test` on the candidate. The gate exercises layout, rim, input, focus or the full-screen alternative; visual taste, physical device behavior and game-specific states still need review. Keep public downloadable release and source merges distinct.

GitHub Actions runs the same focused gate with two workers on ready pull requests and pushes to `main`; draft jobs are skipped. The workflow does not publish, deploy, or touch the downloadable file.
