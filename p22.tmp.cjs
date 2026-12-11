const fs = require('fs')
function patch(file, pairs) {
  let s = fs.readFileSync(file, 'utf8')
  for (const [a, b] of pairs) {
    if (a instanceof RegExp) { if (!a.test(s)) throw new Error(file + ': missing ' + a); s = s.replace(a, () => b) }
    else { if (!s.includes(a)) throw new Error(file + ': missing ' + a); s = s.replace(a, () => b) }
  }
  fs.writeFileSync(file, s)
}
patch('src/game/state.ts', [
 [/\/\*\* "By digit" notes \(default on\)[^\n]*\n/, `/** "By digit" (default on): pick a digit, then tap cells to place it (or toggle its note in notes mode). */\n`],
 [`/** True when cell taps toggle the active digit's note. */\nexport function stamping(s: GameState): boolean {\n  return s.notesMode && s.stamp && s.activeDigit !== null\n}`, `/** True when cell taps apply the picked digit (as a digit, or as a note in notes mode). */\nexport function stamping(s: GameState): boolean {\n  return s.stamp && s.activeDigit !== null\n}\n\n/** Put a digit in a cell: clears its notes and the digit from peer notes, counts a mistake if wrong. */\nfunction placeDigit(s: GameState, cell: number, digit: number): GameState {\n  const bit = 1 << (digit - 1)\n  const values = s.values.slice()\n  const notes = s.notes.slice()\n  values[cell] = digit\n  notes[cell] = 0\n  for (const p of PEERS[cell]!) notes[p]! &= ~bit\n  const next = commit(s, values, notes)\n  return digit === s.solution[cell] ? next : { ...next, mistakes: s.mistakes + 1 }\n}`],
 [/    case 'tap': \{[\s\S]*?\n    \}\n\n    case 'toggleStamp'/, `    case 'tap': {
      const picked = a.cell !== s.selected ? { ...s, selected: a.cell } : s
      const cell = a.cell
      if (!stamping(s) || s.solved || s.givens[cell] !== 0) return picked
      const digit = s.activeDigit!
      if (s.notesMode) {
        if (s.values[cell] !== 0) return picked
        const notes = s.notes.slice()
        notes[cell]! ^= 1 << (digit - 1)
        return { ...commit(s, s.values, notes), selected: cell }
      }
      if (s.values[cell] === digit) {
        // Tapping a cell that already has the picked digit takes it back out.
        const values = s.values.slice()
        values[cell] = 0
        return { ...commit(s, values, s.notes.slice()), selected: cell }
      }
      return { ...placeDigit(s, cell, digit), selected: cell }
    }

    case 'toggleStamp'`],
 [`      if (s.notesMode && s.stamp) return { ...s, activeDigit: s.activeDigit === a.digit ? null : a.digit }`, `      if (s.stamp) return { ...s, activeDigit: s.activeDigit === a.digit ? null : a.digit }`],
 [/      if \(s\.values\[cell\] === a\.digit\) return s\n      const values = s\.values\.slice\(\)\n      const notes = s\.notes\.slice\(\)\n      values\[cell\] = a\.digit\n      notes\[cell\] = 0\n      for \(const p of PEERS\[cell\]!\) notes\[p\]! &= ~bit\n      const next = commit\(s, values, notes\)\n      return a\.digit === s\.solution\[cell\] \? next : \{ \.\.\.next, mistakes: s\.mistakes \+ 1 \}/, `      if (s.values[cell] === a.digit) return s\n      return placeDigit(s, cell, a.digit)`],
])
patch('src/ui/board.ts', [
 [`      cl.toggle('same', selValue !== 0 && v === selValue && sel !== i)`, `      cl.toggle('same', selValue !== 0 && v === selValue && sel !== i)\n      // Cells that carry the highlighted digit only as a pencil mark get the same tint.\n      cl.toggle('note-hit', selValue !== 0 && v === 0 && (mask & (1 << (selValue - 1))) !== 0)`],
])
patch('src/styles.css', [
 [`.cell.same {\n  background: var(--same);\n}`, `.cell.same,\n.cell.note-hit {\n  background: var(--same);\n}`],
 [`.controls.notes-on .pad .digit[aria-pressed='true'] {`, `.controls .pad .digit[aria-pressed='true'],\n.controls.notes-on .pad .digit[aria-pressed='true'] {`],
])
patch('src/ui/controls.ts', [[`title: 'In notes mode: pick a digit, then tap cells to toggle that note',`, `title: 'Pick a digit, then tap cells to place it (or its note, in Notes mode)',`]])
