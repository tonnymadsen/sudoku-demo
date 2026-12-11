import { LEVELS, LEVEL_LABEL, type Level } from './engine'
import type { Generate } from './game/generate'
import { clearSavedGame, loadGame, saveGame } from './game/persistence'
import { applyTheme, loadSettings, saveSettings, type Settings } from './game/settings'
import { loadStats, recordStart, recordWin, saveStats, type Stats } from './game/stats'
import { newGameState, onlyClockChanged, type GameState } from './game/state'
import { browserStorage, type KeyValueStore } from './game/storage'
import { createStore, type Store } from './game/store'
import { createBoard } from './ui/board'
import { createControls } from './ui/controls'
import { showDialog } from './ui/dialog'
import { formatTime } from './ui/format'
import { showMenu } from './ui/menu'

export interface AppDeps {
  generate: Generate
  /** Where saves, stats and settings live. Defaults to localStorage; pass null to disable persistence. */
  storage?: KeyValueStore | null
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
/** Save the running clock at most this often when nothing else changed. */
const CLOCK_SAVE_MS = 10_000

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text !== undefined) e.textContent = text
  return e
}

export function mountApp(root: HTMLElement, deps: AppDeps): App {
  const storage = deps.storage === undefined ? browserStorage() : deps.storage
  let settings: Settings = loadSettings(storage)
  let stats: Stats = loadStats(storage)
  applyTheme(settings.theme)

  const store = createStore(newGameState(EMPTY, EMPTY))
  const { dispatch } = store
  let level: Level = settings.level

  root.innerHTML = ''
  const app = el('div', 'app')

  // Header: title and level on the left, actions on the right.
  const header = el('header')
  const heading = el('div', 'heading')
  const levelLabel = el('span', 'level')
  heading.append(el('h1', undefined, 'Sudoku'), levelLabel)
  const headerButtons = el('div', 'header-buttons')
  const hintButton = el('button', 'btn')
  hintButton.type = 'button'
  hintButton.dataset.action = 'hint'
  const newButton = el('button', 'btn', 'New')
  newButton.type = 'button'
  newButton.dataset.action = 'new'
  newButton.setAttribute('aria-label', 'New game')
  const menuButton = el('button', 'btn', 'Menu')
  menuButton.type = 'button'
  menuButton.dataset.action = 'menu'
  headerButtons.append(hintButton, newButton, menuButton)
  header.append(heading, headerButtons)

  // Game info row: clock, mistakes, pause.
  const meta = el('div', 'meta')
  const timer = el('span', 'timer', '0:00')
  timer.setAttribute('role', 'timer')
  const mistakes = el('span', 'mistakes')
  mistakes.setAttribute('aria-live', 'polite')
  const pauseButton = el('button', 'btn small', 'Pause')
  pauseButton.type = 'button'
  pauseButton.dataset.action = 'pause'
  meta.append(timer, mistakes, pauseButton)

  const board = createBoard((cell) => dispatch({ type: 'tap', cell }))
  const boardWrap = el('div', 'board-wrap')
  const pauseOverlay = el('button', 'pause-overlay', 'Paused. Tap to resume.')
  pauseOverlay.type = 'button'
  pauseOverlay.dataset.action = 'resume'
  pauseOverlay.hidden = true
  boardWrap.append(board.element, pauseOverlay)

  const controls = createControls(dispatch)
  const status = el('p', 'status')
  status.setAttribute('role', 'status')

  // The hint panel covers the status line and the controls, which are not needed while a hint is open.
  const bottom = el('div', 'bottom')
  const hintPanel = el('div', 'hint-panel')
  hintPanel.hidden = true
  hintPanel.setAttribute('role', 'region')
  hintPanel.setAttribute('aria-label', 'Hint')
  const hintTitle = el('strong', 'hint-title')
  const hintText = el('p', 'text')
  hintText.setAttribute('aria-live', 'polite')
  const hintBody = el('div', 'hint-body')
  hintBody.append(hintTitle, hintText)
  const hintActions = el('div', 'hint-actions')
  const hintDismiss = el('button', 'btn', 'Dismiss')
  hintDismiss.type = 'button'
  hintDismiss.dataset.action = 'dismiss-hint'
  const hintApply = el('button', 'btn primary', 'Apply')
  hintApply.type = 'button'
  hintApply.dataset.action = 'apply-hint'
  hintActions.append(hintDismiss, hintApply)
  hintPanel.append(hintBody, hintActions)
  bottom.append(status, controls.element, hintPanel)

  app.append(header, meta, boardWrap, bottom)
  root.append(app)

  let loading = false
  let notice = '' // transient message such as "Solution revealed."

  function statusText(s: GameState): string {
    if (loading) return 'Generating puzzle…'
    if (s.checked) {
      return s.checked.length === 0
        ? 'No wrong digits so far.'
        : `${s.checked.length} wrong digit${s.checked.length === 1 ? '' : 's'} marked.`
    }
    return notice
  }

  function renderClock(s: GameState): void {
    timer.textContent = formatTime(s.elapsedMs)
  }

  function render(): void {
    const s = store.get()
    board.render(s)
    controls.render(s)
    renderClock(s)
    hintButton.textContent = s.hint && s.hint.kind !== 'none' ? 'Apply' : 'Hint'
    hintButton.disabled = s.solved || s.paused || loading
    pauseButton.textContent = s.paused ? 'Resume' : 'Pause'
    pauseButton.disabled = s.solved || loading
    pauseOverlay.hidden = !s.paused
    app.classList.toggle('paused', s.paused)
    mistakes.textContent = `Mistakes: ${s.mistakes}`
    levelLabel.textContent = LEVEL_LABEL[level]
    status.textContent = statusText(s)
    hintPanel.hidden = !s.hint
    if (s.hint) {
      hintTitle.textContent = s.hint.kind === 'step' ? s.hint.step.name : s.hint.kind === 'mistake' ? 'Mistake' : 'No hint'
      hintText.textContent = s.hint.text
      hintApply.hidden = s.hint.kind === 'none'
      hintApply.textContent = s.hint.kind === 'mistake' ? 'Remove' : 'Apply'
    }
  }

  // Persistence and feedback react to every state change; the clock alone only updates the timer text.
  let prev = store.get()
  let lastClockSave = 0
  const buzz = (pattern: number | number[]) => {
    if (settings.haptics && typeof navigator !== 'undefined') navigator.vibrate?.(pattern)
  }

  function persist(s: GameState): void {
    if (s.solved) clearSavedGame(storage)
    else if (s.givens.some((g) => g !== 0)) saveGame(storage, s, level)
  }

  store.subscribe((s) => {
    const before = prev
    prev = s
    if (onlyClockChanged(before, s)) {
      renderClock(s)
      const now = Date.now()
      if (now - lastClockSave >= CLOCK_SAVE_MS) {
        lastClockSave = now
        persist(s)
      }
      return
    }
    if (s.givens === before.givens) {
      if (s.mistakes > before.mistakes) buzz([30, 40, 30])
      else if (s.undo.length > before.undo.length && s.values !== before.values) buzz(10)
    }
    notice = s.givens === before.givens ? notice : ''
    render()
    if (s.solved && !before.solved) void onFinished(s)
    else persist(s)
    lastClockSave = Date.now()
  })
  render()

  async function onFinished(s: GameState): Promise<void> {
    clearSavedGame(storage)
    if (s.revealed) {
      notice = 'Solution revealed.'
      render()
      return
    }
    const result = recordWin(stats, level, s.elapsedMs)
    stats = result.stats
    saveStats(storage, stats)
    const text = `Time ${formatTime(s.elapsedMs)}${result.newBest ? ' (new best!)' : ''}. Mistakes: ${s.mistakes}.`
    const choice = await showDialog('Solved!', text, [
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
      settings = { ...settings, level }
      saveSettings(storage, settings)
      stats = recordStart(stats, level)
      saveStats(storage, stats)
      dispatch({ type: 'new', givens: puzzle, solution })
    } catch (err) {
      notice = 'Could not generate a puzzle. Try again.'
      console.error(err)
    } finally {
      loading = false
      app.classList.remove('loading')
      render()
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
        { column: LEVELS.length > 3 },
      )
      if (!(LEVELS as readonly string[]).includes(picked)) return
      chosen = picked as Level
    }
    await load(chosen)
  }

  async function openMenu(): Promise<void> {
    dispatch({ type: 'pause' })
    const choice = await showMenu({
      getSettings: () => settings,
      setSettings: (next) => {
        settings = next
        applyTheme(next.theme)
        saveSettings(storage, next)
      },
      getStats: () => stats,
    })
    dispatch({ type: 'resume' })
    if (choice === 'autonotes') dispatch({ type: 'autoNotes' })
    else if (choice === 'check') dispatch({ type: 'check' })
    else if (choice === 'reveal') {
      const ok = await showDialog('Reveal the solution?', 'This ends the game without counting as a win.', [
        { label: 'Cancel', value: 'cancel' },
        { label: 'Reveal', value: 'reveal', primary: true },
      ])
      if (ok === 'reveal') dispatch({ type: 'reveal' })
    }
  }

  newButton.addEventListener('click', () => void newGame())
  hintButton.addEventListener('click', () => dispatch({ type: 'hint' }))
  hintApply.addEventListener('click', () => dispatch({ type: 'hint' }))
  hintDismiss.addEventListener('click', () => dispatch({ type: 'dismissHint' }))
  menuButton.addEventListener('click', () => void openMenu())
  pauseButton.addEventListener('click', () => dispatch({ type: store.get().paused ? 'resume' : 'pause' }))
  pauseOverlay.addEventListener('click', () => dispatch({ type: 'resume' }))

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
    else if (e.key === 'a' || e.key === 'A') dispatch({ type: 'autoNotes' })
    else if (e.key === 'p' || e.key === 'P') dispatch({ type: store.get().paused ? 'resume' : 'pause' })
    else if (e.key === 'Escape') {
      dispatch(store.get().hint ? { type: 'dismissHint' } : { type: 'select', cell: null })
    } else return
    e.preventDefault()
  }
  document.addEventListener('keydown', onKey)

  // Clock: advance by real elapsed time, so a throttled timer does not lose seconds.
  let lastTick = performance.now()
  const clock = setInterval(() => {
    const now = performance.now()
    const ms = now - lastTick
    lastTick = now
    if (!loading) dispatch({ type: 'tick', ms })
  }, 1000)

  // Leaving the page pauses the game and flushes the save.
  const onHidden = () => {
    if (document.visibilityState === 'hidden') {
      dispatch({ type: 'pause' })
      persist(store.get())
    }
  }
  const onPageHide = () => persist(store.get())
  document.addEventListener('visibilitychange', onHidden)
  window.addEventListener('pagehide', onPageHide)

  const saved = loadGame(storage)
  let ready: Promise<void>
  if (saved) {
    level = saved.level
    dispatch({ type: 'load', state: saved.state })
    ready = Promise.resolve()
  } else {
    ready = load(level)
  }

  return {
    store,
    ready,
    newGame,
    destroy() {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', onPageHide)
      clearInterval(clock)
    },
  }
}
