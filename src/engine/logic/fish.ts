import { POPCOUNT, UNITS } from '../grid'
import { cellList, linesText, listText } from './common'
import type { Elimination, Step, Technique, TechniqueId, Tier } from './types'

/**
 * Basic fish (X-Wing = 2, Swordfish = 3): a digit confined to the same `size` cross lines in `size`
 * base lines. Each base line needs the digit once, so the digit fills those cross lines and
 * nowhere else in them. Rows as base then columns as base.
 */
function fish(size: 2 | 3, id: TechniqueId, name: string, tier: Tier): Technique {
  return {
    id,
    name,
    tier,
    find({ cand }) {
      for (const kind of ['row', 'column'] as const) {
        const cross = kind === 'row' ? 'column' : 'row'
        const cellAt = (base: number, along: number) => (kind === 'row' ? base * 9 + along : along * 9 + base)
        for (let d = 1; d <= 9; d++) {
          const bit = 1 << (d - 1)
          const pos = new Uint16Array(9)
          const eligible: number[] = []
          for (let i = 0; i < 9; i++) {
            for (let j = 0; j < 9; j++) if (cand[cellAt(i, j)]! & bit) pos[i]! |= 1 << j
            const n = POPCOUNT[pos[i]!]!
            if (n >= 2 && n <= size) eligible.push(i)
          }
          const chosen: number[] = []
          let found = null as Step | null
          const pick = (from: number, union: number): void => {
            if (chosen.length === size) {
              if (POPCOUNT[union] !== size) return
              const covers: number[] = []
              for (let j = 0; j < 9; j++) if (union & (1 << j)) covers.push(j)
              const eliminations: Elimination[] = []
              for (const j of covers) {
                for (let i = 0; i < 9; i++) {
                  const c = cellAt(i, j)
                  if (!chosen.includes(i) && cand[c]! & bit) eliminations.push({ cell: c, mask: bit })
                }
              }
              if (eliminations.length === 0) return
              const pattern: number[] = []
              for (const i of chosen) for (const j of covers) if (pos[i]! & (1 << j)) pattern.push(cellAt(i, j))
              const region: number[] = []
              for (const j of covers) region.push(...UNITS[kind === 'row' ? 9 + j : j]!)
              const crossText = linesText(cross, covers)
              found = {
                technique: id,
                name,
                tier,
                placements: [],
                eliminations,
                pattern,
                region,
                targets: eliminations.map((e) => e.cell),
                digits: [d],
                explanation:
                  `In ${linesText(kind, chosen)}, ${d} can only go in ${crossText} (${cellList(pattern)}). ` +
                  `Each of those ${size} ${kind}s needs a ${d}, so between them they use up all of ${crossText}. ` +
                  `No other cell in ${listText(covers.map((j) => `${cross} ${j + 1}`), 'or')} can be ${d}: removes ${d} from ${cellList(eliminations.map((e) => e.cell))}.`,
              }
              return
            }
            for (let k = from; k < eligible.length; k++) {
              const merged = union | pos[eligible[k]!]!
              if (POPCOUNT[merged]! > size) continue
              chosen.push(eligible[k]!)
              pick(k + 1, merged)
              chosen.pop()
              if (found) return
            }
          }
          pick(0, 0)
          if (found) return found
        }
      }
      return null
    },
  }
}

export const xWing = fish(2, 'x-wing', 'X-Wing', 3)
export const swordfish = fish(3, 'swordfish', 'Swordfish', 4)
