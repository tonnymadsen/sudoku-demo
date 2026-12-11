import { BOX, CELLS, COL, ROW } from '../engine'
import { hintCells } from '../game/hint'
import { findConflicts, sharesUnit, stamping, type GameState } from '../game/state'

export interface Board {
  element: HTMLElement
  render(state: GameState): void
}

/** 9x9 board. Cells are created once; `render` updates them in place. */
export function createBoard(onSelect: (cell: number) => void): Board {
  const element = document.createElement('div')
  element.className = 'board'
  element.setAttribute('role', 'group')
  element.setAttribute('aria-label', 'Sudoku board')

  interface CellView {
    button: HTMLButtonElement
    value: HTMLSpanElement
    notes: HTMLSpanElement
    noteDigits: HTMLSpanElement[]
  }
  const cells: CellView[] = []

  for (let i = 0; i < CELLS; i++) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'cell'
    button.tabIndex = i === 0 ? 0 : -1
    button.dataset.i = String(i)
    button.dataset.r = String(ROW[i])
    button.dataset.c = String(COL[i])
    const value = document.createElement('span')
    value.className = 'v'
    const notes = document.createElement('span')
    notes.className = 'notes'
    const noteDigits: HTMLSpanElement[] = []
    for (let d = 1; d <= 9; d++) {
      const n = document.createElement('span')
      noteDigits.push(n)
      notes.append(n)
    }
    button.append(value, notes)
    cells.push({ button, value, notes, noteDigits })
    element.append(button)
  }

  element.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('.cell')
    if (target) onSelect(Number(target.dataset.i))
  })

  function render(s: GameState): void {
    const conflicts = findConflicts(s.values)
    const sel = s.selected
    const wrong = new Set(s.checked)
    const hint = s.hint ? hintCells(s.hint) : null
    const hintPattern = new Set(hint?.pattern)
    const hintRegion = new Set(hint?.region)
    const hintTargets = new Set(hint?.targets)
    const selValue = stamping(s) ? s.activeDigit! : sel === null ? 0 : s.values[sel]!
    for (let i = 0; i < CELLS; i++) {
      const view = cells[i]!
      const v = s.values[i]!
      const given = s.givens[i] !== 0
      const mask = s.notes[i]!
      const cl = view.button.classList
      cl.toggle('given', given)
      cl.toggle('selected', sel === i)
      cl.toggle('peer', sel !== null && sel !== i && sharesUnit(i, sel))
      cl.toggle('same', selValue !== 0 && v === selValue && sel !== i)
      // Cells that carry the highlighted digit only as a pencil mark get the same tint.
      cl.toggle('note-hit', selValue !== 0 && v === 0 && (mask & (1 << (selValue - 1))) !== 0)
      cl.toggle('conflict', conflicts[i] === 1)
      cl.toggle('wrong', wrong.has(i))
      cl.toggle('hint-region', hintRegion.has(i))
      cl.toggle('hint-target', hintTargets.has(i))
      cl.toggle('hint-pattern', hintPattern.has(i))
      view.value.textContent = v === 0 ? '' : String(v)
      view.notes.hidden = v !== 0 || mask === 0
      if (!view.notes.hidden) {
        for (let d = 0; d < 9; d++) {
          const note = view.noteDigits[d]!
          const on = (mask & (1 << d)) !== 0
          note.textContent = on ? String(d + 1) : ''
          // The selected (or picked) digit stands out among the notes too.
          note.classList.toggle('hl', on && d + 1 === selValue)
        }
      }
      view.button.setAttribute('aria-label', label(i, v, given, mask, conflicts[i] === 1) + (wrong.has(i) ? ', marked wrong' : ''))
      view.button.tabIndex = i === (sel ?? 0) ? 0 : -1
      view.button.setAttribute('aria-pressed', String(sel === i))
    }
    // Keep keyboard focus on the selected cell so screen readers announce it.
    if (sel !== null && element.contains(document.activeElement) && document.activeElement !== cells[sel]!.button) {
      cells[sel]!.button.focus({ preventScroll: true })
    }
  }

  return { element, render }
}

function label(i: number, v: number, given: boolean, mask: number, conflict: boolean): string {
  let text = `Row ${ROW[i]! + 1}, column ${COL[i]! + 1}, box ${BOX[i]! + 1}: `
  if (v !== 0) text += `${given ? 'given ' : ''}${v}${conflict ? ', conflicts' : ''}`
  else if (mask !== 0) text += `empty, notes ${[1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => mask & (1 << (d - 1))).join(' ')}`
  else text += 'empty'
  return text
}
