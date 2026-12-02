import type { Config } from 'wagmi'
import { getCapabilities } from 'wagmi/actions'

/**
 * Whether the connected wallet can already run calls atomically (EIP-5792).
 * Only `supported` counts: `ready` means sending a batch would prompt the
 * user to upgrade their account (EIP-7702), which the widget never does.
 */
export async function supportsAtomicBatch(config: Config, chainId: number) {
  try {
    const capabilities = await getCapabilities(config, { chainId })
    return (
      (capabilities as { atomic?: { status?: string } }).atomic?.status ===
      'supported'
    )
  } catch {
    return false
  }
}
