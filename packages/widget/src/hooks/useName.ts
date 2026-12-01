import { useQuery } from '@tanstack/react-query'
import { usePublicClient } from 'wagmi'

import {
  ENS_CONTRACTS,
  MULTICALL3,
  type PaymentToken,
  type SupportedChainId,
  ethRegistrarAbi,
} from '../lib/contracts'
import { parseLabel, priceCall } from '../lib/registration'
import { useDebounce } from './useDebounce'

/** Parses a name and reads its availability and price in one multicall */
export function useName({
  input,
  years,
  token,
  chainId,
}: {
  input: string
  years: number
  token: PaymentToken
  chainId: SupportedChainId
}) {
  const debounced = useDebounce(input, 300)
  const parsed = parseLabel(debounced)
  const label = parsed?.label
  const client = usePublicClient({ chainId })

  const query = useQuery({
    queryKey: ['ens-widgets', 'name', chainId, label, years, token],
    queryFn: async () => {
      const [available, price] = await client!.multicall({
        multicallAddress: MULTICALL3,
        allowFailure: true,
        contracts: [
          {
            address: ENS_CONTRACTS[chainId].ethRegistrar,
            abi: ethRegistrarAbi,
            functionName: 'isAvailable',
            args: [label!],
          },
          priceCall({ chainId, label: label!, years, token }),
        ],
      })
      if (available.status === 'failure') throw available.error
      if (!available.result) return { available: false }
      if (price.status === 'failure') throw price.error
      const [base, premium] = price.result
      return {
        available: true,
        price: { base, premium, total: base + premium },
      }
    },
    enabled: !!client && !!label,
  })

  return {
    label,
    error: parsed?.error,
    isTyping: input !== debounced,
    isAvailable: query.data?.available,
    isLoading: query.isLoading,
    isError: query.isError,
    price: query.data?.price,
  }
}
