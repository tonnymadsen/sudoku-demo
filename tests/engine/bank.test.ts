import { describe, expect, it } from 'vitest'
import {
  CELLS,
  countSolutions,
  createRng,
  formatGrid,
  gradePuzzle,
  isSolved,
  parseGrid,
  shuffleGrids,
  solve,
  solveLogically,
  generateLevel,
} from '../../src/engine'
import { bankFor, fromBank } from '../../src/engine/bank'
import { EXPERT_BANK } from '../../src/engine/bank-data'

const clues = (g: ArrayLike<number>) => Array.from(g).filter((d) => d !== 0).length

describe('expert bank', () => {
  it('is served for expert and only expert needs it', () => {
    expect(bankFor('expert')).toBe(EXPERT_BANK)
    expect(bankFor('easy')).toBeUndefined()
    expect(bankFor('medium')).toBeUndefined()
  })

  it('holds a healthy number of distinct, well-formed puzzles', () => {
    expect(EXPERT_BANK.length).toBeGreaterThanOrEqual(150)
    expect(new Set(EXPERT_BANK).size).toBe(EXPERT_BANK.length)
    for (const p of EXPERT_BANK) expect(p).toMatch(/^[0-9]{81}$/)
  })

  it('every entry has exactly one solution and is graded expert', () => {
    for (const text of EXPERT_BANK) {
      const puzzle = parseGrid(text)
      expect(countSolutions(puzzle), text).toBe(1)
      expect(gradePuzzle(puzzle), text).toBe('expert')
    }
  })
})

describe('bank shuffles', () => {
  it('keep uniqueness, grade and the solution mapping', () => {
    const rng = createRng(42)
    for (let n = 0; n < 12; n++) {
      const base = parseGrid(EXPERT_BANK[rng.int(EXPERT_BANK.length)]!)
      const baseSolution = solve(base)!
      const [puzzle, solution] = shuffleGrids(rng, base, baseSolution) as [Uint8Array, Uint8Array]
      expect(countSolutions(puzzle)).toBe(1)
      expect(solve(puzzle)).toEqual(solution)
      expect(isSolved(solution)).toBe(true)
      expect(clues(puzzle)).toBe(clues(base))
      expect(gradePuzzle(puzzle)).toBe('expert')
      // every clue still agrees with the solution
      for (let i = 0; i < CELLS; i++) if (puzzle[i] !== 0) expect(puzzle[i]).toBe(solution[i])
    }
  })

  it('actually move things around', () => {
    const base = parseGrid(EXPERT_BANK[0]!)
    const seen = new Set<string>()
    for (let seed = 1; seed <= 10; seed++) seen.add(formatGrid(shuffleGrids(createRng(seed), base)[0]!))
    expect(seen.size).toBe(10)
  })

  it('fromBank derives a solution that matches the shuffled puzzle', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const g = fromBank(createRng(seed), EXPERT_BANK)
      expect(solve(g.puzzle)).toEqual(g.solution)
    }
  })

  it('the shuffled puzzle is still logic-solvable to its solution', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = generateLevel(createRng(seed), 'expert')
      const r = solveLogically(g.puzzle)
      expect(r.solved).toBe(true)
      expect(r.maxTier).toBe(4)
    }
  })
})

describe('generateLevel expert', () => {
  it('is deterministic per seed and varies between seeds', () => {
    const a = generateLevel(createRng(7), 'expert')
    expect(generateLevel(createRng(7), 'expert')).toEqual(a)
    expect(formatGrid(generateLevel(createRng(8), 'expert').puzzle)).not.toBe(formatGrid(a.puzzle))
  })
})
