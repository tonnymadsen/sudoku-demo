import { TECHNIQUES, cellName, createBoard, type Step } from '../engine'
import type { GameState } from './state'

/** A pending hint: highlighted first, applied on the second request. */
export type Hint =
  | { kind: 'mistake'; cells: number[]; text: string }
  | { kind: 'step'; step: Step; text: string }
  | { kind: 'none'; text: string }

/**
 * Next hint for the position. Wrong digits come first; otherwise the cheapest logical step,
 * computed from the real board (not the player's notes) minus eliminations already applied.
 */
export function computeHint(s: Pick<GameState, 'givens' | 'values' | 'solution' | 'elim'>): Hint {
  const wrong: number[] = []
  for (let i = 0; i < 81; i++) {
    if (s.givens[i] === 0 && s.values[i] !== 0 && s.values[i] !== s.solution[i]) wrong.push(i)
  }
  if (wrong.length > 0) {
    const names = wrong.map(cellName).join(', ')
    const text =
      wrong.length === 1
        ? `${names} is wrong. It doesn't fit the solution.`
        : `${wrong.length} digits are wrong: ${names}.`
    return { kind: 'mistake', cells: wrong, text }
  }

  const board = createBoard(s.values, s.elim)
  for (const technique of TECHNIQUES) {
    const step = technique.find(board)
    if (step) return { kind: 'step', step, text: step.explanation }
  }
  return { kind: 'none', text: 'No hint available for this position.' }
}

/** Cells to highlight for a hint. */
export function hintCells(hint: Hint): { pattern: number[]; region: number[]; targets: number[] } {
  if (hint.kind === 'mistake') return { pattern: hint.cells, region: [], targets: [] }
  if (hint.kind === 'step') return { pattern: hint.step.pattern, region: hint.step.region, targets: hint.step.targets }
  return { pattern: [], region: [], targets: [] }
}
