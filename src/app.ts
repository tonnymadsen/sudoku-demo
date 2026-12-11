import { type GeneratedPuzzle } from './engine'
import { createStore, type Store } from './game/store'
import { newGameState } from './game/state'
import { createBoard } from './ui/board'
import { createControls } from './ui/controls'
import { showDialog } from './ui/dialog'

export interface AppDeps {
  generate: () => Promise<GeneratedPuzzle>
}

export interface App {
  store: Store
  /** Resolves when the first puzzle is on the board. */
  ready: Promise<void>
  /** Resolves when the new puzzle is on the board. */
  newGame(): Promise<void>
  destroy(): void
}

const EMPTY = new Uint8Array(81)

export function mountApp(root: HTMLElement, deps: AppDeps): App {
  const store = createStore(newGameState(EMPTY, EMPTY))
  const { dispatch } = store

  root.innerHTML = ''
  const app = document.createElement('div')
  app.className = 'app'

  const header = document.createElement('header')
  const title = document.createElement('h1')
  title.textContent = 'Sudoku'
  const newButton = document.createElement('button')
  newButton.type = 'button'
  newButton.className = 'btn'
  newButton.dataset.action = 'new'
  newButton.textContent = 'New game'
  header.append(title, newButton)

  const board = createBoard((cell) => dispatch({ type: 'select', cell }))
  const controls = createControls(dispatch)
  const status = document.createElement('p')
  status.className = 'status'
  status.setAttribute('role', 'status')

  app.append(header, board.element, controls.element, status)
  root.append(app)

  const render = () => {
    const s = store.get()
    board.render(s)
    controls.render(s)
  }
  store.subscribe(render)
  render()

  let loading = false
  let wasSolved = false
  store.subscribe((s) => {
    if (s.solved && !wasSolved) void onSolved()
    wasSolved = s.solved
  })

  async function onSolved(): Promise<void> {
    const choice = await showDialog('Solved!', 'Nicely done.', [
      { label: 'Close', value: 'close' },
      { label: 'New game', value: 'new', primary: true },
    ])
    if (choice === 'new') await newGame()
  }

  async function load(): Promise<void> {
    loading = true
    app.classList.add('loading')
    status.textContent = 'Generating puzzle…'
    try {
      const { puzzle, solution } = await deps.generate()
      dispatch({ type: 'new', givens: puzzle, solution })
      wasSolved = false
      status.textContent = ''
    } catch (err) {
      status.textContent = 'Could not generate a puzzle. Try again.'
      console.error(err)
    } finally {
      loading = false
      app.classList.remove('loading')
    }
  }

  async function newGame(): Promise<void> {
    if (loading) return
    const s = store.get()
    if (s.undo.length > 0 && !s.solved) {
      const choice = await showDialog('Start a new game?', 'Your current progress will be lost.', [
        { label: 'Keep playing', value: 'keep' },
        { label: 'New game', value: 'new', primary: true },
      ])
      if (choice !== 'new') return
    }
    await load()
  }

  newButton.addEventListener('click', () => void newGame())

  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector('dialog[open]') || loading) return
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'z') {
      dispatch({ type: e.shiftKey ? 'redo' : 'undo' })
    } else if (mod && e.key.toLowerCase() === 'y') {
      dispatch({ type: 'redo' })
    } else if (mod || e.altKey) {
      return
    } else if (e.key >= '1' && e.key <= '9') {
      dispatch({ type: 'digit', digit: Number(e.key) })
    } else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') {
      dispatch({ type: 'erase' })
    } else if (e.key === 'ArrowUp') dispatch({ type: 'move', dr: -1, dc: 0 })
    else if (e.key === 'ArrowDown') dispatch({ type: 'move', dr: 1, dc: 0 })
    else if (e.key === 'ArrowLeft') dispatch({ type: 'move', dr: 0, dc: -1 })
    else if (e.key === 'ArrowRight') dispatch({ type: 'move', dr: 0, dc: 1 })
    else if (e.key === 'n' || e.key === 'N') dispatch({ type: 'toggleNotes' })
    else if (e.key === 'Escape') dispatch({ type: 'select', cell: null })
    else return
    e.preventDefault()
  }
  document.addEventListener('keydown', onKey)

  const ready = load()

  return {
    store,
    ready,
    newGame,
    destroy: () => document.removeEventListener('keydown', onKey),
  }
}
