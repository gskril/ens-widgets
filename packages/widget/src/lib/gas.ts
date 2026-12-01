import { type Address, type PublicClient, formatEther } from 'viem'

import { PAYMENT_TOKENS } from './contracts'
import {
  type Registration,
  type StepCall,
  formatTokenAmount,
  getCommitCall,
  planRegistration,
  simulate,
} from './registration'

/**
 * Wallets tend to overestimate gas, so the widget sets its own: the live gas
 * price + 10% as the fee cap, and the simulated gas used + 30% as the limit
 * (simulated usage is after refunds, so it needs headroom).
 */
const FEE_BUFFER = 110n
const LIMIT_BUFFER = 130n
const TX_BASE_GAS = 21_000n

type Fees = { maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }

/** Gas overrides for one transaction */
export type TxGas = Fees & { gas?: bigint }

async function getFees(client: PublicClient): Promise<Fees> {
  const [gasPrice, priorityFee] = await Promise.all([
    client.getGasPrice(),
    client.estimateMaxPriorityFeePerGas().catch(() => 0n),
  ])
  const maxFeePerGas = (gasPrice * FEE_BUFFER) / 100n
  return {
    maxFeePerGas,
    maxPriorityFeePerGas:
      priorityFee < maxFeePerGas ? priorityFee : maxFeePerGas,
  }
}

function withLimit(fees: Fees, gasUsed: bigint | undefined): TxGas {
  return gasUsed === undefined
    ? fees
    : { ...fees, gas: (gasUsed * LIMIT_BUFFER) / 100n }
}

/**
 * Gas for calls about to be sent in order. Without `eth_simulateV1` support,
 * only the fees are set and the wallet estimates the limits.
 */
export async function getTxGas(
  client: PublicClient,
  account: Address,
  calls: StepCall[]
): Promise<TxGas[]> {
  const fees = await getFees(client)
  const gas = await simulate(client, {
    account,
    before: [],
    after: calls,
    delay: 1n,
  }).then(
    (result) => result.gas,
    () => []
  )
  return calls.map((_, i) => withLimit(fees, gas[i]))
}

/**
 * Plans and dry-runs a whole registration in the order it's sent: commit now,
 * setup and register after the wait. `estimatedCost` (undefined if the RPC
 * can't simulate) counts the base transaction cost once for a wallet batch
 * rather than once per call.
 */
export async function estimateRegistration(
  client: PublicClient,
  r: Registration & {
    account: Address
    setPrimaryName: boolean
    batched: boolean
  }
) {
  const [plan, fees] = await Promise.all([
    planRegistration(client, r),
    getFees(client),
  ])
  const after = [...plan.setup, ...plan.register]
  const simulation = await simulate(client, {
    account: r.account,
    before: [getCommitCall(r)],
    after,
    delay: 600n,
  }).catch((err) => {
    console.warn('[ens-widgets] Skipping simulation', err)
    return undefined
  })

  const batchSavings =
    r.batched && after.length > 1 ? TX_BASE_GAS * BigInt(after.length - 1) : 0n

  return {
    plan,
    failure: simulation?.failure,
    commitGas: withLimit(fees, simulation?.gas[0]),
    estimatedCost:
      simulation && (simulation.gasUsed - batchSavings) * fees.maxFeePerGas,
  }
}

/** Why the account can't pay for the registration, if it can't */
export function getFundsError(
  { plan, estimatedCost }: Awaited<ReturnType<typeof estimateRegistration>>,
  token: Registration['token']
) {
  if (plan.tokenBalance < plan.price.total) {
    return `You need ${formatTokenAmount(plan.price.total, token)} in ${PAYMENT_TOKENS[token].symbol} to register this name`
  }
  if (estimatedCost !== undefined && plan.ethBalance < estimatedCost) {
    return `You need about ${formatEth(estimatedCost)} ETH for network fees to register this name`
  }
}

/** Wei as ETH to 2 significant digits, e.g. 0.0012 */
export function formatEth(wei: bigint) {
  return Number(formatEther(wei)).toLocaleString('en-US', {
    maximumSignificantDigits: 2,
  })
}
