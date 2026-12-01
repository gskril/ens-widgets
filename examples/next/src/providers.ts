import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { http } from 'wagmi'
import { mainnet, sepolia } from 'wagmi/chains'

export const config = getDefaultConfig({
  appName: 'ENS Widgets',
  // Get one at https://cloud.reown.com. Browser wallets work without it.
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? 'ens-widgets',
  chains: [mainnet, sepolia],
  // Batch JSON-RPC requests and contract reads to cut down on round trips
  transports: {
    [mainnet.id]: http(undefined, { batch: true }),
    [sepolia.id]: http(undefined, { batch: true }),
  },
  batch: { multicall: true },
  ssr: true,
})
