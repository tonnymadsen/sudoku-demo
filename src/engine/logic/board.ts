import { ALL, BOX, CELLS, COL, PEERS, ROW, digitOfBit } from '../grid'
import type { Board, Step } from './types'

/**
 * Candidates for every empty cell: digits not seen in its row, column or box,
 * minus anything in `eliminated` (masks removed earlier by applied deductions).
 */
export function createBoard(values: ArrayLike<number>, eliminated?: Uint16Array): Board {
  const rows = new Uint16Array(9)
  const cols = new Uint16Array(9)
  const boxes = new Uint16Array(9)
  const vals = new Uint8Array(CELLS)
  for (let i = 0; i < CELLS; i++) {
    const d = values[i]!
    vals[i] = d
    if (d === 0) continue
    const bit = 1 << (d - 1)
    rows[ROW[i]!]! |= bit
    cols[COL[i]!]! |= bit
    boxes[BOX[i]!]! |= bit
  }
  const cand = new Uint16Array(CELLS)
  for (let i = 0; i < CELLS; i++) {
    if (vals[i] !== 0) continue
    const seen = rows[ROW[i]!]! | cols[COL[i]!]! | boxes[BOX[i]!]!
    cand[i] = ALL & ~seen & ~(eliminated ? eliminated[i]! : 0)
  }
  return { values: vals, cand }
}

/** Mutates the board with a step's placements and eliminations. */
export function applyStep(board: Board, step: Step): void {
  for (const { cell, digit } of step.placements) {
    const bit = 1 << (digit - 1)
    board.values[cell] = digit
    board.cand[cell] = 0
    for (const p of PEERS[cell]!) board.cand[p]! &= ~bit
  }
  for (const { cell, mask } of step.eliminations) board.cand[cell]! &= ~mask
}

export function digitsOfMask(mask: number): number[] {
  const out: number[] = []
  for (let m = mask; m; m &= m - 1) out.push(digitOfBit(m & -m))
  return out
}

/** "r3c7" style name, 1-based. */
export function cellName(cell: number): string {
  return `r${ROW[cell]! + 1}c${COL[cell]! + 1}`
}

/** Unit index (0-8 rows, 9-17 columns, 18-26 boxes) as words. */
export function unitName(unit: number): string {
  if (unit < 9) return `row ${unit + 1}`
  if (unit < 18) return `column ${unit - 8}`
  return `box ${unit - 17}`
}
