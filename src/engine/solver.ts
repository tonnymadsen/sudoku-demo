import { ALL, BOX, CELLS, COL, PEERS, POPCOUNT, ROW, digitOfBit, type Grid } from './grid'
import type { Rng } from './rng'

/**
 * Fast backtracking solver. Candidates are 9-bit masks maintained per cell; the search
 * always branches on the empty cell with the fewest candidates (MRV), which also gives
 * naked-single propagation for free.
 */

// One candidate array per recursion depth. The search is synchronous and not re-entrant.
const STACK: Uint16Array[] = Array.from({ length: CELLS + 1 }, () => new Uint16Array(CELLS))

interface Search {
  values: Uint8Array
  limit: number
  found: number
  first: Grid | null
  rng: Rng | null
}

/** Load givens into STACK[0]. Returns the number of empty cells, or -1 if the givens conflict. */
function setup(puzzle: ArrayLike<number>, values: Uint8Array): number {
  const rows = new Uint16Array(9)
  const cols = new Uint16Array(9)
  const boxes = new Uint16Array(9)
  let empties = 0
  for (let i = 0; i < CELLS; i++) {
    const d = puzzle[i]!
    values[i] = d
    if (d === 0) {
      empties++
      continue
    }
    const bit = 1 << (d - 1)
    if (rows[ROW[i]!]! & bit || cols[COL[i]!]! & bit || boxes[BOX[i]!]! & bit) return -1
    rows[ROW[i]!]! |= bit
    cols[COL[i]!]! |= bit
    boxes[BOX[i]!]! |= bit
  }
  const cand = STACK[0]!
  for (let i = 0; i < CELLS; i++) {
    cand[i] = values[i] === 0 ? ALL & ~(rows[ROW[i]!]! | cols[COL[i]!]! | boxes[BOX[i]!]!) : 0
  }
  return empties
}

/** Returns true when the search should stop (limit reached). */
function search(s: Search, depth: number, empties: number): boolean {
  if (empties === 0) {
    s.found++
    s.first ??= s.values.slice()
    return s.found >= s.limit
  }
  const cand = STACK[depth]!
  let cell = -1
  let bestCount = 10
  for (let i = 0; i < CELLS; i++) {
    if (s.values[i] !== 0) continue
    const c = POPCOUNT[cand[i]!]!
    if (c < bestCount) {
      cell = i
      bestCount = c
      if (c <= 1) break
    }
  }
  if (bestCount === 0) return false

  const next = STACK[depth + 1]!
  const peers = PEERS[cell]!
  const mask = cand[cell]!

  const place = (digit: number): boolean => {
    const bit = 1 << (digit - 1)
    next.set(cand)
    next[cell] = 0
    for (let p = 0; p < peers.length; p++) next[peers[p]!]! &= ~bit
    s.values[cell] = digit
    return search(s, depth + 1, empties - 1)
  }

  if (s.rng) {
    const digits: number[] = []
    for (let m = mask; m; m &= m - 1) digits.push(digitOfBit(m & -m))
    s.rng.shuffle(digits)
    for (const d of digits) if (place(d)) return true
  } else {
    for (let m = mask; m; m &= m - 1) if (place(digitOfBit(m & -m))) return true
  }
  s.values[cell] = 0
  return false
}

function run(puzzle: ArrayLike<number>, limit: number, rng: Rng | null): Search {
  const s: Search = { values: new Uint8Array(CELLS), limit, found: 0, first: null, rng }
  const empties = setup(puzzle, s.values)
  if (empties >= 0) search(s, 0, empties)
  return s
}

/** Number of solutions, counting up to `limit` (default 2: enough to tell unique from not). */
export function countSolutions(puzzle: ArrayLike<number>, limit = 2): number {
  return run(puzzle, limit, null).found
}

/**
 * First solution found, or null if there is none. With `rng` the digit order is shuffled,
 * so an empty or sparse puzzle yields a random solution.
 */
export function solve(puzzle: ArrayLike<number>, rng?: Rng): Grid | null {
  return run(puzzle, 1, rng ?? null).first
}
