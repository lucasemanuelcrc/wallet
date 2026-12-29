import { useEffect, useRef } from 'react'

type Turnstile = { render: (box: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void }
declare global {
  interface Window { turnstile?: Turnstile }
}

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
let loading: Promise<void> | undefined

const load = () =>
  (loading ??= new Promise<void>((done, fail) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload = () => done()
    script.onerror = () => {
      script.remove()
      loading = undefined // the next screen tries again
      fail(new Error('captcha'))
    }
    document.head.append(script)
  }))

/**
 * Cloudflare Turnstile inside a form: it adds the `cf-turnstile-response` field that `captchaToken` reads.
 * A token works once, so give it a new `key` after each attempt. Without a site key it is not there at all.
 */
export function Captcha() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!siteKey) return
    let widget = ''
    let gone = false
    // only once it shows: a form inside a closed window has nothing to check yet
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      load().then(
        () => {
          if (!gone) widget = window.turnstile!.render(box.current!, { sitekey: siteKey, theme: 'light', size: 'flexible', language: 'pt-br' })
        },
        () => {}, // without a token Supabase refuses, and the form says to try again
      )
    })
    seen.observe(box.current!)
    return () => {
      gone = true
      seen.disconnect()
      if (widget) window.turnstile!.remove(widget)
    }
  }, [])
  return siteKey ? <div ref={box} className="captcha" /> : null
}
