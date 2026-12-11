import { applyStep, createBoard } from './board'
import { simpleColouring } from './chains'
import { swordfish, xWing } from './fish'
import { boxLine, pointing } from './intersections'
import { hiddenSingle, nakedSingle } from './singles'
import { hiddenPair, hiddenQuad, hiddenTriple, nakedPair, nakedQuad, nakedTriple } from './subsets'
import { uniqueRectangle } from './uniqueness'
import { xyzWing, yWing } from './wings'
import type { Step, Tier, Technique } from './types'

export * from './types'
export { boxLine, pointing } from './intersections'
export { hiddenSingle, nakedSingle } from './singles'
export { hiddenPair, hiddenQuad, hiddenTriple, nakedPair, nakedQuad, nakedTriple } from './subsets'
export { swordfish, xWing } from './fish'
export { xyzWing, yWing } from './wings'
export { simpleColouring } from './chains'
export { uniqueRectangle } from './uniqueness'
export { applyStep, cellName, createBoard, digitsOfMask, unitName } from './board'

/** Cheapest first. After every successful step the search restarts from the top. */
export const TECHNIQUES: readonly Technique[] = [
  nakedSingle,
  hiddenSingle,
  pointing,
  boxLine,
  nakedPair,
  hiddenPair,
  nakedTriple,
  hiddenTriple,
  xWing,
  yWing,
  nakedQuad,
  hiddenQuad,
  xyzWing,
  swordfish,
  simpleColouring,
  uniqueRectangle,
]

/** Hardest tier any technique belongs to. */
export const HARDEST_TIER: Tier = 4

export interface LogicResult {
  solved: boolean
  steps: Step[]
  /** Hardest tier used (0 when no step was needed). */
  maxTier: number
}

/** Solve with human techniques only, using nothing above `maxTier`. */
export function solveLogically(values: ArrayLike<number>, maxTier: Tier = HARDEST_TIER): LogicResult {
  const board = createBoard(values)
  const techniques = TECHNIQUES.filter((t) => t.tier <= maxTier)
  const steps: Step[] = []
  let hardest = 0
  let empties = 0
  for (let i = 0; i < 81; i++) if (board.values[i] === 0) empties++

  outer: while (empties > 0) {
    for (const t of techniques) {
      const step = t.find(board)
      if (!step) continue
      applyStep(board, step)
      empties -= step.placements.length
      steps.push(step)
      if (step.tier > hardest) hardest = step.tier
      continue outer
    }
    break
  }
  return { solved: empties === 0, steps, maxTier: hardest }
}
