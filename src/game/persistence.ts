import { CELLS, LEVELS, formatGrid, parseGrid, type Level } from '../engine'
import { newGameState, type GameState, type Snapshot } from './state'
import { readJson, remove, writeJson, type KeyValueStore } from './storage'

const KEY = 'sudoku:v1:game'
const VERSION = 1
/** Undo steps kept in a save. Older ones are dropped. */
const MAX_HISTORY = 100

interface SavedSnapshot {
  values: string
  notes: number[]
  elim: number[]
}

interface SavedGame {
  v: number
  level: Level
  givens: string
  solution: string
  values: string
  notes: number[]
  elim: number[]
  selected: number | null
  notesMode: boolean
  stamp: boolean
  elapsedMs: number
  mistakes: number
  undo: SavedSnapshot[]
  redo: SavedSnapshot[]
}

const packSnap = (s: Snapshot): SavedSnapshot => ({
  values: formatGrid(s.values),
  notes: Array.from(s.notes),
  elim: Array.from(s.elim),
})

function unpackSnap(s: SavedSnapshot): Snapshot {
  return { values: parseGrid(s.values), notes: toMasks(s.notes), elim: toMasks(s.elim) }
}

function toMasks(a: unknown): Uint16Array {
  if (!Array.isArray(a) || a.length !== CELLS) throw new Error('bad mask array')
  const out = new Uint16Array(CELLS)
  a.forEach((n, i) => {
    if (!Number.isInteger(n) || n < 0 || n > 0x1ff) throw new Error('bad mask')
    out[i] = n
  })
  return out
}

export function serializeGame(state: GameState, level: Level): SavedGame {
  return {
    v: VERSION,
    level,
    givens: formatGrid(state.givens),
    solution: formatGrid(state.solution),
    values: formatGrid(state.values),
    notes: Array.from(state.notes),
    elim: Array.from(state.elim),
    selected: state.selected,
    notesMode: state.notesMode,
    stamp: state.stamp,
    elapsedMs: state.elapsedMs,
    mistakes: state.mistakes,
    undo: state.undo.slice(-MAX_HISTORY).map(packSnap),
    redo: state.redo.slice(-MAX_HISTORY).map(packSnap),
  }
}

/** Rebuild a state from a save, or null if the data is malformed. Resumed games start paused. */
export function deserializeGame(data: unknown): { state: GameState; level: Level } | null {
  try {
    const d = data as SavedGame
    if (!d || d.v !== VERSION || !(LEVELS as readonly string[]).includes(d.level)) return null
    const base = newGameState(parseGrid(d.givens), parseGrid(d.solution))
    const values = parseGrid(d.values)
    for (let i = 0; i < CELLS; i++) {
      if (base.givens[i] !== 0 && values[i] !== base.givens[i]) return null
    }
    if (!Number.isFinite(d.elapsedMs) || !Number.isInteger(d.mistakes)) return null
    if (d.selected !== null && !(Number.isInteger(d.selected) && d.selected >= 0 && d.selected < CELLS)) return null
    const state: GameState = {
      ...base,
      values,
      notes: toMasks(d.notes),
      elim: toMasks(d.elim),
      selected: d.selected,
      notesMode: !!d.notesMode,
      stamp: !!d.stamp,
      elapsedMs: Math.max(0, d.elapsedMs),
      mistakes: d.mistakes,
      paused: true,
      undo: d.undo.map(unpackSnap),
      redo: d.redo.map(unpackSnap),
    }
    return { state, level: d.level }
  } catch {
    return null
  }
}

export function saveGame(store: KeyValueStore | null, state: GameState, level: Level): void {
  writeJson(store, KEY, serializeGame(state, level))
}

/** The saved unfinished game, if any. */
export function loadGame(store: KeyValueStore | null): { state: GameState; level: Level } | null {
  const data = readJson<unknown>(store, KEY)
  return data ? deserializeGame(data) : null
}

export function clearSavedGame(store: KeyValueStore | null): void {
  remove(store, KEY)
}
