import {
  type Address,
  BaseError,
  ContractFunctionRevertedError,
  type Hex,
  type PublicClient,
  bytesToHex,
  decodeErrorResult,
  decodeFunctionResult,
  encodeAbiParameters,
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  isAddressEqual,
  keccak256,
  zeroAddress,
} from 'viem'
import { getBlock, simulateBlocks } from 'viem/actions'
import { namehash, normalize } from 'viem/ens'

import {
  ENS_CONTRACTS,
  LEGACY_REGISTRY,
  MULTICALL3,
  PAYMENT_TOKENS,
  type PaymentToken,
  type SupportedChainId,
  ethRegistrarAbi,
  legacyRegistryAbi,
  nameResolverAbi,
  permissionedResolverAbi,
  reverseRegistrarAbi,
} from './contracts'
import { ethAddressRecordCall, getResolverCall } from './resolver'

const SECONDS_PER_YEAR = 31_536_000

function yearsToSeconds(years: number) {
  return BigInt(Math.round(years * SECONDS_PER_YEAR))
}

type ParsedLabel =
  { label: string; error?: undefined } | { label?: undefined; error: string }

/** Normalizes user input into a .eth label, without the suffix */
export function parseLabel(input: string): ParsedLabel | undefined {
  const trimmed = input.trim()
  if (!trimmed) return undefined

  let label: string
  try {
    label = normalize(trimmed.replace(/\.eth$/i, ''))
  } catch {
    return { error: 'Invalid name' }
  }

  if (label.includes('.')) return { error: 'Subnames are not supported' }
  if ([...label].length < 3) return { error: 'Must be 3+ characters' }
  if (new TextEncoder().encode(label).length > 255) {
    return { error: 'Name is too long' }
  }

  return { label }
}

export function formatTokenAmount(amount: bigint, token: PaymentToken) {
  const value = Number(formatUnits(amount, PAYMENT_TOKENS[token].decimals))
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function randomSecret(): Hex {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
}

export type RegistrationParams = {
  chainId: SupportedChainId
  label: string
  owner: Address
  years: number
  token: PaymentToken
  referrer: Hex
  setPrimaryName: boolean
}

export type Registration = {
  chainId: SupportedChainId
  label: string
  owner: Address
  years: number
  token: PaymentToken
  secret: Hex
  resolver: Address
  referrer: Hex
}

/** Same as the registrar's `makeCommitment`, computed locally. */
function makeCommitment(r: Registration) {
  return keccak256(
    encodeAbiParameters(
      [
        { type: 'string' },
        { type: 'address' },
        { type: 'bytes32' },
        { type: 'address' },
        { type: 'address' },
        { type: 'uint64' },
        { type: 'bytes32' },
      ],
      [
        r.label,
        r.owner,
        r.secret,
        zeroAddress,
        r.resolver,
        yearsToSeconds(r.years),
        r.referrer,
      ]
    )
  )
}

export function getRegisterArgs(r: Registration) {
  return [
    r.label,
    r.owner,
    r.secret,
    zeroAddress,
    r.resolver,
    yearsToSeconds(r.years),
    ENS_CONTRACTS[r.chainId][r.token],
    r.referrer,
  ] as const
}

/** Reads the registration price for `r` */
export function priceCall(
  r: Pick<Registration, 'chainId' | 'label' | 'years' | 'token'>
) {
  const contracts = ENS_CONTRACTS[r.chainId]
  return {
    address: contracts.ethRegistrar,
    abi: ethRegistrarAbi,
    functionName: 'getRegisterPrice',
    args: [r.label, yearsToSeconds(r.years), contracts[r.token]],
  } as const
}

export type StepCall = {
  step: 'approve' | 'resolver' | 'commit' | 'register' | 'primary'
  to: Address
  data: Hex
}

export function getCommitCall(r: Registration): StepCall {
  return {
    step: 'commit',
    to: ENS_CONTRACTS[r.chainId].ethRegistrar,
    data: encodeFunctionData({
      abi: ethRegistrarAbi,
      functionName: 'commit',
      args: [makeCommitment(r)],
    }),
  }
}

/**
 * Plans the calls around the commit from current chain state, reading it all
 * in one multicall:
 * - `setup`: approve the token if the allowance is short, deploy or configure
 *   the owner's resolver if the name doesn't resolve to them yet, and set the
 *   primary name if requested and not already set
 * - `register`: the register call
 * Also returns the price and the account's balances, for the funds check.
 */
export async function planRegistration(
  client: PublicClient,
  r: Registration & { account: Address; setPrimaryName: boolean }
) {
  const contracts = ENS_CONTRACTS[r.chainId]
  const token = { address: contracts[r.token], abi: erc20Abi } as const
  const reverseNode = namehash(
    `${r.account.slice(2).toLowerCase()}.addr.reverse`
  )

  const [
    [price, allowance, tokenBalance, reverseResolver, record],
    code,
    ethBalance,
  ] = await Promise.all([
    client.multicall({
      multicallAddress: MULTICALL3,
      allowFailure: true,
      contracts: [
        priceCall(r),
        {
          ...token,
          functionName: 'allowance',
          args: [r.account, contracts.ethRegistrar],
        },
        { ...token, functionName: 'balanceOf', args: [r.account] },
        {
          address: LEGACY_REGISTRY,
          abi: legacyRegistryAbi,
          functionName: 'resolver',
          args: [reverseNode],
        },
        ethAddressRecordCall(r.resolver, r.label),
      ],
    }),
    client.getCode({ address: r.resolver }),
    client.getBalance({ address: r.account }),
  ])

  if (price.status === 'failure') throw price.error
  const [base, premium] = price.result
  const total = base + premium

  const setup: StepCall[] = []
  if (allowance.status === 'failure' || allowance.result < total) {
    setup.push({
      step: 'approve',
      to: token.address,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: 'approve',
        args: [contracts.ethRegistrar, total],
      }),
    })
  }

  const ethRecord =
    record.status === 'success' && record.result !== '0x'
      ? decodeFunctionResult({
          abi: permissionedResolverAbi,
          functionName: 'addr',
          data: record.result,
        })
      : undefined
  if (!ethRecord || !isAddressEqual(ethRecord, r.owner)) {
    const deployed = !!code && code !== '0x'
    setup.push({ step: 'resolver', ...getResolverCall({ ...r, deployed }) })
  }

  // The reverse record can be set before the name is registered: apps only
  // show it once the name resolves back to the account
  if (r.setPrimaryName) {
    const name = `${r.label}.eth`
    const current =
      reverseResolver.status === 'success' &&
      reverseResolver.result !== zeroAddress
        ? await client
            .readContract({
              address: reverseResolver.result,
              abi: nameResolverAbi,
              functionName: 'name',
              args: [reverseNode],
            })
            .catch(() => undefined)
        : undefined
    if (current !== name) {
      setup.push({
        step: 'primary',
        to: contracts.reverseRegistrar,
        data: encodeFunctionData({
          abi: reverseRegistrarAbi,
          functionName: 'setName',
          args: [name],
        }),
      })
    }
  }

  const register: StepCall[] = [
    {
      step: 'register',
      to: contracts.ethRegistrar,
      data: encodeFunctionData({
        abi: ethRegistrarAbi,
        functionName: 'register',
        args: getRegisterArgs(r),
      }),
    },
  ]

  return {
    price: { base, premium, total },
    tokenBalance: tokenBalance.status === 'success' ? tokenBalance.result : 0n,
    ethBalance,
    setup,
    register,
  }
}

export type CallFailure = { step: StepCall['step']; error: unknown }

/**
 * Replays calls with `eth_simulateV1`: `before` now, `after` in a block
 * `delay` seconds later. Resolves to the first failing call (if any) and the
 * gas used by each call before it. Throws if the RPC can't simulate.
 */
export async function simulate(
  client: PublicClient,
  {
    account,
    before,
    after,
    delay,
  }: { account: Address; before: StepCall[]; after: StepCall[]; delay: bigint }
): Promise<{ failure?: CallFailure; gas: bigint[]; gasUsed: bigint }> {
  const { timestamp } = await getBlock(client)
  const from = ({ to, data }: StepCall) => ({ account, to, data })
  const blocks = await simulateBlocks(client, {
    blocks: [
      ...(before.length ? [{ calls: before.map(from) }] : []),
      {
        blockOverrides: { time: timestamp + delay },
        calls: after.map(from),
      },
    ],
  })

  const calls = [...before, ...after]
  const results = blocks.flatMap((block) => block.calls)
  const gas: bigint[] = []
  for (const [i, result] of results.entries()) {
    if (result.status === 'failure') {
      const failure = { step: calls[i].step, error: result.error }
      return { failure, gas, gasUsed: sum(gas) }
    }
    gas.push(result.gasUsed)
  }
  return { gas, gasUsed: sum(gas) }
}

const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n)

/** The decoded custom error from a contract revert, if there is one */
export function getRevertError(err: unknown) {
  if (!(err instanceof BaseError)) return undefined
  const revert = err.walk((e) => e instanceof ContractFunctionRevertedError)
  if (!(revert instanceof ContractFunctionRevertedError)) return undefined
  if (revert.data) {
    return { name: revert.data.errorName, args: revert.data.args ?? [] }
  }
  if (!revert.raw) return undefined
  try {
    const decoded = decodeErrorResult({
      abi: ethRegistrarAbi,
      data: revert.raw,
    })
    return { name: decoded.errorName, args: decoded.args ?? [] }
  } catch {
    return undefined
  }
}

export function getErrorMessage(err: unknown) {
  const revert = getRevertError(err)
  if (revert) {
    switch (revert.name) {
      case 'NameNotAvailable':
        return 'This name was just registered by someone else'
      case 'CommitmentTooOld':
        return 'Your reservation expired, please start again'
      case 'PaymentTokenNotSupported':
        return 'That payment token is not supported'
      case 'SafeERC20FailedOperation':
        return 'Token transfer failed. Check your balance and approval'
      case 'ERC20InsufficientBalance':
        return 'Not enough tokens to pay for this name'
      case 'ERC20InsufficientAllowance':
        return 'Token approval is too low, please try again'
      case 'EACUnauthorizedAccountRoles':
        return "The ENS registrar isn't accepting registrations on this network yet"
      default:
        return `Transaction would fail (${revert.name})`
    }
  }

  if (err instanceof BaseError) {
    if (err.walk((e) => (e as { code?: number }).code === 4001)) {
      return 'Transaction rejected'
    }
    return err.shortMessage
  }

  return err instanceof Error ? err.message : 'Something went wrong'
}
