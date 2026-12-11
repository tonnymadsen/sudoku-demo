import { describe, expect, it } from 'vitest'
import { parseGrid } from '../../src/engine'
import { clearSavedGame, deserializeGame, loadGame, saveGame, serializeGame } from '../../src/game/persistence'
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../src/game/settings'
import { emptyStats, loadStats, recordStart, recordWin, saveStats, averageMs } from '../../src/game/stats'
import { newGameState, reduce, type Action, type GameState } from '../../src/game/state'
import type { KeyValueStore } from '../../src/game/storage'
import { formatTime } from '../../src/ui/format'

const PUZZLE = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>()
  getItem = (k: string) => this.data.get(k) ?? null
  setItem = (k: string, v: string) => void this.data.set(k, v)
  removeItem = (k: string) => void this.data.delete(k)
}

const run = (s: GameState, ...actions: Action[]) => actions.reduce(reduce, s)
const played = () =>
  run(
    newGameState(parseGrid(PUZZLE), parseGrid(SOLUTION)),
    { type: 'toggleStamp' }, // cell-first entry
    { type: 'select', cell: 2 },
    { type: 'digit', digit: 4 },
    { type: 'toggleNotes' },
    { type: 'select', cell: 3 },
    { type: 'digit', digit: 6 },
    { type: 'tick', ms: 1500 },
  )

describe('saved games', () => {
  it('round-trips everything the player did, and resumes paused', () => {
    const s = played()
    const back = deserializeGame(JSON.parse(JSON.stringify(serializeGame(s, 'medium'))))!
    expect(back.level).toBe('medium')
    expect(back.state.paused).toBe(true)
    expect(back.state.values).toEqual(s.values)
    expect(back.state.notes).toEqual(s.notes)
    expect(back.state.elapsedMs).toBe(1500)
    expect(back.state.undo).toEqual(s.undo)
    expect(back.state.notesMode).toBe(true)
    expect(back.state.stamp).toBe(false)
    expect(back.state.selected).toBe(3)
    // undo still works after a reload
    const resumed = run(back.state, { type: 'resume' }, { type: 'undo' })
    expect(resumed.notes[3]).toBe(0)
  })

  it('rejects malformed or tampered saves instead of crashing', () => {
    const good = JSON.parse(JSON.stringify(serializeGame(played(), 'easy')))
    expect(deserializeGame(null)).toBeNull()
    expect(deserializeGame({ ...good, v: 99 })).toBeNull()
    expect(deserializeGame({ ...good, level: 'impossible' })).toBeNull()
    expect(deserializeGame({ ...good, values: '1'.repeat(80) })).toBeNull()
    expect(deserializeGame({ ...good, values: '9' + good.values.slice(1) })).toBeNull() // overwrites a given
    expect(deserializeGame({ ...good, notes: [1, 2, 3] })).toBeNull()
    expect(deserializeGame({ ...good, notes: good.notes.map(() => 9999) })).toBeNull()
    expect(deserializeGame({ ...good, selected: 200 })).toBeNull()
  })

  it('save, load and clear through storage; corrupt JSON loads as nothing', () => {
    const store = new MemoryStore()
    expect(loadGame(store)).toBeNull()
    saveGame(store, played(), 'easy')
    expect(loadGame(store)?.state.values[2]).toBe(4)
    clearSavedGame(store)
    expect(loadGame(store)).toBeNull()
    store.setItem('sudoku:v1:game', '{not json')
    expect(loadGame(store)).toBeNull()
    expect(loadGame(null)).toBeNull()
  })

  it('caps the stored undo history', () => {
    let s = newGameState(parseGrid(PUZZLE), parseGrid(SOLUTION))
    s = run(s, { type: 'toggleStamp' }, { type: 'select', cell: 2 })
    for (let i = 0; i < 150; i++) s = run(s, { type: 'digit', digit: (i % 2) + 1 })
    expect(s.undo.length).toBe(150)
    expect(serializeGame(s, 'easy').undo).toHaveLength(100)
  })
})

describe('stats', () => {
  it('counts starts and wins, tracks best and average, and persists', () => {
    let st = recordStart(recordStart(emptyStats(), 'easy'), 'easy')
    let r = recordWin(st, 'easy', 90_000)
    expect(r.newBest).toBe(true)
    r = recordWin(r.stats, 'easy', 120_000)
    expect(r.newBest).toBe(false)
    r = recordWin(r.stats, 'easy', 60_000)
    expect(r.newBest).toBe(true)
    st = r.stats
    expect(st.easy).toMatchObject({ started: 2, won: 3, bestMs: 60_000 })
    expect(averageMs(st.easy)).toBe(90_000)
    expect(averageMs(st.medium)).toBeNull()
    const store = new MemoryStore()
    saveStats(store, st)
    expect(loadStats(store).easy).toEqual(st.easy)
  })

  it('tolerates junk in storage', () => {
    const store = new MemoryStore()
    store.setItem('sudoku:v1:stats', JSON.stringify({ easy: { started: 'x', bestMs: 'y' } }))
    expect(loadStats(store).easy).toEqual({ started: 0, won: 0, bestMs: null, totalMs: 0 })
  })
})

describe('settings and formatting', () => {
  it('defaults, round-trips and rejects bad values', () => {
    const store = new MemoryStore()
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS)
    saveSettings(store, { theme: 'dark', haptics: false, level: 'medium' })
    expect(loadSettings(store)).toEqual({ theme: 'dark', haptics: false, level: 'medium' })
    store.setItem('sudoku:v1:settings', JSON.stringify({ theme: 'neon', haptics: 'yes', level: 'godlike' }))
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS)
  })

  it('formats times', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(59_999)).toBe('0:59')
    expect(formatTime(61_000)).toBe('1:01')
    expect(formatTime(3_661_000)).toBe('1:01:01')
  })
})
