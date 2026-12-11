import { LEVELS, type Level } from '../engine'
import { readJson, writeJson, type KeyValueStore } from './storage'

const KEY = 'sudoku:v1:stats'

export interface LevelStats {
  started: number
  won: number
  /** Fastest win in ms, or null. */
  bestMs: number | null
  /** Sum of winning times in ms (for the average). */
  totalMs: number
}

export type Stats = Record<Level, LevelStats>

const empty = (): LevelStats => ({ started: 0, won: 0, bestMs: null, totalMs: 0 })

export function emptyStats(): Stats {
  return Object.fromEntries(LEVELS.map((l) => [l, empty()])) as Stats
}

export function loadStats(store: KeyValueStore | null): Stats {
  const saved = readJson<Partial<Record<string, Partial<LevelStats>>>>(store, KEY)
  const stats = emptyStats()
  if (!saved) return stats
  for (const level of LEVELS) {
    const s = saved[level]
    if (!s) continue
    stats[level] = {
      started: Number(s.started) || 0,
      won: Number(s.won) || 0,
      bestMs: typeof s.bestMs === 'number' ? s.bestMs : null,
      totalMs: Number(s.totalMs) || 0,
    }
  }
  return stats
}

export function saveStats(store: KeyValueStore | null, stats: Stats): void {
  writeJson(store, KEY, stats)
}

export function recordStart(stats: Stats, level: Level): Stats {
  return { ...stats, [level]: { ...stats[level], started: stats[level].started + 1 } }
}

/** Returns the updated stats and whether this win is a new best time. */
export function recordWin(stats: Stats, level: Level, ms: number): { stats: Stats; newBest: boolean } {
  const prev = stats[level]
  const newBest = prev.bestMs === null || ms < prev.bestMs
  const next: LevelStats = {
    started: prev.started,
    won: prev.won + 1,
    bestMs: newBest ? ms : prev.bestMs,
    totalMs: prev.totalMs + ms,
  }
  return { stats: { ...stats, [level]: next }, newBest }
}

export const averageMs = (s: LevelStats): number | null => (s.won > 0 ? s.totalMs / s.won : null)
