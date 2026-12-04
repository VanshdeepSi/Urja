import { useEffect, useState } from 'react'
import './theme.css'

const KEY = 'urja27.theme'

function applyTheme(light: boolean) {
  const root = document.documentElement
  if (light) root.dataset.theme = 'light'
  else delete root.dataset.theme
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', light ? '#F8F0E3' : '#0B0908')
}

export function ThemeSwitch() {
  const [light, setLight] = useState(() => document.documentElement.dataset.theme === 'light')

  useEffect(() => {
    const restore = () => {
      try {
        const next = localStorage.getItem(KEY) === 'light'
        applyTheme(next)
        setLight(next)
      } catch { /* storage may be disabled */ }
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) restore()
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) restore()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  const toggle = () => {
    const next = !light
    applyTheme(next)
    setLight(next)
    try { localStorage.setItem(KEY, next ? 'light' : 'dark') } catch { /* storage may be disabled */ }
  }

  return (
    <button type="button" className="theme-switch" role="switch" aria-label="Light mode" aria-checked={light}
      title={light ? 'Use dark mode' : 'Use light mode'} onClick={toggle}>
      <span className="theme-switch__track" aria-hidden="true">
        <span className="theme-switch__thumb">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {light ? (
              <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></>
            ) : (
              <path d="M20.5 14.3A8.8 8.8 0 0 1 9.7 3.5 9 9 0 1 0 20.5 14.3Z" />
            )}
          </svg>
        </span>
      </span>
    </button>
  )
}
