import { POPCOUNT, digitOfBit } from '../grid'
import { cellName } from './board'
import { bitOf, cellList, commonPeers, digitList, sees } from './common'
import type { Technique } from './types'

const pairText = (mask: number): string => {
  const ds: number[] = []
  for (let d = 1; d <= 9; d++) if (mask & bitOf(d)) ds.push(d)
  return digitList(ds, 'or')
}

/**
 * Y-Wing (XY-Wing): pivot {A,B} sees pincers {A,C} and {B,C}. Whatever the pivot is, one pincer
 * ends up as C, so any cell seeing both pincers cannot be C.
 */
export const yWing: Technique = {
  id: 'y-wing',
  name: 'Y-Wing',
  tier: 3,
  find({ values, cand }) {
    for (let p = 0; p < 81; p++) {
      if (values[p] !== 0 || POPCOUNT[cand[p]!] !== 2) continue
      const pm = cand[p]!
      const pincers: number[] = []
      for (let q = 0; q < 81; q++) {
        if (q !== p && values[q] === 0 && POPCOUNT[cand[q]!] === 2 && sees(p, q) && POPCOUNT[cand[q]! & pm] === 1) {
          pincers.push(q)
        }
      }
      for (let i = 0; i < pincers.length; i++) {
        for (let j = i + 1; j < pincers.length; j++) {
          const q1 = pincers[i]!
          const q2 = pincers[j]!
          const shared1 = cand[q1]! & pm
          const shared2 = cand[q2]! & pm
          const c1 = cand[q1]! & ~pm
          if (shared1 === shared2 || c1 !== (cand[q2]! & ~pm)) continue
          const targets = commonPeers(cand, [q1, q2], c1)
          if (targets.length === 0) continue
          const a = digitOfBit(shared1)
          const b = digitOfBit(shared2)
          const c = digitOfBit(c1)
          return {
            technique: 'y-wing',
            name: 'Y-Wing',
            tier: 3,
            placements: [],
            eliminations: targets.map((cell) => ({ cell, mask: c1 })),
            pattern: [p, q1, q2],
            region: [],
            targets,
            digits: [c],
            explanation:
              `Pivot ${cellName(p)} is ${a} or ${b}; ${cellName(q1)} is ${a} or ${c}; ${cellName(q2)} is ${b} or ${c}, and both see the pivot. ` +
              `If the pivot is ${a}, ${cellName(q1)} must be ${c}; if the pivot is ${b}, ${cellName(q2)} must be ${c}. ` +
              `Either way one of them is ${c}, so ${cellList(targets)}, which see both, can't be ${c}.`,
          }
        }
      }
    }
    return null
  },
}

/**
 * XYZ-Wing: pivot {X,Y,Z} sees pincers {X,Z} and {Y,Z}. Z is in the pivot or one of the pincers,
 * so any cell seeing all three cannot be Z.
 */
export const xyzWing: Technique = {
  id: 'xyz-wing',
  name: 'XYZ-Wing',
  tier: 4,
  find({ values, cand }) {
    for (let p = 0; p < 81; p++) {
      if (values[p] !== 0 || POPCOUNT[cand[p]!] !== 3) continue
      const pm = cand[p]!
      const pincers: number[] = []
      for (let q = 0; q < 81; q++) {
        if (q !== p && values[q] === 0 && POPCOUNT[cand[q]!] === 2 && (cand[q]! & ~pm) === 0 && sees(p, q)) pincers.push(q)
      }
      for (let i = 0; i < pincers.length; i++) {
        for (let j = i + 1; j < pincers.length; j++) {
          const q1 = pincers[i]!
          const q2 = pincers[j]!
          if ((cand[q1]! | cand[q2]!) !== pm || cand[q1] === cand[q2]) continue
          const zBit = cand[q1]! & cand[q2]!
          const targets = commonPeers(cand, [p, q1, q2], zBit)
          if (targets.length === 0) continue
          const z = digitOfBit(zBit)
          return {
            technique: 'xyz-wing',
            name: 'XYZ-Wing',
            tier: 4,
            placements: [],
            eliminations: targets.map((cell) => ({ cell, mask: zBit })),
            pattern: [p, q1, q2],
            region: [],
            targets,
            digits: [z],
            explanation:
              `Pivot ${cellName(p)} is ${pairText(pm)}; ${cellName(q1)} is ${pairText(cand[q1]!)}; ${cellName(q2)} is ${pairText(cand[q2]!)}, and both see the pivot. ` +
              `If the pivot is ${z}, that's one ${z}. If it is another digit, that digit is removed from the pincer that has it, which forces that pincer to be ${z}. ` +
              `So ${z} is always in one of these three cells, and ${cellList(targets)}, which see all three, can't be ${z}.`,
          }
        }
      }
    }
    return null
  },
}
