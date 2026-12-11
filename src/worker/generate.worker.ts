import { createRng, formatGrid, generateLevel, type Level } from '../engine'

export interface GenerateRequest {
  seed: number
  level: Level
}

export interface GenerateResponse {
  puzzle: string
  solution: string
}

const ctx = self as unknown as Worker

ctx.onmessage = (e: MessageEvent<GenerateRequest>) => {
  const { puzzle, solution } = generateLevel(createRng(e.data.seed), e.data.level)
  const response: GenerateResponse = { puzzle: formatGrid(puzzle), solution: formatGrid(solution) }
  ctx.postMessage(response)
}
