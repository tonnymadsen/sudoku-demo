# Sudoku

A mobile-first Sudoku game that runs in the browser and installs as an offline-capable web app (PWA).

**Play:** https://tonnymadsen.github.io/sudoku-demo/

## Features

- Four difficulty levels (Easy, Medium, Hard, Expert), generated on your device. Difficulty is the hardest human technique a puzzle needs, not the clue count. Every puzzle has exactly one solution and never needs guessing.
- Hints that explain *why*: they highlight the cells involved and give the reasoning (naked and hidden singles, pairs, triples, quads, pointing pairs, box/line reduction, X-Wing, Swordfish, Y-Wing, XYZ-Wing, simple colouring, unique rectangles). Tap Hint, read, then Apply.
- Pencil marks with a "By digit" mode (pick a digit, tap the cells), automatic note clean-up, and Menu > Fill all notes.
- Undo/redo, conflict highlighting, mistake counter, Check, Reveal.
- Timer with pause, best and average times per level, autosave and resume.
- Light, dark or automatic theme, keyboard play, screen-reader labels, vibration feedback.
- Works offline once loaded. Install it from the browser menu ("Install app" / "Add to Home Screen").

### Keyboard

Arrows move, `1`-`9` enter a digit, `Backspace`/`Delete`/`0` erase, `N` toggles notes, `A` fills all notes, `H` hint, `P` pause, `Esc` dismiss hint or deselect, `Ctrl+Z` / `Ctrl+Y` undo and redo.

## Development

Requires Node 24.

```
npm install
npm run dev        # dev server
npm test           # all tests (engine, game logic, UI)
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build
npm run bank       # regenerate the Expert puzzle bank (~100 s)
npm run icons      # regenerate PWA icons from public/icon.svg
```

Pushing to `main` runs tests, builds, and deploys to GitHub Pages (`.github/workflows/deploy.yml`).

## How it works

- `src/engine`: pure TypeScript. A bitmask backtracking solver for uniqueness, a seedable generator, a logical solver made of named techniques (`logic/`), difficulty grading, and the Expert bank.
- `src/game`: the pure game reducer (state, undo/redo, hints, notes), persistence, statistics and settings.
- `src/ui`, `src/app.ts`: DOM components and wiring. Puzzle generation runs in a Web Worker (`src/worker`).
- `AGENTS.md` holds the design notes, decisions and background research for contributors and coding agents.

## Credits

Technique names and grading ideas follow [SudokuWiki](https://www.sudokuwiki.org/Strategy_Families); generation approach informed by [Daniel Beer's article](https://dlbeer.co.nz/articles/sudoku.html).
