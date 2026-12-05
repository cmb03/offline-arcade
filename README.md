# Offline Arcade

**Seven games. One HTML file. Airplane mode welcome.**

Built for the part of a flight when the tray table is down and the Wi-Fi isn't worth it. Play a quick round of air hockey, pass the phone for dominoes, or settle in for a game of chess. The whole arcade fits in a **204 KB** download. No install, no account, no server.

## Play in under a minute

1. Open [the game file](./tray-table-arcade%20%282%29.html) and click **Download raw file** on GitHub.
2. Open the downloaded `tray-table-arcade (2).html` in a modern browser. On a phone or tablet, save it before traveling and check that it opens in a browser rather than a file preview.
3. Pick a game. Disconnect whenever you like; gameplay runs locally.

Use touch or a mouse. The six head-to-head games let you play against the computer or share one screen with a friend. Sudoku is solo.

## What's inside

| Game | Players | What makes it fun |
| --- | --- | --- |
| **Air Hockey** | 1–2 | Real-time puck physics, optional power-ups, and split-screen touch play. |
| **Tic Tac Toe** | 1–2 | Classic rules or Vanish mode, where your oldest mark disappears as you place a new one. |
| **Dominoes** | 1–2 | Match the ends and empty your hand. Pass-the-phone screens keep hands hidden. |
| **Checkers** | 1–2 | Chain jumps, crown kings, and choose whether captures are mandatory. |
| **Chess** | 1–2 | Castling, en passant, and promotion, with three computer difficulty settings. |
| **Four in a Row** | 1–2 | Drop discs against a friend or a computer opponent that looks ahead. Menu label in this build: “Connect Four.” |
| **Sudoku** | 1 | Generated puzzles, pencil marks, three difficulty levels, and local best times. |

## The engineering experiment

**How many good games fit in one file before it stops feeling instant on a phone?**

The current build is **203,962 bytes**, including game logic, styles, graphics, and two embedded fonts. Canvas, SVG, and CSS draw the arcade; Web Audio synthesizes the sounds. The browser doesn't need to fetch a library, image, font, or audio file to play.

The next milestone is a reproducible single-file build and repeatable offline tests. From there, the goal is **30 games** while tracking file size, startup time, and memory as the library grows. One downloadable file is the constraint, not a shortcut around building real games.

## Build snapshot

This repo contains the [playable HTML build](./tray-table-arcade%20%282%29.html) and the [project plan](./Tray%20Table%20Arcade%20Project%20Plan.docx), both under their original **Tray Table Arcade** filenames. The plan covers the modular source layout, game roadmap, and measurement ideas. Those are next steps, not features already shipped in this snapshot.
