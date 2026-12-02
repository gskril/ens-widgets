import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { usePublicClient } from 'wagmi'

import { UNIVERSAL_RESOLVER, type SupportedChainId } from '../lib/contracts'

/**
 * The account's verified primary name (the reverse record, checked against
 * forward resolution), or null if it has none.
 */
export function usePrimaryName(
  address: Address | undefined,
  chainId: SupportedChainId | undefined
) {
  const client = usePublicClient({ chainId })

  return useQuery({
    queryKey: ['ens-widgets', 'primary-name', chainId, address],
    queryFn: () =>
      client!.getEnsName({
        address: address!,
        universalResolverAddress: UNIVERSAL_RESOLVER,
      }),
    enabled: !!client && !!address,
    retry: false,
  })
}
