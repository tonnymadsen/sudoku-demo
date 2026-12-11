// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mountApp, type App } from '../../src/app'
import { parseGrid } from '../../src/engine'

const PUZZLE = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179'

let app: App
let root: HTMLElement

const cell = (i: number) => root.querySelector<HTMLButtonElement>(`.cell[data-i="${i}"]`)!
const digit = (d: number) => root.querySelector<HTMLButtonElement>(`[data-digit="${d}"]`)!
const action = (a: string) => root.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!
const text = (i: number) => cell(i).querySelector('.v')!.textContent

beforeEach(async () => {
  document.body.innerHTML = '<div id="app"></div>'
  root = document.querySelector<HTMLElement>('#app')!
  app = mountApp(root, {
    generate: async (_level) => ({ puzzle: parseGrid(PUZZLE), solution: parseGrid(SOLUTION) }),
    storage: null,
  })
  await app.ready
  action('stamp').click() // most tests use cell-first entry; "by digit" is on at start
})

afterEach(() => app.destroy())

describe('app', () => {
  it('renders 81 cells with the givens', () => {
    expect(root.querySelectorAll('.cell')).toHaveLength(81)
    expect(text(0)).toBe('5')
    expect(cell(0).classList.contains('given')).toBe(true)
    expect(text(2)).toBe('')
  })

  it('places a digit via cell tap and number pad, and highlights the row, column and box', () => {
    cell(2).click()
    expect(cell(2).classList.contains('selected')).toBe(true)
    expect(cell(1).classList.contains('peer')).toBe(true)
    expect(cell(79).classList.contains('peer')).toBe(false)
    digit(4).click()
    expect(text(2)).toBe('4')
    expect(cell(2).classList.contains('conflict')).toBe(false)
  })

  it('marks conflicts and clears them on undo', () => {
    cell(2).click()
    digit(5).click() // row 0 already has a 5
    expect(cell(2).classList.contains('conflict')).toBe(true)
    expect(cell(0).classList.contains('conflict')).toBe(true)
    action('undo').click()
    expect(cell(2).classList.contains('conflict')).toBe(false)
    expect(text(2)).toBe('')
  })

  it('does not overwrite a given', () => {
    cell(0).click()
    digit(9).click()
    expect(text(0)).toBe('5')
  })

  it('shows pencil marks in notes mode', () => {
    action('notes').click()
    expect(action('notes').getAttribute('aria-pressed')).toBe('true')
    cell(2).click()
    digit(1).click()
    digit(9).click()
    const notes = cell(2).querySelector<HTMLElement>('.notes')!
    expect(notes.hidden).toBe(false)
    expect(notes.textContent).toBe('1' + '9')
    expect(text(2)).toBe('')
  })

  it('disables a digit once all nine are placed', () => {
    expect(digit(5).disabled).toBe(false)
    for (let i = 0; i < 81; i++) {
      if (PUZZLE[i] === '0' && SOLUTION[i] === '5') {
        cell(i).click()
        digit(5).click()
      }
    }
    expect(digit(5).disabled).toBe(true)
  })

  it('responds to the keyboard', () => {
    const key = (k: string, init: KeyboardEventInit = {}) =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
    key('ArrowRight') // selects centre (40)
    expect(cell(40).classList.contains('selected')).toBe(true)
    key('ArrowUp')
    expect(cell(31).classList.contains('selected')).toBe(true)
    cell(2).click()
    key('4')
    expect(text(2)).toBe('4')
    key('z', { ctrlKey: true })
    expect(text(2)).toBe('')
    key('y', { ctrlKey: true })
    expect(text(2)).toBe('4')
    key('Backspace')
    expect(text(2)).toBe('')
  })

  it('shows a dialog when the puzzle is solved', () => {
    for (let i = 0; i < 81; i++) {
      if (PUZZLE[i] === '0') {
        cell(i).click()
        digit(Number(SOLUTION[i])).click()
      }
    }
    expect(app.store.get().solved).toBe(true)
    expect(document.querySelector('dialog')?.textContent).toContain('Solved!')
  })
})

describe('digit-first notes', () => {
  it('in notes mode: pick a digit then tap cells', () => {
    action('stamp').click() // turn "by digit" back on
    expect(action('stamp').getAttribute('aria-pressed')).toBe('true')
    action('notes').click()
    digit(6).click()
    expect(digit(6).getAttribute('aria-pressed')).toBe('true')
    for (const i of [2, 3, 5]) cell(i).click()
    for (const i of [2, 3, 5]) expect(cell(i).querySelector('.notes')!.textContent).toBe('6')
    expect(text(2)).toBe('')
    cell(3).click()
    expect(cell(3).querySelector<HTMLElement>('.notes')!.hidden).toBe(true)
  })
})

describe('hints and difficulty', () => {
  it('Hint highlights a step and shows its explanation; Apply performs it', () => {
    const hint = () => action('hint')
    expect(hint().textContent).toBe('Hint')
    hint().click()
    expect(hint().textContent).toBe('Apply')
    expect(root.querySelectorAll('.cell.hint-pattern').length).toBeGreaterThan(0)
    expect(root.querySelector<HTMLElement>('.hint-panel')!.hidden).toBe(false)
    expect(root.querySelector('.hint-panel .text')!.textContent).toMatch(/can only|must|so /i)
    const before = app.store.get().values.slice()
    hint().click()
    expect(hint().textContent).toBe('Hint')
    expect(root.querySelectorAll('.cell.hint-pattern')).toHaveLength(0)
    expect(app.store.get().values).not.toEqual(before)
  })

  it('asks the generator for the requested level and shows it', async () => {
    const levels: string[] = []
    document.body.innerHTML = '<div id="app"></div>'
    const r = document.querySelector<HTMLElement>('#app')!
    const a = mountApp(r, {
      generate: async (level) => {
        levels.push(level)
        return { puzzle: parseGrid(PUZZLE), solution: parseGrid(SOLUTION) }
      },
      storage: null,
    })
    await a.ready
    await a.newGame('medium')
    expect(levels).toEqual(['easy', 'medium'])
    expect(r.querySelector('.level')!.textContent).toBe('Medium')
    a.destroy()
  })
})

describe('clock, pause and saved games', () => {
  class MemoryStore {
    data = new Map<string, string>()
    getItem = (k: string) => this.data.get(k) ?? null
    setItem = (k: string, v: string) => void this.data.set(k, v)
    removeItem = (k: string) => void this.data.delete(k)
  }
  const gen = async () => ({ puzzle: parseGrid(PUZZLE), solution: parseGrid(SOLUTION) })

  it('Pause hides the board behind an overlay and blocks input until resumed', () => {
    action('pause').click()
    expect(app.store.get().paused).toBe(true)
    expect(root.querySelector<HTMLElement>('.pause-overlay')!.hidden).toBe(false)
    cell(2).click()
    digit(4).click()
    expect(text(2)).toBe('')
    root.querySelector<HTMLButtonElement>('.pause-overlay')!.click()
    expect(app.store.get().paused).toBe(false)
    cell(2).click()
    digit(4).click()
    expect(text(2)).toBe('4')
  })

  it('shows the mistake counter and the clock', () => {
    cell(2).click()
    digit(1).click() // solution is 4
    expect(root.querySelector('.mistakes')!.textContent).toBe('Mistakes: 1')
    app.store.dispatch({ type: 'tick', ms: 65_000 })
    expect(root.querySelector('.timer')!.textContent).toBe('0:02')
  })

  it('autosaves and resumes the same game (paused) without generating a new one', async () => {
    const storage = new MemoryStore()
    let calls = 0
    const countingGen = async () => (calls++, gen())
    document.body.innerHTML = '<div id="app"></div>'
    const r1 = document.querySelector<HTMLElement>('#app')!
    const first = mountApp(r1, { generate: countingGen as never, storage })
    await first.ready
    // by digit is on at start: pick the digit, then tap the cell
    r1.querySelector<HTMLButtonElement>('[data-digit="4"]')!.click()
    r1.querySelector<HTMLButtonElement>('.cell[data-i="2"]')!.click()
    first.destroy()

    document.body.innerHTML = '<div id="app"></div>'
    const r2 = document.querySelector<HTMLElement>('#app')!
    const second = mountApp(r2, { generate: countingGen as never, storage })
    await second.ready
    expect(calls).toBe(1)
    expect(r2.querySelector('.cell[data-i="2"] .v')!.textContent).toBe('4')
    expect(second.store.get().paused).toBe(true)
    second.destroy()
  })

  it('a finished game is not resumed, and the win is counted in the stats', async () => {
    const storage = new MemoryStore()
    document.body.innerHTML = '<div id="app"></div>'
    const r = document.querySelector<HTMLElement>('#app')!
    const a = mountApp(r, { generate: gen as never, storage })
    await a.ready
    r.querySelector<HTMLButtonElement>('[data-action="stamp"]')!.click() // cell-first entry
    for (let i = 0; i < 81; i++) {
      if (PUZZLE[i] === '0') {
        r.querySelector<HTMLButtonElement>(`.cell[data-i="${i}"]`)!.click()
        r.querySelector<HTMLButtonElement>(`[data-digit="${SOLUTION[i]}"]`)!.click()
      }
    }
    expect(a.store.get().solved).toBe(true)
    expect(storage.getItem('sudoku:v1:game')).toBeNull()
    expect(JSON.parse(storage.getItem('sudoku:v1:stats')!).easy).toMatchObject({ started: 1, won: 1 })
    a.destroy()
  })
})

describe('hint panel', () => {
  it('shows the reasoning with Apply and Dismiss buttons; Dismiss leaves the board alone', () => {
    const panel = () => root.querySelector<HTMLElement>('.hint-panel')!
    expect(panel().hidden).toBe(true)
    action('hint').click()
    expect(panel().hidden).toBe(false)
    expect(panel().querySelector('.hint-title')!.textContent).not.toBe('')
    const before = app.store.get().values.slice()
    action('dismiss-hint').click()
    expect(panel().hidden).toBe(true)
    expect(app.store.get().values).toEqual(before)
    action('hint').click()
    action('apply-hint').click()
    expect(panel().hidden).toBe(true)
    expect(app.store.get().values).not.toEqual(before)
  })
})

describe('auto notes', () => {
  it('key A fills the notes of all empty cells', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }))
    expect(cell(2).querySelector('.notes')!.textContent).toBe('124')
    expect(cell(0).querySelector<HTMLElement>('.notes')!.hidden).toBe(true) // a given
  })
})

describe('note highlighting', () => {
  const highlighted = () =>
    [...root.querySelectorAll<HTMLElement>('.notes span.hl')].map((n) => ({ cell: n.closest<HTMLElement>('.cell')!.dataset.i, digit: n.textContent }))

  it('selecting a cell with a digit highlights that digit in every cell\'s notes', () => {
    app.store.dispatch({ type: 'autoNotes' })
    cell(0).click() // a given 5
    const hl = highlighted()
    expect(hl.length).toBeGreaterThan(0)
    expect(hl.every((h) => h.digit === '5')).toBe(true)
    // every cell whose notes contain a 5 is highlighted, and no other
    const expected = [...root.querySelectorAll<HTMLElement>('.notes')].filter((n) => !n.hidden && [...n.children].some((c) => c.textContent === '5')).length
    expect(hl).toHaveLength(expected)
  })

  it('picking a digit in by-digit notes mode highlights it; selecting an empty cell highlights nothing', () => {
    app.store.dispatch({ type: 'autoNotes' })
    cell(2).click() // empty cell
    expect(highlighted()).toHaveLength(0)
    action('stamp').click()
    action('notes').click()
    digit(4).click()
    expect(highlighted().length).toBeGreaterThan(0)
    expect(highlighted().every((h) => h.digit === '4')).toBe(true)
    digit(4).click() // deselect
    expect(highlighted()).toHaveLength(0)
  })
})

describe('by digit without notes', () => {
  beforeEach(() => action('stamp').click()) // back on (the outer beforeEach switched it off)

  it('pick a digit, then tap every cell where it goes', () => {
    digit(4).click()
    expect(digit(4).getAttribute('aria-pressed')).toBe('true')
    expect(text(2)).toBe('')
    cell(2).click()
    expect(text(2)).toBe('4')
    for (const i of [11, 15]) cell(i).click() // more cells, same digit
    expect(text(11)).toBe('4')
    expect(text(15)).toBe('4')
    cell(2).click() // tapping a cell that has it removes it
    expect(text(2)).toBe('')
    cell(0).click() // a given is never changed
    expect(text(0)).toBe('5')
  })

  it('tints cells that hold the picked digit only as a note, and the digit stays highlighted there', () => {
    app.store.dispatch({ type: 'autoNotes' })
    digit(4).click()
    const tinted = [...root.querySelectorAll('.cell.note-hit')]
    expect(tinted.length).toBeGreaterThan(0)
    for (const c of tinted) expect(c.querySelector('.notes span.hl')?.textContent).toBe('4')
    // placing a 4 removes the tint from its peers' notes
    cell(2).click()
    expect(root.querySelector('.cell[data-i="2"]')!.classList.contains('note-hit')).toBe(false)
  })
})

describe('notes toggle keeps the picked digit', () => {
  it('the pad digit stays selected when switching Notes on and off', () => {
    action('stamp').click() // by digit on
    digit(6).click()
    expect(digit(6).getAttribute('aria-pressed')).toBe('true')
    action('notes').click()
    expect(digit(6).getAttribute('aria-pressed')).toBe('true')
    action('notes').click()
    expect(digit(6).getAttribute('aria-pressed')).toBe('true')
  })
})
