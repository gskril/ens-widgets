import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from 'react'
import { keyframes } from 'zyzz/web'

import { style } from '../zyzz.config'

const spin = keyframes({
  from: { transform: 'rotate(0deg)' },
  to: { transform: 'rotate(360deg)' },
})

export function Spinner() {
  return <span aria-hidden {...styles.spinner()} />
}

type Tone = 'primary' | 'secondary' | 'danger'

export function Button({
  tone = 'primary',
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'> & {
  tone?: Tone
}) {
  return (
    <button type="button" data-tone={tone} {...props} {...styles.button()} />
  )
}

/** A link that looks like a Button, for actions that navigate */
export function ButtonLink({
  tone = 'primary',
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'style'> & {
  tone?: Tone
}) {
  return <a data-tone={tone} {...props} {...styles.button()} />
}

/** The ENS mark, from ens.domains/brand */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={(size * 202) / 231}
      height={size}
      viewBox="0 0 202 231"
      fill="#0080BC"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path d="M98.3592 2.80337L34.8353 107.327C34.3371 108.147 33.1797 108.238 32.5617 107.505C26.9693 100.864 6.13478 72.615 31.9154 46.8673C55.4403 23.3726 85.4045 6.62129 96.5096 0.831705C97.7695 0.174847 99.0966 1.59007 98.3592 2.80337Z" />
      <path d="M94.8459 230.385C96.1137 231.273 97.6758 229.759 96.8261 228.467C82.6374 206.886 35.4713 135.081 28.9559 124.302C22.5295 113.67 9.88976 96.001 8.83534 80.8842C8.7301 79.3751 6.64332 79.0687 6.11838 80.4879C5.27178 82.7767 4.37045 85.5085 3.53042 88.6292C-7.07427 128.023 8.32698 169.826 41.7753 193.238L94.8459 230.386V230.385Z" />
      <path d="M103.571 228.526L167.095 124.003C167.593 123.183 168.751 123.092 169.369 123.825C174.961 130.465 195.796 158.715 170.015 184.463C146.49 207.957 116.526 224.709 105.421 230.498C104.161 231.155 102.834 229.74 103.571 228.526Z" />
      <path d="M107.154 0.930762C105.886 0.0433954 104.324 1.5567 105.174 2.84902C119.363 24.4301 166.529 96.2354 173.044 107.014C179.471 117.646 192.11 135.315 193.165 150.432C193.27 151.941 195.357 152.247 195.882 150.828C196.728 148.539 197.63 145.808 198.47 142.687C209.074 103.293 193.673 61.4905 160.225 38.078L107.154 0.930762Z" />
    </svg>
  )
}

export function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden>
      <path
        d="M2 6.5 4.5 9 10 3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div {...styles.field()}>
      <label htmlFor={htmlFor} {...styles.label()}>
        {label}
      </label>
      {children}
    </div>
  )
}

namespace styles {
  export const spinner = style({
    display: 'inline-block',
    flexShrink: 0,
    boxSizing: 'border-box',
    width: '1rem',
    height: '1rem',
    borderRadius: 'full',
    borderWidth: '2px',
    borderStyle: 'solid',
    borderColor: 'currentColor',
    borderRightColor: 'transparent',
    animationName: spin,
    animationDuration: '700ms',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'linear',
  })

  export const button = style({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    boxSizing: 'border-box',
    width: '100%',
    height: '3.25rem',
    margin: 0,
    padding: '0 1.25rem',
    borderWidth: 0,
    borderRadius: 'medium',
    fontFamily: 'inherit',
    fontSize: '1rem',
    fontWeight: 500,
    lineHeight: 1,
    letterSpacing: '-0.01em',
    whiteSpace: 'nowrap',
    textDecoration: 'none',
    cursor: 'pointer',
    transitionProperty: 'transform, background-color, opacity',
    transitionDuration: '150ms',
    ':active': { transform: 'scale(0.99)' },
    ':focus-visible': {
      outlineWidth: '2px',
      outlineStyle: 'solid',
      outlineColor: 'accent',
      outlineOffset: '2px',
    },
    ':disabled': { cursor: 'not-allowed', transform: 'none' },
    '&[data-tone="primary"]': {
      backgroundColor: 'accent',
      color: 'onAccent',
    },
    '&[data-tone="primary"]:hover:not(:disabled)': {
      backgroundColor: 'accentHover',
    },
    '&[data-tone="primary"]:disabled': {
      backgroundColor: 'border',
      color: 'textTertiary',
    },
    '&[data-tone="secondary"]': {
      backgroundColor: 'accentLight',
      color: 'accent',
    },
    '&[data-tone="secondary"]:hover:not(:disabled)': {
      backgroundColor: 'accentLightHover',
    },
    '&[data-tone="danger"]': {
      backgroundColor: 'errorLight',
      color: 'text',
    },
  })

  export const field = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    minWidth: 0,
  })

  export const label = style({
    paddingLeft: '0.25rem',
    fontSize: '0.75rem',
    fontWeight: 500,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    color: 'textSecondary',
  })
}

/** Styles used across the widget's views */
export namespace shared {
  export const stack = style({
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    margin: 0,
  })

  export const mutedText = style({
    color: 'textSecondary',
    fontSize: '0.875rem',
    fontWeight: 500,
  })

  export const mono = style({ fontFamily: 'mono' })

  export const error = style({
    margin: 0,
    padding: '0.75rem 1rem',
    borderRadius: 'medium',
    backgroundColor: 'errorLight',
    color: 'text',
    fontWeight: 500,
    textAlign: 'center',
  })

  export const namePill = style({
    display: 'inline-block',
    padding: '0.125rem 0.5rem',
    borderRadius: 'small',
    backgroundColor: 'accentLight',
    color: 'accent',
    fontFamily: 'mono',
    overflowWrap: 'anywhere',
  })

  export const actions = style({
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '0.5rem',
  })
}
