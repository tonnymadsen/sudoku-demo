import { parseGrid, type GeneratedPuzzle } from '../engine'
import type { GenerateRequest, GenerateResponse } from '../worker/generate.worker'

export type Generate = () => Promise<GeneratedPuzzle>

/** Placeholder until M3 adds graded difficulty: a high clue floor keeps puzzles easy. */
const PLACEHOLDER_MIN_CLUES = 36

/** Generate puzzles off the main thread. One request at a time. */
export function createWorkerGenerator(): Generate {
  const worker = new Worker(new URL('../worker/generate.worker.ts', import.meta.url), { type: 'module' })
  return () =>
    new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<GenerateResponse>) =>
        resolve({ puzzle: parseGrid(e.data.puzzle), solution: parseGrid(e.data.solution) })
      worker.onerror = (e) => reject(new Error(e.message))
      const request: GenerateRequest = {
        seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
        minClues: PLACEHOLDER_MIN_CLUES,
      }
      worker.postMessage(request)
    })
}

