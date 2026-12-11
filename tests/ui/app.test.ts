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
  })
  await app.ready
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
    action('stamp').click() // by-digit is the default; switch it off for direct notes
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
  it('is on by default; in notes mode pick a digit then tap cells', () => {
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
    expect(root.querySelector('.status')!.textContent).toMatch(/single|pair|pointing|reduction/i)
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
    })
    await a.ready
    await a.newGame('medium')
    expect(levels).toEqual(['easy', 'medium'])
    expect(r.querySelector('.level')!.textContent).toBe('Medium')
    a.destroy()
  })
})
