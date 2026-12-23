import { useState } from 'react'

/** A choice made on a screen, kept in the address after "?", so reloading or sharing it brings it back. */
export function useParam(name: string, fallback: string, valid: (value: string) => boolean = () => true) {
  const [value, setValue] = useState(() => {
    const found = new URLSearchParams(window.location.hash.split('?')[1]).get(name)
    return found !== null && valid(found) ? found : fallback
  })
  const set = (next: string) => {
    setValue(next)
    const [path, query] = window.location.hash.split('?')
    const params = new URLSearchParams(query)
    if (next === fallback) params.delete(name)
    else params.set(name, next)
    const rest = params.toString()
    // replaced, not pushed: "back" should leave the screen rather than undo each letter
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${path || '#/'}${rest ? `?${rest}` : ''}`)
  }
  return [value, set] as const
}
