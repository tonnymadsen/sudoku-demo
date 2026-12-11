import { POPCOUNT, UNITS, digitOfBit } from '../grid'
import { cellName, unitName } from './board'
import type { Technique } from './types'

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
        explanation: `Naked single: ${cellName(i)} can only be ${digit}. Every other digit is already in its row, column or box.`,
      }
    }
    return null
  },
}

// Boxes first, then rows, then columns: boxes are the easiest to scan.
const UNIT_ORDER = [...Array.from({ length: 9 }, (_, i) => 18 + i), ...Array.from({ length: 18 }, (_, i) => i)]

export const hiddenSingle: Technique = {
  id: 'hidden-single',
  name: 'Hidden single',
  tier: 1,
  find({ cand }) {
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
          explanation: `Hidden single: in ${unitName(u)}, ${d} can only go in ${cellName(found)}.`,
        }
      }
    }
    return null
  },
}
