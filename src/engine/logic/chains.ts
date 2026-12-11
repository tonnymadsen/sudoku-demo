import { CELLS, UNITS } from '../grid'
import { cellName } from './board'
import { cellList, sees } from './common'
import type { Technique } from './types'

/**
 * Simple colouring on one digit. Cells joined by a conjugate link (a unit where the digit fits
 * in exactly two cells) hold the digit alternately, so a linked chain splits into two colours
 * where exactly one colour is true.
 *  - Wrap: two cells of one colour see each other, so that colour is false: remove the digit from all its cells.
 *  - Trap: an uncoloured cell sees both colours, so it can't hold the digit.
 */
export const simpleColouring: Technique = {
  id: 'simple-colouring',
  name: 'Simple colouring',
  tier: 4,
  find({ cand }) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1)
      const links: number[][] = Array.from({ length: CELLS }, () => [])
      for (const unit of UNITS) {
        const cells: number[] = []
        for (const c of unit) if (cand[c]! & bit) cells.push(c)
        if (cells.length === 2) {
          links[cells[0]!]!.push(cells[1]!)
          links[cells[1]!]!.push(cells[0]!)
        }
      }
      const colour = new Int8Array(CELLS).fill(-1)
      for (let start = 0; start < CELLS; start++) {
        if (colour[start] !== -1 || links[start]!.length === 0) continue
        const groups: number[][] = [[], []]
        colour[start] = 0
        const queue = [start]
        for (let qi = 0; qi < queue.length; qi++) {
          const c = queue[qi]!
          groups[colour[c]!]!.push(c)
          for (const n of links[c]!) {
            if (colour[n] !== -1) continue
            colour[n] = (1 - colour[c]!) as 0 | 1
            queue.push(n)
          }
        }
        const comp = [...queue].sort((a, b) => a - b)
        const inComp = new Set(comp)
        const intro = `Look at the ${d}s: where ${d} fits in only two cells of a unit, exactly one of them is ${d}, so the linked cells alternate. Colour A: ${cellList(groups[0]!)}; colour B: ${cellList(groups[1]!)}.`

        // Wrap
        for (const k of [0, 1] as const) {
          const g = groups[k]!
          for (let i = 0; i < g.length; i++) {
            for (let j = i + 1; j < g.length; j++) {
              if (!sees(g[i]!, g[j]!)) continue
              const name = k === 0 ? 'A' : 'B'
              return {
                technique: 'simple-colouring',
                name: 'Simple colouring',
                tier: 4,
                placements: [],
                eliminations: g.map((cell) => ({ cell, mask: bit })),
                pattern: comp,
                region: [],
                targets: [...g].sort((a, b) => a - b),
                digits: [d],
                explanation:
                  `${intro} ${cellList([g[i]!, g[j]!])} are both colour ${name} and see each other, so they can't both be ${d}. ` +
                  `Colour ${name} is therefore false and colour ${k === 0 ? 'B' : 'A'} is true: removes ${d} from ${cellList(g)}.`,
              }
            }
          }
        }

        // Trap
        const trapped: number[] = []
        let witness: [number, number] | null = null
        for (let c = 0; c < CELLS; c++) {
          if (inComp.has(c) || !(cand[c]! & bit)) continue
          const a = groups[0]!.find((x) => sees(c, x))
          if (a === undefined) continue
          const b = groups[1]!.find((x) => sees(c, x))
          if (b === undefined) continue
          trapped.push(c)
          witness ??= [a, b]
        }
        if (trapped.length) {
          const [a, b] = witness!
          return {
            technique: 'simple-colouring',
            name: 'Simple colouring',
            tier: 4,
            placements: [],
            eliminations: trapped.map((cell) => ({ cell, mask: bit })),
            pattern: comp,
            region: [],
            targets: trapped,
            digits: [d],
            explanation:
              `${intro} Exactly one colour is ${d}, so whichever colour is true, a ${d} is in a colour A or colour B cell. ` +
              `${cellList(trapped)} ${trapped.length > 1 ? 'each see' : 'sees'} a colour A and a colour B cell (${cellName(trapped[0]!)} sees ${cellList([a, b])}), so ${trapped.length > 1 ? "they can't" : "it can't"} be ${d}.`,
          }
        }
      }
    }
    return null
  },
}
