import { describe, expect, it } from 'vitest'
import { parseGrid } from '../../src/engine'
import { digitCounts, findConflicts, newGameState, reduce, type Action, type GameState } from '../../src/game/state'

const PUZZLE = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'

const defaults = () => newGameState(parseGrid(PUZZLE), parseGrid(SOLUTION)) // "by digit" on, as the app starts
/** Cell-first entry: "by digit" off, so select + digit places the digit directly. */
const fresh = () => ({ ...defaults(), stamp: false })
const run = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s)
const PLAIN_NOTES: Action[] = [{ type: 'toggleNotes' }] // notes mode, cell-first
const put = (cell: number, digit: number): Action[] => [
  { type: 'select', cell },
  { type: 'digit', digit },
]

describe('placing digits', () => {
  it('places a digit on an empty cell', () => {
    const s = run(fresh(), ...put(2, 4))
    expect(s.values[2]).toBe(4)
  })

  it('never changes a given', () => {
    const s0 = fresh()
    const s = run(s0, ...put(0, 9), { type: 'erase' })
    expect(s.values).toEqual(s0.values)
    expect(s.undo).toHaveLength(0)
    expect(s.values[0]).toBe(5)
  })

  it('ignores input with no selection and returns the same state for no-ops', () => {
    const s0 = fresh()
    expect(reduce(s0, { type: 'digit', digit: 3 })).toBe(s0)
    const s1 = run(s0, ...put(2, 4))
    expect(reduce(s1, { type: 'digit', digit: 4 })).toBe(s1)
  })

  it('is solved only when the board is full and valid; further input is ignored', () => {
    let s = fresh()
    const sol = parseGrid(SOLUTION)
    for (let i = 0; i < 81; i++) if (s.givens[i] === 0) s = run(s, ...put(i, sol[i]!))
    expect(s.solved).toBe(true)
    const after = run(s, { type: 'select', cell: 2 }, { type: 'erase' })
    expect(after.values).toEqual(s.values)
  })

  it('a full but wrong board is not solved', () => {
    let s = fresh()
    const sol = parseGrid(SOLUTION)
    for (let i = 0; i < 81; i++) if (s.givens[i] === 0) s = run(s, ...put(i, i === 2 ? 1 : sol[i]!))
    expect(s.solved).toBe(false)
  })
})

describe('notes', () => {
  it('toggles a note and ignores notes on filled cells', () => {
    let s = run(fresh(), ...PLAIN_NOTES, ...put(2, 1), { type: 'digit', digit: 2 })
    expect(s.notes[2]).toBe(0b11)
    s = run(s, { type: 'digit', digit: 1 })
    expect(s.notes[2]).toBe(0b10)
    s = run(s, { type: 'select', cell: 0 }, { type: 'digit', digit: 7 })
    expect(s.notes[0]).toBe(0)
  })

  it('placing a digit clears that cell and removes the digit from peer notes only', () => {
    let s = run(fresh(), ...PLAIN_NOTES)
    // cell 3 shares row 0 with cell 2; cell 72 shares nothing with cell 2
    for (const c of [2, 3, 72]) s = run(s, ...put(c, 4), ...put(c, 6))
    s = run(s, { type: 'toggleNotes' }, ...put(2, 4))
    expect(s.notes[2]).toBe(0)
    expect(s.notes[3]).toBe(1 << 5) // 4 removed, 6 kept
    expect(s.notes[72]).toBe((1 << 3) | (1 << 5)) // untouched
  })

  it('erase clears the digit first, then the notes', () => {
    let s = run(fresh(), ...PLAIN_NOTES, ...put(2, 4), { type: 'toggleNotes' }, ...put(3, 6))
    s = run(s, { type: 'select', cell: 2 }, { type: 'digit', digit: 4 })
    expect(s.values[2]).toBe(4)
    s = run(s, { type: 'erase' })
    expect(s.values[2]).toBe(0)
  })
})

describe('undo / redo', () => {
  it('restores values and notes, and a new move clears redo', () => {
    let s = run(fresh(), ...put(2, 4), ...put(3, 6))
    s = run(s, { type: 'undo' })
    expect(s.values[3]).toBe(0)
    expect(s.values[2]).toBe(4)
    s = run(s, { type: 'redo' })
    expect(s.values[3]).toBe(6)
    s = run(s, { type: 'undo' }, ...put(3, 1))
    expect(s.redo).toHaveLength(0)
    expect(reduce(s, { type: 'redo' })).toBe(s)
  })

  it('undoing the winning move un-solves the game', () => {
    let s = fresh()
    const sol = parseGrid(SOLUTION)
    for (let i = 0; i < 81; i++) if (s.givens[i] === 0) s = run(s, ...put(i, sol[i]!))
    expect(run(s, { type: 'undo' }).solved).toBe(false)
  })

  it('undo restores peer notes removed by auto-clean', () => {
    let s = run(fresh(), ...PLAIN_NOTES, ...put(3, 4), { type: 'toggleNotes' }, ...put(2, 4))
    expect(s.notes[3]).toBe(0)
    s = run(s, { type: 'undo' })
    expect(s.notes[3]).toBe(1 << 3)
  })
})

describe('selection', () => {
  it('moves with arrows, starts at the centre, and clamps at the edges', () => {
    let s = run(fresh(), { type: 'move', dr: 0, dc: 1 })
    expect(s.selected).toBe(40)
    s = run(s, { type: 'select', cell: 0 }, { type: 'move', dr: -1, dc: 0 }, { type: 'move', dr: 0, dc: -1 })
    expect(s.selected).toBe(0)
    s = run(s, { type: 'move', dr: 1, dc: 1 })
    expect(s.selected).toBe(10)
  })
})

describe('helpers', () => {
  it('flags every cell in a duplicate, including givens', () => {
    const s = run(fresh(), ...put(2, 5)) // row 0 already has a 5 at cell 0
    const flags = findConflicts(s.values)
    expect(flags[0]).toBe(1)
    expect(flags[2]).toBe(1)
    expect(flags.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(2)
    expect(findConflicts(parseGrid(SOLUTION)).every((f) => f === 0)).toBe(true)
  })

  it('counts digits', () => {
    expect(digitCounts(parseGrid(SOLUTION)).slice(1)).toEqual(Array(9).fill(9))
  })
})

describe('digit-first notes (stamp)', () => {
  it('is on by default and survives a new game', () => {
    expect(defaults().stamp).toBe(true)
    const off = run(defaults(), { type: 'toggleStamp' })
    expect(reduce(off, { type: 'new', givens: off.givens, solution: off.solution }).stamp).toBe(false)
  })

  const stampMode = () => run(defaults(), { type: 'toggleNotes' }) // notes + by digit

  it('picks a digit, then each tapped empty cell toggles that note', () => {
    let s = run(stampMode(), { type: 'digit', digit: 4 })
    expect(s.activeDigit).toBe(4)
    expect(s.undo).toHaveLength(0)
    s = run(s, { type: 'tap', cell: 2 }, { type: 'tap', cell: 3 }, { type: 'tap', cell: 5 })
    expect([s.notes[2], s.notes[3], s.notes[5]]).toEqual([8, 8, 8])
    s = run(s, { type: 'tap', cell: 3 })
    expect(s.notes[3]).toBe(0)
    expect(s.selected).toBe(3)
  })

  it('leaves givens and filled cells alone, and a second pick of the same digit deselects', () => {
    let s = run(stampMode(), { type: 'digit', digit: 4 }, { type: 'tap', cell: 0 })
    expect(s.notes[0]).toBe(0)
    expect(s.selected).toBe(0)
    s = run(s, { type: 'digit', digit: 4 })
    expect(s.activeDigit).toBeNull()
    expect(run(s, { type: 'tap', cell: 2 }).notes[2]).toBe(0)
  })

  it('each stamped note is undoable, and normal taps only select', () => {
    let s = run(stampMode(), { type: 'digit', digit: 4 }, { type: 'tap', cell: 2 }, { type: 'tap', cell: 3 })
    s = run(s, { type: 'undo' })
    expect(s.notes[3]).toBe(0)
    expect(s.notes[2]).toBe(8)
    const plain = run(fresh(), { type: 'tap', cell: 2 })
    expect(plain.selected).toBe(2)
    expect(plain.undo).toHaveLength(0)
  })

  it('toggling notes keeps the picked digit, and the same taps then place it instead of noting it', () => {
    let s = run(stampMode(), { type: 'digit', digit: 4 }, { type: 'tap', cell: 2 })
    expect(s.notes[2]).toBe(1 << 3)
    s = run(s, { type: 'toggleNotes' })
    expect(s.activeDigit).toBe(4)
    s = run(s, { type: 'tap', cell: 3 })
    expect(s.values[3]).toBe(4)
    s = run(s, { type: 'toggleNotes' })
    expect(s.activeDigit).toBe(4)
  })

  it('with by-digit off, digits go straight into the selected cell', () => {
    let s = run(stampMode(), { type: 'toggleNotes' }, { type: 'toggleStamp' }, ...put(2, 7))
    expect(s.values[2]).toBe(7)
  })

  describe('placing digits with notes off', () => {
    const picked = (d: number) => run(defaults(), { type: 'digit', digit: d })

    it('picking changes nothing; each tapped empty cell then receives the digit, and tapping it again removes it', () => {
      let s = picked(4)
      expect(s.values).toEqual(defaults().values)
      expect(s.undo).toHaveLength(0)
      s = run(s, { type: 'tap', cell: 2 })
      expect(s.values[2]).toBe(4)
      expect(s.selected).toBe(2)
      expect(s.mistakes).toBe(0)
      s = run(s, { type: 'tap', cell: 2 })
      expect(s.values[2]).toBe(0)
      expect(s.undo).toHaveLength(2)
      expect(run(s, { type: 'undo' }).values[2]).toBe(4)
    })

    it('skips givens, counts wrong digits, and overwrites the player\'s own digit', () => {
      let s = run(picked(4), { type: 'tap', cell: 0 })
      expect(s.values[0]).toBe(5)
      expect(s.undo).toHaveLength(0)
      s = run(picked(1), { type: 'tap', cell: 2 }) // solution is 4
      expect(s.values[2]).toBe(1)
      expect(s.mistakes).toBe(1)
      s = run(s, { type: 'digit', digit: 1 }, { type: 'digit', digit: 4 }, { type: 'tap', cell: 2 })
      expect(s.values[2]).toBe(4)
    })

    it('clears the digit from peer notes, like entering it cell-first', () => {
      let s = run(defaults(), { type: 'autoNotes' })
      const bit = 1 << 3
      const peers = [...Array(81).keys()].filter((c) => c !== 2 && s.notes[c]! & bit && (c < 9 || c % 9 === 2 || (c < 27 && c % 9 < 3)))
      expect(peers.length).toBeGreaterThan(0)
      s = run(s, { type: 'digit', digit: 4 }, { type: 'tap', cell: 2 })
      for (const c of peers) expect(s.notes[c]! & bit).toBe(0)
      expect(s.notes[2]).toBe(0)
    })

    it('a paused game ignores taps', () => {
      const s = run(picked(4), { type: 'pause' })
      expect(run(s, { type: 'tap', cell: 2 })).toBe(s)
    })
  })
})

describe('mistakes, check, reveal', () => {
  it('counts wrong digits, not correct ones, notes, or undo', () => {
    let s = run(fresh(), ...put(2, 4)) // correct
    expect(s.mistakes).toBe(0)
    s = run(s, ...put(3, 1)) // wrong (6)
    expect(s.mistakes).toBe(1)
    s = run(s, { type: 'undo' })
    expect(s.mistakes).toBe(1)
    s = run(s, { type: 'toggleNotes' }, ...put(5, 9))
    expect(s.mistakes).toBe(1)
  })

  it('check flags wrong cells and any change clears the flags', () => {
    let s = run(fresh(), ...put(2, 4), ...put(3, 1))
    s = run(s, { type: 'check' })
    expect(s.checked).toEqual([3])
    expect(run(s, { type: 'select', cell: 5 }).checked).toEqual([3])
    expect(run(s, ...put(3, 6)).checked).toBeNull()
    expect(run(fresh(), { type: 'check' }).checked).toEqual([])
  })

  it('reveal fills the solution, ends the game, is flagged revealed and is undoable', () => {
    const s = run(fresh(), ...put(2, 1), { type: 'reveal' })
    expect(s.values).toEqual(parseGrid(SOLUTION))
    expect(s.solved && s.revealed).toBe(true)
    expect(run(s, { type: 'undo' })).toMatchObject({ solved: false, revealed: true })
  })
})

describe('clock and pause', () => {
  it('ticks only while running, clamps huge jumps, and stops at the win', () => {
    let s = run(fresh(), { type: 'tick', ms: 1000 }, { type: 'tick', ms: 1000 })
    expect(s.elapsedMs).toBe(2000)
    expect(run(s, { type: 'tick', ms: 60_000 }).elapsedMs).toBe(4000)
    expect(run(s, { type: 'tick', ms: -5 }).elapsedMs).toBe(2000)
    s = run(s, { type: 'pause' })
    expect(run(s, { type: 'tick', ms: 1000 }).elapsedMs).toBe(2000)
    s = run(s, { type: 'resume' }, { type: 'tick', ms: 1000 })
    expect(s.elapsedMs).toBe(3000)
  })

  it('a paused game ignores board input but keeps the clock state', () => {
    const paused = run(fresh(), { type: 'select', cell: 2 }, { type: 'pause' })
    const after = run(paused, { type: 'digit', digit: 4 }, { type: 'erase' }, { type: 'hint' }, { type: 'tap', cell: 5 })
    expect(after).toBe(paused)
    expect(run(paused, { type: 'resume' }, { type: 'digit', digit: 4 }).values[2]).toBe(4)
  })

  it('pausing drops a pending hint and a new game resets the clock', () => {
    const s = run(fresh(), { type: 'tick', ms: 1000 }, { type: 'hint' }, { type: 'pause' })
    expect(s.hint).toBeNull()
    const n = run(s, { type: 'resume' }, { type: 'new', givens: s.givens, solution: s.solution })
    expect(n).toMatchObject({ elapsedMs: 0, mistakes: 0, paused: false })
  })
})

describe('auto notes', () => {
  it('fills every empty cell with its candidates, leaves filled cells empty, and is one undo step', () => {
    const s = run(fresh(), { type: 'autoNotes' })
    const bits = (...d: number[]) => d.reduce((m, x) => m | (1 << (x - 1)), 0)
    expect(s.notes[2]).toBe(bits(1, 2, 4)) // r1c3: row has 5,3,7; column has 8; box has 5,3,6,9,8
    expect(s.notes[0]).toBe(0) // a given
    expect(s.undo).toHaveLength(1)
    expect(run(s, { type: 'undo' }).notes.every((m) => m === 0)).toBe(true)
    expect(run(s, { type: 'autoNotes' })).toBe(s) // already filled: no new undo step
  })

  it('reflects digits placed since, and replaces stale manual notes', () => {
    let s = run(fresh(), ...put(2, 4))
    s = run(s, { type: 'toggleNotes' }, { type: 'toggleStamp' }, ...put(3, 9), { type: 'autoNotes' })
    expect(s.notes[2]).toBe(0)
    expect(s.notes[3] & (1 << 3)).toBe(0) // 4 now excluded: it is in row 1
    expect(s.notes[3] & (1 << 8)).toBe(0) // 9 was a manual note but box 2 already has a 9
  })

  it('is blocked while paused', () => {
    const p = run(fresh(), { type: 'pause' })
    expect(run(p, { type: 'autoNotes' })).toBe(p)
  })
})
