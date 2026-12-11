import { BOX, CELLS, COL, PEERS, ROW, UNITS, createBoard, isSolved, type Grid } from '../engine'
import { computeHint, type Hint } from './hint'

/** Copy of the player-editable parts, for undo/redo. */
export interface Snapshot {
  values: Grid
  notes: Uint16Array
  elim: Uint16Array
}

export interface GameState {
  /** Fixed clues (0 = empty). Never changes during a game. */
  givens: Grid
  solution: Grid
  /** Current board: givens plus the player's digits. */
  values: Grid
  /** Pencil marks as 9-bit masks (bit d-1 = digit d). Only meaningful on empty cells. */
  notes: Uint16Array
  /** Candidates ruled out by applied hints (masks). Hints build on these. */
  elim: Uint16Array
  selected: number | null
  notesMode: boolean
  /** "By digit" (default on): pick a digit, then tap cells to place it (or toggle its note in notes mode). */
  stamp: boolean
  /** Digit picked for stamping, or null. */
  activeDigit: number | null
  /** Highlighted hint waiting to be applied by a second request. */
  hint: Hint | null
  /** Cells flagged wrong by the last Check (null = no check shown). Cleared by any change. */
  checked: number[] | null
  /** Playing time in milliseconds (only advances via 'tick'). */
  elapsedMs: number
  /** Paused games hide the board and ignore input. */
  paused: boolean
  /** Wrong digits placed so far (never reduced by undo). */
  mistakes: number
  /** True when the solution was revealed (not a win). */
  revealed: boolean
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
  /** First request shows a hint, the next one applies it. */
  | { type: 'hint' }
  | { type: 'dismissHint' }
  | { type: 'check' }
  /** Fill every empty cell's notes with its candidates (replaces existing notes). */
  | { type: 'autoNotes' }
  /** Fill in the solution. Ends the game without counting as a win. */
  | { type: 'reveal' }
  /** Advance the clock by `ms` (ignored while paused or solved). */
  | { type: 'tick'; ms: number }
  | { type: 'pause' }
  | { type: 'resume' }
  /** Replace the whole state (resuming a saved game). */
  | { type: 'load'; state: GameState }

export function newGameState(givens: Grid, solution: Grid): GameState {
  return {
    givens: givens.slice(),
    solution: solution.slice(),
    values: givens.slice(),
    notes: new Uint16Array(CELLS),
    elim: new Uint16Array(CELLS),
    selected: null,
    notesMode: false,
    stamp: true,
    activeDigit: null,
    hint: null,
    checked: null,
    elapsedMs: 0,
    paused: false,
    mistakes: 0,
    revealed: false,
    undo: [],
    redo: [],
    solved: false,
  }
}

const snapshot = (s: GameState): Snapshot => ({ values: s.values, notes: s.notes, elim: s.elim })

/** Apply a board change, recording undo history and dropping any pending hint. */
function commit(s: GameState, values: Grid, notes: Uint16Array, elim: Uint16Array = s.elim): GameState {
  return {
    ...s,
    values,
    notes,
    elim,
    hint: null,
    checked: null,
    undo: [...s.undo, snapshot(s)],
    redo: [],
    solved: isSolved(values),
  }
}

/** True when cell taps apply the picked digit (as a digit, or as a note in notes mode). */
export function stamping(s: GameState): boolean {
  return s.stamp && s.activeDigit !== null
}

/** Put a digit in a cell: clears its notes and the digit from peer notes, counts a mistake if wrong. */
function placeDigit(s: GameState, cell: number, digit: number): GameState {
  const bit = 1 << (digit - 1)
  const values = s.values.slice()
  const notes = s.notes.slice()
  values[cell] = digit
  notes[cell] = 0
  for (const p of PEERS[cell]!) notes[p]! &= ~bit
  const next = commit(s, values, notes)
  return digit === s.solution[cell] ? next : { ...next, mistakes: s.mistakes + 1 }
}

function applyHint(s: GameState, hint: Hint): GameState {
  if (hint.kind === 'none') return { ...s, hint: null }
  const values = s.values.slice()
  const notes = s.notes.slice()
  const elim = s.elim.slice()
  if (hint.kind === 'mistake') {
    for (const c of hint.cells) values[c] = 0
    return commit(s, values, notes, elim)
  }
  for (const { cell, digit } of hint.step.placements) {
    const bit = 1 << (digit - 1)
    values[cell] = digit
    notes[cell] = 0
    for (const p of PEERS[cell]!) notes[p]! &= ~bit
  }
  for (const { cell, mask } of hint.step.eliminations) {
    elim[cell]! |= mask
    notes[cell]! &= ~mask
  }
  return commit(s, values, notes, elim)
}

/** Actions that do nothing while the game is paused. */
const BLOCKED_WHILE_PAUSED = new Set<Action['type']>([
  'select', 'tap', 'toggleStamp', 'move', 'toggleNotes', 'digit', 'erase', 'undo', 'redo', 'hint', 'dismissHint', 'check', 'autoNotes', 'reveal',
])

/** True when two states differ only in the clock (so the board need not be redrawn). */
export function onlyClockChanged(a: GameState, b: GameState): boolean {
  return (
    a !== b &&
    a.values === b.values &&
    a.notes === b.notes &&
    a.elim === b.elim &&
    a.selected === b.selected &&
    a.notesMode === b.notesMode &&
    a.stamp === b.stamp &&
    a.activeDigit === b.activeDigit &&
    a.hint === b.hint &&
    a.checked === b.checked &&
    a.paused === b.paused &&
    a.mistakes === b.mistakes &&
    a.undo === b.undo &&
    a.redo === b.redo &&
    a.solved === b.solved &&
    a.givens === b.givens
  )
}

/** Cells holding a digit that differs from the solution. */
export function wrongCells(s: Pick<GameState, 'givens' | 'values' | 'solution'>): number[] {
  const out: number[] = []
  for (let i = 0; i < CELLS; i++) {
    if (s.givens[i] === 0 && s.values[i] !== 0 && s.values[i] !== s.solution[i]) out.push(i)
  }
  return out
}

/** Pure reducer. Returns the same object when an action changes nothing. */
export function reduce(s: GameState, a: Action): GameState {
  if (s.paused && BLOCKED_WHILE_PAUSED.has(a.type)) return s
  switch (a.type) {
    case 'new':
      return { ...newGameState(a.givens, a.solution), stamp: s.stamp }

    case 'select':
      return a.cell === s.selected ? s : { ...s, selected: a.cell }

    case 'tap': {
      const picked = a.cell !== s.selected ? { ...s, selected: a.cell } : s
      const cell = a.cell
      if (!stamping(s) || s.solved || s.givens[cell] !== 0) return picked
      const digit = s.activeDigit!
      if (s.notesMode) {
        if (s.values[cell] !== 0) return picked
        const notes = s.notes.slice()
        notes[cell]! ^= 1 << (digit - 1)
        return { ...commit(s, s.values, notes), selected: cell }
      }
      if (s.values[cell] === digit) {
        // Tapping a cell that already has the picked digit takes it back out.
        const values = s.values.slice()
        values[cell] = 0
        return { ...commit(s, values, s.notes.slice()), selected: cell }
      }
      return { ...placeDigit(s, cell, digit), selected: cell }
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
      return { ...s, notesMode: !s.notesMode } // the picked digit stays picked

    case 'digit': {
      if (s.stamp) return { ...s, activeDigit: s.activeDigit === a.digit ? null : a.digit }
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
      return placeDigit(s, cell, a.digit)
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
        hint: null,
        checked: null,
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
        hint: null,
        checked: null,
        undo: [...s.undo, snapshot(s)],
        redo: s.redo.slice(0, -1),
        solved: isSolved(next.values),
      }
    }

    case 'hint':
      if (s.solved) return s
      return s.hint ? applyHint(s, s.hint) : { ...s, hint: computeHint(s) }

    case 'dismissHint':
      return s.hint ? { ...s, hint: null } : s

    case 'check':
      return s.solved ? s : { ...s, checked: wrongCells(s), hint: null }

    case 'autoNotes': {
      if (s.solved) return s
      const notes = Uint16Array.from(createBoard(s.values, s.elim).cand)
      return notes.every((m, i) => m === s.notes[i]) ? s : commit(s, s.values, notes)
    }

    case 'reveal':
      if (s.solved) return s
      return {
        ...s,
        values: s.solution.slice(),
        notes: new Uint16Array(CELLS),
        hint: null,
        checked: null,
        undo: [...s.undo, snapshot(s)],
        redo: [],
        revealed: true,
        solved: true,
      }

    case 'tick':
      if (s.paused || s.solved) return s
      return { ...s, elapsedMs: s.elapsedMs + Math.min(Math.max(a.ms, 0), 2000) }

    case 'pause':
      return s.paused || s.solved ? s : { ...s, paused: true, hint: null }

    case 'resume':
      return s.paused ? { ...s, paused: false } : s

    case 'load':
      return a.state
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
