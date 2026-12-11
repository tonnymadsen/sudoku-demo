import { bankFor, fromBank } from './bank'
import { generatePuzzle, type GeneratedPuzzle } from './generator'
import type { Rng } from './rng'
import { solveLogically, type Tier } from './logic'

/** Difficulty levels, easiest first. */
export const LEVELS = ['easy', 'medium', 'hard', 'expert'] as const
export type Level = (typeof LEVELS)[number]

export const LEVEL_LABEL: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' }

/** Hardest technique tier a level may require. */
const MAX_TIER: Record<Level, Tier> = { easy: 1, medium: 2, hard: 3, expert: 4 }

/** Clue floor per level, so even a fully minimal puzzle never gets uncomfortably sparse. */
const MIN_CLUES: Record<Level, number> = { easy: 32, medium: 26, hard: 24, expert: 22 }

/** The easiest level that can solve the puzzle by logic alone, or null if none can. */
export function gradePuzzle(puzzle: ArrayLike<number>): Level | null {
  for (const level of LEVELS) {
    const r = solveLogically(puzzle, MAX_TIER[level])
    if (r.solved) return level
  }
  return null
}

export interface GradedPuzzle extends GeneratedPuzzle {
  level: Level
}

/**
 * Dig a puzzle that logic at `level` can solve, and that actually needs that level.
 * Logic-solvable implies a unique solution. Retries until the grade matches.
 * This is the slow path: banked levels use it offline (scripts/generate-bank.ts).
 */
export function digLevel(rng: Rng, level: Level, maxAttempts = 200): GradedPuzzle {
  const maxTier = MAX_TIER[level]
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const g = generatePuzzle(rng, {
      minClues: MIN_CLUES[level],
      keep: (p) => solveLogically(p, maxTier).solved,
    })
    if (gradePuzzle(g.puzzle) === level) return { ...g, level }
  }
  throw new Error(`Could not generate a ${level} puzzle in ${maxAttempts} attempts`)
}

/** A puzzle of the level: shuffled from the bank when the level is banked, otherwise dug live. */
export function generateLevel(rng: Rng, level: Level): GradedPuzzle {
  const bank = bankFor(level)
  return bank ? { ...fromBank(rng, bank), level } : digLevel(rng, level)
}
