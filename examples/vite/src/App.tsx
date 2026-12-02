import {
  ConnectButton,
  RainbowKitProvider,
  darkTheme,
  lightTheme,
  useConnectModal,
} from '@rainbow-me/rainbowkit'
import { RegistrationWidget, type Theme, type WidgetStatus } from 'ens-widgets'
import { type ReactNode, useEffect, useState } from 'react'

import './App.css'

const THEMES: { value: Theme; label: string; icon: ReactNode }[] = [
  { value: 'light', label: 'Light', icon: <SunIcon /> },
  { value: 'dark', label: 'Dark', icon: <MoonIcon /> },
  { value: 'system', label: 'System', icon: <MonitorIcon /> },
]

const rainbowKitThemes = {
  light: lightTheme({ accentColor: '#0080bc' }),
  dark: darkTheme({ accentColor: '#3d9fe0' }),
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem('demo-theme') as Theme | null) ?? 'system'
  )

  useEffect(() => localStorage.setItem('demo-theme', theme), [theme])

  return (
    <RainbowKitProvider
      modalSize="compact"
      theme={
        theme === 'system'
          ? {
              lightMode: rainbowKitThemes.light,
              darkMode: rainbowKitThemes.dark,
            }
          : rainbowKitThemes[theme]
      }
    >
      <Demo theme={theme} setTheme={setTheme} />
    </RainbowKitProvider>
  )
}

function Demo({
  theme,
  setTheme,
}: {
  theme: Theme
  setTheme: (theme: Theme) => void
}) {
  const { openConnectModal } = useConnectModal()
  const [status, setStatus] = useState<WidgetStatus>('idle')

  return (
    <main data-theme={theme}>
      <header>
        <div className="theme-switch" role="radiogroup" aria-label="Theme">
          {THEMES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={theme === option.value}
              onClick={() => setTheme(option.value)}
            >
              {option.icon}
              {option.label}
            </button>
          ))}
        </div>
        <ConnectButton showBalance={false} />
      </header>

      <section>
        <RegistrationWidget
          connectAction={openConnectModal}
          onStatusUpdate={setStatus}
          theme={theme}
        />
        <p className="status" data-status={status}>
          Status: {status}
        </p>
      </section>

      <footer>
        <a href="https://github.com/gskril/ens-widgets">GitHub</a>
      </footer>
    </main>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  )
}

function MonitorIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  )
}
