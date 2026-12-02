import {
  type Address,
  type PublicClient,
  concat,
  encodeAbiParameters,
  encodeFunctionData,
  getContractAddress,
  keccak256,
  stringToBytes,
  toHex,
} from 'viem'
import { namehash, packetToBytes } from 'viem/ens'

import {
  ENS_CONTRACTS,
  type SupportedChainId,
  permissionedResolverAbi,
  verifiableFactoryAbi,
} from './contracts'

/**
 * Each account gets its own ENSv2 PermissionedResolver, deployed through the
 * VerifiableFactory with CREATE2 and an owner-derived salt. The address is
 * known before deployment, only the owner can deploy it, and it matches the
 * one ens-cli's `resolver deploy` picks.
 */

const OWNED_RESOLVER_SALT_ID = keccak256(stringToBytes('OwnedResolver'))
// EnhancedAccessControl packs roles in 4-bit groups: a 1 in each grants all
const ALL_ROLES = BigInt(`0x${'1'.repeat(64)}`)
const COIN_TYPE_ETH = 60n

function ownedResolverSalt(owner: Address) {
  return BigInt(
    keccak256(
      encodeAbiParameters(
        [{ type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }],
        [OWNED_RESOLVER_SALT_ID, owner, 0n]
      )
    )
  )
}

// The factory's proxy logic never changes, so read it once per chain
const proxyLogic = new Map<SupportedChainId, Promise<Address>>()

/** The address of `owner`'s resolver, whether or not it's deployed yet */
export async function getOwnedResolverAddress(
  client: PublicClient,
  { chainId, owner }: { chainId: SupportedChainId; owner: Address }
) {
  const factory = ENS_CONTRACTS[chainId].verifiableFactory
  if (!proxyLogic.has(chainId)) {
    const read = client.readContract({
      address: factory,
      abi: verifiableFactoryAbi,
      functionName: 'proxyLogic',
    })
    read.catch(() => proxyLogic.delete(chainId))
    proxyLogic.set(chainId, read)
  }

  const outerSalt = keccak256(
    encodeAbiParameters(
      [{ type: 'address' }, { type: 'uint256' }],
      [owner, ownedResolverSalt(owner)]
    )
  )
  return getContractAddress({
    bytecode: concat([
      '0x3d604d80600a3d3981f3363d3d373d3d3d363d73',
      await proxyLogic.get(chainId)!,
      '0x5af43d82803e903d91602b57fd5bf3',
      outerSalt,
    ]),
    from: factory,
    opcode: 'CREATE2',
    salt: outerSalt,
  })
}

/** Reads the name's ETH address on a resolver, before the name is linked to it */
export function ethAddressRecordCall(resolver: Address, label: string) {
  const name = `${label}.eth`
  return {
    address: resolver,
    abi: permissionedResolverAbi,
    functionName: 'resolve',
    args: [
      toHex(packetToBytes(name)),
      encodeFunctionData({
        abi: permissionedResolverAbi,
        functionName: 'addr',
        args: [namehash(name)],
      }),
    ],
  } as const
}

function setEthAddressData(label: string, owner: Address) {
  return encodeFunctionData({
    abi: permissionedResolverAbi,
    functionName: 'setAddress',
    args: [toHex(packetToBytes(`${label}.eth`)), COIN_TYPE_ETH, owner],
  })
}

/**
 * The call that makes `label.eth` resolve to `owner` through their resolver:
 * deploy it (initialized with the record) if it doesn't exist, otherwise set
 * the record on it.
 */
export function getResolverCall({
  chainId,
  owner,
  label,
  resolver,
  deployed,
}: {
  chainId: SupportedChainId
  owner: Address
  label: string
  resolver: Address
  deployed: boolean
}) {
  if (deployed) {
    return { to: resolver, data: setEthAddressData(label, owner) }
  }

  const contracts = ENS_CONTRACTS[chainId]
  return {
    to: contracts.verifiableFactory,
    data: encodeFunctionData({
      abi: verifiableFactoryAbi,
      functionName: 'deployProxy',
      args: [
        contracts.permissionedResolverImpl,
        ownedResolverSalt(owner),
        encodeFunctionData({
          abi: permissionedResolverAbi,
          functionName: 'initialize',
          args: [
            [{ account: owner, roleBitmap: ALL_ROLES }],
            [setEthAddressData(label, owner)],
          ],
        }),
      ],
    }),
  }
}
