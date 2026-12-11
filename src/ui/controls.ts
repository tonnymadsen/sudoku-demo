import { digitCounts, type Action, type GameState } from '../game/state'

export interface Controls {
  element: HTMLElement
  render(state: GameState): void
}

function button(label: string, className: string, attrs: Record<string, string> = {}): HTMLButtonElement {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = className
  b.textContent = label
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v)
  return b
}

/** Undo / redo / notes toolbar plus the number pad (digits 1-9 and erase). */
export function createControls(dispatch: (a: Action) => void): Controls {
  const element = document.createElement('div')
  element.className = 'controls'

  const toolbar = document.createElement('div')
  toolbar.className = 'toolbar'
  const undo = button('Undo', 'btn', { 'data-action': 'undo' })
  const redo = button('Redo', 'btn', { 'data-action': 'redo' })
  const notes = button('Notes', 'btn toggle', { 'data-action': 'notes', 'aria-pressed': 'false' })
  toolbar.append(undo, redo, notes)

  const pad = document.createElement('div')
  pad.className = 'pad'
  const digitButtons: HTMLButtonElement[] = []
  for (let d = 1; d <= 9; d++) {
    const b = button(String(d), 'btn digit', { 'data-digit': String(d), 'aria-label': `Enter ${d}` })
    digitButtons.push(b)
    pad.append(b)
  }
  const erase = button('Erase', 'btn erase', { 'data-action': 'erase' })
  pad.append(erase)

  undo.addEventListener('click', () => dispatch({ type: 'undo' }))
  redo.addEventListener('click', () => dispatch({ type: 'redo' }))
  notes.addEventListener('click', () => dispatch({ type: 'toggleNotes' }))
  erase.addEventListener('click', () => dispatch({ type: 'erase' }))
  pad.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-digit]')
    if (target) dispatch({ type: 'digit', digit: Number(target.dataset.digit) })
  })

  element.append(toolbar, pad)

  function render(s: GameState): void {
    undo.disabled = s.undo.length === 0
    redo.disabled = s.redo.length === 0
    notes.setAttribute('aria-pressed', String(s.notesMode))
    element.classList.toggle('notes-on', s.notesMode)
    const counts = digitCounts(s.values)
    digitButtons.forEach((b, i) => {
      b.disabled = counts[i + 1]! >= 9
    })
  }

  return { element, render }
}
