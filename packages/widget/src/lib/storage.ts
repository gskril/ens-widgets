import type { Address, Hash, Hex } from 'viem'

import type { SupportedChainId } from './contracts'
import type { RegistrationParams, StepCall } from './registration'

/** Saved between page loads so a reload mid-flow doesn't waste the commit */
export type Draft = {
  secret: Hex
  /** The owner's resolver, which the commitment was made with */
  resolver: Address
  referrer: Hex
  commitHash?: Hash
  /** Setup transactions sent so far */
  hashes?: Partial<Record<StepCall['step'], Hash>>
  /** EIP-5792 batch id, while the final batch is in flight */
  registerBatchId?: string
  /** Whether the wallet batched when this was committed, kept for the whole registration */
  batched?: boolean
}

/** Only one registration is saved at a time */
const STORAGE_KEY = 'ens-widgets:registration'

type Saved = { params: RegistrationParams; draft: Draft }

/** Everything a commitment depends on */
export function registrationId(p: RegistrationParams) {
  return `${p.chainId}:${p.label}:${p.owner.toLowerCase()}:${p.years}:${p.token}`
}

function readSaved(): Saved | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const saved = raw ? (JSON.parse(raw) as Saved) : undefined
    // Ignore anything saved by an older version of the widget
    return saved?.params && saved.draft?.resolver ? saved : undefined
  } catch {
    return undefined
  }
}

export function loadDraft(params: RegistrationParams): Draft | undefined {
  const saved = readSaved()
  return saved && registrationId(saved.params) === registrationId(params)
    ? saved.draft
    : undefined
}

/** Saves `draft` as the saved registration, or clears it if it's for `params` */
export function saveDraft(
  params: RegistrationParams,
  draft: Draft | undefined
) {
  try {
    if (draft) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ params, draft }))
    } else if (loadDraft(params)) {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Storage can be unavailable (private mode). The flow still works.
  }
}

/** A registration is open (and saved) once its commit has been sent */
export function isOpen(draft: Draft | undefined) {
  return !!(draft?.commitHash || draft?.registerBatchId)
}

/** The open registration for this account and chain, if any */
export function loadOpenRegistration(
  owner: Address,
  chainId: SupportedChainId
) {
  const saved = readSaved()
  if (!saved || !isOpen(saved.draft)) return undefined
  const { params } = saved
  return params.chainId === chainId &&
    params.owner.toLowerCase() === owner.toLowerCase()
    ? params
    : undefined
}
