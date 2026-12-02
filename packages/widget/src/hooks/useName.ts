import { useQuery } from '@tanstack/react-query'
import { usePublicClient } from 'wagmi'

import {
  ENS_CONTRACTS,
  type PaymentToken,
  type SupportedChainId,
  ethRegistrarAbi,
} from '../lib/contracts'
import { parseLabel, priceCall } from '../lib/registration'
import { useDebounce } from './useDebounce'

/**
 * Parses a name and reads its availability (per name) and price (per name,
 * duration and token), so changing the duration or token only refetches the
 * price
 */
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

  const availability = useQuery({
    queryKey: ['ens-widgets', 'available', chainId, label],
    queryFn: () =>
      client!.readContract({
        address: ENS_CONTRACTS[chainId].ethRegistrar,
        abi: ethRegistrarAbi,
        functionName: 'isAvailable',
        args: [label!],
      }),
    enabled: !!client && !!label,
  })

  const price = useQuery({
    queryKey: ['ens-widgets', 'price', chainId, label, years, token],
    queryFn: async () => {
      const [base, premium] = await client!.readContract(
        priceCall({ chainId, label: label!, years, token })
      )
      return { base, premium, total: base + premium }
    },
    enabled: !!client && !!label && availability.data === true,
    // Keep showing the last price for this name while a new duration or
    // token loads
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === label ? previous : undefined,
  })

  return {
    label,
    error: parsed?.error,
    isTyping: input !== debounced,
    isAvailable: availability.data,
    isLoading: availability.isLoading,
    isError: availability.isError || price.isError,
    price: price.data,
    isPriceLoading: price.isLoading,
    /** The price shown is for the previous duration or token */
    isPriceStale: price.isPlaceholderData,
  }
}
