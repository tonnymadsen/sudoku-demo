import { parseGrid, type GeneratedPuzzle, type Level } from '../engine'
import type { GenerateRequest, GenerateResponse } from '../worker/generate.worker'

export type Generate = (level: Level) => Promise<GeneratedPuzzle>

/** Generate puzzles off the main thread. One request at a time. */
export function createWorkerGenerator(): Generate {
  const worker = new Worker(new URL('../worker/generate.worker.ts', import.meta.url), { type: 'module' })
  return (level) =>
    new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<GenerateResponse>) =>
        resolve({ puzzle: parseGrid(e.data.puzzle), solution: parseGrid(e.data.solution) })
      worker.onerror = (e) => reject(new Error(e.message))
      const request: GenerateRequest = {
        seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
        level,
      }
      worker.postMessage(request)
    })
}
