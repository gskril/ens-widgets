import { ConnectButton, useConnectModal } from '@rainbow-me/rainbowkit'
import { RegistrationWidget, type Theme, type WidgetStatus } from 'ens-widgets'
import { useState } from 'react'

import './App.css'

export default function App() {
  const { openConnectModal } = useConnectModal()
  const [status, setStatus] = useState<WidgetStatus>('idle')
  const [theme, setTheme] = useState<Theme>('light')

  return (
    <main data-theme={theme}>
      <div className="wrapper">
        <div className="toolbar">
          <ConnectButton showBalance={false} />
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as Theme)}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </div>

        <p>status: {status}</p>

        <RegistrationWidget
          connectAction={openConnectModal}
          onStatusUpdate={setStatus}
          theme={theme}
        />
      </div>

      <a href="https://github.com/gskril/ens-widgets">GitHub Repo</a>
    </main>
  )
}
