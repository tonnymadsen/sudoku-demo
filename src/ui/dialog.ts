export interface DialogAction {
  label: string
  value: string
  primary?: boolean
}

export interface DialogOptions {
  /** Extra content shown between the text and the buttons. */
  body?: Node
  /** Stack the buttons vertically (menus). */
  column?: boolean
}

/** Modal dialog. Resolves with the chosen action's value, or `'cancel'` on Escape. */
export function showDialog(
  title: string,
  text: string,
  actions: DialogAction[],
  options: DialogOptions = {},
): Promise<string> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.className = 'dialog'
    const h = document.createElement('h2')
    h.textContent = title
    dialog.append(h)
    if (text) {
      const p = document.createElement('p')
      p.textContent = text
      dialog.append(p)
    }
    if (options.body) dialog.append(options.body)
    const form = document.createElement('form')
    form.method = 'dialog'
    if (options.column) form.classList.add('column')
    for (const a of actions) {
      const b = document.createElement('button')
      b.value = a.value
      b.textContent = a.label
      b.className = a.primary ? 'btn primary' : 'btn'
      form.append(b)
    }
    dialog.append(form)
    dialog.addEventListener('close', () => {
      const result = dialog.returnValue || 'cancel'
      dialog.remove()
      resolve(result)
    })
    document.body.append(dialog)
    dialog.showModal()
  })
}
