import { type Config, defineConfig, defineVars } from 'zyzz'

/**
 * Design tokens, following the ENS brand palette. Colors are light/dark pairs
 * resolved with CSS `light-dark()`, so the `theme` prop only has to set
 * `color-scheme` on the widget root. Nothing leaks onto the host page.
 */
const tokens = defineVars({
  color: {
    accent: { light: '#0080bc', dark: '#3d9fe0' },
    accentHover: { light: '#006fa3', dark: '#5cb0e8' },
    accentLight: { light: '#cee1e8', dark: '#16303d' },
    accentLightHover: { light: '#bdd6df', dark: '#1c3b4b' },
    onAccent: { light: '#ffffff', dark: '#ffffff' },
    text: { light: '#011a25', dark: '#f2f4f5' },
    textSecondary: { light: '#4a5c63', dark: '#a3b0b5' },
    textTertiary: { light: '#8b989d', dark: '#6b787d' },
    border: { light: '#e5e5e5', dark: '#2a3236' },
    borderStrong: { light: '#c4c7c8', dark: '#3e484d' },
    surface: { light: '#ffffff', dark: '#11191d' },
    surfaceSecondary: { light: '#f6f6f6', dark: '#0b1114' },
    green: { light: '#007c23', dark: '#2fae55' },
    greenLight: { light: '#c5ddcc', dark: '#123320' },
    error: { light: '#f53293', dark: '#f53293' },
    errorText: { light: '#c8176f', dark: '#ff7cbc' },
    errorLight: { light: '#f2c4da', dark: '#3d1429' },
  },
  radius: {
    small: '0.5rem',
    medium: '0.75rem',
    large: '1.25rem',
    full: '9999px',
  },
  fontFamily: {
    sans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
})

/** Namespaced by `id` so classes and variables never collide with the host app's. */
export const {
  style,
  vars,
}: Config.create.ReturnType<{ id: 'ensw'; vars: typeof tokens }> = defineConfig(
  { id: 'ensw', vars: tokens }
)
