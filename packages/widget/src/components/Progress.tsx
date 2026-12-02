import { type ReactNode, useEffect, useState } from 'react'
import type { Hex } from 'viem'
import { cx } from 'zyzz'

import {
  type RegistrationParams,
  type RegistrationState,
  type StepId,
  stepStatus,
} from '../hooks/useRegistration'
import { PAYMENT_TOKENS, type SupportedChainId } from '../lib/contracts'
import { formatTokenAmount } from '../lib/registration'
import { style } from '../zyzz.config'
import { Button, CheckIcon, Spinner, shared } from './ui'

const STEPS: { id: StepId; title: (symbol: string) => string }[] = [
  { id: 'commit', title: () => 'Reserve the name' },
  { id: 'approve', title: (symbol) => `Approve ${symbol}` },
  { id: 'resolver', title: () => 'Set up your resolver' },
  { id: 'primary', title: () => 'Set primary name' },
  { id: 'wait', title: () => 'Wait a minute' },
  { id: 'register', title: () => 'Complete registration' },
]

const SKIPPED_LABELS: Partial<Record<StepId, string>> = {
  approve: 'Already approved',
  resolver: 'Already set up',
  primary: 'Skipped',
}

export function Progress({
  state,
  params,
  price,
  onRegister,
  onRetry,
  onSkipPrimaryName,
  onReset,
}: {
  state: RegistrationState
  params: RegistrationParams
  price: bigint | undefined
  onRegister: () => void
  onRetry: () => void
  onSkipPrimaryName: () => void
  /** Clears the saved registration; only passed when it's safe to */
  onReset?: () => void
}) {
  const { symbol } = PAYMENT_TOKENS[params.token]
  // A wallet batch sends these together with the registration
  const batchedIntoRegister: StepId[] = ['approve', 'resolver', 'primary']
  const steps = STEPS.filter(
    (step) =>
      !(state.batched && batchedIntoRegister.includes(step.id)) &&
      (step.id !== 'primary' || params.setPrimaryName)
  )

  return (
    <div {...shared.stack()}>
      <dl {...styles.summary()}>
        <Detail label="Name">
          <span {...shared.namePill()}>{params.label}.eth</span>
        </Detail>
        <Detail label="Duration">
          {params.years} {params.years === 1 ? 'year' : 'years'}
        </Detail>
        {price !== undefined && (
          <Detail label="Price">
            <span {...shared.mono()}>
              {formatTokenAmount(price, params.token)} {symbol}
            </span>
          </Detail>
        )}
      </dl>

      <ol {...styles.steps()}>
        {steps.map((step, i) => {
          const status = stepStatus(state, step.id)
          const hash = state.hashes[step.id]
          return (
            <li key={step.id} data-status={status} {...styles.step()}>
              <StepIcon status={status} index={i + 1} />
              <span {...styles.stepTitle()}>{step.title(symbol)}</span>
              <span {...styles.stepMeta()}>
                {status === 'skipped' && SKIPPED_LABELS[step.id]}
                {step.id === 'wait' &&
                  (status === 'active' ||
                    (status === 'pending' && state.readyAt)) && (
                    <Countdown readyAt={state.readyAt} ready={state.ready} />
                  )}
                {status === 'active' &&
                  state.txStatus === 'sign' &&
                  'Confirm in wallet'}
                {status === 'active' &&
                  state.txStatus === 'confirm' &&
                  (hash ? (
                    <TxLink chainId={params.chainId} hash={hash}>
                      Confirming…
                    </TxLink>
                  ) : (
                    'Confirming…'
                  ))}
                {status === 'done' && hash && (
                  <TxLink chainId={params.chainId} hash={hash}>
                    View
                  </TxLink>
                )}
              </span>
            </li>
          )
        })}
      </ol>

      {state.error && (
        <p role="alert" {...shared.error()}>
          {state.error}
        </p>
      )}

      <Action
        state={state}
        name={`${params.label}.eth`}
        onRegister={onRegister}
        onRetry={onRetry}
        onSkipPrimaryName={onSkipPrimaryName}
      />

      {onReset && (
        <button type="button" onClick={onReset} {...styles.textButton()}>
          Reset
        </button>
      )}
    </div>
  )
}

function Action({
  state,
  name,
  onRegister,
  onRetry,
  onSkipPrimaryName,
}: {
  state: RegistrationState
  name: string
  onRegister: () => void
  onRetry: () => void
  onSkipPrimaryName: () => void
}) {
  if (state.error) {
    if (state.phase === 'primary') {
      return (
        <div {...shared.actions()}>
          <Button tone="secondary" onClick={onSkipPrimaryName}>
            Skip
          </Button>
          <Button onClick={onRetry}>Try again</Button>
        </div>
      )
    }
    return <Button onClick={onRetry}>Try again</Button>
  }

  if (state.phase === 'wait' && state.ready) {
    return <Button onClick={onRegister}>Register {name}</Button>
  }

  // Progress shows in the step list, so the button just says what's happening
  return (
    <Button disabled>
      {state.txStatus === 'sign' ? (
        'Confirm in your wallet'
      ) : state.txStatus === 'confirm' ? (
        'Confirming…'
      ) : state.phase === 'wait' ? (
        <WaitLabel readyAt={state.readyAt} />
      ) : (
        'Preparing…'
      )}
    </Button>
  )
}

function WaitLabel({ readyAt }: { readyAt?: number }) {
  const seconds = useSecondsLeft(readyAt)
  return <>{seconds ? `Waiting ${seconds}s` : 'Waiting…'}</>
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div {...styles.detail()}>
      <dt {...shared.mutedText()}>{label}</dt>
      <dd {...styles.detailValue()}>{children}</dd>
    </div>
  )
}

function StepIcon({
  status,
  index,
}: {
  status: ReturnType<typeof stepStatus>
  index: number
}) {
  if (status === 'done' || status === 'skipped') {
    return (
      <span {...cx(styles.icon(), styles.iconDone())}>
        <CheckIcon />
      </span>
    )
  }
  if (status === 'active') {
    return (
      <span {...cx(styles.icon(), styles.iconActive())}>
        <Spinner />
      </span>
    )
  }
  if (status === 'error') {
    return <span {...cx(styles.icon(), styles.iconError())}>!</span>
  }
  return <span {...styles.icon()}>{index}</span>
}

/** Whole seconds until `readyAt`, ticking; undefined when unknown or past */
function useSecondsLeft(readyAt: number | undefined, ready?: boolean) {
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (ready || !readyAt) return
    const interval = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(interval)
  }, [ready, readyAt])

  if (!readyAt) return undefined
  const seconds = Math.ceil((readyAt - now) / 1000)
  return seconds > 0 ? seconds : undefined
}

function Countdown({ readyAt, ready }: { readyAt?: number; ready?: boolean }) {
  const seconds = useSecondsLeft(readyAt, ready)
  if (ready) return <>Ready</>
  if (!readyAt) return <>Checking…</>
  return <>{seconds ? `${seconds}s` : 'Almost…'}</>
}

function TxLink({
  chainId,
  hash,
  children,
}: {
  chainId: SupportedChainId
  hash: Hex
  children: ReactNode
}) {
  const explorer =
    chainId === 1 ? 'https://etherscan.io' : 'https://sepolia.etherscan.io'
  return (
    <a
      href={`${explorer}/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
      {...styles.link()}
    >
      {children}
    </a>
  )
}

namespace styles {
  export const summary = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    margin: 0,
  })

  export const detail = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
    padding: '0.75rem 1rem',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    borderRadius: 'medium',
  })

  export const detailValue = style({
    margin: 0,
    minWidth: 0,
    fontWeight: 500,
    textAlign: 'right',
    overflowWrap: 'anywhere',
  })

  export const steps = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem',
    margin: 0,
    padding: '0.5rem',
    listStyle: 'none',
    borderRadius: 'medium',
    backgroundColor: 'surfaceSecondary',
  })

  export const step = style({
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.5rem',
    borderRadius: 'small',
    fontWeight: 500,
    color: 'textSecondary',
    transitionProperty: 'background-color, color',
    transitionDuration: '200ms',
    '&[data-status="active"]': {
      backgroundColor: 'surface',
      color: 'text',
    },
    '&[data-status="done"]': { color: 'text' },
    '&[data-status="error"]': {
      backgroundColor: 'surface',
      color: 'errorText',
    },
  })

  export const icon = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    boxSizing: 'border-box',
    width: '1.5rem',
    height: '1.5rem',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    borderRadius: 'full',
    backgroundColor: 'surface',
    fontSize: '0.75rem',
    fontWeight: 500,
  })

  export const iconDone = style({
    borderColor: 'transparent',
    backgroundColor: 'green',
    color: 'onAccent',
  })

  export const iconActive = style({
    borderColor: 'transparent',
    color: 'accent',
  })

  export const iconError = style({
    borderColor: 'transparent',
    backgroundColor: 'error',
    color: 'onAccent',
  })

  export const stepTitle = style({ flex: 1 })

  export const stepMeta = style({
    fontFamily: 'mono',
    fontSize: '0.8125rem',
    color: 'textSecondary',
    fontVariantNumeric: 'tabular-nums',
  })

  export const link = style({
    color: 'accent',
    fontWeight: 500,
    textDecoration: 'none',
    ':hover': { textDecoration: 'underline' },
  })

  export const textButton = style({
    alignSelf: 'center',
    margin: 0,
    padding: '0.25rem 0.5rem',
    borderWidth: 0,
    borderRadius: 'small',
    backgroundColor: 'transparent',
    color: 'textSecondary',
    fontFamily: 'inherit',
    fontSize: '0.875rem',
    fontWeight: 500,
    cursor: 'pointer',
    ':hover': { color: 'text', textDecoration: 'underline' },
    ':focus-visible': {
      outlineWidth: '2px',
      outlineStyle: 'solid',
      outlineColor: 'accent',
    },
  })
}
