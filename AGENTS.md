# sudoku-demo

Graphical Sudoku game. Runs in a mobile browser and installs as a PWA. Offline-capable. Repo: `github.com/tonnymadsen/sudoku-demo` (public). Local folder: `Sudoko-demo` (sic).

**Status: M0-M5 done; the planned v1 is complete. Further work comes from the backlog below.** Commands: `npm run dev`, `npm run build` (typecheck + build), `npm run typecheck`, `npm test` (all tests, re-runnable any time), `npm run bank` (regenerates the Expert bank, ~100 s), `npm run icons` (regenerates PWA PNGs from `public/icon.svg`; commit the output). Deploy is automatic: push to `main` runs `.github/workflows/deploy.yml` (test, build, publish to Pages) at https://tonnymadsen.github.io/sudoku-demo/. In `index.html` use `%BASE_URL%` for asset paths, never a hard-coded base.

## Requirements (fixed)

- Mobile-first, touch-first. Portrait layout, on-screen number pad, tap targets >= 44px. Desktop works too (keyboard).
- Installable PWA: manifest, service worker, offline play. Hosted on GitHub Pages (HTTPS needed for install). Vite `base` = `/sudoku-demo/`.
- UI: pleasing but no-nonsense. Clean grid, restrained palette, light/dark, no ads/popups/gamification clutter.
- Puzzles generated on-device (Web Worker), so everything works offline. Difficulty graded by hardest human technique required.

## Stack (decided)

TypeScript + Vite, no UI framework. `vite-plugin-pwa`. Vitest for tests. Grid rendered as DOM/SVG component. Solver, generator, grader are pure TS modules with no DOM access (importable in the worker and in tests).

## v1 scope (decided)

1. **Core**: new game by difficulty, select cell, number pad, erase, undo/redo, conflict highlighting, win detection.
2. **Pencil marks**: the selected cell's digit (or the digit picked on the pad) is also highlighted as a pill inside every cell's notes; Menu > "Fill all notes" (key `A`) fills every empty cell's notes with its candidates (one undo step; replaces existing notes); notes mode toggle, auto-remove matching notes when a digit is placed. "By digit" toggle (default ON, works with or without Notes): pick a digit on the pad, then tap cells to place it (tapping a cell that has it removes it) or, in notes mode, to toggle that note. Cells with the picked digit only as a note are tinted like same-digit cells. State: `stamp`, `activeDigit`; action `tap`. With By digit on, a pad or keyboard digit only picks the digit; turn it off for select-cell-then-digit entry.
3. **Hints** that name the technique and highlight the cells involved ("Hidden single: 5 in box 3"), not just reveal a digit. One tap highlights the step, a second tap applies it. Hints are free (not counted against stats). Needs the logical solver to record a step trace.
4. **Check / reveal** (Menu): Check marks wrong digits, Reveal fills the solution (not counted as a win). Mistakes counter = wrong digits placed (not reduced by undo).
5. **Timer**, Pause button (hides the board behind an overlay, blocks input; also auto-pauses when the tab is hidden), best and average time per difficulty (Menu > Statistics).
6. **Persistence** (localStorage via `game/storage.ts`, never throws): autosave of the running game (last 100 undo steps; resumes paused), stats, settings (theme, vibration, last level). Finished games are not resumed.
7. **Themes**: Auto/Light/Dark (Menu > Theme; `data-theme` on `<html>`, colours are `light-dark()` variables in styles.css), highlight same digit / row / column / box.
8. **Desktop keyboard**: arrows, 1-9, backspace/delete, N toggles notes, Ctrl+Z / Ctrl+Y.
9. **Accessibility**: ARIA label per cell (row, col, box, value/notes, conflict, marked wrong), roving tabindex with focus following the selected cell, live regions for hint, status and mistakes, conflicts underlined (not colour alone), vibration toggle, `prefers-reduced-motion` respected.

**Backlog (not v1)**: daily puzzle (date-seeded) and shareable seeds, import 81-char puzzle with solver/grader, variants (6x6, Sudoku X, killer), i18n.

## Domain rules

- 9x9 grid, digits 1-9. Each row, column and 3x3 box holds each digit exactly once.
- A valid puzzle has exactly one solution. Min clues for uniqueness is 17. Clue count is a poor difficulty measure.
- ~6.67e21 solution grids (5,472,730,538 essentially different under symmetry).
- Notation: rows A-J (skip I), columns 1-9, boxes 1-9 row-major (SudokuWiki convention). Internally use index `0..80`, `row = i / 9 | 0`, `col = i % 9`, `box = (row / 3 | 0) * 3 + (col / 3 | 0)`.
- Interchange format: 81-char string, `0` or `.` for empty (e.g. `200070038000006070...`).

## Engine design

**Representation**: `Uint8Array(81)` for values, `Uint16Array(81)` bitmask for candidates (bit `d-1` = digit d possible). 27 units (9 rows, 9 cols, 9 boxes) and 20 peers per cell precomputed once.

**Fast solver (uniqueness / grid fill)**: backtracking with MRV (pick empty cell with fewest candidates), candidates maintained incrementally via bitmasks (update only row/col/box peers of the placed cell). `countSolutions(grid, limit = 2)` stops after 2 solutions; used for uniqueness checks. Optional extra: hidden-single propagation inside search (set-oriented branching, per dlbeer.co.nz) so the branch count tracks human difficulty.

**Logical solver (grader + hints)**: applies named techniques cheapest-first, restarting from the simplest after every successful step. Each step returns `{ technique, placements[], eliminations[], highlightCells[], explanation }`. The ordered trace is the source of hints and of the difficulty grade. Stops when solved or when no technique applies (then the puzzle is "needs guessing" for the implemented set, so it is rejected by the generator).

**Technique ladder (implement in this order)**:

| Tier | Techniques |
| --- | --- |
| 1 | Naked single, hidden single |
| 2 | Pointing pair/triple, box/line reduction, naked pair, hidden pair |
| 3 | Naked triple, hidden triple, naked/hidden quad, X-Wing, Y-Wing |
| 4 | Swordfish, XYZ-Wing, simple colouring, unique rectangle (type 1) |
| 5 (later) | XY-chains, ALS, forcing chains, etc. Not needed for v1. |

**Difficulty levels (decided): Easy, Medium, Hard, Expert.** Grade = hardest tier used in the trace: Easy = tier 1 only; Medium = up to tier 2; Hard = up to tier 3; Expert = tier 4+. Tie-break/score within a level: clue count and number of non-single steps. Alternative scoring model if needed: SudokuWiki weights each technique and scales by candidate density (`F = candidates/727*20`, score = sum, normalised `log5(score)*2`).

**Generator**:
1. Build a full grid: randomised backtracking with MRV and shuffled candidate order. Speed-up: fill box 1 with a random permutation first.
2. Dig holes: visit cells in random order (optionally in symmetric pairs, 180-degree rotation, for aesthetics). Remove a clue, run `countSolutions(limit=2)`; keep the removal only if the result is still unique. Implemented as `generatePuzzle(rng, { symmetric, minClues })`. Unconstrained output is minimal (avg ~27.5 clues), so easier levels need a higher `minClues` plus grading (M3).
3. Grade with the logical solver. If the grade != requested difficulty, retry (budgeted, with a time cap).
4. Expert (and any level too rare to hit live) comes from a **pre-generated bank** shipped in the bundle. Apply validity-preserving shuffles on load: relabel digits, permute rows within bands and bands, same for columns, transpose. Logic and difficulty are unchanged.
5. Run in a Web Worker; UI shows a short progress state. Seedable PRNG (e.g. mulberry32) so puzzles are reproducible in tests and for the future daily/share feature.

## Layout (grows per milestone)

```
src/
  engine/      grid.ts (units, peers, bit ops), solver.ts, generator.ts, rng.ts, index.ts (barrel; import the engine via `src/engine`).
               logic/ (board.ts candidates + applyStep, types.ts, common.ts, singles.ts, intersections.ts, subsets.ts (pairs/triples/quads), fish.ts (X-Wing, Swordfish), wings.ts (Y-Wing, XYZ-Wing), chains.ts (simple colouring), uniqueness.ts (unique rectangles), index.ts = TECHNIQUES list + solveLogically),
               difficulty.ts (levels, gradePuzzle, generateLevel/digLevel), bank.ts + bank-data.ts (Expert bank and shuffles). scripts/generate-bank.ts builds the bank.
  worker/      generate.worker.ts (puzzle generation off the main thread)
  game/        state.ts (pure reducer: select/tap/move/digit/erase/notes/undo/redo/hint/check/reveal/tick/pause/load/new), store.ts (tiny store),
               hint.ts (computeHint), generate.ts (worker client), persistence.ts (save/resume), stats.ts, settings.ts, storage.ts
  ui/          board.ts (cells updated in place), controls.ts (toolbar + number pad), dialog.ts, menu.ts (menu + statistics), format.ts (m:ss)
  app.ts       mountApp(root, { generate, storage }): wires store, UI, keyboard, clock, autosave, new-game/menu/win flows (generator and storage are injected so tests can stub them; pass storage: null in tests)
  main.ts, styles.css
public/        icons, manifest source
tests/         engine/ (solver, generator), game/ (reducer), ui/ (app via happy-dom). Add new tests next to the area they cover; keep them in the repo
```

UI gotchas: roving tabindex (only the selected or first cell is tabbable); keyboard is handled on `document` in `app.ts`. Board size is `--board` in CSS (width-bound on phones, height-bound on short screens). Palette: calm off-white / deep navy, blue accent for player digits, red for conflicts, automatic dark mode via `prefers-color-scheme` (manual toggle is M4). Puzzles currently use a placeholder clue floor (`PLACEHOLDER_MIN_CLUES` in `game/generate.ts`) until M3 grading. No autosave yet (M4): reloading loses the game.

State is a plain serialisable object with an immutable-style undo stack (action log). UI subscribes to a tiny store. Persist after every move.

## Testing and verification

- Engine tests (Vitest): known puzzles solve to known solutions; `countSolutions` returns 0/1/2 on crafted cases; every generated puzzle is unique and `grade == requested`; each technique has a fixture puzzle where it is the only way forward; bank shuffles preserve uniqueness and grade.
- Property check: generated puzzle + logical solver trace replays to the stored solution.
- UI: verify in a real browser at phone viewport (e.g. 390x844) and desktop; check Lighthouse PWA installability on the deployed Pages URL.
- Performance targets (to confirm by measurement): Easy/Medium generate in < 1 s on a mid phone; the UI thread never blocks.

## Delivery plan

| Milestone | Outcome |
| --- | --- |
| M0 (done) | Scaffold Vite + TS + Vitest + PWA plugin; GitHub Actions deploy to Pages; blank installable app live |
| M1 (done) | Engine: grid, fast solver, uniqueness, generator (no grading yet), tests. Measured: ~8 ms/puzzle avg (38 ms worst) in Node; 120 ms to solve the adversarial brute-force puzzle |
| M2 (done) | Playable board: core + number pad + notes + undo/redo + conflicts + win, mobile layout. Checked in headless Chromium at 390x844 (no scroll, 54 px pad targets) and 1280x800, light and dark |
| M3 (done) | Logical solver tier 1-2, grader, difficulty selection (Easy/Medium), hints with explanations. Measured in Node: Easy ~3 ms, Medium ~67 ms avg (248 worst) per puzzle |
| M4 (done) | Tier 3-4 techniques, Hard (live) and Expert (200-puzzle bank), timer/pause/stats, autosave/resume, themes, a11y, check/reveal. Node timings per puzzle: Easy 3 ms, Medium 41 ms, Hard 184 ms avg (860 worst), Expert 0.3 ms from the bank |
| M5 (done) | Polish: icons on toolbar buttons, landscape and short-screen layouts, WCAG AA text contrast pass, theme-color follows theme, Fill all notes, README, CI actions bumped to Node 24 versions. Audit: installability errors none (CDP), app reloads and generates all four levels with the server stopped, no horizontal scroll from 320x568 to 844x390 |

## Release checks (do these after UI or PWA changes)

- `npm run build && npm test`.
- `npx vite preview --port 4173`, open in Chromium at 390x844, 320x568 and 844x390: no horizontal scroll, board playable, buttons >= 44 px.
- Offline: load once, stop the preview server, reload, start a game of each level. Installability: CDP `Page.getInstallabilityErrors` is empty.
- Unregister the service worker and clear caches between preview builds, otherwise the old build is served.
- Text contrast: keep body text and digits >= 4.5:1 against every cell background (selected, peer, same-digit, hint target, conflict).

## Conventions

- Reuse existing patterns. One convention per concern.
- Engine code is pure and deterministic given an RNG seed. No `Math.random()` inside the engine.
- Keep this file current: record decisions, changed scope and gotchas here as they happen.
- Commit small, one concern per commit.

## Logic, grading and hints (as built)

- `solveLogically(values, maxTier)` runs TECHNIQUES cheapest-first, restarting after each step, and never guesses. Tier 1: naked/hidden single. Tier 2: pointing pair/triple, box/line reduction, naked pair, hidden pair. New techniques = one `Technique` object (`find(board)` returns a Step that must change something) added to `TECHNIQUES` in tier order; add a hand-built-candidates test in `tests/engine/logic.test.ts`.
- Levels (`engine/difficulty.ts`): Easy = tier 1 (clue floor 32), Medium = needs tier 2 (26), Hard = needs tier 3 (24), Expert = needs tier 4 (22). `generateLevel` digs holes keeping the puzzle logic-solvable within the level's tier (logic-solvable implies unique) and retries until the grade matches. Easy/Medium/Hard are dug live in the worker; Expert comes from `EXPERT_BANK` (200 puzzles, each needs >=3 steps of tier 3+ and at least one tier 4) with random relabel/band/stack/row/column/transpose shuffles (`shuffleGrids`). Grades are re-checked under shuffles when the bank is built because technique order can matter.
- Tier 3: naked/hidden triple and quad, X-Wing, Y-Wing. Tier 4: Swordfish, XYZ-Wing, simple colouring, unique rectangle (types 1, 2, 4; relies on puzzle uniqueness).
- Hints (`game/hint.ts`): wrong digits first (compared to the solution), otherwise the first logical step from the real board plus `state.elim` (eliminations from already-applied hints; part of undo snapshots). First Hint request highlights (`hint-pattern`, `hint-region`, `hint-target` classes) and explains in the status line; second applies as one undo step. Any board change, undo or Esc drops a pending hint. Applying an elimination hint also strips those digits from the player's notes.
- Hint explanations (`Step.explanation`) say what to see, why it is right and what follows, naming the blocking cells/digits. They run up to ~380 chars, so the UI shows them in a hint panel (title = technique name, Dismiss/Apply) that covers the status line and controls.
- UI: header has Hint/Apply, New and Menu. New opens a difficulty dialog (warns if progress would be lost). Menu: Check, Reveal, Statistics, Theme, Vibration.

## Open questions

- Expert bank is 200 puzzles; more can be generated with `npm run bank -- --count N` if repeats become noticeable.
- Visual polish (fonts, icons instead of text labels) can wait for M5.

## Sources

- Rules/history/maths: https://en.wikipedia.org/wiki/Sudoku
- Algorithms (backtracking, CSP, exact cover / Dancing Links): https://en.wikipedia.org/wiki/Sudoku_solving_algorithms
- Technique catalogue and difficulty tiers: https://www.sudokuwiki.org/Strategy_Families
- Grading by technique weight and candidate density: https://www.sudokuwiki.org/Grading_Puzzles
- Fast generation, MRV solver, branch-difficulty score: https://dlbeer.co.nz/articles/sudoku.html
- Generate-then-dig, uniqueness check, technique-based rating, banked hard puzzles: https://minimalist-games.com/blog/how-sudoku-puzzles-are-generated
