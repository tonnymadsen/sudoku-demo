export interface DialogAction {
  label: string
  value: string
  primary?: boolean
}

/** Modal dialog. Resolves with the chosen action's value, or `'cancel'` on Escape. */
export function showDialog(title: string, text: string, actions: DialogAction[]): Promise<string> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.className = 'dialog'
    const h = document.createElement('h2')
    h.textContent = title
    const p = document.createElement('p')
    p.textContent = text
    const form = document.createElement('form')
    form.method = 'dialog'
    for (const a of actions) {
      const b = document.createElement('button')
      b.value = a.value
      b.textContent = a.label
      b.className = a.primary ? 'btn primary' : 'btn'
      form.append(b)
    }
    dialog.append(h, p, form)
    dialog.addEventListener('close', () => {
      const result = dialog.returnValue || 'cancel'
      dialog.remove()
      resolve(result)
    })
    document.body.append(dialog)
    dialog.showModal()
  })
}
