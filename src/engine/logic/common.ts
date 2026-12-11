import { BOX, CELLS, COL, PEERS, ROW, UNITS } from '../grid'
import { cellName } from './board'
import type { Elimination } from './types'

/** SEES[a * 81 + b] = 1 when a and b are distinct cells sharing a row, column or box. */
const SEES = (() => {
  const t = new Uint8Array(CELLS * CELLS)
  for (let a = 0; a < CELLS; a++) for (const b of PEERS[a]!) t[a * CELLS + b] = 1
  return t
})()

export const sees = (a: number, b: number): boolean => SEES[a * CELLS + b] === 1

export const bitOf = (digit: number): number => 1 << (digit - 1)

/** Joins items as "a", "a and b", "a, b and c". */
export function listText(items: readonly (string | number)[], conj = 'and'): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${conj} ${items[items.length - 1]}`
}

export const cellList = (cells: readonly number[], conj = 'and'): string =>
  listText(
    [...cells].sort((a, b) => a - b).map(cellName),
    conj,
  )

export const digitList = (digits: readonly number[], conj = 'and'): string => listText(digits, conj)

/** "3 from r1c4, 7 from r1c9": the removed candidates grouped by digit. */
export function removalsByDigit(eliminations: readonly Elimination[]): string {
  const parts: string[] = []
  for (let d = 1; d <= 9; d++) {
    const cells = eliminations.filter((e) => e.mask & bitOf(d)).map((e) => e.cell)
    if (cells.length) parts.push(`${d} from ${cellList(cells)}`)
  }
  return listText(parts)
}

/** "1, 4 from r4c1 and 4 from r5c3": the removed candidates grouped by cell. */
export function removalsByCell(eliminations: readonly Elimination[]): string {
  const parts = [...eliminations]
    .sort((a, b) => a.cell - b.cell)
    .map((e) => {
      const digits: number[] = []
      for (let d = 1; d <= 9; d++) if (e.mask & bitOf(d)) digits.push(d)
      return `${listText(digits)} from ${cellName(e.cell)}`
    })
  return listText(parts)
}

/** "rows 2 and 6" / "column 3" for line indices (0-8) of the given kind. */
export function linesText(kind: 'row' | 'column', lines: readonly number[]): string {
  const nums = [...lines].sort((a, b) => a - b).map((n) => n + 1)
  return `${kind}${nums.length > 1 ? 's' : ''} ${listText(nums)}`
}

/** Cells of a unit that are still candidates for the digit bit. */
export function cellsWith(cand: Uint16Array, unit: Uint8Array, bit: number): number[] {
  const out: number[] = []
  for (const c of unit) if (cand[c]! & bit) out.push(c)
  return out
}

/** Every empty cell (not in `skip`) that has `bit` and sees all of `cells`. */
export function commonPeers(cand: Uint16Array, cells: readonly number[], bit: number): number[] {
  const out: number[] = []
  outer: for (let c = 0; c < CELLS; c++) {
    if (!(cand[c]! & bit)) continue
    for (const x of cells) if (x === c || !sees(c, x)) continue outer
    out.push(c)
  }
  return out
}

/** The units (index 0-26) that contain every one of the cells, rows first. */
export function sharedUnits(cells: readonly number[]): number[] {
  const out: number[] = []
  const first = cells[0]!
  if (cells.every((c) => ROW[c] === ROW[first])) out.push(ROW[first]!)
  if (cells.every((c) => COL[c] === COL[first])) out.push(9 + COL[first]!)
  if (cells.every((c) => BOX[c] === BOX[first])) out.push(18 + BOX[first]!)
  return out
}

export const unitCells = (unit: number): number[] => Array.from(UNITS[unit]!)
