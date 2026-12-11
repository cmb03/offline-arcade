# Offline Arcade

**Seven games. One HTML file. Airplane mode welcome.**

Built for the part of a flight when the tray table is down and the Wi-Fi isn't worth it. Play a quick round of air hockey, pass the phone for dominoes, or settle in for a game of chess. The whole arcade fits in a **187 KB** download. No install, no account, no server.

## Play in under a minute

1. Open [the game file](./offline-arcade.html) and click **Download raw file** on GitHub.
2. Open the downloaded `offline-arcade.html` in a modern browser. On a phone or tablet, save it before traveling and check that it opens in a browser rather than a file preview.
3. Pick a game. Disconnect whenever you like; gameplay runs locally.

Use touch or a mouse. The six head-to-head games let you play against the computer or share one screen with a friend. Sudoku is solo.

## The games

Actual gameplay screenshots captured at phone width. Six games support solo play against the computer or local two-player mode; Sudoku is solo.

| | |
| --- | --- |
| **Air Hockey**<br>Real-time puck physics, optional power-ups, and split-screen touch play.<br><br><img src="docs/screenshots/air-hockey.png" width="230" alt="Air hockey rink with red and blue paddles and the puck in play"> | **Tic Tac Toe**<br>Play classic rules or switch on Vanish, where your oldest mark drops off as you play.<br><br><img src="docs/screenshots/tic-tac-toe.png" width="230" alt="Tic Tac Toe board mid-match with blue Xs and pink Os"> |
| **Dominoes**<br>Match the open ends and empty your hand. In two-player mode, pass the phone without showing your tiles.<br><br><img src="docs/screenshots/dominoes.png" width="230" alt="Domino chain on the table with the player's tiles below"> | **Checkers**<br>Chain jumps, crown kings, and choose whether captures are mandatory.<br><br><img src="docs/screenshots/checkers.png" width="230" alt="Checkers board after Blue's first move, with Red to play"> |
| **Chess**<br>Play a friend or choose one of three computer difficulties. Supports castling, promotion, and en passant.<br><br><img src="docs/screenshots/chess.png" width="230" alt="Chessboard after the first two turns of a two-player match"> | **Four in a Row**<br>Drop discs, block your opponent, and build a line of four.<br><br><img src="docs/screenshots/four-in-a-row.png" width="230" alt="Four in a Row board mid-match with red and blue discs"> |
| **Sudoku**<br>Choose a difficulty, pencil in candidates, and race your local best time.<br><br><img src="docs/screenshots/sudoku.png" width="230" alt="Medium Sudoku puzzle with number pad, notes, and hint controls"> | **Try it offline**<br>[Download the game file](./offline-arcade.html), open it in a browser, and pick a game. The screenshots are just for this README; the game does not need them. |

## The engineering experiment

**How many good games fit in one file before it stops feeling instant on a phone?**

The current build is **187,433 bytes**, including game logic, styles, graphics, and two embedded fonts. Canvas, SVG, and CSS draw the arcade; Web Audio synthesizes the sounds. The browser doesn't need to fetch a library, image, font, or audio file to play.

The single file is now built from source and checked by automated offline tests. The goal is **30 games** while tracking file size, startup time, and memory as the library grows. One downloadable file is the constraint, not a shortcut around building real games.

## Build it yourself

The [cabinet design standard](./docs/design-standard.md) covers play-state design and the verification required for new games.

The source lives in [`src/`](./src/): a shared game shell, one folder per game, and the two fonts. A short Node script joins it into the single file. Nothing from the build tools ends up in that file.

```
npm ci            # installs the two dev tools: a bundler (esbuild) and a test runner (Playwright)
npm run build     # writes dist/offline-arcade.html
npm test          # builds, then plays every game in a headless browser
npm run size      # shows where the bytes go
```

The split was lossless: the first build reproduced the original hand-written file byte for byte. Tests open the file with the network off and fail on any request, play each game with touch and with a mouse, and check the chess and Sudoku engines against outside references. [docs/size-report.md](./docs/size-report.md) has the current size breakdown.

The [project plan](./docs/Offline%20Arcade%20Project%20Plan.docx) covers the game roadmap and the measurements still to come. A shared shell, saved games and the next 23 games are planned work, not features of this build.

## Credits and licence

Designed, directed and reviewed by Colin Burton. Built with AI coding agents.

The code is released under the [MIT licence](./LICENSE).

Bungee and Rubik are embedded in the game. Their copyright notices and SIL Open Font License texts are in [docs/licenses](./docs/licenses/). Those licences cover the fonts, not the game code.
