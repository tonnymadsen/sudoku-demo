import { LEVELS, LEVEL_LABEL, type Level } from './engine'
import { createStore, type Store } from './game/store'
import { newGameState } from './game/state'
import type { Generate } from './game/generate'
import { createBoard } from './ui/board'
import { createControls } from './ui/controls'
import { showDialog } from './ui/dialog'

export interface AppDeps {
  generate: Generate
}

export interface App {
  store: Store
  /** Resolves when the first puzzle is on the board. */
  ready: Promise<void>
  /** Resolves when the new puzzle is on the board. */
  newGame(level?: Level): Promise<void>
  destroy(): void
}

const EMPTY = new Uint8Array(81)

export function mountApp(root: HTMLElement, deps: AppDeps): App {
  const store = createStore(newGameState(EMPTY, EMPTY))
  const { dispatch } = store
  let level: Level = 'easy'

  root.innerHTML = ''
  const app = document.createElement('div')
  app.className = 'app'

  const header = document.createElement('header')
  const heading = document.createElement('div')
  heading.className = 'heading'
  const title = document.createElement('h1')
  title.textContent = 'Sudoku'
  const levelLabel = document.createElement('span')
  levelLabel.className = 'level'
  heading.append(title, levelLabel)
  const headerButtons = document.createElement('div')
  headerButtons.className = 'header-buttons'
  const hintButton = document.createElement('button')
  hintButton.type = 'button'
  hintButton.className = 'btn'
  hintButton.dataset.action = 'hint'
  const newButton = document.createElement('button')
  newButton.type = 'button'
  newButton.className = 'btn'
  newButton.dataset.action = 'new'
  newButton.textContent = 'New game'
  headerButtons.append(hintButton, newButton)
  header.append(heading, headerButtons)

  const board = createBoard((cell) => dispatch({ type: 'tap', cell }))
  const controls = createControls(dispatch)
  const status = document.createElement('p')
  status.className = 'status'
  status.setAttribute('role', 'status')

  app.append(header, board.element, status, controls.element)
  root.append(app)

  let loading = false

  const render = () => {
    const s = store.get()
    board.render(s)
    controls.render(s)
    hintButton.textContent = s.hint && s.hint.kind !== 'none' ? 'Apply' : 'Hint'
    hintButton.disabled = s.solved || loading
    levelLabel.textContent = LEVEL_LABEL[level]
    status.textContent = loading
      ? 'Generating puzzle…'
      : s.hint
        ? s.hint.kind === 'none'
          ? s.hint.text
          : `${s.hint.text} Tap Apply to do it.`
        : ''
  }
  store.subscribe(render)
  render()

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

  async function load(next: Level): Promise<void> {
    loading = true
    app.classList.add('loading')
    render()
    try {
      const { puzzle, solution } = await deps.generate(next)
      level = next
      dispatch({ type: 'new', givens: puzzle, solution })
      wasSolved = false
    } catch (err) {
      status.textContent = 'Could not generate a puzzle. Try again.'
      console.error(err)
    } finally {
      loading = false
      app.classList.remove('loading')
      if (!status.textContent?.startsWith('Could not')) render()
    }
  }

  /** Ask for a difficulty (warning first if a game is in progress), then start it. */
  async function newGame(chosen?: Level): Promise<void> {
    if (loading) return
    if (!chosen) {
      const s = store.get()
      const inProgress = s.undo.length > 0 && !s.solved
      const picked = await showDialog(
        'New game',
        inProgress ? 'Your current progress will be lost. Choose a difficulty:' : 'Choose a difficulty:',
        [
          ...LEVELS.map((l) => ({ label: LEVEL_LABEL[l], value: l, primary: l === level })),
          { label: 'Cancel', value: 'cancel' },
        ],
      )
      if (!(LEVELS as readonly string[]).includes(picked)) return
      chosen = picked as Level
    }
    await load(chosen)
  }

  newButton.addEventListener('click', () => void newGame())
  hintButton.addEventListener('click', () => dispatch({ type: 'hint' }))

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
    else if (e.key === 'h' || e.key === 'H') dispatch({ type: 'hint' })
    else if (e.key === 'Escape') {
      dispatch(store.get().hint ? { type: 'dismissHint' } : { type: 'select', cell: null })
    } else return
    e.preventDefault()
  }
  document.addEventListener('keydown', onKey)

  const ready = load(level)

  return {
    store,
    ready,
    newGame,
    destroy: () => document.removeEventListener('keydown', onKey),
  }
}
