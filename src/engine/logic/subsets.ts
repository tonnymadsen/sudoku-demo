import { POPCOUNT, UNITS } from '../grid'
import { cellName, digitsOfMask, unitName } from './board'
import type { Elimination, Technique } from './types'

/** Naked pair: two cells in a unit share the same two candidates, so no other cell in the unit can have them. */
export const nakedPair: Technique = {
  id: 'naked-pair',
  name: 'Naked pair',
  tier: 2,
  find({ values, cand }) {
    for (let u = 0; u < 27; u++) {
      const unit = UNITS[u]!
      for (let a = 0; a < 9; a++) {
        const ca = unit[a]!
        if (values[ca] !== 0 || POPCOUNT[cand[ca]!] !== 2) continue
        for (let b = a + 1; b < 9; b++) {
          const cb = unit[b]!
          if (cand[cb] !== cand[ca]) continue
          const mask = cand[ca]!
          const eliminations: Elimination[] = []
          for (const c of unit) {
            if (c !== ca && c !== cb && cand[c]! & mask) eliminations.push({ cell: c, mask: cand[c]! & mask })
          }
          if (eliminations.length === 0) continue
          const digits = digitsOfMask(mask)
          return {
            technique: 'naked-pair',
            name: 'Naked pair',
            tier: 2,
            placements: [],
            eliminations,
            pattern: [ca, cb],
            region: Array.from(unit),
            targets: eliminations.map((e) => e.cell),
            digits,
            explanation: `Naked pair: ${cellName(ca)} and ${cellName(cb)} can only be ${digits[0]} or ${digits[1]}, so those digits can be removed from the rest of ${unitName(u)}.`,
          }
        }
      }
    }
    return null
  },
}

/** Hidden pair: two digits that fit only the same two cells of a unit; those cells can hold nothing else. */
export const hiddenPair: Technique = {
  id: 'hidden-pair',
  name: 'Hidden pair',
  tier: 2,
  find({ cand }) {
    for (let u = 0; u < 27; u++) {
      const unit = UNITS[u]!
      // positions[d] = bitmask of positions (0-8 within the unit) where digit d is still a candidate
      const positions = new Uint16Array(10)
      for (let p = 0; p < 9; p++) {
        for (let m = cand[unit[p]!]!; m; m &= m - 1) positions[32 - Math.clz32(m & -m)]! |= 1 << p
      }
      for (let d1 = 1; d1 <= 8; d1++) {
        if (POPCOUNT[positions[d1]!] !== 2) continue
        for (let d2 = d1 + 1; d2 <= 9; d2++) {
          if (positions[d2] !== positions[d1]) continue
          const keep = (1 << (d1 - 1)) | (1 << (d2 - 1))
          const cells: number[] = []
          for (let p = 0; p < 9; p++) if (positions[d1]! & (1 << p)) cells.push(unit[p]!)
          const eliminations: Elimination[] = []
          for (const c of cells) if (cand[c]! & ~keep) eliminations.push({ cell: c, mask: cand[c]! & ~keep })
          if (eliminations.length === 0) continue
          return {
            technique: 'hidden-pair',
            name: 'Hidden pair',
            tier: 2,
            placements: [],
            eliminations,
            pattern: cells,
            region: Array.from(unit),
            targets: eliminations.map((e) => e.cell),
            digits: [d1, d2],
            explanation: `Hidden pair: in ${unitName(u)}, ${d1} and ${d2} can only go in ${cellName(cells[0]!)} and ${cellName(cells[1]!)}, so every other candidate can be removed from those two cells.`,
          }
        }
      }
    }
    return null
  },
}
