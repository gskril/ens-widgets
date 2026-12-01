import {
  type Address,
  type Hex,
  isAddress,
  pad,
  parseAbi,
  zeroHash,
} from 'viem'

/** ENSv2 deployments, from ENSjs and ensdomains/ens-cli */
export const ENS_CONTRACTS = {
  1: {
    ethRegistrar: '0xD6D8369e55c94Ae8AFA714E6cF7AB5bE54D5CC81',
    verifiableFactory: '0x77510ba162dfeA3d8989E3f0928a691B345730D2',
    permissionedResolverImpl: '0x565b0F456a04Ac9b48758190e90030623Cff57C5',
    reverseRegistrar: '0xa58E81fe9b61B5c3fE2AFD33CF304c454AbFc7Cb',
    usdc: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    dai: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
  },
  11155111: {
    ethRegistrar: '0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3',
    verifiableFactory: '0xDa70306C98E97eCe36F997a21368e53298572991',
    permissionedResolverImpl: '0x115eb53F0c60696633855F90b138178Fb40b2b2C',
    reverseRegistrar: '0xA0a1AbcDAe1a2a4A2EF8e9113Ff0e02DD81DC0C6',
    usdc: '0x240b0316Df57887DBBE58b586508b19e633a14aa',
    dai: '0xF6faC8A58a0BE13b9197f27C41B73162Fe32572b',
  },
} as const satisfies Record<number, Record<string, Address>>

export type SupportedChainId = keyof typeof ENS_CONTRACTS

export const SUPPORTED_CHAIN_IDS = Object.keys(ENS_CONTRACTS).map(
  Number
) as SupportedChainId[]

export function isSupportedChainId(
  chainId: number | undefined
): chainId is SupportedChainId {
  return chainId !== undefined && chainId in ENS_CONTRACTS
}

export const PAYMENT_TOKENS = {
  usdc: { symbol: 'USDC', decimals: 6 },
  dai: { symbol: 'DAI', decimals: 18 },
} as const

export type PaymentToken = keyof typeof PAYMENT_TOKENS

/** The registrar takes a bytes32 referrer: addresses are left-padded, as the ENS app does */
export function toReferrer(referrer: Address | Hex | undefined): Hex {
  if (!referrer) return zeroHash
  if (isAddress(referrer))
    return pad(referrer, { size: 32 }).toLowerCase() as Hex
  if (/^0x[0-9a-fA-F]{64}$/.test(referrer)) return referrer
  return zeroHash
}

export const ethRegistrarAbi = parseAbi([
  'function isAvailable(string label) view returns (bool)',
  'function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)',
  'function commit(bytes32 commitment)',
  'function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256 tokenId)',
  'error CommitmentTooNew(bytes32 commitment, uint64 validFrom, uint64 blockTimestamp)',
  'error CommitmentTooOld(bytes32 commitment, uint64 validTo, uint64 blockTimestamp)',
  'error DurationTooShort(uint64 duration, uint64 minDuration)',
  'error InvalidOwner()',
  'error NameNotAvailable(string label)',
  'error NotValid(string label)',
  'error PaymentTokenNotSupported(address paymentToken)',
  'error SafeERC20FailedOperation(address token)',
  'error UnexpiredCommitmentExists(bytes32 commitment)',
  'error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)',
  'error ERC20InsufficientAllowance(address spender, uint256 allowance, uint256 needed)',
  'error EACUnauthorizedAccountRoles(uint256 resource, uint256 roleBitmap, address account)',
])

export const reverseRegistrarAbi = parseAbi([
  'function setName(string name) returns (bytes32)',
])

// Same address on every supported chain
export const UNIVERSAL_RESOLVER: Address =
  '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe'
/** The ENSv1 registry, which holds `addr.reverse` records */
export const LEGACY_REGISTRY: Address =
  '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e'
export const MULTICALL3: Address = '0xcA11bde05977b3631167028862bE2a173976CA11'

export const legacyRegistryAbi = parseAbi([
  'function resolver(bytes32 node) view returns (address)',
])

export const nameResolverAbi = parseAbi([
  'function name(bytes32 node) view returns (string)',
])

export const verifiableFactoryAbi = parseAbi([
  'function proxyLogic() view returns (address)',
  'function deployProxy(address implementation, uint256 salt, bytes data) returns (address)',
])

export const permissionedResolverAbi = parseAbi([
  'function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)',
  'function setAddress(bytes name, uint256 coinType, bytes addressBytes)',
  'function resolve(bytes name, bytes data) view returns (bytes)',
  'function addr(bytes32 node) view returns (address)',
])
