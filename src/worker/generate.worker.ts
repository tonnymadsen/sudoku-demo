import { createRng, formatGrid, generatePuzzle } from '../engine'

export interface GenerateRequest {
  seed: number
  minClues: number
}

export interface GenerateResponse {
  puzzle: string
  solution: string
}

const ctx = self as unknown as Worker

ctx.onmessage = (e: MessageEvent<GenerateRequest>) => {
  const { puzzle, solution } = generatePuzzle(createRng(e.data.seed), { minClues: e.data.minClues })
  const response: GenerateResponse = { puzzle: formatGrid(puzzle), solution: formatGrid(solution) }
  ctx.postMessage(response)
}
