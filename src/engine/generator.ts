import { BOX, CELLS, type Grid } from './grid'
import type { Rng } from './rng'
import { countSolutions, solve } from './solver'

export interface GeneratedPuzzle {
  puzzle: Grid
  solution: Grid
}

export interface GenerateOptions {
  /** Remove clues in 180-degree rotationally symmetric pairs. Default true. */
  symmetric?: boolean
  /** Never go below this many clues. Default 17 (the proven minimum for uniqueness). */
  minClues?: number
  /** Extra acceptance test run on each unique candidate puzzle; a removal is kept only if it passes. */
  keep?: (puzzle: Grid) => boolean
}

/** A uniformly random complete valid grid. */
export function randomSolution(rng: Rng): Grid {
  // Box 1 is unconstrained on an empty grid: seed it with a random permutation to skip search.
  const seed = new Uint8Array(CELLS)
  const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])
  let k = 0
  for (let i = 0; i < CELLS; i++) if (BOX[i] === 0) seed[i] = digits[k++]!
  const grid = solve(seed, rng)
  if (!grid) throw new Error('unreachable: an empty grid with a valid box 1 always has a solution')
  return grid
}

/**
 * Build a solution, then dig holes: visit cells in random order, drop each clue (with its
 * rotational partner when symmetric) and keep the removal only if the solution stays unique.
 * The result is minimal for the visiting order (no remaining clue can be removed), unless
 * `minClues` stops it earlier. Difficulty is not graded here.
 */
export function generatePuzzle(rng: Rng, options: GenerateOptions = {}): GeneratedPuzzle {
  const symmetric = options.symmetric ?? true
  const minClues = options.minClues ?? 17

  const solution = randomSolution(rng)
  const puzzle = solution.slice()
  let clues = CELLS

  const order = rng.shuffle(Array.from({ length: CELLS }, (_, i) => i))
  for (const cell of order) {
    if (puzzle[cell] === 0) continue
    const partner = symmetric ? CELLS - 1 - cell : cell
    const cells = partner === cell ? [cell] : puzzle[partner] === 0 ? [cell] : [cell, partner]
    if (clues - cells.length < minClues) continue

    const saved = cells.map((c) => puzzle[c]!)
    for (const c of cells) puzzle[c] = 0
    if (countSolutions(puzzle, 2) === 1 && (options.keep?.(puzzle) ?? true)) {
      clues -= cells.length
    } else {
      cells.forEach((c, n) => (puzzle[c] = saved[n]!))
    }
  }
  return { puzzle, solution }
}
