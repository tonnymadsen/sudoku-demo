import { reduce, type Action, type GameState } from './state'

export interface Store {
  get(): GameState
  dispatch(action: Action): void
  /** Returns an unsubscribe function. */
  subscribe(listener: (state: GameState) => void): () => void
}

export function createStore(initial: GameState): Store {
  let state = initial
  const listeners = new Set<(state: GameState) => void>()
  return {
    get: () => state,
    dispatch(action) {
      const next = reduce(state, action)
      if (next === state) return
      state = next
      for (const l of listeners) l(state)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
