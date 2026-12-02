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

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 22"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M2.88439 5.17622C3.0891 4.79412 3.38452 4.46836 3.74462 4.2277L9.78788 0L3.59583 10.2576C3.59583 10.2576 3.0548 9.34162 2.8438 8.87814C2.58087 8.29541 2.44826 7.66217 2.45526 7.0227C2.46227 6.38323 2.60874 5.75303 2.88439 5.17622ZM0.390253 12.2522C0.458486 13.2331 0.73513 14.1881 1.20166 15.0532C1.66819 15.9184 2.31384 16.6737 3.09538 17.2685L9.77975 21.938C9.77975 21.938 5.59762 15.9 2.07014 9.89175C1.71301 9.25697 1.47293 8.56296 1.36139 7.84293C1.31202 7.51689 1.31202 7.18521 1.36139 6.85917C1.26942 7.02994 1.09088 7.37952 1.09088 7.37952C0.733207 8.11029 0.489615 8.89176 0.368613 9.69663C0.298965 10.5474 0.306208 11.4027 0.390253 12.2522ZM17.4326 13.0652C17.2161 12.6018 16.6805 11.6858 16.6805 11.6858L10.4993 21.938L16.5426 17.713C16.9026 17.4723 17.1981 17.1466 17.4028 16.7645C17.6784 16.1876 17.8249 15.5574 17.8319 14.918C17.8389 14.2785 17.7063 13.6452 17.4434 13.0625L17.4326 13.0652ZM19.8861 9.68845C19.8178 8.70757 19.5412 7.75252 19.0747 6.88741C18.6082 6.02229 17.9625 5.26701 17.1809 4.67215L10.5074 0C10.5074 0 14.6868 6.03801 18.217 12.0462C18.5732 12.6812 18.8123 13.3752 18.9231 14.095C18.9724 14.4211 18.9724 14.7527 18.9231 15.0788C19.0151 14.908 19.1936 14.5584 19.1936 14.5584C19.5513 13.8277 19.7949 13.0462 19.9158 12.2413C19.9864 11.3906 19.9801 10.5353 19.8969 9.68577L19.8861 9.68845Z"
        fill="#0080BC"
      />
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
