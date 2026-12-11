import { describe, expect, it } from 'vitest'
import {
  ALL,
  CELLS,
  TECHNIQUES,
  createBoard,
  hiddenQuad,
  hiddenSingle,
  hiddenTriple,
  nakedQuad,
  nakedSingle,
  nakedTriple,
  simpleColouring,
  swordfish,
  uniqueRectangle,
  xWing,
  xyzWing,
  yWing,
  type Board,
  type Step,
  type Technique,
} from '../../src/engine'

const bit = (d: number) => 1 << (d - 1)
const mask = (...digits: number[]) => digits.reduce((m, d) => m | bit(d), 0)

/** A board with no givens and every candidate open, for hand-building patterns. */
function openBoard(): Board {
  return { values: new Uint8Array(CELLS), cand: new Uint16Array(CELLS).fill(ALL) }
}

/** Cell index from 1-based row and column, matching the names in explanations. */
const rc = (r: number, c: number) => (r - 1) * 9 + (c - 1)

const elim = (s: Step) => Object.fromEntries(s.eliminations.map((e) => [e.cell, e.mask]))
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b)

describe('tier 3 techniques on hand-built candidate patterns', () => {
  it('naked triple: three cells sharing three digits clear them from the rest of the row', () => {
    const b = openBoard()
    b.cand[0] = mask(1, 2)
    b.cand[1] = mask(2, 3)
    b.cand[2] = mask(1, 3)
    const s = nakedTriple.find(b)!
    expect(s.tier).toBe(3)
    expect(sorted(s.pattern)).toEqual([0, 1, 2])
    expect(elim(s)).toEqual({ 3: mask(1, 2, 3), 4: mask(1, 2, 3), 5: mask(1, 2, 3), 6: mask(1, 2, 3), 7: mask(1, 2, 3), 8: mask(1, 2, 3) })
    expect(s.explanation).toMatch(/r1c1/)
    expect(s.explanation).toMatch(/r1c3/)
    expect(s.explanation).toMatch(/1, 2 and 3/)
    expect(s.explanation).toMatch(/row 1/)
  })

  it('naked triple only touches the box once the rest of the row is already clear', () => {
    const b = openBoard()
    b.cand[0] = mask(1, 2)
    b.cand[1] = mask(2, 3)
    b.cand[2] = mask(1, 3)
    for (let c = 3; c < 9; c++) b.cand[c]! &= ~mask(1, 2, 3)
    // box 1 is still open to the triple's digits, so only the box can change
    const s = nakedTriple.find(b)!
    expect(s.targets.every((c) => c >= 9 && c <= 20)).toBe(true)
  })

  it('hidden triple: three digits confined to three cells strip those cells of everything else', () => {
    const b = openBoard()
    for (let c = 3; c < 9; c++) b.cand[c]! &= ~mask(1, 2, 3)
    const s = hiddenTriple.find(b)!
    expect(s.tier).toBe(3)
    expect(sorted(s.pattern)).toEqual([0, 1, 2])
    expect(elim(s)).toEqual({ 0: ALL & ~mask(1, 2, 3), 1: ALL & ~mask(1, 2, 3), 2: ALL & ~mask(1, 2, 3) })
    expect(s.explanation).toMatch(/1, 2 and 3/)
    expect(s.explanation).toMatch(/r1c1, r1c2 and r1c3/)
  })

  it('naked quad: four cells covering four digits', () => {
    const b = openBoard()
    b.cand[0] = mask(1, 2)
    b.cand[1] = mask(2, 3)
    b.cand[2] = mask(3, 4)
    b.cand[3] = mask(4, 1)
    const s = nakedQuad.find(b)!
    expect(s.tier).toBe(3)
    expect(sorted(s.pattern)).toEqual([0, 1, 2, 3])
    expect(sorted(s.targets)).toEqual([4, 5, 6, 7, 8])
    expect(s.eliminations.every((e) => e.mask === mask(1, 2, 3, 4))).toBe(true)
    expect(s.explanation).toMatch(/1, 2, 3 and 4/)
  })

  it('hidden quad: four digits confined to four cells', () => {
    const b = openBoard()
    for (let c = 4; c < 9; c++) b.cand[c]! &= ~mask(1, 2, 3, 4)
    const s = hiddenQuad.find(b)!
    expect(sorted(s.pattern)).toEqual([0, 1, 2, 3])
    expect(s.eliminations.every((e) => e.mask === mask(5, 6, 7, 8, 9))).toBe(true)
    expect(s.digits).toEqual([1, 2, 3, 4])
  })

  it('X-Wing: a digit in two columns of two rows is removed from the rest of those columns', () => {
    const b = openBoard()
    for (const r of [1, 5]) for (let c = 1; c <= 9; c++) if (c !== 2 && c !== 6) b.cand[rc(r, c)]! &= ~bit(5)
    const s = xWing.find(b)!
    expect(s.tier).toBe(3)
    expect(sorted(s.pattern)).toEqual(sorted([rc(1, 2), rc(1, 6), rc(5, 2), rc(5, 6)]))
    const expected: number[] = []
    for (let r = 1; r <= 9; r++) if (r !== 1 && r !== 5) expected.push(rc(r, 2), rc(r, 6))
    expect(sorted(s.targets)).toEqual(sorted(expected))
    expect(s.eliminations.every((e) => e.mask === bit(5))).toBe(true)
    expect(s.explanation).toMatch(/rows 1 and 5/)
    expect(s.explanation).toMatch(/columns 2 and 6/)
    expect(s.explanation).toMatch(/\b5\b/)
    expect(s.explanation).toMatch(/r1c2/)
  })

  it('X-Wing also works with columns as the base', () => {
    const b = openBoard()
    for (const c of [3, 8]) for (let r = 1; r <= 9; r++) if (r !== 4 && r !== 9) b.cand[rc(r, c)]! &= ~bit(2)
    const s = xWing.find(b)!
    expect(sorted(s.pattern)).toEqual(sorted([rc(4, 3), rc(4, 8), rc(9, 3), rc(9, 8)]))
    expect(s.explanation).toMatch(/columns 3 and 8/)
    expect(s.explanation).toMatch(/rows 4 and 9/)
    expect(s.eliminations).toHaveLength(14)
  })

  it('Y-Wing: pincers {A,C} and {B,C} of pivot {A,B} clear C from cells seeing both', () => {
    const b = openBoard()
    b.cand[rc(1, 1)] = mask(1, 2) // pivot
    b.cand[rc(1, 5)] = mask(1, 3) // pincer, same row
    b.cand[rc(5, 1)] = mask(2, 3) // pincer, same column
    const s = yWing.find(b)!
    expect(s.tier).toBe(3)
    expect(s.pattern).toEqual([rc(1, 1), rc(1, 5), rc(5, 1)])
    expect(elim(s)).toEqual({ [rc(5, 5)]: bit(3) })
    for (const name of ['r1c1', 'r1c5', 'r5c1', 'r5c5']) expect(s.explanation).toContain(name)
    expect(s.explanation).toMatch(/\b3\b/)
  })

  it('Y-Wing needs two different shared digits', () => {
    const b = openBoard()
    b.cand[rc(1, 1)] = mask(1, 2)
    b.cand[rc(1, 5)] = mask(1, 3)
    b.cand[rc(5, 1)] = mask(1, 3)
    expect(yWing.find(b)).toBeNull()
  })
})

describe('tier 4 techniques on hand-built candidate patterns', () => {
  it('Swordfish: a digit in three columns of three rows is removed from the rest of those columns', () => {
    const b = openBoard()
    const allowed: Record<number, number[]> = { 1: [1, 4], 4: [4, 7], 7: [1, 7] }
    for (const [r, cols] of Object.entries(allowed)) {
      for (let c = 1; c <= 9; c++) if (!cols.includes(c)) b.cand[rc(Number(r), c)]! &= ~bit(7)
    }
    const s = swordfish.find(b)!
    expect(s.tier).toBe(4)
    expect(s.pattern).toHaveLength(6)
    expect(s.eliminations).toHaveLength(18) // 6 other rows x 3 columns
    expect(s.eliminations.every((e) => e.mask === bit(7))).toBe(true)
    expect(s.explanation).toMatch(/rows 1, 4 and 7/)
    expect(s.explanation).toMatch(/columns 1, 4 and 7/)
  })

  it('XYZ-Wing: pivot {X,Y,Z} with pincers {X,Z} and {Y,Z} clears Z from cells seeing all three', () => {
    const b = openBoard()
    b.cand[rc(1, 1)] = mask(1, 2, 3) // pivot
    b.cand[rc(1, 2)] = mask(1, 3)
    b.cand[rc(2, 1)] = mask(2, 3)
    const s = xyzWing.find(b)!
    expect(s.tier).toBe(4)
    expect(s.pattern).toEqual([rc(1, 1), rc(1, 2), rc(2, 1)])
    expect(sorted(s.targets)).toEqual(sorted([rc(1, 3), rc(2, 2), rc(2, 3), rc(3, 1), rc(3, 2), rc(3, 3)]))
    expect(s.eliminations.every((e) => e.mask === bit(3))).toBe(true)
    for (const name of ['r1c1', 'r1c2', 'r2c1']) expect(s.explanation).toContain(name)
    expect(s.explanation).toMatch(/\b3\b/)
  })

  /** Digit 4 only where listed; every other digit open everywhere. */
  function fourOnly(cells: number[]): Board {
    const b = openBoard()
    for (let i = 0; i < CELLS; i++) b.cand[i]! &= ~bit(4)
    for (const c of cells) b.cand[c]! |= bit(4)
    return b
  }

  it('simple colouring, wrap: two cells of one colour that see each other make that colour false', () => {
    // 4 links: r1c1-r1c2 (row 1) and r1c2-r2c2 (column 2); r1c1 and r2c2 share box 1 (three 4s there, so no link).
    const b = fourOnly([rc(1, 1), rc(1, 2), rc(2, 2)])
    const s = simpleColouring.find(b)!
    expect(s.tier).toBe(4)
    expect(elim(s)).toEqual({ [rc(1, 1)]: bit(4), [rc(2, 2)]: bit(4) })
    expect(s.explanation).toContain('r1c1')
    expect(s.explanation).toContain('r2c2')
    expect(s.explanation).toContain('r1c2')
    expect(s.explanation).toMatch(/\b4s?\b/)
  })

  it('simple colouring, trap: a cell seeing both colours cannot hold the digit', () => {
    // chain r1c1 - r1c5 - r5c5 - r5c1 (A,B,A,B); r8c1 sees r1c1 and r5c1 along column 1.
    const b = fourOnly([rc(1, 1), rc(1, 5), rc(5, 5), rc(5, 1), rc(8, 1)])
    const s = simpleColouring.find(b)!
    expect(elim(s)).toEqual({ [rc(8, 1)]: bit(4) })
    expect(s.explanation).toContain('r8c1')
    expect(s.explanation).toMatch(/colour A/)
    expect(s.explanation).toMatch(/colour B/)
  })

  it('simple colouring: a cell trapped by a chain that is not the first one found', () => {
    // First chain lives in rows 1-2 (links r1c1-r1c4 and r1c4-r2c4... kept apart from the second);
    // the trapped cell sits next to the second chain and is coloured in none.
    const b = fourOnly([rc(1, 1), rc(1, 5), rc(5, 5), rc(5, 1), rc(8, 1), rc(9, 9), rc(9, 8)])
    const s = simpleColouring.find(b)!
    expect(s.eliminations.map((e) => e.cell)).toEqual([rc(8, 1)])
  })

  it('unique rectangle type 1: the fourth corner cannot be either digit', () => {
    const b = openBoard()
    // corners r1c1, r1c4, r2c1, r2c4 span boxes 1 and 2
    b.cand[rc(1, 1)] = mask(1, 2)
    b.cand[rc(1, 4)] = mask(1, 2)
    b.cand[rc(2, 1)] = mask(1, 2)
    b.cand[rc(2, 4)] = mask(1, 2, 5)
    const s = uniqueRectangle.find(b)!
    expect(s.tier).toBe(4)
    expect(elim(s)).toEqual({ [rc(2, 4)]: mask(1, 2) })
    for (const name of ['r1c1', 'r1c4', 'r2c1', 'r2c4']) expect(s.explanation).toContain(name)
    expect(s.explanation).toMatch(/two solutions/)
    expect(s.explanation).toMatch(/\b1\b/)
    expect(s.explanation).toMatch(/\b2\b/)
  })

  it('unique rectangle type 2: roofs sharing an extra digit clear it from cells seeing both', () => {
    const b = openBoard()
    b.cand[rc(1, 1)] = mask(1, 2)
    b.cand[rc(1, 4)] = mask(1, 2)
    b.cand[rc(2, 1)] = mask(1, 2, 5)
    b.cand[rc(2, 4)] = mask(1, 2, 5)
    const s = uniqueRectangle.find(b)!
    expect(s.name).toMatch(/type 2/)
    const expected = [2, 3, 5, 6, 7, 8, 9].map((c) => rc(2, c))
    expect(sorted(s.targets)).toEqual(sorted(expected))
    expect(s.eliminations.every((e) => e.mask === bit(5))).toBe(true)
    expect(s.explanation).toContain('r2c1')
    expect(s.explanation).toContain('r2c4')
  })

  it('unique rectangle type 4: a digit locked to the roofs removes the other digit from them', () => {
    const b = openBoard()
    b.cand[rc(1, 1)] = mask(1, 2)
    b.cand[rc(1, 4)] = mask(1, 2)
    b.cand[rc(2, 1)] = mask(1, 2, 5)
    b.cand[rc(2, 4)] = mask(1, 2, 6)
    for (let c = 1; c <= 9; c++) if (c !== 1 && c !== 4) b.cand[rc(2, c)]! &= ~bit(1)
    const s = uniqueRectangle.find(b)!
    expect(s.name).toMatch(/type 4/)
    expect(elim(s)).toEqual({ [rc(2, 1)]: bit(2), [rc(2, 4)]: bit(2) })
  })

  it('unique rectangle needs the corners in exactly two boxes', () => {
    const b = openBoard()
    // r1c1, r1c4, r4c1, r4c4 sit in four boxes
    b.cand[rc(1, 1)] = mask(1, 2)
    b.cand[rc(1, 4)] = mask(1, 2)
    b.cand[rc(4, 1)] = mask(1, 2)
    b.cand[rc(4, 4)] = mask(1, 2, 5)
    expect(uniqueRectangle.find(b)).toBeNull()
  })
})

describe('explanations', () => {
  it('naked single names the digits that rule out the others', () => {
    const v = new Uint8Array(CELLS)
    v[rc(5, 1)] = 1
    v[rc(5, 2)] = 6
    v[rc(5, 9)] = 9
    v[rc(1, 5)] = 2
    v[rc(2, 5)] = 7
    v[rc(9, 5)] = 8
    v[rc(4, 4)] = 3
    v[rc(6, 6)] = 5
    const s = nakedSingle.find(createBoard(v))!
    expect(s.placements).toEqual([{ cell: rc(5, 5), digit: 4 }])
    expect(s.explanation).toContain('r5c5')
    expect(s.explanation).toMatch(/row already has 1, 6 and 9/)
    expect(s.explanation).toMatch(/column has 2, 7 and 8/)
    expect(s.explanation).toMatch(/box has 3 and 5/)
    expect(s.explanation).toMatch(/only 4/)
  })

  it('hidden single cites the cells that block the digit', () => {
    const v = new Uint8Array(CELLS)
    v[rc(1, 2)] = 7
    v[rc(3, 4)] = 7
    v[rc(6, 9)] = 7
    v[rc(5, 7)] = 7
    const s = hiddenSingle.find(createBoard(v))!
    expect(s.placements).toEqual([{ cell: rc(2, 8), digit: 7 }])
    for (const name of ['box 3', 'r1c2', 'r3c4', 'r6c9', 'r5c7', 'r2c8']) expect(s.explanation).toContain(name)
  })
})

describe('technique catalogue', () => {
  const advanced: Technique[] = TECHNIQUES.filter((t) => t.tier >= 3)

  it('every tier 3-4 technique finds nothing on an open board', () => {
    for (const t of advanced) expect(t.find(openBoard()), t.id).toBeNull()
  })

  it('ids are unique and tiers run 1 to 4', () => {
    expect(new Set(TECHNIQUES.map((t) => t.id)).size).toBe(TECHNIQUES.length)
    expect(new Set(TECHNIQUES.map((t) => t.tier))).toEqual(new Set([1, 2, 3, 4]))
  })
})
