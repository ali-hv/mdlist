import { useEffect, useRef } from 'react'

type TurnstileAPI = {
  render: (container: HTMLElement, options: {
    sitekey: string; action: string; language: string; theme: string; size: string
    callback: (token: string) => void
    'expired-callback': () => void
    'error-callback': () => void
  }) => string
  remove: (id: string) => void
}
declare global { interface Window { turnstile?: TurnstileAPI } }
export const turnstileKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim()

let scriptPromise: Promise<TurnstileAPI> | undefined
function loadWidget() {
  if (!scriptPromise) {
    scriptPromise = new Promise<TurnstileAPI>((resolve, reject) => {
      if (window.turnstile) { resolve(window.turnstile); return }
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('Widget unavailable'))
      script.onerror = () => reject(new Error('Widget unavailable'))
      document.head.append(script)
    }).catch(error => { scriptPromise = undefined; throw error })
  }
  return scriptPromise
}

export function Turnstile({ token, error }: { token: (value: string) => void; error: (value: string) => void }) {
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let dispose: (() => void) | undefined
    let active = true
    loadWidget().then(api => {
      if (!active || !container.current) return
      const id = api.render(container.current, {
        sitekey: turnstileKey, action: 'extract', language: 'fa', theme: 'light', size: 'flexible',
        callback: token, 'expired-callback': () => token(''),
        'error-callback': () => { token(''); error('تأیید امنیتی در دسترس نیست. دوباره تلاش کنید.') },
      })
      dispose = () => api.remove(id)
    }).catch(() => { if (active) error('بارگذاری تأیید امنیتی انجام نشد.') })
    return () => { active = false; dispose?.() }
  }, [token, error])
  return <div ref={container} className="turnstile" />
}
