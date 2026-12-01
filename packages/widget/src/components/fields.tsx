import { useId } from 'react'
import { cx } from 'zyzz'

import type { useName } from '../hooks/useName'
import { PAYMENT_TOKENS, type PaymentToken } from '../lib/contracts'
import { style, vars } from '../zyzz.config'
import { Field } from './ui'

const MAX_YEARS = 10

export function NameInput({
  value,
  onChange,
  disabled,
  name,
}: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  name: ReturnType<typeof useName>
}) {
  const id = useId()
  const settled = !!name.label && !name.isTyping && !name.isLoading
  const invalid =
    (!!name.error && !name.isTyping) || (settled && name.isAvailable === false)

  const message =
    !value.trim() || name.isTyping
      ? undefined
      : name.error
        ? name.error
        : name.isError
          ? 'Unable to read from the ENS registrar'
          : name.isLoading
            ? 'Checking availability…'
            : name.isAvailable === false
              ? `${name.label}.eth is taken`
              : name.isAvailable
                ? `${name.label}.eth is available`
                : undefined

  return (
    <Field label="Name" htmlFor={id}>
      <div
        data-invalid={invalid ? '' : undefined}
        data-valid={settled && name.isAvailable ? '' : undefined}
        {...styles.inputWrapper()}
      >
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="yourname"
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          aria-invalid={invalid}
          {...styles.input()}
        />
        <span {...styles.suffix()}>.eth</span>
      </div>
      {message && (
        <span
          role={invalid ? 'alert' : undefined}
          {...cx(
            styles.message(),
            invalid && styles.messageError(),
            settled && name.isAvailable === true && styles.messageSuccess()
          )}
        >
          {message}
        </span>
      )}
    </Field>
  )
}

export function Stepper({
  value,
  onChange,
}: {
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div {...styles.control()}>
      <button
        type="button"
        aria-label="Decrease duration"
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        {...styles.stepButton()}
      >
        −
      </button>
      <span {...styles.stepValue()}>
        {value} {value === 1 ? 'year' : 'years'}
      </span>
      <button
        type="button"
        aria-label="Increase duration"
        disabled={value >= MAX_YEARS}
        onClick={() => onChange(value + 1)}
        {...styles.stepButton()}
      >
        +
      </button>
    </div>
  )
}

export function TokenPicker({
  value,
  onChange,
}: {
  value: PaymentToken
  onChange: (value: PaymentToken) => void
}) {
  return (
    <div role="radiogroup" {...styles.control()}>
      {(Object.keys(PAYMENT_TOKENS) as PaymentToken[]).map((token) => (
        <button
          key={token}
          type="button"
          role="radio"
          aria-checked={value === token}
          onClick={() => onChange(token)}
          {...styles.segment()}
        >
          {PAYMENT_TOKENS[token].symbol}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label {...styles.toggleRow()}>
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        {...styles.toggle()}
      />
    </label>
  )
}

namespace styles {
  export const inputWrapper = style({
    display: 'flex',
    alignItems: 'center',
    boxSizing: 'border-box',
    height: '3.25rem',
    paddingRight: '1rem',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    borderRadius: 'medium',
    backgroundColor: 'surface',
    transitionProperty: 'border-color, box-shadow',
    transitionDuration: '150ms',
    ':hover': { borderColor: 'borderStrong' },
    ':focus-within': {
      borderColor: 'accent',
      boxShadow: `0 0 0 3px ${vars.color.accentLight}`,
    },
    '&[data-invalid]': {
      borderColor: 'error',
      boxShadow: `0 0 0 3px ${vars.color.errorLight}`,
    },
  })

  export const input = style({
    flex: 1,
    minWidth: 0,
    height: '100%',
    margin: 0,
    padding: '0 0 0 1rem',
    borderWidth: 0,
    outlineStyle: 'none',
    backgroundColor: 'transparent',
    color: 'text',
    fontFamily: 'mono',
    // 16px or larger stops iOS Safari from zooming in on focus
    fontSize: '1rem',
    '::placeholder': { color: 'textTertiary' },
    ':disabled': { color: 'text', cursor: 'not-allowed' },
  })

  export const suffix = style({
    color: 'textSecondary',
    fontFamily: 'mono',
  })

  export const message = style({
    paddingLeft: '0.25rem',
    fontSize: '0.875rem',
    fontWeight: 500,
    color: 'textSecondary',
  })

  export const messageError = style({ color: 'errorText' })

  export const messageSuccess = style({ color: 'green' })

  export const control = style({
    display: 'flex',
    alignItems: 'center',
    gap: '0.25rem',
    boxSizing: 'border-box',
    height: '3.25rem',
    padding: '0.375rem',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    borderRadius: 'medium',
    backgroundColor: 'surface',
  })

  export const stepButton = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: '2.25rem',
    height: '100%',
    margin: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: 'small',
    backgroundColor: 'accentLight',
    color: 'accent',
    fontFamily: 'inherit',
    fontSize: '1.125rem',
    lineHeight: 1,
    cursor: 'pointer',
    ':hover': { backgroundColor: 'accentLightHover' },
    ':disabled': {
      backgroundColor: 'surfaceSecondary',
      color: 'textTertiary',
      cursor: 'not-allowed',
    },
  })

  export const stepValue = style({
    flex: 1,
    textAlign: 'center',
    fontWeight: 500,
    whiteSpace: 'nowrap',
    fontVariantNumeric: 'tabular-nums',
  })

  export const segment = style({
    flex: 1,
    height: '100%',
    margin: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: 'small',
    backgroundColor: 'transparent',
    color: 'textSecondary',
    fontFamily: 'inherit',
    fontSize: '0.9375rem',
    fontWeight: 500,
    cursor: 'pointer',
    ':hover': { color: 'text' },
    '&[aria-checked="true"]': {
      backgroundColor: 'accentLight',
      color: 'accent',
    },
  })

  export const toggleRow = style({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '1rem',
    paddingLeft: '0.25rem',
    fontWeight: 500,
    cursor: 'pointer',
  })

  export const toggle = style({
    appearance: 'none',
    position: 'relative',
    flexShrink: 0,
    width: '2.75rem',
    height: '1.625rem',
    margin: 0,
    borderRadius: 'full',
    backgroundColor: 'borderStrong',
    cursor: 'pointer',
    transitionProperty: 'background-color',
    transitionDuration: '150ms',
    '::after': {
      content: '""',
      position: 'absolute',
      top: '0.1875rem',
      left: '0.1875rem',
      width: '1.25rem',
      height: '1.25rem',
      borderRadius: 'full',
      backgroundColor: 'onAccent',
      transitionProperty: 'transform',
      transitionDuration: '150ms',
    },
    ':checked': { backgroundColor: 'accent' },
    ':checked::after': { transform: 'translateX(1.125rem)' },
    ':focus-visible': {
      outlineWidth: '2px',
      outlineStyle: 'solid',
      outlineColor: 'accent',
      outlineOffset: '2px',
    },
  })
}
