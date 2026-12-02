import type { Address } from 'viem'

import type { SupportedChainId } from '../lib/contracts'
import { style } from '../zyzz.config'
import { Button, ButtonLink, CheckIcon, shared } from './ui'

export function Success({
  name,
  address,
  chainId,
  onReset,
}: {
  name: string
  address: Address
  chainId: SupportedChainId
  onReset?: () => void
}) {
  const appUrl = `https://${chainId === 1 ? '' : 'sepolia.'}app.ens.domains/${name}`

  return (
    <div {...styles.success()}>
      <span {...styles.successIcon()}>
        <CheckIcon size={22} />
      </span>
      <div {...styles.successText()}>
        <span {...styles.successTitle()}>Registration complete!</span>
        <p {...styles.paragraph()}>
          <span {...shared.namePill()}>{name}</span> now points to{' '}
          <span title={address} {...shared.mono()}>
            {`${address.slice(0, 6)}…${address.slice(-4)}`}
          </span>
          .
        </p>
      </div>
      <div {...(onReset ? shared.actions() : shared.stack())}>
        <ButtonLink
          tone="secondary"
          href={appUrl}
          target="_blank"
          rel="noreferrer"
        >
          View name
        </ButtonLink>
        {onReset && <Button onClick={onReset}>Register another</Button>}
      </div>
    </div>
  )
}

namespace styles {
  export const success = style({
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: '1.25rem',
    textAlign: 'center',
  })

  export const successIcon = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    width: '3rem',
    height: '3rem',
    borderRadius: 'full',
    backgroundColor: 'greenLight',
    color: 'green',
  })

  export const successText = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
  })

  export const successTitle = style({
    fontSize: '1.25rem',
    fontWeight: 600,
  })

  export const paragraph = style({ margin: 0, color: 'textSecondary' })
}
