import { BOX, COL, POPCOUNT, ROW, UNITS, digitOfBit } from '../grid'
import { cellName, unitName } from './board'
import { bitOf, cellList, listText } from './common'
import type { Technique } from './types'

/** Why every other digit is ruled out of `cell`: group the seen digits by row, column and box. */
function nakedSingleWhy(values: Uint8Array, cand: Uint16Array, cell: number, digit: number): string {
  let listed = bitOf(digit)
  const parts: string[] = []
  const groups: [string, number][] = [
    ['row', ROW[cell]!],
    ['column', 9 + COL[cell]!],
    ['box', 18 + BOX[cell]!],
  ]
  for (const [word, unit] of groups) {
    const digits: number[] = []
    for (const c of UNITS[unit]!) {
      const d = values[c]!
      if (c !== cell && d !== 0 && !(listed & bitOf(d))) {
        digits.push(d)
        listed |= bitOf(d)
      }
    }
    if (!digits.length) continue
    digits.sort((a, b) => a - b)
    parts.push(`its ${word} ${parts.length ? 'has' : 'already has'} ${listText(digits)}`)
  }
  // Digits not seen in any unit were removed from this cell by earlier eliminations.
  const earlier: number[] = []
  for (let d = 1; d <= 9; d++) if (!(listed & bitOf(d)) && !(cand[cell]! & bitOf(d))) earlier.push(d)
  if (earlier.length) parts.push(`earlier steps removed ${listText(earlier)} from it`)
  const text =
    parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
  return `${text[0]!.toUpperCase()}${text.slice(1)}, so only ${digit} is left.`
}

export const nakedSingle: Technique = {
  id: 'naked-single',
  name: 'Naked single',
  tier: 1,
  find({ values, cand }) {
    for (let i = 0; i < 81; i++) {
      if (values[i] !== 0 || POPCOUNT[cand[i]!] !== 1) continue
      const digit = digitOfBit(cand[i]!)
      return {
        technique: 'naked-single',
        name: 'Naked single',
        tier: 1,
        placements: [{ cell: i, digit }],
        eliminations: [],
        pattern: [i],
        region: [],
        targets: [i],
        digits: [digit],
        explanation: `${cellName(i)} can only be ${digit}. ${nakedSingleWhy(values, cand, i, digit)}`,
      }
    }
    return null
  },
}

// Boxes first, then rows, then columns: boxes are the easiest to scan.
const UNIT_ORDER = [...Array.from({ length: 9 }, (_, i) => 18 + i), ...Array.from({ length: 18 }, (_, i) => i)]

/** Why each other cell of `unit` can't hold `digit`, grouped by the filled cell that blocks it. */
function hiddenSingleWhy(values: Uint8Array, unit: number, digit: number, keep: number): string {
  const filled: number[] = []
  // key "blocker|unit" -> blocked cells
  const blocked = new Map<string, number[]>()
  const unexplained: number[] = []
  for (const cell of UNITS[unit]!) {
    if (cell === keep) continue
    if (values[cell] !== 0) {
      filled.push(cell)
      continue
    }
    let found = false
    for (const u of [ROW[cell]!, 9 + COL[cell]!, 18 + BOX[cell]!]) {
      const blocker = Array.from(UNITS[u]!).find((c) => values[c] === digit)
      if (blocker === undefined) continue
      const key = `${blocker}|${u}`
      const list = blocked.get(key) ?? []
      list.push(cell)
      blocked.set(key, list)
      found = true
      break
    }
    if (!found) unexplained.push(cell)
  }
  const parts: string[] = []
  for (const [key, cells] of blocked) {
    const [blocker, u] = key.split('|').map(Number) as [number, number]
    parts.push(`${cellList(cells)} can't hold ${digit} because ${unitName(u)} already has a ${digit} (${cellName(blocker)})`)
  }
  if (unexplained.length) parts.push(`earlier steps removed ${digit} from ${cellList(unexplained)}`)
  if (filled.length) parts.push(`${cellList(filled)} ${filled.length > 1 ? 'are' : 'is'} already filled`)
  return parts.join('; ')
}

export const hiddenSingle: Technique = {
  id: 'hidden-single',
  name: 'Hidden single',
  tier: 1,
  find({ values, cand }) {
    for (const u of UNIT_ORDER) {
      const unit = UNITS[u]!
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1)
        let found = -1
        let count = 0
        for (const cell of unit) {
          if (cand[cell]! & bit && ++count === 1) found = cell
        }
        if (count !== 1) continue
        return {
          technique: 'hidden-single',
          name: 'Hidden single',
          tier: 1,
          placements: [{ cell: found, digit: d }],
          eliminations: [],
          pattern: [found],
          region: Array.from(unit),
          targets: [found],
          digits: [d],
          explanation: `In ${unitName(u)} the digit ${d} has only one place left: ${hiddenSingleWhy(values, u, d, found)}. So ${d} goes in ${cellName(found)}.`,
        }
      }
    }
    return null
  },
}
