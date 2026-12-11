import { BOX, COL, ROW, UNITS } from '../grid'
import { unitName } from './board'
import { cellList } from './common'
import type { Elimination, Technique } from './types'

/** Cells of `from` that have digit bit in their candidates. */
function withDigit(cand: Uint16Array, unit: Uint8Array, bit: number): number[] {
  const out: number[] = []
  for (const c of unit) if (cand[c]! & bit) out.push(c)
  return out
}

function eliminate(cand: Uint16Array, cells: Iterable<number>, bit: number): Elimination[] {
  const out: Elimination[] = []
  for (const c of cells) if (cand[c]! & bit) out.push({ cell: c, mask: bit })
  return out
}

/** Pointing pair/triple: a digit confined to one line inside a box is removed from the rest of that line. */
export const pointing: Technique = {
  id: 'pointing',
  name: 'Pointing pair',
  tier: 2,
  find({ cand }) {
    for (let b = 0; b < 9; b++) {
      const box = UNITS[18 + b]!
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        const cells = withDigit(cand, box, bit)
        if (cells.length < 2) continue
        const sameRow = cells.every((c) => ROW[c] === ROW[cells[0]!])
        const sameCol = cells.every((c) => COL[c] === COL[cells[0]!])
        if (!sameRow && !sameCol) continue
        const lineUnit = sameRow ? ROW[cells[0]!]! : 9 + COL[cells[0]!]!
        const rest = Array.from(UNITS[lineUnit]!).filter((c) => BOX[c] !== b)
        const eliminations = eliminate(cand, rest, bit)
        if (eliminations.length === 0) continue
        return {
          technique: 'pointing',
          name: cells.length === 2 ? 'Pointing pair' : 'Pointing triple',
          tier: 2,
          placements: [],
          eliminations,
          pattern: cells,
          region: Array.from(box),
          targets: eliminations.map((e) => e.cell),
          digits: [d],
          explanation: `In ${unitName(18 + b)}, ${d} can only go in ${cellList(cells, 'or')}, all in ${unitName(lineUnit)}. So the ${d} of ${unitName(lineUnit)} must be in ${unitName(18 + b)}, and ${cellList(eliminations.map((e) => e.cell))} can't be ${d}.`,
        }
      }
    }
    return null
  },
}

/** Box/line reduction: a digit confined to one box inside a line is removed from the rest of that box. */
export const boxLine: Technique = {
  id: 'box-line',
  name: 'Box/line reduction',
  tier: 2,
  find({ cand }) {
    for (let u = 0; u < 18; u++) {
      const line = UNITS[u]!
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        const cells = withDigit(cand, line, bit)
        if (cells.length < 2) continue
        const b = BOX[cells[0]!]!
        if (!cells.every((c) => BOX[c] === b)) continue
        const inLine = new Set<number>(line)
        const rest = Array.from(UNITS[18 + b]!).filter((c) => !inLine.has(c))
        const eliminations = eliminate(cand, rest, bit)
        if (eliminations.length === 0) continue
        return {
          technique: 'box-line',
          name: 'Box/line reduction',
          tier: 2,
          placements: [],
          eliminations,
          pattern: cells,
          region: Array.from(line),
          targets: eliminations.map((e) => e.cell),
          digits: [d],
          explanation: `In ${unitName(u)}, ${d} can only go in ${cellList(cells, 'or')}, all in ${unitName(18 + b)}. So the ${d} of ${unitName(18 + b)} must be in ${unitName(u)}, and ${cellList(eliminations.map((e) => e.cell))} can't be ${d}.`,
        }
      }
    }
    return null
  },
}
