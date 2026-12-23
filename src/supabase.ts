import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)

/** What the captcha in a form answered; nothing when the captcha is not configured. */
export const captchaToken = (form: FormData) => String(form.get('cf-turnstile-response') || '') || undefined
