export type Tier = 1 | 2 | 3 | 4

export type TechniqueId =
  | 'naked-single'
  | 'hidden-single'
  | 'pointing'
  | 'box-line'
  | 'naked-pair'
  | 'hidden-pair'
  | 'naked-triple'
  | 'hidden-triple'
  | 'x-wing'
  | 'y-wing'
  | 'naked-quad'
  | 'hidden-quad'
  | 'unique-rectangle'
  | 'xyz-wing'
  | 'simple-colouring'
  | 'swordfish'

export interface Placement {
  cell: number
  digit: number
}

export interface Elimination {
  cell: number
  /** Candidate mask removed from the cell. */
  mask: number
}

/** One logical deduction: what it is, what it changes, and what to highlight. */
export interface Step {
  technique: TechniqueId
  name: string
  tier: Tier
  placements: Placement[]
  eliminations: Elimination[]
  /** Cells forming the pattern (the single, the pair, the locked cells). */
  pattern: number[]
  /** Cells the pattern reads from, lightly highlighted (the row, column or box). */
  region: number[]
  /** Cells that change (placed or losing candidates). */
  targets: number[]
  digits: number[]
  explanation: string
}

/** Cell values plus the candidates still possible in each empty cell. */
export interface Board {
  values: Uint8Array
  cand: Uint16Array
}

export interface Technique {
  id: TechniqueId
  name: string
  tier: Tier
  /** First applicable step, or null. Must only report steps that change something. */
  find(board: Board): Step | null
}
