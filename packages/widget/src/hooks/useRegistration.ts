import { useCallback, useEffect, useRef, useState } from 'react'
import type { Address, Hash, Hex } from 'viem'
import { useConfig } from 'wagmi'
import {
  getAccount,
  getPublicClient,
  sendCalls,
  sendTransaction,
  waitForCallsStatus,
} from 'wagmi/actions'

import {
  ENS_CONTRACTS,
  type SupportedChainId,
  ethRegistrarAbi,
} from '../lib/contracts'
import {
  type TxGas,
  estimateRegistration,
  getFundsError,
  getTxGas,
} from '../lib/gas'
import {
  type CallFailure,
  type Registration,
  type RegistrationParams,
  type StepCall,
  getCommitCall,
  getErrorMessage,
  getRegisterArgs,
  getRevertError,
  planRegistration,
  randomSecret,
  simulate,
} from '../lib/registration'
import { getOwnedResolverAddress } from '../lib/resolver'
import {
  type Draft,
  isOpen,
  loadDraft,
  loadOpenRegistration,
  registrationId,
  saveDraft,
} from '../lib/storage'
import { supportsAtomicBatch } from '../lib/wallet'

export type { RegistrationParams }

export type StepId = StepCall['step'] | 'wait'
type Phase = 'idle' | StepId | 'done'

export type RegistrationState = {
  phase: Phase
  txStatus?: 'sign' | 'confirm'
  error?: string
  /** Unix ms when the commitment can be revealed */
  readyAt?: number
  /** The wait is over and registering would succeed */
  ready?: boolean
  /** Steps that turned out not to be needed */
  skipped: Partial<Record<StepId, boolean>>
  /** The registration is being checked before any transaction */
  checking?: boolean
  /** The wallet batches everything after the commit into one confirmation */
  batched?: boolean
  /** A saved registration was loaded and should pick up where it left off */
  resumable?: boolean
  hashes: Partial<Record<StepId, Hash>>
}

const STEP_ORDER: Phase[] = [
  'idle',
  'commit',
  'approve',
  'resolver',
  'primary',
  'wait',
  'register',
  'done',
]

export function stepStatus(state: RegistrationState, step: StepId) {
  const current = STEP_ORDER.indexOf(state.phase)
  const index = STEP_ORDER.indexOf(step)
  if (state.skipped[step] && current > index) return 'skipped'
  if (current > index) return 'done'
  // The wait is over once the commitment is ready, before Register is pressed
  if (step === 'wait' && state.ready && current === index) return 'done'
  if (current === index) return state.error ? 'error' : 'active'
  return 'pending'
}

const STEP_LABELS: Record<StepCall['step'], string> = {
  approve: 'approval',
  resolver: 'resolver',
  commit: 'commit',
  register: 'registration',
  primary: 'primary name',
}

const initialState: RegistrationState = {
  phase: 'idle',
  skipped: {},
  hashes: {},
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Registers an ENSv2 .eth name to the connected account, pointing it at the
 * account's own resolver (deployed on first use).
 *
 * After checking the account can pay for everything, it commits first so the
 * 60 second wait starts right away. Wallets that already support atomic
 * batches then send [approve, resolver, primary name, register] as one batch
 * after the wait. Other wallets send the setup one transaction at a time
 * during the wait, then register. Wallets are never asked to upgrade.
 *
 * Progress is saved once the commit is sent. A saved registration for the
 * connected account replaces `formParams` and resumes on its own.
 */
export function useRegistration(
  formParams: RegistrationParams | undefined,
  { owner, chainId }: { owner?: Address; chainId?: SupportedChainId }
) {
  const config = useConfig()
  const [state, setState] = useState<RegistrationState>(initialState)

  const [savedParams, setSavedParams] = useState<RegistrationParams>()
  // The registration restored from a previous visit, which is the only one
  // that offers Reset
  const [restoredId, setRestoredId] = useState<string>()
  useEffect(() => {
    const saved =
      owner && chainId ? loadOpenRegistration(owner, chainId) : undefined
    setSavedParams(saved)
    setRestoredId(saved && registrationId(saved))
  }, [owner, chainId])
  const params = savedParams ?? formParams
  const paramsId = params && registrationId(params)

  const persist = useCallback(
    (p: RegistrationParams, draft: Draft | undefined) => {
      saveDraft(p, draft)
      setSavedParams(isOpen(draft) ? p : undefined)
    },
    []
  )

  /** Kept in memory until the commit is sent, so a failed check can't replace the saved registration */
  const unsaved = useRef<{ id: string; draft: Draft } | undefined>(undefined)
  /** Token of the running flow, so one left behind by a reset can't release a newer one */
  const running = useRef<number | null>(null)
  const runs = useRef(0)
  const mounted = useRef(true)
  /** Bumped to stop the commitment watcher */
  const watcher = useRef(0)
  const primarySkipped = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      watcher.current++
    }
  }, [])

  const update = useCallback((next: Partial<RegistrationState>) => {
    if (mounted.current) setState((prev) => ({ ...prev, ...next }))
  }, [])

  const setHash = useCallback((step: StepId, hash: Hash | undefined) => {
    if (mounted.current) {
      setState((prev) => ({
        ...prev,
        hashes: { ...prev.hashes, [step]: hash },
      }))
    }
  }, [])

  /** Marks steps as not needed, unless they were sent */
  const skip = useCallback((steps: Partial<Record<StepId, boolean>>) => {
    if (!mounted.current) return
    setState((prev) => {
      const skipped = { ...prev.skipped }
      for (const [step, value] of Object.entries(steps)) {
        skipped[step as StepId] = value && !prev.hashes[step as StepId]
      }
      return { ...prev, skipped }
    })
  }, [])

  // Reset for a different registration, loading its saved progress if any.
  // Keyed by id: `params` changes identity when a saved registration takes
  // over from identical form values.
  useEffect(() => {
    watcher.current++
    primarySkipped.current = false
    const draft = params && loadDraft(params)
    setState({
      ...initialState,
      phase: draft?.registerBatchId
        ? 'register'
        : draft?.commitHash
          ? 'commit'
          : 'idle',
      batched: draft?.batched || !!draft?.registerBatchId || undefined,
      resumable: isOpen(draft) || undefined,
      hashes: {
        ...draft?.hashes,
        ...(draft?.commitHash && { commit: draft.commitHash }),
      },
    })
  }, [paramsId])

  const getContext = useCallback(async () => {
    if (!params) throw new Error('Missing registration details')
    const account = getAccount(config).address
    if (!account) throw new Error('Connect a wallet first')
    const client = getPublicClient(config, { chainId: params.chainId })
    if (!client) throw new Error('This network is not configured in wagmi')

    const id = registrationId(params)
    let draft = loadDraft(params)
    if (!draft && unsaved.current?.id === id) draft = unsaved.current.draft
    if (!draft) {
      draft = {
        secret: randomSecret(),
        resolver: await getOwnedResolverAddress(client, params),
        referrer: params.referrer,
      }
      unsaved.current = { id, draft }
    }

    const registration: Registration = {
      ...params,
      secret: draft.secret,
      resolver: draft.resolver,
      referrer: draft.referrer,
    }
    const setPrimaryName = params.setPrimaryName && !primarySkipped.current
    return { account, client, draft, registration, setPrimaryName }
  }, [config, params])

  const plan = useCallback(async () => {
    const { account, client, registration, setPrimaryName } = await getContext()
    return planRegistration(client, {
      ...registration,
      account,
      setPrimaryName,
    })
  }, [getContext])

  /**
   * Waits for a sent transaction. Forgets its saved hash only if it reverted,
   * so a retry sends it again. After any other error it may still go through,
   * so a retry waits for the same hash.
   */
  const confirmTx = useCallback(
    async (step: StepCall['step'], hash: Hash) => {
      const p = params!
      const client = getPublicClient(config, { chainId: p.chainId })
      if (!client) throw new Error('This network is not configured in wagmi')
      // Not wagmi's action: it throws for a reverted receipt, with an error
      // that can't be told apart from a failed request
      const receipt = await client.waitForTransactionReceipt({
        hash,
        timeout: 0,
      })
      if (receipt.status === 'success') return

      if (receipt.status === 'reverted') {
        setHash(step, undefined)
        const draft = loadDraft(p)
        if (step === 'commit') {
          // Also in memory, which is all there is without storage
          if (unsaved.current?.id === registrationId(p)) {
            unsaved.current.draft.commitHash = undefined
          }
          if (draft) persist(p, { ...draft, commitHash: undefined })
        } else if (draft) {
          persist(p, {
            ...draft,
            hashes: { ...draft.hashes, [step]: undefined },
          })
        }
      }
      throw new Error(`The ${STEP_LABELS[step]} transaction failed`)
    },
    [config, params, persist, setHash]
  )

  /** Sends one call and waits for it, showing progress on `phase` */
  const sendStep = useCallback(
    async (call: StepCall, phase: StepId, gas: TxGas) => {
      const p = params!
      update({ phase, txStatus: 'sign' })
      const hash = await sendTransaction(config, {
        chainId: p.chainId,
        to: call.to,
        data: call.data,
        ...gas,
      })
      setHash(call.step, hash)
      const draft = loadDraft(p)
      if (draft) {
        persist(p, { ...draft, hashes: { ...draft.hashes, [call.step]: hash } })
      }
      update({ txStatus: 'confirm' })
      await confirmTx(call.step, hash)
    },
    [config, confirmTx, params, persist, setHash, update]
  )

  const finishRegisterBatch = useCallback(
    async (draft: Draft, id: string) => {
      update({ phase: 'register', txStatus: 'confirm', batched: true })
      const result = await waitForCallsStatus(config, {
        id,
        timeout: 15 * 60_000,
      })
      persist(params!, { ...draft, registerBatchId: undefined })
      const last = result.receipts?.at(-1)
      if (result.status !== 'success' || !last) {
        throw new Error('The wallet batch failed')
      }
      setHash('register', last.transactionHash)
      persist(params!, undefined)
      update({ phase: 'done', txStatus: undefined })
    },
    [config, params, persist, setHash, update]
  )

  /**
   * Polls until registering would succeed, by simulating everything left to
   * send, and keeps `readyAt` up to date meanwhile.
   */
  const watchCommitment = useCallback(async () => {
    const id = ++watcher.current
    const { account, client, registration } = await getContext()

    while (mounted.current && id === watcher.current) {
      let failure: CallFailure | undefined
      try {
        const { setup, register } = await plan()
        ;({ failure } = await simulate(client, {
          account,
          before: [],
          after: [...setup, ...register],
          delay: 1n,
        }))
      } catch (err) {
        if (getRevertError(err)) throw err
        // No eth_simulateV1: check the register call alone, which may still
        // be waiting on its approval
        failure = await client
          .simulateContract({
            address: ENS_CONTRACTS[registration.chainId].ethRegistrar,
            abi: ethRegistrarAbi,
            functionName: 'register',
            args: getRegisterArgs(registration),
            account,
          })
          .then(
            () => undefined,
            (error) =>
              getRevertError(error)?.name === 'ERC20InsufficientAllowance'
                ? undefined
                : { step: 'register' as const, error }
          )
      }

      if (id !== watcher.current) return
      if (!failure) {
        update({ ready: true, readyAt: Date.now() })
        return
      }

      const revert = getRevertError(failure.error)
      if (revert?.name === 'CommitmentTooNew') {
        const [, validFrom, blockTimestamp] = revert.args as [
          Hex,
          bigint,
          bigint,
        ]
        const waitMs = Number(validFrom - blockTimestamp) * 1000 + 1500
        update({ readyAt: Date.now() + waitMs })
        // Re-check often: chain time can run ahead of the clock
        await sleep(Math.min(Math.max(waitMs, 1000), 5000))
        continue
      }

      if (revert?.name === 'CommitmentTooOld') persist(params!, undefined)
      throw failure.error
    }
  }, [getContext, params, persist, plan, update])

  /** Checks funds, commits, and sends the setup during the wait. Resumes saved progress. */
  const start = useCallback(async () => {
    if (!params || running.current !== null) return
    const run = ++runs.current
    running.current = run
    update({ error: undefined, resumable: undefined })

    try {
      const { account, client, draft, registration, setPrimaryName } =
        await getContext()

      if (draft.registerBatchId) {
        await finishRegisterBatch(draft, draft.registerBatchId)
        return
      }

      // Decided once per registration, so a reload can't switch flows halfway
      const batched =
        draft.batched ??
        (await supportsAtomicBatch(config, registration.chainId))
      draft.batched = batched
      update({ batched })

      if (!draft.commitHash) {
        update({ checking: true })
        const estimate = await estimateRegistration(client, {
          ...registration,
          account,
          setPrimaryName,
          batched,
        }).finally(() => update({ checking: false }))
        const fundsError = getFundsError(estimate, registration.token)
        if (fundsError) throw new Error(fundsError)
        if (estimate.failure) throw estimate.failure.error

        update({ phase: 'commit', txStatus: 'sign' })
        const commit = getCommitCall(registration)
        draft.commitHash = await sendTransaction(config, {
          chainId: registration.chainId,
          to: commit.to,
          data: commit.data,
          ...estimate.commitGas,
        })
        persist(params, draft)
      }

      setHash('commit', draft.commitHash)
      update({ phase: 'commit', txStatus: 'confirm' })
      await confirmTx('commit', draft.commitHash)

      // Setup sent before a reload may still be pending: wait for it rather
      // than sending it again
      for (const step of ['approve', 'resolver', 'primary'] as const) {
        const hash = draft.hashes?.[step]
        if (!hash) continue
        update({ phase: step, txStatus: 'confirm' })
        await confirmTx(step, hash)
      }

      // The wait counts down from here, while the setup is sent
      const ready = watchCommitment()
      ready.catch(() => {})

      if (!batched) {
        const { setup } = await plan()
        const steps = new Set(setup.map((call) => call.step))
        skip({
          approve: !steps.has('approve'),
          resolver: !steps.has('resolver'),
          primary: !steps.has('primary'),
        })
        update({ phase: setup[0]?.step ?? 'wait', txStatus: undefined })
        const gas = await getTxGas(client, account, setup)
        for (const [i, call] of setup.entries()) {
          await sendStep(call, call.step, gas[i])
        }
      }

      update({ phase: 'wait', txStatus: undefined })
      await ready
    } catch (err) {
      watcher.current++
      update({ error: getErrorMessage(err) })
    } finally {
      if (running.current === run) running.current = null
    }
  }, [
    config,
    confirmTx,
    finishRegisterBatch,
    getContext,
    params,
    persist,
    plan,
    sendStep,
    setHash,
    skip,
    update,
    watchCommitment,
  ])

  /** Registers: one batch if the wallet supports it, otherwise call by call */
  const register = async () => {
    if (!params || running.current !== null) return
    const run = ++runs.current
    running.current = run
    update({ phase: 'register', txStatus: undefined, error: undefined })

    try {
      const { account, client, draft } = await getContext()
      const { setup, register: calls } = await plan()
      const all = [...setup, ...calls]

      const batched =
        draft.batched ?? (await supportsAtomicBatch(config, params.chainId))
      if (batched) {
        update({ batched: true, txStatus: 'sign' })
        const { id } = await sendCalls(config, {
          chainId: params.chainId,
          forceAtomic: true,
          calls: all.map(({ to, data }) => ({ to, data })),
        })
        persist(params, { ...draft, registerBatchId: id })
        await finishRegisterBatch(draft, id)
        return
      }

      // Usually just register, but the allowance can change during the wait.
      // Late setup shows under Register so progress never moves back.
      const gas = await getTxGas(client, account, all)
      for (const [i, call] of all.entries()) {
        await sendStep(call, 'register', gas[i])
        if (call.step === 'register') persist(params, undefined)
      }
      update({ phase: 'done', txStatus: undefined })
    } catch (err) {
      update({ error: getErrorMessage(err) })
    } finally {
      if (running.current === run) running.current = null
    }
  }

  /** Continues without the primary name after setting it failed */
  const skipPrimaryName = () => {
    primarySkipped.current = true
    skip({ primary: true })
    return start()
  }

  const retry = () => {
    if (state.phase === 'register' || (state.phase === 'wait' && state.ready)) {
      return register()
    }
    return start()
  }

  useEffect(() => {
    if (state.resumable) void start()
  }, [state.resumable, start])

  /** Clears the saved registration and returns to the form */
  const reset = () => {
    watcher.current++
    running.current = null
    primarySkipped.current = false
    unsaved.current = undefined
    if (params) persist(params, undefined)
    setRestoredId(undefined)
    setState(initialState)
  }

  // Only for a registration restored from a previous visit, and only while
  // nothing waits on the wallet: on an error, or during the wait (when only
  // the commitment watcher is running)
  const canReset =
    !!paramsId &&
    paramsId === restoredId &&
    state.phase !== 'idle' &&
    state.phase !== 'done' &&
    !state.txStatus &&
    (!!state.error || state.phase === 'wait')

  return {
    /** The saved registration if one is loaded, otherwise the form's */
    params,
    loaded: !!savedParams,
    state,
    start,
    register,
    retry,
    skipPrimaryName,
    reset,
    canReset,
  }
}
