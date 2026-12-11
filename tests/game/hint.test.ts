import { describe, expect, it } from 'vitest'
import { LEVELS, createRng, generateLevel, isSolved, parseGrid } from '../../src/engine'
import { computeHint } from '../../src/game/hint'
import { newGameState, reduce, type Action, type GameState } from '../../src/game/state'

const PUZZLE = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'

const fresh = () => ({ ...newGameState(parseGrid(PUZZLE), parseGrid(SOLUTION)), stamp: false })
const run = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s)

/** Ask for hints and apply each, until solved. Returns the number of hint requests applied. */
function solveByHints(s: GameState, limit = 400): { state: GameState; applied: number } {
  let applied = 0
  while (!s.solved && applied < limit) {
    s = run(s, { type: 'hint' })
    expect(s.hint).not.toBeNull()
    expect(s.hint!.kind).toBe('step')
    s = run(s, { type: 'hint' })
    applied++
  }
  return { state: s, applied }
}

describe('hints', () => {
  it('first request highlights without changing the board, second applies', () => {
    const s0 = fresh()
    const shown = run(s0, { type: 'hint' })
    expect(shown.hint?.kind).toBe('step')
    expect(shown.values).toEqual(s0.values)
    expect(shown.undo).toHaveLength(0)
    const applied = run(shown, { type: 'hint' })
    expect(applied.hint).toBeNull()
    expect(applied.undo).toHaveLength(1)
    expect(applied.values).not.toEqual(s0.values)
  })

  it('applying the hints repeatedly solves a puzzle of every level, including elimination steps', () => {
    for (const level of LEVELS) {
      for (const seed of [21, 22]) {
        const { puzzle, solution } = generateLevel(createRng(seed), level)
        const { state } = solveByHints(newGameState(puzzle, solution))
        expect(isSolved(state.values)).toBe(true)
        expect(state.values).toEqual(solution)
      }
    }
  })

  it('a medium puzzle needs at least one elimination hint', () => {
    const { puzzle, solution } = generateLevel(createRng(31), 'medium')
    let s = newGameState(puzzle, solution)
    let sawElimination = false
    while (!s.solved) {
      s = run(s, { type: 'hint' })
      if (s.hint?.kind === 'step' && s.hint.step.eliminations.length > 0) sawElimination = true
      s = run(s, { type: 'hint' })
    }
    expect(sawElimination).toBe(true)
  })

  it('reports wrong digits first and removes them when applied', () => {
    const s = run(fresh(), { type: 'select', cell: 2 }, { type: 'digit', digit: 1 }) // solution is 4
    const shown = run(s, { type: 'hint' })
    expect(shown.hint).toMatchObject({ kind: 'mistake', cells: [2] })
    const fixed = run(shown, { type: 'hint' })
    expect(fixed.values[2]).toBe(0)
    expect(computeHint(fixed).kind).toBe('step')
  })

  it('a pending hint is dropped when the board changes, undone, or dismissed', () => {
    const shown = run(fresh(), { type: 'hint' })
    expect(run(shown, { type: 'select', cell: 3 }).hint).not.toBeNull()
    expect(run(shown, { type: 'select', cell: 2 }, { type: 'digit', digit: 4 }).hint).toBeNull()
    expect(run(shown, { type: 'dismissHint' }).hint).toBeNull()
    const applied = run(shown, { type: 'hint' })
    expect(run(applied, { type: 'undo' }).values).toEqual(fresh().values)
  })

  it('undo of an applied elimination hint restores the hidden candidates', () => {
    const { puzzle, solution } = generateLevel(createRng(31), 'medium')
    let s = newGameState(puzzle, solution)
    for (;;) {
      s = run(s, { type: 'hint' })
      const isElim = s.hint?.kind === 'step' && s.hint.step.eliminations.length > 0
      const before = s
      s = run(s, { type: 'hint' })
      if (isElim) {
        expect(s.elim.some((m) => m !== 0)).toBe(true)
        expect(run(s, { type: 'undo' }).elim).toEqual(before.elim)
        return
      }
      expect(s.solved).toBe(false)
    }
  })
})
