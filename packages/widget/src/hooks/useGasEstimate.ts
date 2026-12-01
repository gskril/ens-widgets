import { useQuery } from '@tanstack/react-query'
import type { Hex } from 'viem'
import { useConfig, usePublicClient } from 'wagmi'

import { estimateRegistration } from '../lib/gas'
import { getOwnedResolverAddress } from '../lib/resolver'
import { supportsAtomicBatch } from '../lib/wallet'
import type { RegistrationParams } from '../lib/registration'

// The secret doesn't affect gas
const ESTIMATE_SECRET: Hex = `0x${'11'.repeat(32)}`

/**
 * Network fee in wei for the whole registration, from a dry run at the live
 * gas price + 10%. Null if the dry run fails or the RPC can't simulate.
 */
export function useGasEstimate(
  params: RegistrationParams | undefined,
  enabled: boolean
) {
  const config = useConfig()
  const client = usePublicClient({ chainId: params?.chainId })

  return useQuery({
    queryKey: [
      'ens-widgets',
      'gas',
      params?.chainId,
      params?.label,
      params?.owner,
      params?.years,
      params?.token,
      params?.setPrimaryName,
    ],
    queryFn: async () => {
      const p = params!
      const [resolver, batched] = await Promise.all([
        getOwnedResolverAddress(client!, p),
        supportsAtomicBatch(config, p.chainId),
      ])
      const estimate = await estimateRegistration(client!, {
        ...p,
        secret: ESTIMATE_SECRET,
        resolver,
        account: p.owner,
        batched,
      })
      return estimate.failure ? null : (estimate.estimatedCost ?? null)
    },
    enabled: enabled && !!client && !!params,
    refetchInterval: 15_000,
    retry: false,
  })
}
