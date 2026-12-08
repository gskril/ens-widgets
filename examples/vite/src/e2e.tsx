/**
 * E2E harness: the widget wired to an in-page test wallet that talks to an
 * Anvil fork. Not part of the library.
 *
 *   /e2e.html?rpc=http://127.0.0.1:8545&account=0x...&wallet=7702|eoa&theme=light
 *
 * - `account` must be unlocked on Anvil (a default dev account), so
 *   eth_sendTransaction is forwarded as-is.
 * - wallet=7702: reports atomic `supported` and executes wallet_sendCalls as
 *   one `executeBatch((address,uint256,bytes)[])` call from the account to
 *   itself, so the account must already be EIP-7702 delegated to a contract
 *   with that function.
 * - wallet=eoa: reports atomic `ready` (batching would need an account
 *   upgrade). The widget must never call wallet_sendCalls; if it does, the
 *   call is rejected and recorded in `window.__e2e.violations`.
 *
 * - capabilitiesDelay=ms: wallet_getCapabilities fails for this long after
 *   page load, like a wallet that's still reconnecting.
 *
 * Every wallet request is logged to `window.__e2e.log`.
 */
import 'ens-widgets/styles.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RegistrationWidget, type Theme, type WidgetStatus } from 'ens-widgets'
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  type Address,
  type Hex,
  encodeFunctionData,
  numberToHex,
  parseAbi,
} from 'viem'
import { mainnet } from 'viem/chains'
import {
  WagmiProvider,
  createConfig,
  http,
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
} from 'wagmi'
import { injected } from 'wagmi/connectors'

const query = new URLSearchParams(location.search)
const rpc = query.get('rpc') ?? 'http://127.0.0.1:8545'
const account = query.get('account') as Address
const mode = (query.get('wallet') ?? 'eoa') as '7702' | 'eoa'
const theme = (query.get('theme') ?? 'light') as Theme
const capabilitiesDelay = Number(query.get('capabilitiesDelay') ?? 0)

type Entry = {
  method: string
  params?: unknown
  result?: unknown
  error?: string
}
const e2e = { mode, account, log: [] as Entry[], violations: [] as string[] }
;(window as unknown as { __e2e: typeof e2e }).__e2e = e2e

let rpcId = 0
async function anvil(method: string, params: unknown[] = []) {
  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
  })
  const json = await res.json()
  if (json.error) {
    throw Object.assign(new Error(json.error.message), json.error)
  }
  return json.result
}

const batchAbi = parseAbi([
  'struct Call { address target; uint256 value; bytes data; }',
  'function executeBatch(Call[] calls)',
])

const chainIdHex = numberToHex(mainnet.id)

async function handle(method: string, params: any[] = []): Promise<unknown> {
  switch (method) {
    case 'eth_accounts':
    case 'eth_requestAccounts':
      return [account]
    case 'eth_chainId':
      return chainIdHex
    case 'wallet_switchEthereumChain':
      return null
    case 'wallet_getCapabilities':
      if (performance.now() < capabilitiesDelay) {
        throw Object.assign(new Error('Wallet is reconnecting'), {
          code: 4100,
        })
      }
      return {
        [chainIdHex]: {
          atomic: { status: mode === '7702' ? 'supported' : 'ready' },
        },
      }
    case 'wallet_sendCalls': {
      if (mode !== '7702') {
        e2e.violations.push(`wallet_sendCalls on a non-upgraded wallet`)
        throw Object.assign(new Error('Unsupported'), { code: 4200 })
      }
      const [{ calls }] = params as [
        { calls: { to: Address; data?: Hex; value?: Hex }[] },
      ]
      const hash = await anvil('eth_sendTransaction', [
        {
          from: account,
          to: account,
          data: encodeFunctionData({
            abi: batchAbi,
            functionName: 'executeBatch',
            args: [
              calls.map((c) => ({
                target: c.to,
                value: BigInt(c.value ?? 0),
                data: c.data ?? '0x',
              })),
            ],
          }),
        },
      ])
      return { id: hash }
    }
    case 'wallet_getCallsStatus': {
      const [id] = params as [Hex]
      const receipt = await anvil('eth_getTransactionReceipt', [id])
      return {
        version: '2.0.0',
        id,
        chainId: chainIdHex,
        atomic: true,
        status: !receipt ? 100 : receipt.status === '0x1' ? 200 : 500,
        receipts: receipt
          ? [
              {
                logs: receipt.logs,
                status: receipt.status,
                blockHash: receipt.blockHash,
                blockNumber: receipt.blockNumber,
                gasUsed: receipt.gasUsed,
                transactionHash: receipt.transactionHash,
              },
            ]
          : undefined,
      }
    }
    default:
      return anvil(method, params)
  }
}

const provider = {
  async request({ method, params }: { method: string; params?: any[] }) {
    const entry: Entry = { method, params }
    e2e.log.push(entry)
    try {
      entry.result = await handle(method, params)
      return entry.result
    } catch (err) {
      entry.error = (err as Error).message
      throw err
    }
  },
  on() {},
  removeListener() {},
}

const config = createConfig({
  chains: [mainnet],
  connectors: [
    injected({
      target: () => ({
        id: 'e2e',
        name: `E2E wallet (${mode})`,
        provider: provider as any,
      }),
    }),
  ],
  transports: { [mainnet.id]: http(rpc, { batch: true }) },
  batch: { multicall: true },
})

const queryClient = new QueryClient()

function App() {
  const { mutate: connect } = useConnect()
  const connectors = useConnectors()
  const { mutate: disconnect } = useDisconnect()
  const { address } = useConnection()
  const [status, setStatus] = useState<WidgetStatus>('idle')

  return (
    <main
      style={{
        maxWidth: 440,
        margin: '2rem auto',
        padding: '0 1rem',
        fontFamily: 'system-ui, sans-serif',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span data-testid="wallet">
          {mode} wallet: {address ?? 'disconnected'}
        </span>
        {address ? (
          <button onClick={() => disconnect()}>Disconnect</button>
        ) : (
          <button onClick={() => connect({ connector: connectors[0] })}>
            Connect
          </button>
        )}
      </div>
      <span data-testid="status">status: {status}</span>
      <RegistrationWidget
        connectAction={() => connect({ connector: connectors[0] })}
        onStatusUpdate={setStatus}
        theme={theme}
      />
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </WagmiProvider>
  </StrictMode>
)
