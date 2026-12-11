import { describe, expect, it } from 'vitest'
import {
  ALL,
  CELLS,
  TECHNIQUES,
  applyStep,
  boxLine,
  countSolutions,
  createBoard,
  createRng,
  LEVELS,
  generateLevel,
  gradePuzzle,
  hiddenPair,
  hiddenSingle,
  nakedPair,
  nakedSingle,
  pointing,
  parseGrid,
  solve,
  solveLogically,
  type Board,
  type Step,
} from '../../src/engine'

const CLASSIC = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
const bit = (d: number) => 1 << (d - 1)

/** A board with no givens and every candidate open, for hand-building patterns. */
function openBoard(): Board {
  return { values: new Uint8Array(CELLS), cand: new Uint16Array(CELLS).fill(ALL) }
}

const elim = (s: Step) => Object.fromEntries(s.eliminations.map((e) => [e.cell, e.mask]))

describe('techniques on hand-built candidate patterns', () => {
  it('naked single', () => {
    const b = openBoard()
    b.cand[13] = bit(7)
    const s = nakedSingle.find(b)!
    expect(s.placements).toEqual([{ cell: 13, digit: 7 }])
  })

  it('hidden single: a digit with one place left in a row', () => {
    const b = openBoard()
    for (let c = 0; c < 9; c++) if (c !== 4) b.cand[c]! &= ~bit(5)
    const s = hiddenSingle.find(b)!
    expect(s.placements).toEqual([{ cell: 4, digit: 5 }])
  })

  it('pointing pair removes the digit from the rest of the row', () => {
    const b = openBoard()
    for (const c of [9, 10, 11, 18, 19, 20]) b.cand[c]! &= ~bit(7) // 7 in box 1 only in row 1
    const s = pointing.find(b)!
    expect(s.pattern).toEqual([0, 1, 2])
    expect(elim(s)).toEqual({ 3: bit(7), 4: bit(7), 5: bit(7), 6: bit(7), 7: bit(7), 8: bit(7) })
    for (const t of ['box 1', 'row 1', 'r1c1', 'r1c2', 'r1c3', 'r1c4']) expect(s.explanation).toContain(t)
  })

  it('box/line reduction removes the digit from the rest of the box', () => {
    const b = openBoard()
    for (let c = 3; c < 9; c++) b.cand[c]! &= ~bit(7) // 7 in row 1 only inside box 1
    const s = boxLine.find(b)!
    expect(Object.keys(elim(s)).map(Number).sort((x, y) => x - y)).toEqual([9, 10, 11, 18, 19, 20])
    for (const t of ['row 1', 'box 1', 'r1c1', 'r2c1', 'r3c3']) expect(s.explanation).toContain(t)
  })

  it('naked pair removes both digits from the rest of the unit', () => {
    const b = openBoard()
    b.cand[0] = b.cand[1] = bit(1) | bit(2)
    const s = nakedPair.find(b)!
    expect(s.pattern).toEqual([0, 1])
    expect(s.eliminations.every((e) => e.mask === (bit(1) | bit(2)))).toBe(true)
    expect(s.eliminations.map((e) => e.cell)).not.toContain(0)
    for (const t of ['r1c1', 'r1c2', 'row 1', 'r1c3']) expect(s.explanation).toContain(t)
    expect(s.explanation).toMatch(/1 and 2/)
  })

  it('hidden pair strips every other candidate from its two cells', () => {
    const b = openBoard()
    for (let c = 2; c < 9; c++) b.cand[c]! &= ~(bit(1) | bit(2)) // 1 and 2 only in cells 0 and 1 of row 1
    const s = hiddenPair.find(b)!
    expect(s.pattern).toEqual([0, 1])
    expect(elim(s)).toEqual({ 0: ALL & ~(bit(1) | bit(2)), 1: ALL & ~(bit(1) | bit(2)) })
    for (const t of ['row 1', 'r1c1', 'r1c2', '1 and 2']) expect(s.explanation).toContain(t)
  })

  it('reports nothing when a pattern changes nothing', () => {
    const b = openBoard()
    expect(pointing.find(b)).toBeNull()
    expect(nakedPair.find(b)).toBeNull()
    expect(hiddenPair.find(b)).toBeNull()
  })
})

describe('logic solver', () => {
  it('solves the classic puzzle with singles only', () => {
    const r = solveLogically(parseGrid(CLASSIC), 1)
    expect(r.solved).toBe(true)
    expect(r.maxTier).toBe(1)
    expect(gradePuzzle(parseGrid(CLASSIC))).toBe('easy')
  })

  it('stalls (does not guess) on a puzzle beyond its techniques', () => {
    const inkala = parseGrid('800000000003600000070090200050007000000045700000100030001000068008500010090000400')
    expect(solveLogically(inkala).solved).toBe(false)
    expect(gradePuzzle(inkala)).toBeNull()
  })

  it('does not solve a puzzle with many solutions', () => {
    expect(solveLogically(new Uint8Array(CELLS)).solved).toBe(false)
  })

  it('every step is sound: it changes something, placements match the solution and no solution digit is eliminated', () => {
    const seeds: Record<(typeof LEVELS)[number], number[]> = { easy: [1, 2, 3], medium: [1, 2, 3], hard: [1, 2, 3, 4], expert: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }
    for (const level of LEVELS) {
      for (const seed of seeds[level]) {
        const { puzzle, solution } = generateLevel(createRng(seed), level)
        const board = createBoard(puzzle)
        const r = solveLogically(puzzle)
        expect(r.solved, `${level} ${seed}`).toBe(true)
        for (const step of r.steps) {
          expect(step.explanation.length).toBeGreaterThan(20)
          expect(step.placements.length + step.eliminations.length).toBeGreaterThan(0)
          for (const { cell, digit } of step.placements) expect(solution[cell]).toBe(digit)
          for (const { cell, mask } of step.eliminations) {
            expect(mask & bit(solution[cell]!)).toBe(0)
            expect(mask & board.cand[cell]!, `${step.technique} must remove a live candidate`).not.toBe(0)
          }
          applyStep(board, step)
        }
        expect(board.values).toEqual(solution)
      }
    }
  })

  it('TECHNIQUES are ordered by tier', () => {
    const tiers = TECHNIQUES.map((t) => t.tier)
    expect(tiers).toEqual([...tiers].sort())
  })
})

describe('generateLevel', () => {
  it('easy puzzles need only singles; medium need a tier 2 step; hard a tier 3 step and nothing harder', () => {
    for (const seed of [11, 12, 13]) {
      const easy = generateLevel(createRng(seed), 'easy')
      expect(solveLogically(easy.puzzle).maxTier).toBe(1)
      expect(countSolutions(easy.puzzle)).toBe(1)
      expect(solve(easy.puzzle)).toEqual(easy.solution)

      const medium = generateLevel(createRng(seed), 'medium')
      expect(solveLogically(medium.puzzle).maxTier).toBe(2)
      expect(countSolutions(medium.puzzle)).toBe(1)
      expect(gradePuzzle(medium.puzzle)).toBe('medium')

      const hard = generateLevel(createRng(seed), 'hard')
      expect(solveLogically(hard.puzzle).maxTier).toBe(3)
      expect(solveLogically(hard.puzzle, 2).solved).toBe(false)
      expect(countSolutions(hard.puzzle)).toBe(1)
      expect(solve(hard.puzzle)).toEqual(hard.solution)
      expect(gradePuzzle(hard.puzzle)).toBe('hard')
      expect(hard.level).toBe('hard')
    }
  })

  it('expert puzzles need a tier 4 step', () => {
    for (const seed of [11, 12, 13, 14]) {
      const expert = generateLevel(createRng(seed), 'expert')
      expect(solveLogically(expert.puzzle).maxTier).toBe(4)
      expect(solveLogically(expert.puzzle, 3).solved).toBe(false)
      expect(gradePuzzle(expert.puzzle)).toBe('expert')
      expect(expert.level).toBe('expert')
    }
  })

  it('is deterministic for a seed', () => {
    for (const level of LEVELS) expect(generateLevel(createRng(5), level)).toEqual(generateLevel(createRng(5), level))
  })
})
