import { BOX, POPCOUNT, UNITS } from '../grid'
import { cellName, unitName } from './board'
import { bitOf, cellList, commonPeers, digitList, sharedUnits } from './common'
import type { Elimination, Step, Technique } from './types'

const digitsIn = (mask: number): number[] => {
  const out: number[] = []
  for (let d = 1; d <= 9; d++) if (mask & bitOf(d)) out.push(d)
  return out
}

/**
 * Unique rectangle (types 1, 2 and 4). Four empty cells in two rows, two columns and exactly two
 * boxes that could end up as a, b / b, a would let the solver swap a and b: two solutions. Valid
 * puzzles have exactly one, so that final arrangement is forbidden. This relies on the puzzle
 * having a unique solution, which every generated puzzle has.
 */
export const uniqueRectangle: Technique = {
  id: 'unique-rectangle',
  name: 'Unique rectangle',
  tier: 4,
  find({ values, cand }) {
    for (let r1 = 0; r1 < 8; r1++) {
      for (let r2 = r1 + 1; r2 < 9; r2++) {
        for (let c1 = 0; c1 < 8; c1++) {
          for (let c2 = c1 + 1; c2 < 9; c2++) {
            const corners = [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2]
            if (corners.some((c) => values[c] !== 0)) continue
            if (new Set(corners.map((c) => BOX[c])).size !== 2) continue
            const step = checkRectangle(cand, corners)
            if (step) return step
          }
        }
      }
    }
    return null
  },
}

function checkRectangle(cand: Uint16Array, corners: number[]): Step | null {
  for (const corner of corners) {
    const m = cand[corner]!
    if (POPCOUNT[m] !== 2) continue
    const [a, b] = digitsIn(m) as [number, number]
    const exact = corners.filter((c) => cand[c] === m)
    const rectangle = `${cellList(corners)} (${a} and ${b})`
    const base = {
      technique: 'unique-rectangle' as const,
      tier: 4 as const,
      placements: [],
      pattern: corners,
      region: [],
    }

    // Type 1: three corners are exactly {a,b}; the fourth cannot be a or b.
    if (exact.length === 3) {
      const x = corners.find((c) => cand[c] !== m)!
      const removed = cand[x]! & m
      if (removed === 0) continue
      const gone = digitsIn(removed)
      return {
        ...base,
        name: 'Unique rectangle (type 1)',
        eliminations: [{ cell: x, mask: removed }],
        targets: [x],
        digits: [a, b],
        explanation:
          `${cellList(exact)} can only be ${a} or ${b}. If ${cellName(x)} were ${digitList(gone, 'or')}, the four corners ${rectangle} could swap ${a} and ${b} and the puzzle would have two solutions. ` +
          `A valid puzzle has exactly one, so ${cellName(x)} can't be ${digitList(gone, 'or')}: removes ${digitList(gone)} from ${cellName(x)}.`,
      }
    }

    // Types 2 and 4: two corners on one side are exactly {a,b} (floor), the opposite side has extras (roof).
    if (exact.length !== 2) continue
    const floor = exact
    const roof = corners.filter((c) => !floor.includes(c))
    const sameLine = floor[0]! % 9 === floor[1]! % 9 || Math.floor(floor[0]! / 9) === Math.floor(floor[1]! / 9)
    if (!sameLine) continue
    const [x, y] = roof as [number, number]

    // Type 2: both roofs hold a, b and the same single extra digit c.
    const ex = cand[x]! & ~m
    const ey = cand[y]! & ~m
    if ((cand[x]! & m) === m && (cand[y]! & m) === m && ex === ey && POPCOUNT[ex] === 1) {
      const targets = commonPeers(cand, [x, y], ex)
      if (targets.length) {
        const [c] = digitsIn(ex) as [number]
        return {
          ...base,
          name: 'Unique rectangle (type 2)',
          eliminations: targets.map((cell) => ({ cell, mask: ex })),
          targets,
          digits: [a, b, c],
          explanation:
            `${cellList(floor)} can only be ${a} or ${b}, and ${cellList(roof)} are ${a}, ${b} or ${c}. If neither of ${cellList(roof)} were ${c}, the four corners ${rectangle} could swap ${a} and ${b} and the puzzle would have two solutions. ` +
            `So one of ${cellList(roof)} is ${c}, and ${cellList(targets)}, which see both, can't be ${c}.`,
        }
      }
    }

    // Type 4: in a unit holding both roofs, one of a/b fits only the roofs, so the roofs can't take the other.
    for (const [keepDigit, dropDigit] of [
      [a, b],
      [b, a],
    ] as const) {
      const dropBit = bitOf(dropDigit)
      const eliminations: Elimination[] = roof.filter((c) => cand[c]! & dropBit).map((cell) => ({ cell, mask: dropBit }))
      if (eliminations.length === 0) continue
      for (const u of sharedUnits(roof)) {
        const holders = Array.from(UNITS[u]!).filter((c) => cand[c]! & bitOf(keepDigit))
        if (holders.length !== 2 || !holders.includes(x) || !holders.includes(y)) continue
        const cells = eliminations.map((e) => e.cell)
        return {
          ...base,
          name: 'Unique rectangle (type 4)',
          eliminations,
          targets: cells,
          digits: [a, b],
          explanation:
            `${cellList(floor)} can only be ${a} or ${b}. In ${unitName(u)}, ${keepDigit} fits only ${cellList(roof)}, so if either were ${dropDigit}, the other would have to be ${keepDigit}. Then the four corners ${rectangle} could swap ${a} and ${b} and the puzzle would have two solutions. ` +
            `So ${cellList(cells)} can't be ${dropDigit}: removes ${dropDigit} from ${cellList(cells)}.`,
        }
      }
    }
  }
  return null
}
