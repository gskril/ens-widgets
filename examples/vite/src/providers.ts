import { createConfig, http } from 'wagmi'
import { mainnet, sepolia } from 'wagmi/chains'
import { baseAccount, walletConnect } from 'wagmi/connectors'

// Get one at https://cloud.reown.com. Browser wallets work without it.
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID

export const config = createConfig({
  chains: [mainnet, sepolia],
  // Browser wallets that announce themselves (EIP-6963) are added by wagmi
  connectors: [
    ...(projectId ? [walletConnect({ projectId })] : []),
    baseAccount({ appName: 'ENS Widgets' }),
  ],
  // Batch JSON-RPC requests and contract reads to cut down on round trips
  transports: {
    [mainnet.id]: http('https://ethereum-rpc.publicnode.com', { batch: true }),
    [sepolia.id]: http('https://ethereum-sepolia-rpc.publicnode.com', {
      batch: true,
    }),
  },
  batch: { multicall: true },
})
