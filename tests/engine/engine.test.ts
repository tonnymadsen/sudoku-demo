import { describe, expect, it } from 'vitest'
import {
  CELLS,
  PEERS,
  UNITS,
  countSolutions,
  createRng,
  formatGrid,
  generatePuzzle,
  isConsistent,
  isSolved,
  parseGrid,
  randomSolution,
  solve,
} from '../../src/engine'

const CLASSIC = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
const CLASSIC_SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'
// Resists top-to-bottom brute force (solution row 1 is 987654321); unique.
const ADVERSARIAL = '000000000000003085001020000000507000004000100090000000500000073002010000000040009'
// Arto Inkala's 2012 puzzle; unique.
const INKALA = '800000000003600000070090200050007000000045700000100030001000068008500010090000400'

const clueCount = (g: ArrayLike<number>) => Array.from(g as ArrayLike<number>).filter((d) => d !== 0).length

describe('grid tables', () => {
  it('has 27 units of 9 cells and 20 peers per cell', () => {
    expect(UNITS).toHaveLength(27)
    for (const u of UNITS) expect(new Set(u).size).toBe(9)
    for (const p of PEERS) expect(new Set(p).size).toBe(20)
  })

  it('round-trips and rejects bad input', () => {
    expect(formatGrid(parseGrid(CLASSIC))).toBe(CLASSIC)
    expect(parseGrid('.'.repeat(81))).toEqual(new Uint8Array(CELLS))
    expect(() => parseGrid('1'.repeat(80))).toThrow()
    expect(() => parseGrid('x' + '0'.repeat(80))).toThrow()
  })
})

describe('solver', () => {
  it('solves the classic puzzle', () => {
    expect(formatGrid(solve(parseGrid(CLASSIC))!)).toBe(CLASSIC_SOLUTION)
  })

  it('reports 1 solution for unique puzzles, including hard and adversarial ones', () => {
    for (const p of [CLASSIC, ADVERSARIAL, INKALA]) expect(countSolutions(parseGrid(p))).toBe(1)
    expect(formatGrid(solve(parseGrid(ADVERSARIAL))!).slice(0, 9)).toBe('987654321')
  })

  it('stops counting at the limit', () => {
    const empty = new Uint8Array(CELLS)
    expect(countSolutions(empty, 2)).toBe(2)
    expect(countSolutions(empty, 5)).toBe(5)
  })

  it('reports 0 for conflicting givens and for dead-end grids', () => {
    expect(countSolutions(parseGrid('11' + '0'.repeat(79)))).toBe(0)
    // Cell 0 sees 1-8 in its row and 9 in its column: no candidate, though no unit repeats.
    const g = new Uint8Array(CELLS)
    for (let c = 1; c < 9; c++) g[c] = c
    g[9] = 9
    expect(isConsistent(g)).toBe(true)
    expect(countSolutions(g)).toBe(0)
  })

  it('does not mutate its input', () => {
    const p = parseGrid(CLASSIC)
    const copy = p.slice()
    solve(p)
    countSolutions(p)
    expect(p).toEqual(copy)
  })
})

describe('generator', () => {
  it('produces valid random solutions, reproducible by seed', () => {
    const a = randomSolution(createRng(42))
    expect(isSolved(a)).toBe(true)
    expect(randomSolution(createRng(42))).toEqual(a)
    expect(randomSolution(createRng(43))).not.toEqual(a)
  })

  it('produces unique puzzles consistent with their solution', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { puzzle, solution } = generatePuzzle(createRng(seed))
      expect(countSolutions(puzzle)).toBe(1)
      expect(formatGrid(solve(puzzle)!)).toBe(formatGrid(solution))
      for (let i = 0; i < CELLS; i++) if (puzzle[i] !== 0) expect(puzzle[i]).toBe(solution[i])
    }
  })

  it('is deterministic for a seed', () => {
    expect(generatePuzzle(createRng(7))).toEqual(generatePuzzle(createRng(7)))
  })

  it('removes clues in rotational pairs when symmetric', () => {
    const { puzzle } = generatePuzzle(createRng(9), { symmetric: true })
    for (let i = 0; i < CELLS; i++) expect(puzzle[i] === 0).toBe(puzzle[CELLS - 1 - i] === 0)
  })

  it('never drops below minClues and is minimal when unconstrained', () => {
    const { puzzle } = generatePuzzle(createRng(11), { minClues: 40 })
    expect(clueCount(puzzle)).toBeGreaterThanOrEqual(40)

    const { puzzle: minimal } = generatePuzzle(createRng(12), { symmetric: false })
    for (let i = 0; i < CELLS; i++) {
      if (minimal[i] === 0) continue
      const probe = minimal.slice()
      probe[i] = 0
      expect(countSolutions(probe)).toBe(2)
    }
  })
})
