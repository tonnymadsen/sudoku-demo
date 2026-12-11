import { POPCOUNT, UNITS } from '../grid'
import { digitsOfMask, unitName } from './board'
import { cellList, digitList, removalsByCell, removalsByDigit } from './common'
import type { Elimination, Step, Technique, TechniqueId, Tier } from './types'

const SIZE_WORD = { 2: 'pair', 3: 'triple', 4: 'quad' } as const
type Size = keyof typeof SIZE_WORD

/**
 * Naked subset: `size` cells of a unit whose candidates together are only `size` digits.
 * Those digits belong to those cells, so no other cell in the unit can have them.
 */
function nakedSubset(size: Size, id: TechniqueId, tier: Tier): Technique {
  const word = SIZE_WORD[size]
  const name = `Naked ${word}`
  return {
    id,
    name,
    tier,
    find({ values, cand }) {
      for (let u = 0; u < 27; u++) {
        const unit = UNITS[u]!
        const cells: number[] = []
        for (const c of unit) {
          const n = POPCOUNT[cand[c]!]!
          if (values[c] === 0 && n >= 2 && n <= size) cells.push(c)
        }
        const chosen: number[] = []
        let found = null as Step | null
        const pick = (from: number, union: number): void => {
          if (found) return
          if (chosen.length === size) {
            if (POPCOUNT[union] !== size) return
            const eliminations: Elimination[] = []
            for (const c of unit) {
              if (!chosen.includes(c) && cand[c]! & union) eliminations.push({ cell: c, mask: cand[c]! & union })
            }
            if (eliminations.length === 0) return
            const digits = digitsOfMask(union)
            found = {
              technique: id,
              name,
              tier,
              placements: [],
              eliminations,
              pattern: [...chosen],
              region: Array.from(unit),
              targets: eliminations.map((e) => e.cell),
              digits,
              explanation:
                `${cellList(chosen)} only have ${digitList(digits)} left${size > 2 ? ' between them' : ''}. ` +
                `They must hold ${digitList(digits)} between them, so no other cell in ${unitName(u)} can be ${digitList(digits, 'or')}: ` +
                `removes ${removalsByDigit(eliminations)}.`,
            }
            return
          }
          for (let i = from; i < cells.length; i++) {
            const merged = union | cand[cells[i]!]!
            if (POPCOUNT[merged]! > size) continue
            chosen.push(cells[i]!)
            pick(i + 1, merged)
            chosen.pop()
            if (found) return
          }
        }
        pick(0, 0)
        if (found) return found
      }
      return null
    },
  }
}

/**
 * Hidden subset: `size` digits of a unit that fit only in the same `size` cells.
 * Those cells must hold exactly those digits, so every other candidate in them goes.
 */
function hiddenSubset(size: Size, id: TechniqueId, tier: Tier): Technique {
  const word = SIZE_WORD[size]
  const name = `Hidden ${word}`
  return {
    id,
    name,
    tier,
    find({ cand }) {
      for (let u = 0; u < 27; u++) {
        const unit = UNITS[u]!
        // positions[d] = bitmask of positions (0-8 within the unit) where digit d is still a candidate
        const positions = new Uint16Array(10)
        for (let p = 0; p < 9; p++) {
          for (let m = cand[unit[p]!]!; m; m &= m - 1) positions[32 - Math.clz32(m & -m)]! |= 1 << p
        }
        const digits: number[] = []
        for (let d = 1; d <= 9; d++) {
          const n = POPCOUNT[positions[d]!]!
          if (n >= 2 && n <= size) digits.push(d)
        }
        const chosen: number[] = []
        let found = null as Step | null
        const pick = (from: number, union: number): void => {
          if (found) return
          if (chosen.length === size) {
            if (POPCOUNT[union] !== size) return
            const keep = chosen.reduce((m, d) => m | (1 << (d - 1)), 0)
            const cells: number[] = []
            for (let p = 0; p < 9; p++) if (union & (1 << p)) cells.push(unit[p]!)
            const eliminations: Elimination[] = []
            for (const c of cells) if (cand[c]! & ~keep) eliminations.push({ cell: c, mask: cand[c]! & ~keep })
            if (eliminations.length === 0) return
            found = {
              technique: id,
              name,
              tier,
              placements: [],
              eliminations,
              pattern: cells,
              region: Array.from(unit),
              targets: eliminations.map((e) => e.cell),
              digits: [...chosen],
              explanation:
                `In ${unitName(u)}, ${digitList(chosen)} only fit ${cellList(cells)}. ` +
                `Those cells must hold ${digitList(chosen)}, so all their other candidates are removed: ` +
                `removes ${removalsByCell(eliminations)}.`,
            }
            return
          }
          for (let i = from; i < digits.length; i++) {
            const merged = union | positions[digits[i]!]!
            if (POPCOUNT[merged]! > size) continue
            chosen.push(digits[i]!)
            pick(i + 1, merged)
            chosen.pop()
            if (found) return
          }
        }
        pick(0, 0)
        if (found) return found
      }
      return null
    },
  }
}

export const nakedPair = nakedSubset(2, 'naked-pair', 2)
export const hiddenPair = hiddenSubset(2, 'hidden-pair', 2)
export const nakedTriple = nakedSubset(3, 'naked-triple', 3)
export const hiddenTriple = hiddenSubset(3, 'hidden-triple', 3)
export const nakedQuad = nakedSubset(4, 'naked-quad', 3)
export const hiddenQuad = hiddenSubset(4, 'hidden-quad', 3)
