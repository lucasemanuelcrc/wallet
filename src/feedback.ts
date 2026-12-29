const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>, ...children: Node[]) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

/** Our own confirmation window. Resolves true only when the action button is pressed. */
export function ask(title: string, text: string, action: string, danger = true) {
  // the safe choice comes first, so it receives the focus
  const form = element('form', { method: 'dialog' },
    element('h2', { textContent: title }),
    element('p', { className: 'hint', textContent: text }),
    element('div', { className: 'form-actions' },
      element('button', { value: 'no', textContent: 'Voltar', className: 'button secondary' }),
      element('button', { value: 'yes', textContent: action, className: danger ? 'button danger' : 'button' }),
    ),
  )
  const dialog = element('dialog', { className: 'panel', ariaLabel: title }, form)
  document.body.append(dialog)
  dialog.showModal()
  return new Promise<boolean>((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(dialog.returnValue === 'yes')
    })
  })
}

let note: HTMLDivElement | undefined
let timers: ReturnType<typeof setTimeout>[] = []

/** A short notice that something was saved. A popover, so it also shows above an open window. */
export function toast(message: string) {
  if (!note) {
    note = element('div', { className: 'toast', popover: 'manual', role: 'status' })
    document.body.append(note)
  }
  const box = note
  timers.forEach(clearTimeout)
  if (box.matches(':popover-open')) box.hidePopover()
  box.textContent = ''
  box.showPopover()
  // filled after it is visible, so screen readers announce it
  timers = [setTimeout(() => (box.textContent = message), 50), setTimeout(() => box.hidePopover(), 4000)]
}
