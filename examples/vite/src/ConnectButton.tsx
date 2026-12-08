import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  type Connector,
  useChains,
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
  useEnsAvatar,
  useEnsName,
  useSwitchChain,
} from 'wagmi'
import { mainnet, sepolia } from 'wagmi/chains'

/**
 * A minimal connect button and modal. Any wallet UI works with the widget:
 * pass whatever opens it as `connectAction`.
 */
export function ConnectButton({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { address, chain, chainId } = useConnection()
  // ENS names live on mainnet, or on Sepolia for wallets on Sepolia. Any
  // other chain falls back to mainnet.
  const ensChainId = chainId === sepolia.id ? sepolia.id : mainnet.id
  const { data: ensName } = useEnsName({ address, chainId: ensChainId })
  const { data: ensAvatar } = useEnsAvatar({
    name: ensName ?? undefined,
    chainId: ensChainId,
  })

  if (!address) {
    return (
      <>
        <button
          type="button"
          className="connect-button"
          onClick={() => onOpenChange(true)}
        >
          Connect Wallet
        </button>
        <Modal
          open={open}
          onClose={() => onOpenChange(false)}
          title="Connect a Wallet"
        >
          <WalletList onConnected={() => onOpenChange(false)} />
        </Modal>
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        // `chain` is only set for networks in the wagmi config
        className={
          chain ? 'connect-button account' : 'connect-button wrong-network'
        }
        onClick={() => onOpenChange(true)}
      >
        {chain ? (
          <>
            {ensAvatar && <img src={ensAvatar} alt="" />}
            {ensName ?? truncate(address)}
          </>
        ) : (
          'Wrong network'
        )}
      </button>
      <Modal
        open={open}
        onClose={() => onOpenChange(false)}
        title={ensName ?? truncate(address)}
      >
        <AccountDetails
          address={address}
          onDisconnect={() => onOpenChange(false)}
        />
      </Modal>
    </>
  )
}

function WalletList({ onConnected }: { onConnected: () => void }) {
  const connectors = useConnectors()
  const connect = useConnect({ mutation: { onSuccess: onConnected } })
  const pending = connect.isPending ? connect.variables?.connector : undefined

  function handleConnect(connector: Connector) {
    // WalletConnect opens its own QR code modal on top of the page
    if (connector.type === 'walletConnect') onConnected()
    connect.mutate({ connector })
  }

  // Browser wallets (EIP-6963) first
  const sorted = [...connectors].sort(
    (a, b) => Number(b.type === 'injected') - Number(a.type === 'injected')
  )

  return (
    <>
      <ul className="wallet-list">
        {sorted.map((connector) => (
          <li key={connector.uid}>
            <button
              type="button"
              disabled={connect.isPending}
              aria-busy={pending === connector}
              onClick={() => handleConnect(connector)}
            >
              {connector.icon ? (
                <img src={connector.icon} alt="" />
              ) : (
                <span className="wallet-icon" aria-hidden>
                  {connector.name[0]}
                </span>
              )}
              {connector.name}
              {pending === connector && (
                <span className="spinner" aria-hidden />
              )}
            </button>
          </li>
        ))}
      </ul>
      {connectors.length === 0 && (
        <p className="modal-note">
          No browser wallet found. Install one, or set
          VITE_WALLETCONNECT_PROJECT_ID to connect with WalletConnect.
        </p>
      )}
      {connect.isPending && (
        <p className="modal-note">Confirm the connection in your wallet.</p>
      )}
      {connect.error && (
        <p className="modal-error" role="alert">
          {'shortMessage' in connect.error
            ? connect.error.shortMessage
            : connect.error.message}
        </p>
      )}
    </>
  )
}

function AccountDetails({
  address,
  onDisconnect,
}: {
  address: string
  onDisconnect: () => void
}) {
  const { chain } = useConnection()
  const chains = useChains()
  const switchChain = useSwitchChain()
  const disconnect = useDisconnect()
  const [copied, setCopied] = useState(false)

  return (
    <>
      <div className="chain-switch" role="radiogroup" aria-label="Network">
        {chains.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={chain?.id === c.id}
            disabled={switchChain.isPending}
            onClick={() => switchChain.mutate({ chainId: c.id })}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="account-actions">
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(address)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? 'Copied!' : 'Copy Address'}
        </button>
        <button
          type="button"
          onClick={() => {
            disconnect.mutate()
            onDisconnect()
          }}
        >
          Disconnect
        </button>
      </div>
    </>
  )
}

/** Native <dialog>: Escape, focus and the backdrop come from the browser */
function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      // A click on the dialog itself, not its content, is on the backdrop
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-content">
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

function truncate(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}
