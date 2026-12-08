# Vision

Offline Arcade is an experiment with a simple premise: **a whole arcade in one file.** You download a single HTML file once, and it plays anywhere a browser runs. No app, no account, no server, no signal.

It began as one game made for a plane ride. Two questions have driven it since.

## The two questions

1. **How much real fun fits in one self-contained file?** Not demos or toys: games good enough that people choose to replay them.
2. **How far can the client go with no backend at all?** Saving, opponents that think, daily challenges, even two phones playing each other, with nothing in the cloud.

The project answers both in public, with a playable file and measured results.

## Objectives

- **Build a large library of fun classic games.** Thirty for version 1.0, each playable solo against a computer opponent and, where the game allows, by two people sharing one screen.
- **Find the limit of a single file.** Track size, startup time and memory as the library grows, push past what's practical on purpose, and publish what breaks first.
- **Build a factory, not a pile.** The real product is the system that makes games: a shared shell, one contract every game plugs into, and reusable kits. Each new game should cost less to build than the one before it.
- **Stay fast and small.** Small on disk, instant to open, light on memory and storage, at 30 games as much as at 7.

## Principles

**One system, not a list of games.** Every game is an app inside the same arcade. The shell owns what's shared: navigation, saving, sound, statistics, the look and the feel. The arcade should do things no single game could, such as shared progress, daily challenges and match nights that span games.

**Fun is the bar.** Implementing the rules is the start, not the finish. A game is done when it feels good to touch, the computer opponent is worth beating, there's a twist that makes a classic fresh, and there's a reason to come back tomorrow.

**No server, ever.** Nothing is fetched at runtime. Graphics are drawn in code and sound is synthesised, so there are no image or audio files. If a feature needs a backend, it's redesigned until it doesn't, or it's left out.

**It works as a downloaded file.** The primary player is offline, opening the file from a phone's file manager. Anything that only works when the file is hosted is an optional extra, never a requirement.

**Every byte earns its place.** Each game has a size budget, and so does the whole file. Constraints are treated as the creative brief, not an obstacle to route around.

**Measure, don't guess.** Claims about size and speed come from repeatable tests. Experiments that don't pay for themselves are written up and removed.

**Readable source, single-file output.** The repository holds clean, separate modules that anyone can read and learn from. A build step produces the one file people play.

## The frontier

Open questions the project intends to answer:

- Can the file unpack itself with the browser's built-in decompression, and is the smaller download worth the slower start?
- How strong can a computer opponent be on a phone without freezing the screen?
- Can two phones connect and play each other with no server, by scanning each other's QR codes?
- How small can a saved game or a shared challenge be when it's stored as a seed and a list of moves?
- At what file size do real phones start to struggle: 2 MB, 5 MB, 20 MB?

## What this is not

- Not an app-store app, and not a website that needs a connection.
- Not a showcase of frameworks. There are no runtime dependencies.
- Not a clone collection under borrowed brand names. Games use their classic or generic names.
- Not a place for ads, tracking or accounts.

## What success looks like

- 30 games in one file under 1 MB, opening to a usable home screen in under a second on a mid-range phone.
- Zero network requests, verified on every change.
- Adding a game means adding one folder and touching nothing else.
- A published record of how size, speed and memory changed from 7 games to 30 and beyond.
- A stranger can download the file, play on a flight, and never know or care how it was made. A developer can read the source and see exactly how.

## Where it stands

Seven games in a 204 KB file: Air Hockey, Tic Tac Toe, Dominoes, Checkers, Chess, Four in a Row and Sudoku. The targets above are goals, not results. See the [README](../README.md) to play, the [project plan](./Offline%20Arcade%20Project%20Plan.docx) for phases and budgets, and the [game backlog](https://github.com/cmb03/offline-arcade/issues/1) for what's next.
