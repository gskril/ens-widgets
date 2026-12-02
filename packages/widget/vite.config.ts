import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { zyzz } from 'zyzz/vite'

import pkg from './package.json' with { type: 'json' }

const external = [
  ...Object.keys(pkg.peerDependencies),
  ...Object.keys(pkg.dependencies),
]

export default defineConfig({
  plugins: [zyzz({ include: ['src/**'] }), react()],
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: 'index',
      cssFileName: 'styles',
    },
    cssCodeSplit: false,
    minify: false,
    sourcemap: true,
    rolldownOptions: {
      // Leave peer deps (and their subpaths, like `viem/actions`) to the app
      external: (id) =>
        id === 'react/jsx-runtime' ||
        external.some((dep) => id === dep || id.startsWith(`${dep}/`)),
      // Hooks only run on the client, so React Server Components (like the
      // Next.js App Router) need this to render the widget
      output: { banner: "'use client'" },
    },
  },
})
