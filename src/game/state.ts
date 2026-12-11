import { BOX, CELLS, COL, PEERS, ROW, UNITS, isSolved, type Grid } from '../engine'

/** Copy of the player-editable parts, for undo/redo. */
export interface Snapshot {
  values: Grid
  notes: Uint16Array
}

export interface GameState {
  /** Fixed clues (0 = empty). Never changes during a game. */
  givens: Grid
  solution: Grid
  /** Current board: givens plus the player's digits. */
  values: Grid
  /** Pencil marks as 9-bit masks (bit d-1 = digit d). Only meaningful on empty cells. */
  notes: Uint16Array
  selected: number | null
  notesMode: boolean
  /** "Digit first" notes: pick a digit, then tap cells to toggle that note. Needs notesMode. */
  stamp: boolean
  /** Digit picked for stamping, or null. */
  activeDigit: number | null
  undo: Snapshot[]
  redo: Snapshot[]
  solved: boolean
}

export type Action =
  | { type: 'new'; givens: Grid; solution: Grid }
  | { type: 'select'; cell: number | null }
  /** A tap on a cell: selects it, and in stamp mode also toggles the active digit's note. */
  | { type: 'tap'; cell: number }
  | { type: 'toggleStamp' }
  | { type: 'move'; dr: number; dc: number }
  | { type: 'digit'; digit: number }
  | { type: 'erase' }
  | { type: 'toggleNotes' }
  | { type: 'undo' }
  | { type: 'redo' }

export function newGameState(givens: Grid, solution: Grid): GameState {
  return {
    givens: givens.slice(),
    solution: solution.slice(),
    values: givens.slice(),
    notes: new Uint16Array(CELLS),
    selected: null,
    notesMode: false,
    stamp: false,
    activeDigit: null,
    undo: [],
    redo: [],
    solved: false,
  }
}

const snapshot = (s: GameState): Snapshot => ({ values: s.values, notes: s.notes })

/** Apply a board change, recording undo history. Returns `s` itself when nothing changed. */
function commit(s: GameState, values: Grid, notes: Uint16Array): GameState {
  return {
    ...s,
    values,
    notes,
    undo: [...s.undo, snapshot(s)],
    redo: [],
    solved: isSolved(values),
  }
}

/** True when cell taps toggle the active digit's note. */
export function stamping(s: GameState): boolean {
  return s.notesMode && s.stamp && s.activeDigit !== null
}

/** Pure reducer. Returns the same object when an action changes nothing. */
export function reduce(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'new':
      return newGameState(a.givens, a.solution)

    case 'select':
      return a.cell === s.selected ? s : { ...s, selected: a.cell }

    case 'tap': {
      const picked = a.cell !== s.selected ? { ...s, selected: a.cell } : s
      if (!stamping(s) || s.solved || s.givens[a.cell] !== 0 || s.values[a.cell] !== 0) return picked
      const notes = s.notes.slice()
      notes[a.cell]! ^= 1 << (s.activeDigit! - 1)
      return { ...commit(s, s.values, notes), selected: a.cell }
    }

    case 'toggleStamp':
      return { ...s, stamp: !s.stamp, activeDigit: null }

    case 'move': {
      if (s.selected === null) return { ...s, selected: 40 }
      const row = Math.min(8, Math.max(0, ROW[s.selected]! + a.dr))
      const col = Math.min(8, Math.max(0, COL[s.selected]! + a.dc))
      const cell = row * 9 + col
      return cell === s.selected ? s : { ...s, selected: cell }
    }

    case 'toggleNotes':
      return { ...s, notesMode: !s.notesMode, activeDigit: null }

    case 'digit': {
      if (s.notesMode && s.stamp) return { ...s, activeDigit: s.activeDigit === a.digit ? null : a.digit }
      const cell = s.selected
      if (s.solved || cell === null || s.givens[cell] !== 0) return s
      const bit = 1 << (a.digit - 1)
      if (s.notesMode) {
        if (s.values[cell] !== 0) return s
        const notes = s.notes.slice()
        notes[cell]! ^= bit
        return commit(s, s.values, notes)
      }
      if (s.values[cell] === a.digit) return s
      const values = s.values.slice()
      const notes = s.notes.slice()
      values[cell] = a.digit
      notes[cell] = 0
      for (const p of PEERS[cell]!) notes[p]! &= ~bit
      return commit(s, values, notes)
    }

    case 'erase': {
      const cell = s.selected
      if (s.solved || cell === null || s.givens[cell] !== 0) return s
      if (s.values[cell] === 0 && s.notes[cell] === 0) return s
      const values = s.values.slice()
      const notes = s.notes.slice()
      // Erase the digit first; a second erase clears the pencil marks.
      if (values[cell] !== 0) values[cell] = 0
      else notes[cell] = 0
      return commit(s, values, notes)
    }

    case 'undo': {
      const prev = s.undo[s.undo.length - 1]
      if (!prev) return s
      return {
        ...s,
        ...prev,
        undo: s.undo.slice(0, -1),
        redo: [...s.redo, snapshot(s)],
        solved: isSolved(prev.values),
      }
    }

    case 'redo': {
      const next = s.redo[s.redo.length - 1]
      if (!next) return s
      return {
        ...s,
        ...next,
        undo: [...s.undo, snapshot(s)],
        redo: s.redo.slice(0, -1),
        solved: isSolved(next.values),
      }
    }
  }
}

/** Flags (1) every cell whose digit repeats within its row, column or box. */
export function findConflicts(values: Grid): Uint8Array {
  const flags = new Uint8Array(CELLS)
  for (const unit of UNITS) {
    const firstSeen = new Int8Array(10).fill(-1)
    for (const cell of unit) {
      const d = values[cell]!
      if (d === 0) continue
      const prev = firstSeen[d]!
      if (prev >= 0) {
        flags[prev] = 1
        flags[cell] = 1
      } else {
        firstSeen[d] = cell
      }
    }
  }
  return flags
}

/** How many times each digit (index 1-9) is on the board. */
export function digitCounts(values: Grid): number[] {
  const counts = new Array<number>(10).fill(0)
  for (let i = 0; i < CELLS; i++) counts[values[i]!]!++
  return counts
}

/** True when the cell shares a row, column or box with `other`. */
export function sharesUnit(cell: number, other: number): boolean {
  return ROW[cell] === ROW[other] || COL[cell] === COL[other] || BOX[cell] === BOX[other]
}
