/**
 * Grid geometry and encodings.
 *
 * A grid is a Uint8Array(81): index = row * 9 + col, value 0 = empty, 1-9 = digit.
 * A candidate mask is a 9-bit integer: bit (d - 1) set = digit d possible.
 */
export type Grid = Uint8Array

export const SIZE = 9
export const CELLS = 81
/** Mask with all nine digits possible. */
export const ALL = 0x1ff

export const ROW = new Uint8Array(CELLS)
export const COL = new Uint8Array(CELLS)
export const BOX = new Uint8Array(CELLS)
for (let i = 0; i < CELLS; i++) {
  ROW[i] = Math.floor(i / 9)
  COL[i] = i % 9
  BOX[i] = Math.floor(ROW[i]! / 3) * 3 + Math.floor(COL[i]! / 3)
}

/** 27 units: rows 0-8, columns 9-17, boxes 18-26. Each lists its nine cell indices. */
export const UNITS: readonly Uint8Array[] = (() => {
  const units: Uint8Array[] = Array.from({ length: 27 }, () => new Uint8Array(9))
  const fill = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  for (let i = 0; i < CELLS; i++) {
    for (const u of [ROW[i]!, 9 + COL[i]!, 18 + BOX[i]!]) {
      units[u]![fill[u]!++] = i
    }
  }
  return units
})()

/** The 20 distinct cells sharing a row, column or box with each cell. */
export const PEERS: readonly Uint8Array[] = (() => {
  const peers: Uint8Array[] = []
  for (let i = 0; i < CELLS; i++) {
    const set = new Set<number>()
    for (const u of [ROW[i]!, 9 + COL[i]!, 18 + BOX[i]!]) {
      for (const c of UNITS[u]!) if (c !== i) set.add(c)
    }
    peers.push(Uint8Array.from(set))
  }
  return peers
})()

/** Population count for every 9-bit mask. */
export const POPCOUNT = (() => {
  const t = new Uint8Array(512)
  for (let m = 1; m < 512; m++) t[m] = t[m >> 1]! + (m & 1)
  return t
})()

/** Digit (1-9) for a single-bit mask. */
export function digitOfBit(bit: number): number {
  return 32 - Math.clz32(bit)
}

/** Parse an 81-character string; `0` or `.` mean empty. Throws on bad input. */
export function parseGrid(text: string): Grid {
  if (text.length !== CELLS) throw new Error(`Expected ${CELLS} characters, got ${text.length}`)
  const grid = new Uint8Array(CELLS)
  for (let i = 0; i < CELLS; i++) {
    const ch = text[i]!
    if (ch === '.' || ch === '0') continue
    if (ch < '1' || ch > '9') throw new Error(`Invalid character '${ch}' at index ${i}`)
    grid[i] = ch.charCodeAt(0) - 48
  }
  return grid
}

/** Inverse of parseGrid; empty cells are written as `0`. */
export function formatGrid(grid: ArrayLike<number>): string {
  let out = ''
  for (let i = 0; i < CELLS; i++) out += grid[i]
  return out
}

/** True when no digit repeats within any unit. Empty cells are ignored. */
export function isConsistent(grid: ArrayLike<number>): boolean {
  for (const unit of UNITS) {
    let seen = 0
    for (const cell of unit) {
      const d = grid[cell]!
      if (d === 0) continue
      const bit = 1 << (d - 1)
      if (seen & bit) return false
      seen |= bit
    }
  }
  return true
}

/** True when the grid is full and valid. */
export function isSolved(grid: ArrayLike<number>): boolean {
  for (let i = 0; i < CELLS; i++) if (grid[i] === 0) return false
  return isConsistent(grid)
}
