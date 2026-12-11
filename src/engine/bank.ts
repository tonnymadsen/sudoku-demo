import { CELLS, parseGrid, type Grid } from './grid'
import { EXPERT_BANK } from './bank-data'
import type { GeneratedPuzzle } from './generator'
import type { Level } from './difficulty'
import type { Rng } from './rng'
import { solve } from './solver'

/** Pre-generated puzzles (81-char strings) for levels too slow to dig live. Regenerate: `npm run bank`. */
const BANKS: Partial<Record<Level, readonly string[]>> = {
  expert: EXPERT_BANK,
}

export const bankFor = (level: Level): readonly string[] | undefined => BANKS[level]

/**
 * Relabel digits, permute bands, rows within bands, stacks and columns within stacks, and
 * optionally transpose. All of these map solutions to solutions one-to-one, so uniqueness is
 * kept, and the human techniques apply in the mirrored way, so the grade is kept too.
 */
export function shuffleGrids(rng: Rng, ...grids: Grid[]): Grid[] {
  const digits = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])
  const order = (): number[] => rng.shuffle([0, 1, 2]).flatMap((b) => rng.shuffle([0, 1, 2]).map((i) => b * 3 + i))
  const rows = order()
  const cols = order()
  const transpose = rng.int(2) === 1
  return grids.map((grid) => {
    const out = new Uint8Array(CELLS)
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const d = grid[rows[r]! * 9 + cols[c]!]!
        out[transpose ? c * 9 + r : r * 9 + c] = d === 0 ? 0 : digits[d - 1]!
      }
    }
    return out
  })
}

/** A random bank entry, shuffled. */
export function fromBank(rng: Rng, bank: readonly string[]): GeneratedPuzzle {
  const base = parseGrid(bank[rng.int(bank.length)]!)
  const solution = solve(base)
  if (!solution) throw new Error('Bank entry has no solution')
  const [puzzle, shuffled] = shuffleGrids(rng, base, solution) as [Grid, Grid]
  return { puzzle, solution: shuffled }
}
