import { useEffect, useMemo, useRef, useState } from 'react'
import type { Address, Hex } from 'viem'
import { useAccount, useConfig } from 'wagmi'
import { switchChain } from 'wagmi/actions'
import { cx } from 'zyzz'

import { useGasEstimate } from '../hooks/useGasEstimate'
import { useName } from '../hooks/useName'
import { usePrimaryName } from '../hooks/usePrimaryName'
import {
  type RegistrationParams,
  useRegistration,
} from '../hooks/useRegistration'
import {
  PAYMENT_TOKENS,
  type PaymentToken,
  SUPPORTED_CHAIN_IDS,
  type SupportedChainId,
  isSupportedChainId,
  toReferrer,
} from '../lib/contracts'
import { formatEth } from '../lib/gas'
import { formatTokenAmount } from '../lib/registration'
import { style, vars } from '../zyzz.config'
import { NameInput, Stepper, TokenPicker, Toggle } from './fields'
import { Progress } from './Progress'
import { Success } from './Success'
import { Button, Field, Logo, shared } from './ui'

export type Theme = 'light' | 'dark' | 'system'

export type WidgetStatus = 'idle' | 'active' | 'error' | 'success'

/** RainbowKit's `openConnectModal`, ConnectKit's `setOpen`, or any function that opens a wallet modal. */
export type ConnectAction = (() => void) | ((open: boolean) => void) | undefined

export type RegistrationWidgetProps = {
  /** Opens your app's wallet connection modal, e.g. RainbowKit's `openConnectModal`. Called with `true`. */
  connectAction?: ConnectAction
  /** Render the widget in a bordered card. Defaults to `true`. */
  hasContainer?: boolean
  /** Show the title and ENS logo. Defaults to `true`. */
  hasHeader?: boolean
  /** Preset name to register. The name input is locked when set. */
  name?: string
  /** Called when the registration status changes. */
  onStatusUpdate?: (status: WidgetStatus) => void
  /** Hide the container's shadow. Ignored without a container. */
  shadowless?: boolean
  /** Color scheme. `system` follows the user's OS setting. Defaults to `light`. */
  theme?: Theme
  /**
   * Address (or bytes32) credited as the referrer on every registration, for
   * on-chain attribution. The registrar indexes it in `NameRegistered`.
   */
  referrer?: Address | Hex
  /** Payment token selected by default. Defaults to `usdc`. */
  defaultPaymentToken?: PaymentToken
  /** Class name for the widget root. */
  className?: string
}

const CHAIN_NAMES: Record<SupportedChainId, string> = {
  1: 'Ethereum',
  11155111: 'Sepolia',
}

/** Registers ENSv2 .eth names inline. */
export function RegistrationWidget({
  connectAction,
  hasContainer = true,
  hasHeader = true,
  name: presetName,
  onStatusUpdate,
  shadowless = false,
  theme = 'light',
  referrer,
  defaultPaymentToken = 'usdc',
  className,
}: RegistrationWidgetProps) {
  const config = useConfig()
  const { address, chainId: walletChainId, isConnected } = useAccount()

  // The wallet's chain if supported, else the first supported one in the config
  const configChainIds = config.chains.map((c) => c.id)
  const readChainId: SupportedChainId | undefined = isSupportedChainId(
    walletChainId
  )
    ? walletChainId
    : SUPPORTED_CHAIN_IDS.find((id) => configChainIds.includes(id))
  const wrongChain =
    isConnected && !isSupportedChainId(walletChainId) && !!readChainId

  const [input, setInput] = useState(presetName ?? '')
  const [years, setYears] = useState(1)
  const [token, setToken] = useState<PaymentToken>(defaultPaymentToken)
  const [setPrimaryName, setSetPrimaryName] = useState(false)
  // On by default only for accounts without a primary name, until flipped
  const [primaryTouched, setPrimaryTouched] = useState(false)
  const primaryName = usePrimaryName(address, readChainId)
  useEffect(() => {
    if (!primaryTouched && primaryName.isSuccess) {
      setSetPrimaryName(!primaryName.data)
    }
  }, [primaryTouched, primaryName.isSuccess, primaryName.data])
  useEffect(() => setPrimaryTouched(false), [address])
  const [isSwitching, setIsSwitching] = useState(false)

  useEffect(() => {
    if (presetName !== undefined) setInput(presetName)
  }, [presetName])

  const name = useName({
    input,
    years,
    token,
    chainId: readChainId ?? 1,
  })

  const referrerHex = toReferrer(referrer)
  const formParams = useMemo<RegistrationParams | undefined>(
    () =>
      name.label && address && readChainId && !wrongChain
        ? {
            chainId: readChainId,
            label: name.label,
            owner: address,
            years,
            token,
            referrer: referrerHex,
            setPrimaryName,
          }
        : undefined,
    [
      name.label,
      address,
      readChainId,
      wrongChain,
      years,
      token,
      referrerHex,
      setPrimaryName,
    ]
  )

  const {
    params,
    loaded,
    state,
    start,
    register,
    retry,
    skipPrimaryName,
    reset,
    canReset,
  } = useRegistration(formParams, {
    // Not while reconnecting: the wallet can't answer yet, e.g. whether it
    // batches
    owner: isConnected ? address : undefined,
    chainId: readChainId,
  })

  // Fill the form from a loaded registration, so it's there after a reset
  const loadedId =
    loaded && params
      ? `${params.label}:${params.years}:${params.token}:${params.setPrimaryName}`
      : undefined
  const prefilledFor = useRef<Address | undefined>(undefined)
  useEffect(() => {
    if (!loaded || !params) return
    setInput(params.label)
    setYears(params.years)
    setToken(params.token)
    setSetPrimaryName(params.setPrimaryName)
    setPrimaryTouched(true)
    prefilledFor.current = params.owner
  }, [loadedId])

  // wagmi can briefly report the previous session's account on load. If that
  // account's saved registration filled the form, clear it once the account
  // turns out to be someone else.
  useEffect(() => {
    const owner = prefilledFor.current
    if (!owner || (address && owner.toLowerCase() === address.toLowerCase())) {
      return
    }
    prefilledFor.current = undefined
    setInput(presetName ?? '')
    setYears(1)
    setToken(defaultPaymentToken)
    setPrimaryTouched(false)
  }, [address, presetName, defaultPaymentToken])

  const gasEstimate = useGasEstimate(
    params,
    state.phase === 'idle' && name.isAvailable === true && !name.isTyping
  )

  const status: WidgetStatus =
    state.phase === 'done'
      ? 'success'
      : state.error
        ? 'error'
        : state.phase !== 'idle'
          ? 'active'
          : 'idle'

  const onStatusUpdateRef = useRef(onStatusUpdate)
  onStatusUpdateRef.current = onStatusUpdate
  useEffect(() => {
    onStatusUpdateRef.current?.(status)
  }, [status])

  const rootProps = cx(
    vars({ colorScheme: theme === 'system' ? 'light dark' : theme }),
    styles.root({ className }),
    hasContainer && styles.container(),
    hasContainer && !shadowless && styles.shadow()
  )

  if (!readChainId) {
    return (
      <div {...rootProps}>
        {hasHeader && <Header />}
        <p {...styles.notice()}>
          Add Ethereum mainnet or Sepolia to your wagmi config to register
          names.
        </p>
      </div>
    )
  }

  const label = name.label ?? params?.label
  const fullName = `${label}.eth`

  function registerAnother() {
    setInput(presetName ?? '')
    setYears(1)
    setPrimaryTouched(false)
    void primaryName.refetch()
  }

  let body
  if (state.phase === 'done' && address) {
    body = (
      <Success
        name={fullName}
        address={address}
        chainId={readChainId}
        onReset={presetName ? undefined : registerAnother}
      />
    )
  } else if (state.phase !== 'idle' && params) {
    body = (
      <Progress
        state={state}
        params={params}
        price={name.price?.total}
        onRegister={register}
        onRetry={retry}
        onSkipPrimaryName={skipPrimaryName}
        onReset={canReset ? reset : undefined}
      />
    )
  } else {
    const ready =
      !!params &&
      name.isAvailable === true &&
      !!name.price &&
      !name.isPriceStale &&
      !name.isTyping &&
      !state.checking

    body = (
      <form
        {...shared.stack()}
        onSubmit={(e) => {
          e.preventDefault()
          if (!isConnected) return connectAction?.(true)
          if (wrongChain) {
            setIsSwitching(true)
            switchChain(config, { chainId: readChainId })
              .catch(() => {})
              .finally(() => setIsSwitching(false))
            return
          }
          if (ready) start()
        }}
      >
        <NameInput
          value={input}
          onChange={setInput}
          disabled={presetName !== undefined}
          name={name}
        />

        <div {...styles.row()}>
          <Field label="Duration">
            <Stepper value={years} onChange={setYears} />
          </Field>
          <Field label="Pay with">
            <TokenPicker value={token} onChange={setToken} />
          </Field>
        </div>

        <Toggle
          label="Set as primary name"
          checked={setPrimaryName}
          onChange={(checked) => {
            setPrimaryTouched(true)
            setSetPrimaryName(checked)
          }}
        />

        {name.price && name.isAvailable && (
          <div {...styles.totals()}>
            <div {...styles.total()}>
              <span {...shared.mutedText()}>Total</span>
              <span {...shared.mono()}>
                {formatTokenAmount(name.price.total, token)}{' '}
                {PAYMENT_TOKENS[token].symbol}
                {name.price.premium > 0n && (
                  <span {...shared.mutedText()}> incl. premium</span>
                )}
              </span>
            </div>
            {gasEstimate.data != null && (
              <div {...styles.total()}>
                <span {...shared.mutedText()}>Estimated gas</span>
                <span {...cx(shared.mono(), shared.mutedText())}>
                  ~{formatEth(gasEstimate.data)} ETH
                </span>
              </div>
            )}
          </div>
        )}

        {state.error && (
          <p role="alert" {...shared.error()}>
            {state.error}
          </p>
        )}

        {!isConnected ? (
          <Button type="submit" tone="secondary" disabled={!connectAction}>
            Connect wallet
          </Button>
        ) : wrongChain ? (
          <Button type="submit" tone="secondary" disabled={isSwitching}>
            {isSwitching
              ? 'Check your wallet'
              : `Switch to ${CHAIN_NAMES[readChainId]}`}
          </Button>
        ) : (
          <Button type="submit" disabled={!ready}>
            {state.checking ? 'Checking…' : 'Register'}
          </Button>
        )}
      </form>
    )
  }

  return (
    <div {...rootProps}>
      {hasHeader && <Header />}
      {body}
    </div>
  )
}

function Header() {
  return (
    <div {...styles.header()}>
      <span {...styles.title()}>Register a .eth name</span>
      <a
        href="https://ens.domains"
        target="_blank"
        rel="noreferrer"
        aria-label="ENS"
        {...styles.logoLink()}
      >
        <Logo />
      </a>
    </div>
  )
}

namespace styles {
  export const root = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
    boxSizing: 'border-box',
    width: '100%',
    color: 'text',
    fontFamily: 'sans',
    fontSize: '1rem',
    lineHeight: 1.4,
    textAlign: 'left',
    WebkitFontSmoothing: 'antialiased',
  })

  export const container = style({
    padding: '1.25rem',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    borderRadius: 'large',
    backgroundColor: 'surface',
    '@media (max-width: 420px)': { padding: '1rem' },
  })

  export const shadow = style({
    boxShadow: '0 4px 24px rgba(0, 128, 188, 0.12)',
  })

  export const header = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
  })

  export const title = style({
    fontSize: '1.125rem',
    fontWeight: 600,
    letterSpacing: '-0.01em',
  })

  export const logoLink = style({ display: 'flex', lineHeight: 0 })

  export const row = style({
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '0.75rem',
    '@media (max-width: 380px)': { gridTemplateColumns: '1fr' },
  })

  export const totals = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '0.375rem',
  })

  export const total = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
    padding: '0 0.25rem',
  })

  export const notice = style({ margin: 0, color: 'textSecondary' })
}
